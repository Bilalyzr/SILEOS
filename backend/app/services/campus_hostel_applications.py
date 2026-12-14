"""Hostel applications: a student asks for a bed, the warden decides, approval allocates the bed.

A warden sees and decides applications for its own block, and applications that name no block. Owner and admin see
and decide all of them. Approval runs the normal allocation rules (gender policy, capacity, one bed per student) in
the same transaction, so a refused allocation leaves the application pending."""

from datetime import datetime, timezone
from types import SimpleNamespace

from fastapi import HTTPException

from app.models.campus_hostel import CampusHostelAllocation, CampusHostelApplication, CampusHostelBlock
from app.services import campus_hostel as hostel
from app.services import institution_service as institution_svc
from app.services.campus_transport import _member_name

OPEN = ("pending",)


def _dict(db, row):
    block = db.get(CampusHostelBlock, row.preferred_block_id) if row.preferred_block_id else None
    return {
        "id": row.id,
        "member_id": row.member_id,
        "student_name": _member_name(db, row.member_id),
        "preferred_block_id": row.preferred_block_id,
        "preferred_block_name": block.name if block else None,
        "room_type": row.room_type,
        "reason": row.reason,
        "status": row.status,
        "decided_by": row.decided_by,
        "decided_at": institution_svc.utc(row.decided_at).isoformat() if row.decided_at else None,
        "decision_note": row.decision_note,
        "allocation_id": row.allocation_id,
        "created_at": institution_svc.utc(row.created_at).isoformat() if row.created_at else None,
    }


def _can_decide(db, actor, row):
    if actor.role in institution_svc.MANAGERS:
        return True
    block = db.get(CampusHostelBlock, row.preferred_block_id) if row.preferred_block_id else None
    return actor.role == "warden" and (block is None or block.warden_member_id in (None, actor.id))


def create(db, institution_id, user, data):
    institution, member = institution_svc.scope(db, institution_id, user, lock=True)
    if member.role != "student":
        raise HTTPException(403, "Only students apply for a hostel bed.")
    if db.query(CampusHostelAllocation).filter_by(member_id=member.id, status="active").first():
        raise HTTPException(409, "You already have a hostel room.")
    if db.query(CampusHostelApplication).filter_by(member_id=member.id, status="pending").first():
        raise HTTPException(409, "You already have a hostel application waiting for a decision.")
    if data.preferred_block_id:
        block = db.get(CampusHostelBlock, data.preferred_block_id)
        if not block or block.institution_id != institution.id or not block.active:
            raise HTTPException(404, "That block was not found.")
        if not _gender_ok(block, member):
            raise HTTPException(409, f"{block.name} cannot take your application.")
    row = CampusHostelApplication(
        institution_id=institution.id, member_id=member.id, preferred_block_id=data.preferred_block_id,
        room_type=data.room_type, reason=data.reason.strip(),
    )
    db.add(row)
    institution_svc.save(db)
    db.refresh(row)
    return _dict(db, row)


def mine(db, institution_id, user, student_user_id=None):
    from app.services.campus_transport import _learner_member

    institution, member = institution_svc.scope(db, institution_id, user)
    learner = member if member.role == "student" else _learner_member(db, institution, user, student_user_id)
    rows = db.query(CampusHostelApplication).filter_by(member_id=learner.id).order_by(CampusHostelApplication.id.desc()).limit(10).all()
    return [_dict(db, r) for r in rows]


def withdraw(db, institution_id, user, application_id):
    institution, member = institution_svc.scope(db, institution_id, user, lock=True)
    row = _get(db, institution, application_id)
    if member.role != "student" or row.member_id != member.id:
        raise HTTPException(403, "You can withdraw only your own application.")
    if row.status != "pending":
        raise HTTPException(409, "Only a waiting application can be withdrawn.")
    row.status = "withdrawn"
    institution_svc.save(db)
    return _dict(db, row)


def _get(db, institution, application_id):
    row = db.query(CampusHostelApplication).filter_by(id=application_id, institution_id=institution.id).with_for_update().first()
    if not row:
        raise HTTPException(404, "Application not found.")
    return row


def listing(db, institution_id, user, status=None):
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS)
    query = db.query(CampusHostelApplication).filter_by(institution_id=institution.id)
    if status:
        query = query.filter(CampusHostelApplication.status == status)
    rows = [r for r in query.order_by(CampusHostelApplication.id.desc()).limit(300).all() if _can_decide(db, actor, r)]
    return [_dict(db, r) for r in rows]


def approve(db, institution_id, user, application_id, data):
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    row = _get(db, institution, application_id)
    if not _can_decide(db, actor, row):
        raise HTTPException(403, "This application belongs to another block's warden.")
    if row.status != "pending":
        raise HTTPException(409, "Only a waiting application can be approved.")
    alloc = SimpleNamespace(member_id=row.member_id, bed_id=data.bed_id, gender=data.gender, security_deposit=None, handover_items=[])
    allocation = hostel.allocate_in_transaction(db, institution, user, data.room_id, alloc)
    db.flush()
    row.status, row.allocation_id = "approved", allocation.id
    row.decided_by, row.decided_at, row.decision_note = user.id, datetime.now(timezone.utc), data.note.strip()
    institution_svc.audit(db, institution.id, user, "hostel.application_approved", f"#{row.id}")
    institution_svc.save(db)
    return _dict(db, row)


def reject(db, institution_id, user, application_id, note):
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    row = _get(db, institution, application_id)
    if not _can_decide(db, actor, row):
        raise HTTPException(403, "This application belongs to another block's warden.")
    if row.status != "pending":
        raise HTTPException(409, "Only a waiting application can be rejected.")
    if not note.strip():
        raise HTTPException(422, "A rejection needs a reason.")
    row.status = "rejected"
    row.decided_by, row.decided_at, row.decision_note = user.id, datetime.now(timezone.utc), note.strip()
    institution_svc.audit(db, institution.id, user, "hostel.application_rejected", f"#{row.id}")
    institution_svc.save(db)
    return _dict(db, row)



def block_choices(db, institution_id, user):
    """Names of the open blocks a student can ask for (an empty list for anyone else). Nothing about rooms, beds or fees."""
    institution, member = institution_svc.scope(db, institution_id, user)
    if member.role != "student":
        return []  # only students apply, so everyone else simply has no choices
    rows = db.query(CampusHostelBlock).filter_by(institution_id=institution.id, active=True).order_by(CampusHostelBlock.name).all()
    return [{"id": b.id, "name": b.name, "gender_type": hostel.GENDER_LABEL.get(b.gender, "COED")} for b in rows if _gender_ok(b, member)]


def _gender_ok(block, member):
    """Lenient at application time: a student whose gender is not on file may still ask for a boys or girls block
    (the warden records it when approving); a known mismatch and a staff block are refused."""
    if block.gender == "any":
        return True
    if block.gender == "staff":
        return False
    return member.gender not in ("male", "female") or member.gender == block.gender
