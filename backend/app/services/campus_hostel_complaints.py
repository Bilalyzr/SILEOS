"""Hostel complaints: categories, priority, SLA, assignment and bed-blocking maintenance tickets."""

from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app.models.campus_hostel import (
    CampusHostelAllocation,
    CampusHostelBed,
    CampusHostelBlock,
    CampusHostelComplaint,
    CampusHostelRoom,
    SLA_HOURS,
)
from app.models.institution import InstitutionMember
from app.services import campus_hostel as hostel
from app.services import institution_service as institution_svc
from app.services.campus_transport import _member_name

OPEN_STATES = ("open", "assigned", "in_progress")
TRANSITIONS = {
    "open": {"closed"},
    "assigned": {"in_progress", "closed"},
    "in_progress": {"resolved"},
    "resolved": {"closed", "in_progress"},
    "closed": set(),
}
ASSIGNEE_ROLES = ("warden", "admin", "owner", "teacher")


def _now():
    return datetime.now(timezone.utc)


def complaint_dict(db, row):
    now = _now()
    due = institution_svc.utc(row.sla_due_at)
    breached = row.status in OPEN_STATES and now > due
    room = db.get(CampusHostelRoom, row.room_id) if row.room_id else None
    block = db.get(CampusHostelBlock, room.block_id) if room else None
    return {
        "id": row.id,
        "block_id": block.id if block else None,
        "block_name": block.name if block else None,
        "category": row.category,
        "title": row.title,
        "description": row.description,
        "priority": row.priority,
        "room_id": row.room_id,
        "room_number": room.number if room else None,
        "bed_id": row.bed_id,
        "blocks_bed": bool(row.blocks_bed),
        "raised_by": row.raised_by_member_id,
        "raised_by_name": _member_name(db, row.raised_by_member_id) if row.raised_by_member_id else "Superadmin",
        "assigned_to": row.assigned_to_member_id,
        "assigned_to_name": _member_name(db, row.assigned_to_member_id) if row.assigned_to_member_id else None,
        "status": row.status,
        "sla_due_at": due.isoformat(),
        "sla_breached": breached,
        "resolved_at": institution_svc.utc(row.resolved_at).isoformat() if row.resolved_at else None,
        "resolution_note": row.resolution_note,
        "created_at": institution_svc.utc(row.created_at).isoformat() if row.created_at else None,
    }


def _resident_room(db, member):
    allocation = db.query(CampusHostelAllocation).filter_by(member_id=member.id, status="active").first()
    return (db.get(CampusHostelRoom, allocation.room_id), allocation) if allocation else (None, None)


def create_complaint(db, institution_id, user, data):
    institution, actor = institution_svc.scope(db, institution_id, user, lock=True)
    staff = actor.role in institution_svc.HOSTEL_STAFF
    if actor.role == "student":
        room, allocation = _resident_room(db, actor)
        if room is None:
            raise HTTPException(409, "You are not allocated to a hostel room.")
        if data.blocks_bed or data.bed_id:
            raise HTTPException(403, "Only hostel staff can take a bed out of service.")
        bed_id = None
        blocks_bed = False
    elif staff:
        room = db.query(CampusHostelRoom).join(CampusHostelBlock, CampusHostelBlock.id == CampusHostelRoom.block_id).filter(CampusHostelRoom.id == data.room_id, CampusHostelBlock.institution_id == institution.id).first() if data.room_id else None
        if data.room_id and not room:
            raise HTTPException(404, "Room not found.")
        bed_id, blocks_bed = data.bed_id, data.blocks_bed
    else:
        raise HTTPException(403, "Your institution role cannot raise hostel complaints.")
    bed = None
    if bed_id:
        bed = db.query(CampusHostelBed).filter_by(id=bed_id).with_for_update().first()
        if not bed or not room or bed.room_id != room.id:
            raise HTTPException(404, "That bed is not in this room.")
    if blocks_bed:
        if bed is None:
            raise HTTPException(422, "Choose the bed to take out of service.")
        if bed.status == "occupied":
            raise HTTPException(409, "That bed is occupied. Transfer the resident first.")
        if bed.status == "maintenance":
            raise HTTPException(409, "That bed is already out of service.")
    row = CampusHostelComplaint(
        institution_id=institution.id,
        category=data.category,
        title=data.title.strip(),
        description=data.description.strip(),
        priority=data.priority,
        room_id=room.id if room else None,
        bed_id=bed.id if bed else None,
        raised_by_member_id=actor.id,
        status="open",
        sla_due_at=_now() + timedelta(hours=SLA_HOURS[data.priority]),
        blocks_bed=bool(blocks_bed),
    )
    db.add(row)
    db.flush()
    if blocks_bed:
        bed.status = "maintenance"
        bed.maintenance_complaint_id = row.id
    institution_svc.audit(db, institution.id, user, "hostel.complaint_raised", f"#{row.id} {row.category} {row.priority}")
    institution_svc.save(db)
    return complaint_dict(db, row)


def list_complaints(db, institution_id, user, status=None):
    institution, actor = hostel._reader(db, institution_id, user)
    query = db.query(CampusHostelComplaint).filter_by(institution_id=institution.id)
    if actor is None or actor.role not in institution_svc.HOSTEL_STAFF:
        if actor is None or actor.role != "student":
            raise HTTPException(404, "Active student account not found in this institution.")
        query = query.filter(CampusHostelComplaint.raised_by_member_id == actor.id)  # a resident sees only their own
    elif actor.role == "warden":
        covered = [r[0] for r in db.query(CampusHostelRoom.id).join(CampusHostelBlock, CampusHostelBlock.id == CampusHostelRoom.block_id).filter(CampusHostelBlock.institution_id == institution.id, CampusHostelBlock.warden_member_id == actor.id)]
        query = query.filter((CampusHostelComplaint.room_id.in_(covered or [0])) | (CampusHostelComplaint.room_id.is_(None)) | (CampusHostelComplaint.assigned_to_member_id == actor.id))
    if status == "overdue":
        query = query.filter(CampusHostelComplaint.status.in_(OPEN_STATES), CampusHostelComplaint.sla_due_at < _now())
    elif status:
        query = query.filter(CampusHostelComplaint.status == status)
    rows = query.order_by(CampusHostelComplaint.id.desc()).limit(300).all()
    return [complaint_dict(db, r) for r in rows]


def _get(db, institution, complaint_id):
    row = db.query(CampusHostelComplaint).filter_by(id=complaint_id, institution_id=institution.id).with_for_update().first()
    if not row:
        raise HTTPException(404, "Complaint not found.")
    return row


def assign(db, institution_id, user, complaint_id, data):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    row = _get(db, institution, complaint_id)
    if row.status not in ("open", "assigned"):
        raise HTTPException(409, "Only an open or assigned complaint can be (re)assigned.")
    assignee = db.query(InstitutionMember).filter_by(id=data.member_id, institution_id=institution.id, status="active").first()
    if not assignee or assignee.role not in ASSIGNEE_ROLES:
        raise HTTPException(422, "Assign a warden, teacher, admin or owner of this campus.")
    row.assigned_to_member_id = assignee.id
    row.status = "assigned"
    institution_svc.audit(db, institution.id, user, "hostel.complaint_assigned", f"#{row.id} → member {assignee.id}")
    institution_svc.save(db)
    return complaint_dict(db, row)


def _release_bed(db, row):
    if not row.blocks_bed or not row.bed_id:
        return
    bed = db.query(CampusHostelBed).filter_by(id=row.bed_id).with_for_update().first()
    if bed is not None and bed.maintenance_complaint_id == row.id:
        bed.maintenance_complaint_id = None
        bed.status = "occupied" if bed.current_member_id else "available"


def _manages(db, actor, row):
    """Owner and admin manage every complaint; a warden those of its own block (or unlocated ones)."""
    if actor.role in institution_svc.MANAGERS:
        return True
    if actor.role != "warden":
        return False
    if row.room_id is None:
        return True
    room = db.get(CampusHostelRoom, row.room_id)
    block = db.get(CampusHostelBlock, room.block_id) if room else None
    return block is not None and block.warden_member_id in (None, actor.id)


def transition(db, institution_id, user, complaint_id, data):
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF, lock=True)
    row = _get(db, institution, complaint_id)
    if row.assigned_to_member_id != actor.id and not _manages(db, actor, row):
        raise HTTPException(403, "Only the assignee or the warden of this block can update this complaint.")
    if data.status not in TRANSITIONS[row.status]:
        raise HTTPException(409, f"A {row.status.replace('_', ' ')} complaint cannot move to {data.status.replace('_', ' ')}.")
    if data.status == "resolved" and not data.note.strip():
        raise HTTPException(422, "Describe how it was resolved.")
    row.status = data.status
    if data.note.strip():
        row.resolution_note = data.note.strip()
    if data.status == "resolved":
        row.resolved_at = _now()
        _release_bed(db, row)
    elif data.status == "closed":
        _release_bed(db, row)
    elif data.status == "in_progress":
        row.resolved_at = None
    institution_svc.audit(db, institution.id, user, f"hostel.complaint_{data.status}", f"#{row.id}")
    institution_svc.save(db)
    return complaint_dict(db, row)


def set_bed_block(db, institution_id, user, complaint_id, data):
    """Block one bed of the ticket's room for this ticket, or release it. The ticket stays open either way."""
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF, lock=True)
    row = _get(db, institution, complaint_id)  # the complaint is locked first, then the bed (same order as transition)
    if row.assigned_to_member_id != actor.id and not _manages(db, actor, row):
        raise HTTPException(403, "Only the assignee or the warden of this block can change this complaint.")
    if row.status not in OPEN_STATES:
        raise HTTPException(409, "A resolved or closed complaint can no longer hold a bed.")
    if not data.blocks_bed:
        if not row.blocks_bed:
            raise HTTPException(409, "This complaint is not holding a bed.")
        _release_bed(db, row)
        row.blocks_bed = False
        institution_svc.audit(db, institution.id, user, "hostel.complaint_bed_released", f"#{row.id}")
        institution_svc.save(db)
        return complaint_dict(db, row)
    if data.bed_id is None:
        raise HTTPException(422, "Choose the bed to take out of service.")
    bed = db.query(CampusHostelBed).filter_by(id=data.bed_id).with_for_update().first()
    room = db.get(CampusHostelRoom, bed.room_id) if bed else None
    block = db.get(CampusHostelBlock, room.block_id) if room else None
    if not bed or block is None or block.institution_id != institution.id:
        raise HTTPException(404, "Bed not found.")
    if row.room_id is not None and bed.room_id != row.room_id:
        raise HTTPException(409, "That bed is not in this complaint's room.")
    if bed.status == "occupied":
        raise HTTPException(409, "That bed is occupied. Transfer the resident first.")
    if bed.status == "maintenance" and bed.maintenance_complaint_id != row.id:
        raise HTTPException(409, "That bed is already out of service for another ticket.")
    if row.blocks_bed and row.bed_id != bed.id:
        _release_bed(db, row)  # moving the block to a different bed frees the first one
    if row.room_id is None:
        row.room_id = bed.room_id
    row.bed_id, row.blocks_bed = bed.id, True
    bed.status, bed.maintenance_complaint_id = "maintenance", row.id
    institution_svc.audit(db, institution.id, user, "hostel.complaint_bed_blocked", f"#{row.id} bed {bed.id}")
    institution_svc.save(db)
    return complaint_dict(db, row)


def respond_to_resolution(db, institution_id, user, complaint_id, accept):
    """The resident who raised a resolved ticket confirms the fix (closes it) or says it is not fixed (reopens the work)."""
    institution, actor = institution_svc.scope(db, institution_id, user, lock=True)
    row = _get(db, institution, complaint_id)
    if actor.role != "student" or row.raised_by_member_id != actor.id:
        raise HTTPException(403, "Only the resident who raised this complaint can confirm it.")
    if row.status != "resolved":
        raise HTTPException(409, "Only a resolved complaint can be confirmed or reopened.")
    if accept:
        row.status = "closed"
        _release_bed(db, row)
    else:
        row.status, row.resolved_at = "in_progress", None
    institution_svc.audit(db, institution.id, user, "hostel.complaint_confirmed" if accept else "hostel.complaint_reopened", f"#{row.id}")
    institution_svc.save(db)
    return complaint_dict(db, row)
