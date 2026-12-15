"""Hostel roll call: sessions per block, entries per resident, auto-sync from gate passes.

A resident who is out on a gate pass (stored status checked_out, overdue included: they are still
away) is on leave for roll call. The sync runs when a session opens and when a pass goes out.
"""

from fastapi import HTTPException

from app.models.campus_hostel import (
    CampusHostelAllocation,
    CampusHostelBed,
    CampusHostelBlock,
    CampusHostelPass,
    CampusHostelRollCall,
    CampusHostelRollCallEntry,
    CampusHostelRoom,
)
from app.services import campus_hostel as hostel
from app.services import institution_service as institution_svc
from app.services.campus_transport import _member_name, _today


def _block(db, institution, block_id):
    row = db.query(CampusHostelBlock).filter_by(id=block_id, institution_id=institution.id).first()
    if not row:
        raise HTTPException(404, "Hostel block not found.")
    return row


def _require_block(actor, block):
    """A warden takes roll only for its own block; owner and admin for any."""
    if actor.role == "warden" and block.warden_member_id not in (None, actor.id):
        raise HTTPException(403, "This block belongs to another warden.")


def residents(db, block_id):
    """Active residents of a block with their room and bed."""
    rows = (
        db.query(CampusHostelAllocation, CampusHostelRoom)
        .join(CampusHostelRoom, CampusHostelRoom.id == CampusHostelAllocation.room_id)
        .filter(CampusHostelRoom.block_id == block_id, CampusHostelAllocation.status == "active")
        .order_by(CampusHostelRoom.number, CampusHostelAllocation.id)
        .all()
    )
    return rows


def _entries(db, roll_call_id):
    return {e.member_id: e for e in db.query(CampusHostelRollCallEntry).filter_by(roll_call_id=roll_call_id)}


def _apply_leave(db, roll_call, out_ids, block_residents):
    entries = _entries(db, roll_call.id)
    for allocation, _room in block_residents:
        if allocation.member_id not in out_ids:
            continue
        entry = entries.get(allocation.member_id)
        if entry is None:
            db.add(CampusHostelRollCallEntry(roll_call_id=roll_call.id, member_id=allocation.member_id, status="on_leave", remarks="Out on a gate pass", auto=True))
        elif entry.status != "on_leave":
            entry.status, entry.auto, entry.remarks = "on_leave", True, "Out on a gate pass"
    db.flush()


def sync_on_leave(db, institution, member_id):
    """A pass just went out: mark that resident on leave in today's open sessions of their block."""
    allocation = db.query(CampusHostelAllocation).filter_by(member_id=member_id, status="active").first()
    if not allocation:
        return
    room = db.get(CampusHostelRoom, allocation.room_id)
    today = _today(institution)
    block_residents = residents(db, room.block_id)
    for call in db.query(CampusHostelRollCall).filter_by(block_id=room.block_id, call_date=today).filter(CampusHostelRollCall.locked_at.is_(None)):
        _apply_leave(db, call, {member_id}, block_residents)


def _detail(db, institution, call):
    block = db.get(CampusHostelBlock, call.block_id)
    block_residents = residents(db, call.block_id)
    if call.locked_at is None and call.call_date == _today(institution):
        out_ids = hostel.out_member_ids(db, institution.id, [a.member_id for a, _ in block_residents])
        _apply_leave(db, call, out_ids, block_residents)
    entries = _entries(db, call.id)
    away = {
        p.member_id: p
        for p in db.query(CampusHostelPass).filter(
            CampusHostelPass.institution_id == institution.id,
            CampusHostelPass.status == "checked_out",
            CampusHostelPass.member_id.in_([a.member_id for a, _ in block_residents] or [0]),
        )
    }
    rows = []
    for allocation, room in block_residents:
        entry = entries.get(allocation.member_id)
        bed = db.get(CampusHostelBed, allocation.bed_id) if allocation.bed_id else None
        rows.append(
            {
                "member_id": allocation.member_id,
                "student_name": _member_name(db, allocation.member_id),
                "room_number": room.number,
                "floor": room.floor or "",
                "bed_code": bed.bed_code if bed else None,
                "expected_return_at": institution_svc.utc(away[allocation.member_id].returns_at).isoformat() if allocation.member_id in away else None,
                "pass_id": away[allocation.member_id].id if allocation.member_id in away else None,
                "status": entry.status if entry else None,
                "remarks": entry.remarks if entry else "",
                "auto": bool(entry.auto) if entry else False,
            }
        )
    counts = {}
    for row in rows:
        counts[row["status"] or "unmarked"] = counts.get(row["status"] or "unmarked", 0) + 1
    return {
        "id": call.id,
        "block_id": call.block_id,
        "block_name": block.name,
        "call_date": call.call_date.isoformat(),
        "session_type": call.session_type,
        "locked": call.locked_at is not None,
        "locked_by": call.locked_by,
        "locked_at": institution_svc.utc(call.locked_at).isoformat() if call.locked_at else None,
        "entries": rows,
        "counts": counts,
        "unmarked": counts.get("unmarked", 0),
    }


def open_session(db, institution_id, user, data):
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    block = _block(db, institution, data.block_id)
    _require_block(actor, block)
    day = data.call_date or _today(institution)
    if day > _today(institution):
        raise HTTPException(422, "Roll call cannot be taken for a future date.")
    call = db.query(CampusHostelRollCall).filter_by(block_id=block.id, call_date=day, session_type=data.session_type).first()
    if call is None:
        call = CampusHostelRollCall(institution_id=institution.id, block_id=block.id, call_date=day, session_type=data.session_type, created_by=user.id)
        db.add(call)
        db.flush()
    out = _detail(db, institution, call)
    institution_svc.save(db)
    return out


def get_session(db, institution_id, user, call_id):
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS)
    call = db.query(CampusHostelRollCall).filter_by(id=call_id, institution_id=institution.id).first()
    if not call:
        raise HTTPException(404, "Roll call not found.")
    _require_block(actor, db.get(CampusHostelBlock, call.block_id))
    out = _detail(db, institution, call)
    db.commit()  # the on-leave sync may have written entries
    return out


def _counts(entries):
    out = {}
    for entry in entries.values():
        out[entry.status] = out.get(entry.status, 0) + 1
    return out


def list_sessions(db, institution_id, user, block_id=None, day=None, date_from=None, date_to=None):
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS)
    query = db.query(CampusHostelRollCall).filter_by(institution_id=institution.id)
    if block_id:
        query = query.filter_by(block_id=block_id)
    if day:
        query = query.filter_by(call_date=day)
    if date_from:
        query = query.filter(CampusHostelRollCall.call_date >= date_from)
    if date_to:
        query = query.filter(CampusHostelRollCall.call_date <= date_to)
    out = []
    for call in query.order_by(CampusHostelRollCall.call_date.desc(), CampusHostelRollCall.id.desc()).limit(300).all():
        block = db.get(CampusHostelBlock, call.block_id)
        if actor.role == "warden" and block.warden_member_id not in (None, actor.id):
            continue
        entries = _entries(db, call.id)
        out.append(
            {
                "id": call.id,
                "block_id": call.block_id,
                "block_name": block.name,
                "call_date": call.call_date.isoformat(),
                "session_type": call.session_type,
                "locked": call.locked_at is not None,
                "marked": len(entries),
                "residents": len(residents(db, call.block_id)),
                "counts": _counts(entries),
            }
        )
    return out


def absences(db, institution_id, user, member_id=None, date_from=None, date_to=None):
    """Absent and late marks in locked or open sessions, newest first, for the history tab."""
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS)
    query = (
        db.query(CampusHostelRollCallEntry, CampusHostelRollCall)
        .join(CampusHostelRollCall, CampusHostelRollCall.id == CampusHostelRollCallEntry.roll_call_id)
        .filter(CampusHostelRollCall.institution_id == institution.id, CampusHostelRollCallEntry.status.in_(("absent", "late")))
    )
    if member_id:
        query = query.filter(CampusHostelRollCallEntry.member_id == member_id)
    if date_from:
        query = query.filter(CampusHostelRollCall.call_date >= date_from)
    if date_to:
        query = query.filter(CampusHostelRollCall.call_date <= date_to)
    blocks, out = {}, []
    for entry, call in query.order_by(CampusHostelRollCall.call_date.desc(), CampusHostelRollCall.id.desc()).limit(500).all():
        block = blocks.get(call.block_id) or blocks.setdefault(call.block_id, db.get(CampusHostelBlock, call.block_id))
        if actor.role == "warden" and block.warden_member_id not in (None, actor.id):
            continue
        out.append(
            {
                "call_id": call.id,
                "call_date": call.call_date.isoformat(),
                "session_type": call.session_type,
                "block_name": block.name,
                "locked": call.locked_at is not None,
                "member_id": entry.member_id,
                "student_name": _member_name(db, entry.member_id),
                "status": entry.status,
                "remarks": entry.remarks,
            }
        )
    return out


def my_attendance(db, institution_id, user, date_from=None, date_to=None):
    """The resident's own roll-call history (Excel hostel matrix: View Own
    Attendance). Any active member may read their own entries; wardens keep
    the full session views under /roll-calls."""
    institution, member = institution_svc.scope(db, institution_id, user)
    if member is None or member.id is None:
        raise HTTPException(403, "No hostel membership on this campus.")
    query = (
        db.query(CampusHostelRollCallEntry, CampusHostelRollCall)
        .join(CampusHostelRollCall, CampusHostelRollCall.id == CampusHostelRollCallEntry.roll_call_id)
        .filter(
            CampusHostelRollCall.institution_id == institution.id,
            CampusHostelRollCallEntry.member_id == member.id,
        )
    )
    if date_from:
        query = query.filter(CampusHostelRollCall.call_date >= date_from)
    if date_to:
        query = query.filter(CampusHostelRollCall.call_date <= date_to)
    blocks, out = {}, []
    for entry, call in query.order_by(CampusHostelRollCall.call_date.desc(), CampusHostelRollCall.id.desc()).limit(120).all():
        block = blocks.get(call.block_id) or blocks.setdefault(call.block_id, db.get(CampusHostelBlock, call.block_id))
        out.append(
            {
                "call_id": call.id,
                "call_date": call.call_date.isoformat(),
                "session_type": call.session_type,
                "block_name": block.name if block else "",
                "status": entry.status,
                "remarks": entry.remarks or "",
            }
        )
    counts = {"present": 0, "absent": 0, "late": 0, "sick": 0, "total": len(out)}
    for row in out:
        key = row["status"] if row["status"] in counts else "other"
        counts[key] = counts.get(key, 0) + 1
    return {"entries": out, "summary": counts}


def entries_csv(db, institution_id, user, call_id):
    """One roll-call session as CSV (Excel: Mark, Lock & Export)."""
    from app.services import campus_csv

    detail = get_session(db, institution_id, user, call_id)
    call = db.get(CampusHostelRollCall, call_id)
    header = ["Student", "Room", "Status", "Remarks"]
    out = [
        [campus_csv.cell(r["student_name"]), campus_csv.cell(r.get("room_number", "")), campus_csv.cell(r["status"]), campus_csv.cell(r.get("remarks") or "")]
        for r in detail["entries"]
    ]
    return campus_csv.build(header, out)


def unexcused_absences(db, institution, actor, day):
    """Residents marked absent (no leave) in sessions that were locked on `day`. Feeds the Hostel Dashboard alert."""
    query = (
        db.query(CampusHostelRollCallEntry.member_id, CampusHostelRollCall.block_id)
        .join(CampusHostelRollCall, CampusHostelRollCall.id == CampusHostelRollCallEntry.roll_call_id)
        .filter(
            CampusHostelRollCall.institution_id == institution.id,
            CampusHostelRollCall.call_date == day,
            CampusHostelRollCall.locked_at.isnot(None),
            CampusHostelRollCallEntry.status == "absent",
        )
    )
    members, blocks = set(), {}
    for member_id, block_id in query.all():
        block = blocks.get(block_id) or blocks.setdefault(block_id, db.get(CampusHostelBlock, block_id))
        if actor.role == "warden" and block.warden_member_id not in (None, actor.id):
            continue
        members.add(member_id)
    return len(members)


def put_entries(db, institution_id, user, call_id, data):
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    call = db.query(CampusHostelRollCall).filter_by(id=call_id, institution_id=institution.id).with_for_update().first()
    if not call:
        raise HTTPException(404, "Roll call not found.")
    _require_block(actor, db.get(CampusHostelBlock, call.block_id))
    if call.locked_at is not None:
        raise HTTPException(409, "This roll call is locked.")
    block_residents = residents(db, call.block_id)
    live = {a.member_id for a, _ in block_residents}
    out_ids = hostel.out_member_ids(db, institution.id, live) if call.call_date == _today(institution) else set()
    existing = _entries(db, call.id)
    for item in data.entries:
        if item.member_id not in live:
            raise HTTPException(422, "That student is not a resident of this block.")
        if item.member_id in out_ids and item.status != "on_leave":
            raise HTTPException(409, f"{_member_name(db, item.member_id)} is out on a gate pass: check them in before marking them present.")
        entry = existing.get(item.member_id)
        if entry is None:
            entry = CampusHostelRollCallEntry(roll_call_id=call.id, member_id=item.member_id, status=item.status)
            db.add(entry)
        entry.status = item.status
        entry.remarks = item.remarks.strip()
        entry.auto = False
    db.flush()
    out = _detail(db, institution, call)
    institution_svc.save(db)
    return out


def lock_session(db, institution_id, user, call_id):
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    call = db.query(CampusHostelRollCall).filter_by(id=call_id, institution_id=institution.id).with_for_update().first()
    if not call:
        raise HTTPException(404, "Roll call not found.")
    _require_block(actor, db.get(CampusHostelBlock, call.block_id))
    if call.locked_at is not None:
        raise HTTPException(409, "This roll call is already locked.")
    detail = _detail(db, institution, call)
    if detail["unmarked"]:
        raise HTTPException(409, f"{detail['unmarked']} resident(s) are not marked yet.")
    call.locked_by = user.id
    call.locked_at = hostel._now()
    institution_svc.audit(db, institution.id, user, "hostel.roll_call_locked", f"{detail['block_name']} {detail['call_date']} {call.session_type}")
    institution_svc.save(db)
    return _detail(db, institution, call)
