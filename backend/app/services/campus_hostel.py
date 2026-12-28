"""Campus hostel: blocks, rooms, allocations, out-passes, visitors, fee link."""

import csv
from datetime import datetime, timezone
from decimal import Decimal
from io import StringIO

from fastapi import HTTPException
from sqlalchemy import func

from app.models.campus_hostel import (
    CampusHostelAllocation,
    CampusHostelBed,
    CampusHostelBlock,
    CampusHostelClearance,
    CampusHostelPass,
    CampusHostelRoom,
    CampusHostelTransfer,
    CampusHostelVisitor,
)
from app.models.institution import Institution, InstitutionMember
from app.models.tuition import TuitionFeeAssignment
from app.services import institution_service as institution_svc
from app.services import tuition_service
from app.services.campus_transport import _assign_fee, _ensure_fee_plan, _learner_member, _member_name, _today


# ---------------------------------------------------------------- helpers


def _block(db, institution, block_id, *, lock=False):
    query = db.query(CampusHostelBlock).filter_by(id=block_id, institution_id=institution.id)
    row = query.with_for_update().first() if lock else query.first()
    if not row:
        raise HTTPException(404, "Hostel block not found.")
    return row


def _room(db, institution, room_id):
    row = (
        db.query(CampusHostelRoom)
        .join(CampusHostelBlock, CampusHostelBlock.id == CampusHostelRoom.block_id)
        .filter(CampusHostelRoom.id == room_id, CampusHostelBlock.institution_id == institution.id)
        .first()
    )
    if not row:
        raise HTTPException(404, "Room not found.")
    return row


def _occupancy(db, room_id):
    return db.query(func.count(CampusHostelAllocation.id)).filter_by(room_id=room_id, status="active").scalar() or 0


GENDER_LABEL = {"any": "COED", "male": "BOYS", "female": "GIRLS", "staff": "STAFF"}
ZERO = Decimal("0.00")


def _now():
    return datetime.now(timezone.utc)


def _beds(db, room_id):
    return db.query(CampusHostelBed).filter_by(room_id=room_id).order_by(CampusHostelBed.id).all()


def occupy_bed(bed, member_id):
    """The only place a bed becomes occupied."""
    if bed.status != "available":
        raise HTTPException(409, f"Bed {bed.bed_code} is not available ({bed.status}).")
    bed.status = "occupied"
    bed.current_member_id = member_id


def free_bed(bed):
    """The only place an occupied bed is released. A bed under a maintenance ticket stays blocked."""
    bed.current_member_id = None
    bed.status = "maintenance" if bed.maintenance_complaint_id else "available"


def sync_room_beds(db, room):
    """Keep beds equal to capacity and give every active allocation a bed.

    Idempotent. It is what backfills rooms created before beds existed, and it is called
    whenever capacity changes or a room is read for allocation.
    """
    beds = _beds(db, room.id)
    codes = {b.bed_code for b in beds}
    n = 0
    while len(beds) < room.capacity:
        n += 1
        code = f"B{n}"
        if code in codes:
            continue
        bed = CampusHostelBed(room_id=room.id, bed_code=code, status="available")
        db.add(bed)
        db.flush()
        beds.append(bed)
        codes.add(code)
    orphans = db.query(CampusHostelAllocation).filter_by(room_id=room.id, status="active", bed_id=None).order_by(CampusHostelAllocation.id).all()
    for allocation in orphans:
        bed = next((b for b in beds if b.status == "available"), None)
        if bed is None:  # more students than capacity (old data): add a bed instead of losing the allocation
            n += 1
            while f"B{n}" in codes:
                n += 1
            bed = CampusHostelBed(room_id=room.id, bed_code=f"B{n}", status="available")
            db.add(bed)
            db.flush()
            beds.append(bed)
            codes.add(bed.bed_code)
        occupy_bed(bed, allocation.member_id)
        allocation.bed_id = bed.id
    db.flush()
    return beds


def _shrink_beds(db, room):
    beds = _beds(db, room.id)
    extra = len(beds) - room.capacity
    for bed in sorted(beds, key=lambda b: b.id, reverse=True):
        if extra <= 0:
            break
        if bed.status == "available":
            db.delete(bed)
            extra -= 1
    if extra > 0:
        raise HTTPException(409, f"Room {room.number} cannot shrink: its remaining beds are occupied or blocked.")
    db.flush()


def _ensure_beds(db, institution):
    """Backfill beds for rooms that predate them. Commits only when something changed."""
    rooms = (
        db.query(CampusHostelRoom)
        .join(CampusHostelBlock, CampusHostelBlock.id == CampusHostelRoom.block_id)
        .filter(CampusHostelBlock.institution_id == institution.id)
        .all()
    )
    changed = False
    for room in rooms:
        have = db.query(func.count(CampusHostelBed.id)).filter_by(room_id=room.id).scalar() or 0
        orphans = db.query(func.count(CampusHostelAllocation.id)).filter_by(room_id=room.id, status="active", bed_id=None).scalar() or 0
        if have < room.capacity or orphans:
            sync_room_beds(db, room)
            changed = True
    if changed:
        db.commit()


def check_gender_policy(block, member):
    """Block gender policy: a boys block takes male students, a girls block female, coed takes all.

    A student whose gender has not been recorded cannot be placed in a gendered block: that is a
    422 (record it first), never a silent allow.
    """
    if block.gender == "any":
        return
    if block.gender == "staff":
        raise HTTPException(409, f"{block.name} is a staff block and cannot house students.")
    if member.gender not in ("male", "female"):
        raise HTTPException(422, "Record this student's gender before allocating them to a boys or girls block.")
    if member.gender != block.gender:
        raise HTTPException(409, f"{block.name} is a {'boys' if block.gender == 'male' else 'girls'} block.")


def fee_dues(db, institution, allocation):
    """What the student still owes on this allocation's hostel fee. Read-only: never writes the ledger."""
    if not allocation.fee_assignment_id:
        return ZERO
    assignment = db.get(TuitionFeeAssignment, allocation.fee_assignment_id)
    if assignment is None:
        return ZERO
    snapshot = tuition_service._snapshot_for(db, assignment, as_of=_today(institution))
    return max(tuition_service.money(snapshot["balance"]), ZERO)


def fee_summary(db, institution, allocation):
    """("none"|"paid"|"due"|"overdue", balance) for the resident's hostel fee. Read-only."""
    if not allocation.fee_assignment_id:
        return "none", ZERO
    assignment = db.get(TuitionFeeAssignment, allocation.fee_assignment_id)
    if assignment is None:
        return "none", ZERO
    snap = tuition_service._snapshot_for(db, assignment, as_of=_today(institution))
    balance = max(tuition_service.money(snap["balance"]), ZERO)
    if balance <= 0:
        return "paid", ZERO
    return ("overdue" if tuition_service.money(snap["overdue"]) > 0 else "due"), balance


def _reader(db, institution_id, user):
    if user.role == "parent":
        institution = db.get(Institution, institution_id)
        if not institution:
            raise HTTPException(404, "Institution not found.")
        return institution, None
    return institution_svc.scope(db, institution_id, user)


# ---------------------------------------------------------- blocks, rooms


def room_dict(db, row):
    return {
        "id": row.id,
        "block_id": row.block_id,
        "number": row.number,
        "floor": row.floor,
        "room_type": row.room_type,
        "capacity": row.capacity,
        "occupied": int(_occupancy(db, row.id)),
        "active": bool(row.active),
        "ac_type": row.ac_type or "non_ac",
        "fee_plan_id": row.fee_plan_id,
        "amenities": list(row.amenities or []),
        "beds": [bed_dict(b) for b in _beds(db, row.id)],
    }


def bed_dict(row):
    return {
        "id": row.id,
        "room_id": row.room_id,
        "bed_code": row.bed_code,
        "status": row.status,
        "current_member_id": row.current_member_id,
        "maintenance_complaint_id": row.maintenance_complaint_id,
    }


def block_dict(db, row):
    rooms = db.query(CampusHostelRoom).filter_by(block_id=row.id).order_by(CampusHostelRoom.floor, CampusHostelRoom.number).all()
    room_rows = [room_dict(db, r) for r in rooms]
    return {
        "id": row.id,
        "name": row.name,
        "warden_member_id": row.warden_member_id,
        "warden_name": _member_name(db, row.warden_member_id) if row.warden_member_id else None,
        "gender": row.gender,
        "gender_type": GENDER_LABEL.get(row.gender, "COED"),
        "curfew_time": row.curfew_time,
        "total_floors": row.total_floors,
        "fee_amount": tuition_service.number(row.fee_amount) if row.fee_amount is not None else None,
        "currency": row.currency,
        "fee_plan_id": row.fee_plan_id,
        "active": bool(row.active),
        "capacity": sum(r["capacity"] for r in room_rows if r["active"]),
        "occupied": sum(r["occupied"] for r in room_rows),
        "rooms": room_rows,
    }


def list_blocks(db, institution_id, user):
    # Finance reads the block list because it sets each block's fee (decision W1).
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF + ("finance",))
    _ensure_beds(db, institution)
    rows = db.query(CampusHostelBlock).filter_by(institution_id=institution.id).order_by(CampusHostelBlock.active.desc(), CampusHostelBlock.name).all()
    return [block_dict(db, row) for row in rows]


def _replace_rooms(db, block, rooms):
    existing = {r.number.strip().lower(): r for r in db.query(CampusHostelRoom).filter_by(block_id=block.id)}
    keep = set()
    for item in rooms:
        key = item.number.strip().lower()
        row = existing.get(key)
        if row is None:
            row = CampusHostelRoom(block_id=block.id, number=item.number.strip())
            db.add(row)
        row.floor = item.floor.strip()
        row.room_type = item.room_type
        row.capacity = item.capacity
        row.active = item.active
        row.ac_type = item.ac_type
        row.amenities = list(item.amenities)
        if item.fee_plan_id is not None and not db.get(tuition_service.TuitionFeePlan, item.fee_plan_id):
            raise HTTPException(422, "That fee tier does not exist.")
        row.fee_plan_id = item.fee_plan_id
        db.flush()
        if row.capacity < _occupancy(db, row.id):
            raise HTTPException(422, f"Room {row.number} already houses more students than the new capacity.")
        sync_room_beds(db, row)
        _shrink_beds(db, row)
        keep.add(row.id)
    for row in existing.values():
        if row.id not in keep:
            if _occupancy(db, row.id):
                raise HTTPException(409, f"Room {row.number} has students allocated and cannot be removed.")
            for bed in _beds(db, row.id):
                db.delete(bed)
            db.flush()
            db.delete(row)
    db.flush()


def create_block(db, institution_id, user, data):
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    if actor.role == "warden" and data.fee_amount is not None:
        raise HTTPException(403, "Only owner, admin or finance can set a hostel fee amount.")
    if db.query(CampusHostelBlock).filter_by(institution_id=institution.id, name=data.name.strip()).first():
        raise HTTPException(409, "A block with this name already exists.")
    if data.warden_member_id:
        warden = db.query(InstitutionMember).filter_by(id=data.warden_member_id, institution_id=institution.id, status="active").first()
        if not warden or warden.role != "warden":
            raise HTTPException(422, "The warden must be an active Camp-Warden member.")
    row = CampusHostelBlock(
        institution_id=institution.id,
        name=data.name.strip(),
        warden_member_id=data.warden_member_id,
        gender=data.gender,
        curfew_time=data.curfew_time,
        total_floors=data.total_floors,
        fee_amount=tuition_service.money(data.fee_amount) if data.fee_amount is not None else None,
        currency=data.currency.upper(),
        created_by=user.id,
    )
    db.add(row)
    db.flush()
    _replace_rooms(db, row, data.rooms)
    row.fee_plan_id = _ensure_fee_plan(db, institution, user, row.name, row.fee_amount, row.currency, "HOSTEL", "Hostel")
    institution_svc.audit(db, institution.id, user, "hostel.block_created", f"{row.name} ({len(data.rooms)} rooms)")
    institution_svc.save(db)
    return block_dict(db, row)


def update_block(db, institution_id, user, block_id, data):
    institution, actor = institution_svc.scope(
        db, institution_id, user, institution_svc.WARDEN_OPS + ("finance",), lock=True
    )
    row = _block(db, institution, block_id, lock=True)
    changes = data.model_dump(exclude_unset=True)
    if actor.role == "warden" and "fee_amount" in changes:
        raise HTTPException(403, "Only owner, admin or finance can set a hostel fee amount.")
    if actor.role == "finance" and set(changes) - {"fee_amount"}:
        raise HTTPException(403, "Finance can only set the hostel fee amount.")
    if "warden_member_id" in changes and changes["warden_member_id"]:
        warden = db.query(InstitutionMember).filter_by(id=changes["warden_member_id"], institution_id=institution.id, status="active").first()
        if not warden or warden.role != "warden":
            raise HTTPException(422, "The warden must be an active Camp-Warden member.")
    if changes.get("gender") in ("male", "female"):
        wrong = (
            db.query(CampusHostelAllocation)
            .join(CampusHostelRoom, CampusHostelRoom.id == CampusHostelAllocation.room_id)
            .join(InstitutionMember, InstitutionMember.id == CampusHostelAllocation.member_id)
            .filter(CampusHostelRoom.block_id == row.id, CampusHostelAllocation.status == "active")
            .filter((InstitutionMember.gender.is_(None)) | (InstitutionMember.gender != changes["gender"]))
            .count()
        )
        if wrong:
            raise HTTPException(409, f"{wrong} current resident(s) do not match that gender policy. Move them first.")
    if changes.get("gender") == "staff" and _block_has_residents(db, row.id):
        raise HTTPException(409, "This block still houses students, so it cannot become a staff block.")
    fee_changed = "fee_amount" in changes
    fee_amount = changes.pop("fee_amount", None)
    for key, value in changes.items():
        setattr(row, key, value.strip() if isinstance(value, str) else value)
    if fee_changed:
        # A new fee creates a new hostel fee plan. Existing assignments keep the plan they were made with.
        row.fee_amount = tuition_service.money(fee_amount) if fee_amount is not None else None
        row.fee_plan_id = _ensure_fee_plan(db, institution, user, row.name, row.fee_amount, row.currency, "HOSTEL", "Hostel")
    institution_svc.audit(db, institution.id, user, "hostel.block_updated", row.name)
    institution_svc.save(db)
    return block_dict(db, row)


def _block_has_residents(db, block_id):
    return (
        db.query(CampusHostelAllocation)
        .join(CampusHostelRoom, CampusHostelRoom.id == CampusHostelAllocation.room_id)
        .filter(CampusHostelRoom.block_id == block_id, CampusHostelAllocation.status == "active")
        .count()
        > 0
    )


def put_rooms(db, institution_id, user, block_id, data):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    row = _block(db, institution, block_id, lock=True)
    _replace_rooms(db, row, data.rooms)
    institution_svc.audit(db, institution.id, user, "hostel.rooms_saved", f"{row.name}: {len(data.rooms)} room(s)")
    institution_svc.save(db)
    return block_dict(db, row)


# ------------------------------------------------------------ allocations


def allocation_dict(db, row):
    room = db.get(CampusHostelRoom, row.room_id)
    block = db.get(CampusHostelBlock, room.block_id) if room else None
    bed = db.get(CampusHostelBed, row.bed_id) if row.bed_id else None
    return {
        "id": row.id,
        "room_id": row.room_id,
        "room_number": room.number if room else None,
        "block_id": block.id if block else None,
        "block_name": block.name if block else None,
        "bed_id": row.bed_id,
        "bed_code": bed.bed_code if bed else None,
        "member_id": row.member_id,
        "student_name": _member_name(db, row.member_id),
        "fee_assignment_id": row.fee_assignment_id,
        "security_deposit": tuition_service.number(row.security_deposit) if row.security_deposit is not None else None,
        "handover_items": list(row.handover_items or []),
        "status": row.status,
        "checked_in_on": row.checked_in_on.isoformat(),
        "checked_out_on": row.checked_out_on.isoformat() if row.checked_out_on else None,
    }


def _bed_for(db, room, bed_id):
    """The bed to put a student on: the one asked for, else the first free one."""
    beds = sync_room_beds(db, room)
    if bed_id:
        bed = next((b for b in beds if b.id == bed_id), None)
        if bed is None:
            raise HTTPException(404, "That bed is not in this room.")
        if bed.status != "available":
            raise HTTPException(409, f"Bed {bed.bed_code} is not available ({bed.status}).")
        return bed
    bed = next((b for b in beds if b.status == "available"), None)
    if bed is None:
        raise HTTPException(409, "This room is full.")
    return bed


def _room_fee_plan(room, block):
    return room.fee_plan_id or block.fee_plan_id


def allocate(db, institution_id, user, room_id, data):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    row = allocate_in_transaction(db, institution, user, room_id, data)
    institution_svc.save(db)
    return allocation_dict(db, row)


def allocate_in_transaction(db, institution, user, room_id, data):
    """Every allocation rule, with no commit, so a caller (an approved application) can do more in the same transaction."""
    room = _room(db, institution, room_id)
    block = db.get(CampusHostelBlock, room.block_id)
    if not room.active or not block.active:
        raise HTTPException(409, "This room is not available.")
    member, _account = tuition_service._student(db, institution.id, data.member_id)
    if data.gender:
        member.gender = data.gender
    if db.query(CampusHostelAllocation).filter_by(member_id=member.id, status="active").first():
        raise HTTPException(409, "This student already has a hostel room.")
    check_gender_policy(block, member)
    if _occupancy(db, room.id) >= room.capacity:
        raise HTTPException(409, "This room is full.")
    bed = _bed_for(db, room, data.bed_id)
    row = CampusHostelAllocation(
        institution_id=institution.id,
        room_id=room.id,
        bed_id=bed.id,
        member_id=member.id,
        status="active",
        checked_in_on=_today(institution),
        security_deposit=tuition_service.money(data.security_deposit) if data.security_deposit is not None else None,
        handover_items=[item.strip() for item in data.handover_items if item.strip()],
        created_by=user.id,
    )
    db.add(row)
    occupy_bed(bed, member.id)
    db.flush()
    row.fee_assignment_id = _assign_fee(db, institution, user, member, _room_fee_plan(room, block), f"Hostel · {block.name}")
    institution_svc.audit(db, institution.id, user, "hostel.allocated", f"member {member.id} → {block.name} / {room.number} / {bed.bed_code}")
    return row


def transfer(db, institution_id, user, allocation_id, data):
    """Move a resident to another bed in one transaction: free the old bed, take the new one,
    end the old allocation as 'transferred', open the new one and log the move."""
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    old = db.query(CampusHostelAllocation).filter_by(id=allocation_id, institution_id=institution.id).with_for_update().first()
    if not old:
        raise HTTPException(404, "Allocation not found.")
    if old.status != "active":
        raise HTTPException(409, "Only a current allocation can be transferred.")
    if data.bed_id:
        bed = db.query(CampusHostelBed).filter_by(id=data.bed_id).with_for_update().first()
        target = db.get(CampusHostelRoom, bed.room_id) if bed else None
        room = _room(db, institution, target.id) if target else None
        if not room:
            raise HTTPException(404, "Bed not found.")
    else:
        room = _room(db, institution, data.room_id)
        bed = None
    block = db.get(CampusHostelBlock, room.block_id)
    if not room.active or not block.active:
        raise HTTPException(409, "That room is not available.")
    member = db.get(InstitutionMember, old.member_id)
    check_gender_policy(block, member)
    bed = _bed_for(db, room, bed.id if bed else None)
    if old.bed_id == bed.id:
        raise HTTPException(409, "The student is already in that bed.")
    from_bed = db.get(CampusHostelBed, old.bed_id) if old.bed_id else None
    # Order matters: the old allocation must stop being 'active' before the new one starts,
    # because the database allows one active allocation per student.
    old.status = "transferred"
    old.checked_out_on = _today(institution)
    if from_bed is not None:
        free_bed(from_bed)
    db.flush()
    new = CampusHostelAllocation(
        institution_id=institution.id,
        room_id=room.id,
        bed_id=bed.id,
        member_id=old.member_id,
        fee_assignment_id=old.fee_assignment_id,  # the fee follows the student; Finance adjusts if the tier differs
        security_deposit=old.security_deposit,
        handover_items=list(old.handover_items or []),
        status="active",
        checked_in_on=_today(institution),
        created_by=user.id,
    )
    db.add(new)
    occupy_bed(bed, old.member_id)
    db.flush()
    db.add(
        CampusHostelTransfer(
            institution_id=institution.id,
            member_id=old.member_id,
            from_allocation_id=old.id,
            to_allocation_id=new.id,
            from_bed_id=old.bed_id,
            to_bed_id=bed.id,
            reason=data.reason.strip(),
            transferred_by=user.id,
        )
    )
    institution_svc.audit(db, institution.id, user, "hostel.transferred", f"member {old.member_id}: {block.name} / {room.number} / {bed.bed_code}")
    institution_svc.save(db)
    return allocation_dict(db, new)


def _place_label(db, allocation_id, bed_id):
    """"Block / Room / Bed" for a past or present placement. A bed removed later reads as "—"."""
    allocation = db.get(CampusHostelAllocation, allocation_id)
    room = db.get(CampusHostelRoom, allocation.room_id) if allocation else None
    block = db.get(CampusHostelBlock, room.block_id) if room else None
    bed = db.get(CampusHostelBed, bed_id) if bed_id else None
    return " / ".join([block.name if block else "—", room.number if room else "—", bed.bed_code if bed else "—"])


def transfer_history(db, institution_id, user, member_id=None):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS)
    query = db.query(CampusHostelTransfer).filter_by(institution_id=institution.id)
    if member_id:
        query = query.filter_by(member_id=member_id)
    out = []
    for row in query.order_by(CampusHostelTransfer.id.desc()).limit(200).all():
        out.append(
            {
                "id": row.id,
                "member_id": row.member_id,
                "student_name": _member_name(db, row.member_id),
                "from_allocation_id": row.from_allocation_id,
                "to_allocation_id": row.to_allocation_id,
                "from_label": _place_label(db, row.from_allocation_id, row.from_bed_id),
                "to_label": _place_label(db, row.to_allocation_id, row.to_bed_id),
                "from_bed_id": row.from_bed_id,
                "to_bed_id": row.to_bed_id,
                "reason": row.reason,
                "created_at": institution_svc.utc(row.created_at).isoformat() if row.created_at else None,
            }
        )
    return out


def set_gender(db, institution_id, user, member_id, gender):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    member, _account = tuition_service._student(db, institution.id, member_id)
    active = db.query(CampusHostelAllocation).filter_by(member_id=member.id, status="active").first()
    if active:
        room = db.get(CampusHostelRoom, active.room_id)
        block = db.get(CampusHostelBlock, room.block_id)
        previous, member.gender = member.gender, gender
        try:
            check_gender_policy(block, member)
        except HTTPException:
            member.gender = previous
            raise
    member.gender = gender
    institution_svc.audit(db, institution.id, user, "hostel.gender_recorded", f"member {member.id}")
    institution_svc.save(db)
    return {"member_id": member.id, "gender": member.gender}


# ------------------------------------------------------- clearance, vacate


def _clearance_row(db, institution, allocation_id):
    return db.query(CampusHostelClearance).filter_by(allocation_id=allocation_id, institution_id=institution.id).first()


def clearance_dict(row, blockers, dues=None):
    """`dues` is the live Finance balance. When given it overrides the stored copy, so a resident
    with no saved checklist yet still shows what they owe."""
    live = {} if dues is None else {"dues_balance": tuition_service.number(dues), "finance_dues_cleared": dues <= 0}
    return {**_clearance_stored(row), **live, "blockers": blockers, "ready": not blockers}


def _clearance_stored(row):
    return {
        "allocation_id": row.allocation_id if row else None,
        "key_returned": bool(row.key_returned) if row else False,
        "room_inspected": bool(row.room_inspected) if row else False,
        "damage_charges": tuition_service.number(row.damage_charges) if row else 0.0,
        "damage_settled": bool(row.damage_settled) if row else False,
        "finance_dues_cleared": bool(row.finance_dues_cleared) if row else False,
        "dues_balance": tuition_service.number(row.dues_balance) if row else 0.0,
        "note": row.note if row else "",
        "cleared_by": row.cleared_by if row else None,
        "vacated_at": institution_svc.utc(row.vacated_at).isoformat() if row and row.vacated_at else None,
    }


def _blockers(db, institution, allocation, row):
    """Why this resident cannot be vacated yet. Dues are recomputed from Finance every time."""
    out = []
    if not row or not row.key_returned:
        out.append("The room key has not been returned.")
    if not row or not row.room_inspected:
        out.append("The room has not been inspected.")
    if row and tuition_service.money(row.damage_charges) > 0 and not row.damage_settled:
        out.append("Damage charges are not settled.")
    dues = fee_dues(db, institution, allocation)
    if dues > 0:
        out.append(f"Finance shows {dues} still due on the hostel fee.")
    if db.query(CampusHostelPass).filter_by(member_id=allocation.member_id, status="checked_out").first():
        out.append("The student is out on a gate pass. Check them in first.")
    return out, dues


def save_clearance(db, institution_id, user, allocation_id, data):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    allocation = db.query(CampusHostelAllocation).filter_by(id=allocation_id, institution_id=institution.id).with_for_update().first()
    if not allocation:
        raise HTTPException(404, "Allocation not found.")
    if allocation.status != "active":
        raise HTTPException(409, "This allocation has already ended.")
    row = _clearance_row(db, institution, allocation.id)
    if row is None:
        row = CampusHostelClearance(institution_id=institution.id, allocation_id=allocation.id)
        db.add(row)
    row.key_returned = data.key_returned
    row.room_inspected = data.room_inspected
    row.damage_charges = tuition_service.money(data.damage_charges)
    row.damage_settled = data.damage_settled
    row.note = data.note.strip()
    row.cleared_by = user.id
    blockers, dues = _blockers(db, institution, allocation, row)
    row.dues_balance = dues
    row.finance_dues_cleared = dues <= 0
    institution_svc.audit(db, institution.id, user, "hostel.clearance_saved", f"allocation #{allocation.id}")
    institution_svc.save(db)
    return clearance_dict(row, blockers, dues)


def get_clearance(db, institution_id, user, allocation_id):
    # Read is HOSTEL_BLOCKS (finance checks dues clearance for checkout);
    # save_clearance below stays WARDEN_OPS.
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_BLOCKS)
    allocation = db.query(CampusHostelAllocation).filter_by(id=allocation_id, institution_id=institution.id).first()
    if not allocation:
        raise HTTPException(404, "Allocation not found.")
    row = _clearance_row(db, institution, allocation.id)
    blockers, dues = _blockers(db, institution, allocation, row)
    return clearance_dict(row, blockers, dues)


def checkout(db, institution_id, user, allocation_id):
    """Vacate: only after the checklist is complete and Finance shows nothing due."""
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    row = db.query(CampusHostelAllocation).filter_by(id=allocation_id, institution_id=institution.id).with_for_update().first()
    if not row:
        raise HTTPException(404, "Allocation not found.")
    if row.status != "active":
        raise HTTPException(409, "This allocation has already ended.")
    clearance = _clearance_row(db, institution, row.id)
    blockers, dues = _blockers(db, institution, row, clearance)
    if blockers:
        raise HTTPException(409, "Checkout is blocked: " + " ".join(blockers))
    clearance.dues_balance = dues
    clearance.finance_dues_cleared = True
    clearance.cleared_by = user.id
    clearance.vacated_at = _now()
    row.status = "vacated"
    row.checked_out_on = _today(institution)
    bed = db.get(CampusHostelBed, row.bed_id) if row.bed_id else None
    if bed is not None:
        free_bed(bed)
    institution_svc.audit(db, institution.id, user, "hostel.vacated", f"allocation #{row.id}")
    institution_svc.save(db)
    return allocation_dict(db, row)


def occupancy(db, institution_id, user):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF)
    blocks = list_blocks(db, institution_id, user)
    allocations = (
        db.query(CampusHostelAllocation)
        .filter_by(institution_id=institution.id, status="active")
        .order_by(CampusHostelAllocation.room_id, CampusHostelAllocation.id)
        .all()
    )
    return {
        "blocks": blocks,
        "allocations": [allocation_dict(db, row) for row in allocations],
        "capacity": sum(b["capacity"] for b in blocks if b["active"]),
        "occupied": sum(b["occupied"] for b in blocks),
    }


# ----------------------------------------------------------------- passes


def is_overdue(row, now=None):
    """OVERDUE is derived, never stored: still out (checked_out) and past the expected return."""
    return row.status == "checked_out" and institution_svc.utc(row.returns_at) < (now or _now())


def effective_status(row, now=None):
    return "overdue" if is_overdue(row, now) else row.status


def _iso(value):
    return institution_svc.utc(value).isoformat() if value else None


def pass_dict(db, row):
    now = _now()
    return {
        "id": row.id,
        "member_id": row.member_id,
        "student_name": _member_name(db, row.member_id),
        "kind": row.kind,
        "reason": row.reason,
        "destination": row.destination or "",
        "leaves_at": institution_svc.utc(row.leaves_at).isoformat(),
        "returns_at": institution_svc.utc(row.returns_at).isoformat(),
        "status": effective_status(row, now),
        "is_overdue": is_overdue(row, now),
        "guardian_verified": bool(row.guardian_verified),
        "guardian_verified_at": _iso(row.guardian_verified_at),
        "guardian_decision": row.guardian_decision or "",
        "guardian_decision_reason": row.guardian_decision_reason or "",
        "actual_out_at": _iso(row.actual_out_at),
        "actual_in_at": _iso(row.actual_in_at),
        "decided_by": row.decided_by,
        "approved_by": row.decided_by if row.status in ("approved", "checked_out", "checked_in", "returned") else None,
        "decided_at": institution_svc.utc(row.decided_at).isoformat() if row.decided_at else None,
        "decision_note": row.decision_note,
        "returned_at": institution_svc.utc(row.returned_at).isoformat() if row.returned_at else None,
        "created_at": institution_svc.utc(row.created_at).isoformat() if row.created_at else None,
        "returned_late": bool(row.actual_in_at and institution_svc.utc(row.actual_in_at) > institution_svc.utc(row.returns_at)),
    }


def list_passes(db, institution_id, user, status=None, student_user_id=None, limit=200):
    institution, member = _reader(db, institution_id, user)
    query = db.query(CampusHostelPass).filter_by(institution_id=institution.id)
    if member is None or member.role not in institution_svc.HOSTEL_STAFF:
        learner = member if member is not None and member.role == "student" else _learner_member(db, institution, user, student_user_id)
        query = query.filter(CampusHostelPass.member_id == learner.id)
    if status == "overdue":
        query = query.filter(CampusHostelPass.status == "checked_out", CampusHostelPass.returns_at < _now())
    elif status == "checked_out":
        query = query.filter(CampusHostelPass.status == "checked_out", CampusHostelPass.returns_at >= _now())
    elif status:
        query = query.filter(CampusHostelPass.status == status)
    query = query.order_by(CampusHostelPass.leaves_at.desc(), CampusHostelPass.id.desc())
    if member is not None and member.role == "warden":
        # A warden sees only the passes of blocks it covers (decision N3).
        covered = []
        for row in query.all():
            block = _block_of_pass(db, row)
            if block is not None and block.warden_member_id == member.id:
                covered.append(row)
            if len(covered) >= limit:
                break
        return [pass_dict(db, row) for row in covered]
    return [pass_dict(db, row) for row in query.limit(limit).all()]


def create_pass(db, institution_id, user, data):
    institution, member = institution_svc.scope(db, institution_id, user, lock=True)
    if member.role != "student":
        raise HTTPException(403, "Only hostel residents request passes.")
    if not db.query(CampusHostelAllocation).filter_by(member_id=member.id, status="active").first():
        raise HTTPException(409, "You are not allocated to a hostel room.")
    overlap = (
        db.query(CampusHostelPass)
        .filter(
            CampusHostelPass.member_id == member.id,
            CampusHostelPass.status.in_(("pending", "approved", "checked_out")),
            CampusHostelPass.leaves_at < data.returns_at.astimezone(timezone.utc),
            CampusHostelPass.returns_at > data.leaves_at.astimezone(timezone.utc),
        )
        .first()
    )
    if overlap:
        raise HTTPException(409, "You already have a pending or approved pass for that time.")
    row = CampusHostelPass(
        institution_id=institution.id,
        member_id=member.id,
        kind=data.kind,
        reason=data.reason.strip(),
        destination=data.destination.strip(),
        leaves_at=data.leaves_at.astimezone(timezone.utc),
        returns_at=data.returns_at.astimezone(timezone.utc),
        status="pending",
    )
    db.add(row)
    institution_svc.audit(db, institution.id, user, "hostel.pass_requested", f"{data.kind} {data.leaves_at.isoformat()}")
    institution_svc.save(db)
    db.refresh(row)
    return pass_dict(db, row)


def _pass(db, institution, pass_id):
    row = db.query(CampusHostelPass).filter_by(id=pass_id, institution_id=institution.id).with_for_update().first()
    if not row:
        raise HTTPException(404, "Pass not found.")
    return row


def _block_of_pass(db, row):
    """The block a pass belongs to, through the member's active bed."""
    allocation = (
        db.query(CampusHostelAllocation)
        .filter_by(member_id=row.member_id, status="active")
        .order_by(CampusHostelAllocation.id.desc())
        .first()
    )
    if not allocation:
        return None
    room = db.get(CampusHostelRoom, allocation.room_id)
    return db.get(CampusHostelBlock, room.block_id) if room else None


def _require_pass_decider(db, actor, row):
    """Owner and admin decide any pass. A warden decides passes of its own block
    (decision W2). A teacher decides only where the block has no warden (W3)."""
    if actor.role in institution_svc.OPERATIONS:
        return
    block = _block_of_pass(db, row)
    if actor.role == "warden" and block is not None and block.warden_member_id == actor.id:
        return
    if actor.role == "teacher" and (block is None or block.warden_member_id is None):
        return
    raise HTTPException(403, "This pass belongs to another block's warden.")


def decide_pass(db, institution_id, user, pass_id, approve, data):
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF, lock=True)
    row = _pass(db, institution, pass_id)
    _require_pass_decider(db, actor, row)
    if row.status != "pending":
        raise HTTPException(409, "Only pending passes can be decided.")
    if not approve and not data.note.strip():
        raise HTTPException(422, "A rejection needs a reason.")
    row.status = "approved" if approve else "rejected"
    row.decided_by = user.id
    row.decided_at = datetime.now(timezone.utc)
    row.decision_note = data.note.strip()
    institution_svc.audit(db, institution.id, user, f"hostel.pass_{row.status}", f"#{row.id}")
    institution_svc.save(db)
    return pass_dict(db, row)


def verify_guardian(db, institution_id, user, pass_id):
    """Staff record that the guardian was contacted and agreed. Required before home leave or vacation."""
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF, lock=True)
    row = _pass(db, institution, pass_id)
    _require_pass_decider(db, actor, row)
    if row.status not in ("pending", "approved"):
        raise HTTPException(409, "Guardian verification applies to a pending or approved pass.")
    if row.guardian_decision == "DECLINED":
        raise HTTPException(409, "The guardian declined this pass. Only the guardian can change that.")
    row.guardian_verified = True
    row.guardian_verified_by = user.id
    row.guardian_verified_at = _now()
    institution_svc.audit(db, institution.id, user, "hostel.pass_guardian_verified", f"#{row.id}")
    institution_svc.save(db)
    return pass_dict(db, row)


GUARDIAN_REQUIRED = ("home_leave", "vacation")


def gate_out(db, institution_id, user, pass_id):
    """The student walks out: approved -> checked_out. Roll call marks them on leave from here."""
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF, lock=True)
    row = _pass(db, institution, pass_id)
    _require_pass_decider(db, actor, row)
    if row.status != "approved":
        raise HTTPException(409, "Only an approved pass can be checked out.")
    if row.guardian_decision == "DECLINED":
        raise HTTPException(409, "The guardian declined this pass.")
    if row.kind in GUARDIAN_REQUIRED and not row.guardian_verified:
        raise HTTPException(409, "Verify the guardian before this student leaves.")
    row.status = "checked_out"
    row.actual_out_at = _now()
    from app.services import campus_hostel_rollcall

    campus_hostel_rollcall.sync_on_leave(db, institution, row.member_id)
    institution_svc.audit(db, institution.id, user, "hostel.pass_checked_out", f"#{row.id}")
    institution_svc.save(db)
    return pass_dict(db, row)


def gate_in(db, institution_id, user, pass_id):
    """The student is back: checked_out (or overdue) -> checked_in."""
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF, lock=True)
    row = _pass(db, institution, pass_id)
    _require_pass_decider(db, actor, row)
    if row.status != "checked_out":
        raise HTTPException(409, "Only a student who is out can be checked in.")
    row.status = "checked_in"
    row.actual_in_at = _now()
    row.returned_at = row.actual_in_at  # pre-H1 consumers read returned_at
    institution_svc.audit(db, institution.id, user, "hostel.pass_checked_in", f"#{row.id}")
    institution_svc.save(db)
    return pass_dict(db, row)


def mark_returned(db, institution_id, user, pass_id):
    """Pre-H1 close. An approved pass that never went through the gate becomes 'returned';
    one that did is checked in."""
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF, lock=True)
    row = _pass(db, institution, pass_id)
    _require_pass_decider(db, actor, row)
    if row.status == "checked_out":
        return gate_in(db, institution_id, user, pass_id)
    if row.status != "approved":
        raise HTTPException(409, "Only approved passes can be marked returned.")
    row.status = "returned"
    row.returned_at = _now()
    institution_svc.audit(db, institution.id, user, "hostel.pass_returned", f"#{row.id}")
    institution_svc.save(db)
    return pass_dict(db, row)


def out_member_ids(db, institution_id, member_ids=None):
    """Residents currently out on a gate pass (stored checked_out, so overdue students still count as away)."""
    member_ids = None if member_ids is None else list(member_ids)
    if member_ids == []:
        return set()
    query = db.query(CampusHostelPass.member_id).filter_by(institution_id=institution_id, status="checked_out")
    if member_ids is not None:
        query = query.filter(CampusHostelPass.member_id.in_(member_ids))
    return {row[0] for row in query.all()}


# --------------------------------------------------------------- visitors


def visitor_dict(db, row):
    return {
        "id": row.id,
        "member_id": row.member_id,
        "student_name": _member_name(db, row.member_id),
        "visitor_name": row.visitor_name,
        "relation": row.relation,
        "phone": row.phone,
        "id_proof_type": row.id_proof_type or "",
        "checked_in_at": institution_svc.utc(row.checked_in_at).isoformat(),
        "checked_out_at": institution_svc.utc(row.checked_out_at).isoformat() if row.checked_out_at else None,
    }


def list_visitors(db, institution_id, user, day=None, limit=300):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF)
    query = db.query(CampusHostelVisitor).filter_by(institution_id=institution.id)
    if day:
        from app.services.campus_staff import _range_bounds, _zone

        start, end = _range_bounds(day, day, _zone(institution))
        query = query.filter(CampusHostelVisitor.checked_in_at >= start, CampusHostelVisitor.checked_in_at < end)
    rows = query.order_by(CampusHostelVisitor.checked_in_at.desc()).limit(limit).all()
    return [visitor_dict(db, row) for row in rows]


def log_visitor(db, institution_id, user, data):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF, lock=True)
    member, _account = tuition_service._student(db, institution.id, data.member_id)
    if not db.query(CampusHostelAllocation).filter_by(member_id=member.id, status="active").first():
        raise HTTPException(409, "That student is not a hostel resident.")
    row = CampusHostelVisitor(
        institution_id=institution.id,
        member_id=member.id,
        visitor_name=data.visitor_name.strip(),
        relation=data.relation.strip(),
        phone=data.phone.strip(),
        id_proof_type=data.id_proof_type or "",
        checked_in_at=datetime.now(timezone.utc),
        recorded_by=user.id,
    )
    db.add(row)
    institution_svc.save(db)
    db.refresh(row)
    return visitor_dict(db, row)


def visitor_checkout(db, institution_id, user, visitor_id):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF, lock=True)
    row = db.query(CampusHostelVisitor).filter_by(id=visitor_id, institution_id=institution.id).with_for_update().first()
    if not row:
        raise HTTPException(404, "Visitor entry not found.")
    if row.checked_out_at:
        raise HTTPException(409, "This visitor has already checked out.")
    row.checked_out_at = datetime.now(timezone.utc)
    institution_svc.save(db)
    return visitor_dict(db, row)


# --------------------------------------------------------------------- me


def me(db, institution_id, user, student_user_id=None):
    institution, member = _reader(db, institution_id, user)
    learner = member if member is not None and member.role == "student" else _learner_member(db, institution, user, student_user_id)
    row = db.query(CampusHostelAllocation).filter_by(member_id=learner.id, status="active").first()
    passes = list_passes(db, institution_id, user, student_user_id=student_user_id, limit=20)
    if not row:
        return {"resident": False, "allocation": None, "details": None, "passes": passes}
    from app.services.campus_hostel_dashboard import room_details

    return {"resident": True, "allocation": allocation_dict(db, row), "details": room_details(db, institution, row), "passes": passes}


def pending_pass_count(db, institution_id):
    return db.query(func.count(CampusHostelPass.id)).filter_by(institution_id=institution_id, status="pending").scalar() or 0


# ------------------------------------------------------------------ report


def occupancy_csv(db, institution_id, user):
    from app.services import campus_csv

    data = occupancy(db, institution_id, user)
    out = []
    by_room = {}
    for row in data["allocations"]:
        by_room.setdefault(row["room_id"], []).append(row)
    for block in data["blocks"]:
        for room in block["rooms"]:
            residents = by_room.get(room["id"], [])
            if not residents:
                out.append([campus_csv.cell(block["name"]), campus_csv.cell(room["number"]), room["floor"], room["room_type"], room["capacity"], room["occupied"], "", ""])
            for resident in residents:
                out.append([campus_csv.cell(block["name"]), campus_csv.cell(room["number"]), room["floor"], room["room_type"], room["capacity"], room["occupied"], campus_csv.cell(resident["student_name"]), resident["checked_in_on"]])
    header = ["Block", "Room", "Floor", "Type", "Capacity", "Occupied", "Student", "Checked in"]
    return campus_csv.build(header, out)


# ----------------------------------------------------------------- reports


def _local_text(institution, value):
    if not value:
        return ""
    from app.services.campus_transport import _zone

    return value.astimezone(_zone(institution)).strftime("%Y-%m-%d %H:%M")


def passes_csv(db, institution_id, user, status=None):
    """Pass log. A warden gets only the passes of its own blocks (list_passes)."""
    from app.services import campus_csv

    institution, member = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF)
    rows = list_passes(db, institution_id, user, status, None, limit=5000)
    out = []
    for item in rows:
        out.append(
            [
                campus_csv.cell(item["student_name"]),
                item["kind"],
                _local_text(institution, datetime.fromisoformat(item["leaves_at"])),
                _local_text(institution, datetime.fromisoformat(item["returns_at"])),
                item["status"],
                campus_csv.cell(item["reason"]),
                _local_text(institution, datetime.fromisoformat(item["decided_at"])) if item["decided_at"] else "",
                campus_csv.cell(item["decision_note"]),
                _local_text(institution, datetime.fromisoformat(item["returned_at"])) if item["returned_at"] else "",
            ]
        )
    header = ["Student", "Kind", "Leaves", "Returns", "Status", "Reason", "Decided at", "Decision note", "Returned at"]
    return campus_csv.build(header, out)


def visitors_csv(db, institution_id, user, day=None):
    from app.services import campus_csv

    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF)
    out = []
    for item in list_visitors(db, institution_id, user, day, limit=5000):
        out.append(
            [
                campus_csv.cell(item["visitor_name"]),
                campus_csv.cell(item["relation"]),
                campus_csv.cell(item["phone"]),
                campus_csv.cell(item["student_name"]),
                _local_text(institution, datetime.fromisoformat(item["checked_in_at"])),
                _local_text(institution, datetime.fromisoformat(item["checked_out_at"])) if item["checked_out_at"] else "",
            ]
        )
    header = ["Visitor", "Relation", "Phone", "Visiting", "Checked in", "Checked out"]
    return campus_csv.build(header, out)


# ------------------------------------------------------ manual pass and slip


def member_ref(member_id):
    """Stands in for a pass row when only the student's block matters (who may act for them)."""
    from types import SimpleNamespace

    return SimpleNamespace(member_id=member_id)


def manual_pass(db, institution_id, user, data):
    """Staff issue an approved pass for a resident (emergencies). Home leave and vacation still need the
    guardian check before the student can go out."""
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF, lock=True)
    member = db.query(InstitutionMember).filter_by(id=data.member_id, institution_id=institution.id, role="student").first()
    if not member or not db.query(CampusHostelAllocation).filter_by(member_id=member.id, status="active").first():
        raise HTTPException(409, "That student is not allocated to a hostel room.")
    _require_pass_decider(db, actor, member_ref(member.id))
    leaves, returns = data.leaves_at.astimezone(timezone.utc), data.returns_at.astimezone(timezone.utc)
    overlap = (
        db.query(CampusHostelPass)
        .filter(
            CampusHostelPass.member_id == member.id,
            CampusHostelPass.status.in_(("pending", "approved", "checked_out")),
            CampusHostelPass.leaves_at < returns,
            CampusHostelPass.returns_at > leaves,
        )
        .first()
    )
    if overlap:
        raise HTTPException(409, "This student already has a pending, approved or open pass for that time.")
    row = CampusHostelPass(
        institution_id=institution.id,
        member_id=member.id,
        kind=data.kind,
        reason=data.reason.strip(),
        destination=data.destination.strip(),
        leaves_at=leaves,
        returns_at=returns,
        status="approved",
        decided_by=user.id,
        decided_at=_now(),
        decision_note="Issued by staff",
    )
    db.add(row)
    db.flush()
    institution_svc.audit(db, institution.id, user, "hostel.pass_issued_manually", f"#{row.id} for member {member.id}")
    institution_svc.save(db)
    return pass_dict(db, row)


def _qr_data_uri(text):
    import base64
    import io

    import qrcode
    import qrcode.image.svg

    image = qrcode.make(text, image_factory=qrcode.image.svg.SvgPathImage, box_size=8, border=2)
    buffer = io.BytesIO()
    image.save(buffer)
    return "data:image/svg+xml;base64," + base64.b64encode(buffer.getvalue()).decode()


def pass_slip(db, institution_id, user, pass_id):
    """Everything on the printed slip. The QR carries only the pass code, never personal details."""
    from app.services.campus_hostel_directory import _guardians

    institution, actor = institution_svc.scope(db, institution_id, user)
    row = _pass(db, institution, pass_id)
    if actor.role == "student":
        # A resident prints their own approved pass, nobody else's, and only once it has been approved.
        if row.member_id != actor.id or row.status not in ("approved", "checked_out", "checked_in", "returned"):
            raise HTTPException(403, "You can print your own approved passes.")
    elif actor.role in institution_svc.HOSTEL_STAFF:
        _require_pass_decider(db, actor, row)
    else:
        raise HTTPException(403, "You cannot view this pass.")
    member = db.get(InstitutionMember, row.member_id)
    allocation = db.query(CampusHostelAllocation).filter_by(member_id=row.member_id, status="active").order_by(CampusHostelAllocation.id.desc()).first()
    room = db.get(CampusHostelRoom, allocation.room_id) if allocation else None
    block = db.get(CampusHostelBlock, room.block_id) if room else None
    bed = db.get(CampusHostelBed, allocation.bed_id) if allocation and allocation.bed_id else None
    guardians = _guardians(db, [member.user_id]).get(member.user_id, []) if member else []
    code = f"HP-{institution.id}-{row.id:06d}"
    return {
        **pass_dict(db, row),
        "institution_name": institution.name,
        "pass_code": code,
        "qr": _qr_data_uri(code),
        "block_name": block.name if block else "",
        "room_number": room.number if room else "",
        "bed_code": bed.bed_code if bed else None,
        "guardian_name": guardians[0]["name"] if guardians else "",
        "guardian_phone": guardians[0]["phone"] if guardians else "",
    }
