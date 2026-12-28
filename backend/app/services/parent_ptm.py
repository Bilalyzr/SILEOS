"""Parent teacher meeting slots, the parent's side."""
from fastapi import HTTPException
from sqlalchemy import or_

from app.models.campus_parent import PtmSlot
from app.models.institution import Institution
from app.services import institution_service as institution_svc, parent_circle
from app.services.parent_academics import local_now
from app.services.parent_guard import linked_children


def slot_dict(row, mine=False):
    """The meeting link and agenda are only for whoever booked the slot."""
    out = {"id": row.id, "teacher_id": row.teacher_user_id, "teacher_name": row.teacher_name, "course_or_role": row.course_or_role,
           "date": row.day.isoformat(), "start_time": row.start_time, "end_time": row.end_time, "mode": row.mode, "status": row.status}
    if mine:
        out.update(room_or_link=row.room_or_link, student_id=row.student_user_id, agenda=row.agenda, summary_notes=row.summary_notes)
    return out


def _future(child, row):
    now = local_now(child)
    return (row.day, row.start_time) > (now.date(), now.strftime("%H:%M"))


def available(db, child):
    who = {p["user_id"]: p["title"] for p in parent_circle.teachers(db, child)}
    rows = (db.query(PtmSlot).filter(PtmSlot.institution_id == child.institution.id, PtmSlot.status == "AVAILABLE",
                                     PtmSlot.teacher_user_id.in_(list(who)), PtmSlot.day >= local_now(child).date())
            .order_by(PtmSlot.day, PtmSlot.start_time).limit(200))
    # A room is shown while choosing; a meeting link only to whoever books.
    return [{**slot_dict(r), "title": who[r.teacher_user_id], **({"room_or_link": r.room_or_link} if r.mode == "IN_PERSON" else {})}
            for r in rows if _future(child, r)]


def mine(db, parent):
    linked = {(c.institution.id, c.student.id) for c in linked_children(db, parent) if not c.suspended}
    rows = db.query(PtmSlot).filter_by(booked_by_parent_id=parent.id).order_by(PtmSlot.day.desc(), PtmSlot.start_time).limit(100)
    return [slot_dict(r, mine=True) for r in rows if (r.institution_id, r.student_user_id) in linked]


def book(db, child, slot_id, agenda):
    db.query(Institution).filter_by(id=child.institution.id).with_for_update().one()  # one booking at a time per campus
    row = db.query(PtmSlot).populate_existing().filter_by(id=slot_id, institution_id=child.institution.id).first()
    if not row:
        raise HTTPException(404, "Meeting slot not found.")
    if row.teacher_user_id not in {p["user_id"] for p in parent_circle.teachers(db, child)}:
        raise HTTPException(403, "You can book only your child's class mentor and subject teachers.")
    if row.status != "AVAILABLE" or not _future(child, row):
        raise HTTPException(409, "That slot is no longer available.")
    clash = (db.query(PtmSlot.id).filter(PtmSlot.status == "BOOKED", PtmSlot.day == row.day, PtmSlot.start_time < row.end_time,
                                         PtmSlot.end_time > row.start_time,
                                         or_(PtmSlot.booked_by_parent_id == child.parent.id, PtmSlot.student_user_id == child.student.id)).first())
    if clash:
        raise HTTPException(409, "You already have a meeting at that time.")
    taken = (db.query(PtmSlot).filter(PtmSlot.id == row.id, PtmSlot.status == "AVAILABLE")
             .update({"status": "BOOKED", "booked_by_parent_id": child.parent.id, "student_user_id": child.student.id, "agenda": agenda},
                     synchronize_session=False))
    if taken != 1:
        db.rollback()
        raise HTTPException(409, "That slot has just been taken.")
    institution_svc.audit(db, child.institution.id, child.parent, "parent.ptm_booked", f"slot #{row.id}")
    institution_svc.save(db)
    db.refresh(row)
    return slot_dict(row, mine=True)


def cancel(db, parent, slot_id):
    row = db.query(PtmSlot).filter_by(id=slot_id, booked_by_parent_id=parent.id, status="BOOKED").first()
    children = linked_children(db, parent, row.student_user_id) if row else []
    child = next((c for c in children if c.institution.id == row.institution_id), None)
    if not child:
        raise HTTPException(404, "Booking not found.")
    if not _future(child, row):
        raise HTTPException(409, "A meeting that has started can no longer be cancelled.")
    row.status, row.booked_by_parent_id, row.student_user_id, row.agenda = "AVAILABLE", None, None, ""
    institution_svc.audit(db, row.institution_id, parent, "parent.ptm_cancelled", f"slot #{row.id}")
    institution_svc.save(db)
    return slot_dict(row)
