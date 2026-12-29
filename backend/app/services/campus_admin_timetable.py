"""Master timetable with a clash detector, leave-to-timetable sync and attendance condonation (Phase A1)."""
from datetime import date, datetime, time, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import func, and_, or_

from app.models.campus_admin import CampusCondonation, CampusMasterSlot
from app.models.campus_student import ExamCycle
from app.models.institution import InstitutionBatch, InstitutionMember
from app.models.user import User
from app.services import institution_service as institution_svc
from app.services.campus_admin_common import admin_scope, money


def slot_dict(s):
    return {
        "id": s.id, "academic_year_id": s.academic_year_id, "batch_id": s.batch_id, "course_id": s.course_id,
        "teacher_member_id": s.teacher_member_id, "room_no": s.room_no, "day_of_week": s.day_of_week,
        "period_no": s.period_no, "start_time": s.start_time.strftime("%H:%M"), "end_time": s.end_time.strftime("%H:%M"),
        "status": s.status, "substitute_teacher_member_id": s.substitute_teacher_member_id,
        "substitute_from": s.substitute_from.isoformat() if s.substitute_from else None,
        "substitute_to": s.substitute_to.isoformat() if s.substitute_to else None, "leave_id": s.leave_id,
    }


def clashes(db, institution_id, data, exclude_id=None):
    """Every booking that already holds the same (day, period) or an overlapping time for this teacher, room or batch.

    A cancelled slot frees its teacher and room. A slot covered by a substitute is held by the substitute,
    not by the absent teacher.
    """
    query = db.query(CampusMasterSlot).filter(
        CampusMasterSlot.institution_id == institution_id,
        CampusMasterSlot.day_of_week == data.day_of_week,
        or_(CampusMasterSlot.period_no == data.period_no,
            and_(CampusMasterSlot.start_time < data.end_time, CampusMasterSlot.end_time > data.start_time)),
        CampusMasterSlot.status != "CANCELLED",
    )
    if exclude_id:
        query = query.filter(CampusMasterSlot.id != exclude_id)
    found = []
    for other in query:
        holder = other.substitute_teacher_member_id if other.status == "SUBSTITUTE" and other.substitute_teacher_member_id else other.teacher_member_id
        if holder == data.teacher_member_id:
            found.append(("teacher", other))
        if data.room_no and other.room_no and other.room_no.strip().lower() == data.room_no.strip().lower():
            found.append(("room", other))
        if other.batch_id == data.batch_id:
            found.append(("batch", other))
    return found


def _validate(db, inst, data):
    if data.end_time <= data.start_time:
        raise HTTPException(422, "A period must end after it starts.")
    teacher = db.query(InstitutionMember).filter_by(id=data.teacher_member_id, institution_id=inst.id, role="teacher", status="active").first()
    if not teacher:
        raise HTTPException(422, "The teacher must be an active teacher of this campus.")
    if not db.query(InstitutionBatch).filter_by(id=data.batch_id, institution_id=inst.id).first():
        raise HTTPException(422, "The batch does not belong to this campus.")


def save_slot(db, institution_id, user, data, slot_id=None):
    inst, _ = admin_scope(db, institution_id, user, lock=True)  # the institution lock serialises writers, so two clashing requests cannot both pass
    _validate(db, inst, data)
    row = db.query(CampusMasterSlot).filter_by(id=slot_id, institution_id=inst.id).first() if slot_id else None
    if slot_id and not row:
        raise HTTPException(404, "Slot not found.")
    if data.status != "CANCELLED":
        found = clashes(db, inst.id, data, exclude_id=row.id if row else None)
        if found:
            kind, other = found[0]
            what = {"teacher": "The teacher is already teaching", "room": f"Room {data.room_no} is already booked", "batch": "This batch already has a class"}[kind]
            raise HTTPException(409, f"{what} on day {data.day_of_week}, period {data.period_no} (slot #{other.id}).")
    if row is None:
        row = CampusMasterSlot(institution_id=inst.id)
        db.add(row)
    for key in ("academic_year_id", "batch_id", "course_id", "teacher_member_id", "room_no", "day_of_week", "period_no", "start_time", "end_time"):
        setattr(row, key, getattr(data, key))
    row.status = data.status
    if data.status == "CANCELLED":
        row.substitute_teacher_member_id = row.substitute_from = row.substitute_to = row.leave_id = None
    db.flush()
    institution_svc.audit(db, inst.id, user, "admin.timetable_slot_saved", f"#{row.id} d{row.day_of_week} p{row.period_no}")
    institution_svc.save(db)
    return slot_dict(row)


def delete_slot(db, institution_id, user, slot_id):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = db.query(CampusMasterSlot).filter_by(id=slot_id, institution_id=inst.id).first()
    if not row:
        raise HTTPException(404, "Slot not found.")
    db.delete(row)
    institution_svc.audit(db, inst.id, user, "admin.timetable_slot_deleted", f"#{slot_id}")
    institution_svc.save(db)
    return {"deleted": slot_id}


def list_slots(db, institution_id, user, batch_id=None, teacher_member_id=None, room_no=None):
    inst, _ = admin_scope(db, institution_id, user)
    query = db.query(CampusMasterSlot).filter_by(institution_id=inst.id)
    if room_no:
        query = query.filter(func.lower(CampusMasterSlot.room_no) == room_no.strip().lower())
    if batch_id:
        query = query.filter_by(batch_id=batch_id)
    if teacher_member_id:
        query = query.filter_by(teacher_member_id=teacher_member_id)
    return [slot_dict(s) for s in query.order_by(CampusMasterSlot.day_of_week, CampusMasterSlot.period_no)]


# ------------------------------------------------------ leave → timetable sync
def _dates(start: date, end: date):
    day = start
    while day <= end:
        yield day
        day += timedelta(days=1)


def sync_leave(db, institution, leave) -> int:
    """Called when a faculty leave is approved: slots the teacher holds during the leave take the nominated
    substitute (or stay uncovered). Returns how many slots changed. Runs inside the caller's transaction."""
    from app.models.campus_teacher_ops import CampusLeaveHandover
    from app.models.campus_pilot import CampusEvent  # the calendar events the teacher nominated cover for
    from app.services import tuition_service

    weekdays = {d.isoweekday() for d in _dates(leave.starts_on, leave.ends_on)}
    slots = db.query(CampusMasterSlot).filter(
        CampusMasterSlot.institution_id == institution.id, CampusMasterSlot.teacher_member_id == leave.member_id,
        CampusMasterSlot.status == "REGULAR", CampusMasterSlot.day_of_week.in_(weekdays),
    ).all()
    handovers = db.query(CampusLeaveHandover).filter_by(leave_id=leave.id).all()
    picks = {}
    for h in handovers:
        event = db.get(CampusEvent, h.event_id)
        if event is not None and getattr(event, "starts_at", None) is not None:
            local = event.starts_at.astimezone(tuition_service._zone(institution))
            picks[(local.isoweekday(), local.strftime("%H:%M"))] = h.proposed_member_id
    distinct = {h.proposed_member_id for h in handovers}
    changed = 0
    for slot in slots:
        nominee = picks.get((slot.day_of_week, slot.start_time.strftime("%H:%M")))
        if nominee is None and len(distinct) == 1:
            nominee = next(iter(distinct))
        slot.status, slot.leave_id = "SUBSTITUTE", leave.id
        slot.substitute_from, slot.substitute_to = leave.starts_on, leave.ends_on
        slot.substitute_teacher_member_id = nominee
        changed += 1
    return changed


def release_leave(db, institution_id, leave_id) -> int:
    """A leave was cancelled: its slots go back to the regular teacher."""
    rows = db.query(CampusMasterSlot).filter_by(institution_id=institution_id, leave_id=leave_id).all()
    for slot in rows:
        slot.status, slot.leave_id = "REGULAR", None
        slot.substitute_teacher_member_id = slot.substitute_from = slot.substitute_to = None
    return len(rows)


# ---------------------------------------------------------------- condonation
def condonation_dict(c):
    return {
        "id": c.id, "student_member_id": c.student_member_id, "exam_cycle_id": c.exam_cycle_id,
        "current_attendance_pct": money(c.current_attendance_pct), "reason": c.reason, "approved_by": c.approved_by,
        "approved_at": institution_svc.utc(c.approved_at).isoformat() if c.approved_at else None, "status": c.status,
    }


def list_condonations(db, institution_id, user, exam_cycle_id=None):
    inst, _ = admin_scope(db, institution_id, user)
    query = db.query(CampusCondonation).filter_by(institution_id=inst.id)
    if exam_cycle_id:
        query = query.filter_by(exam_cycle_id=exam_cycle_id)
    return [condonation_dict(c) for c in query.order_by(CampusCondonation.id.desc())]


def grant_condonation(db, institution_id, user, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    if not db.query(InstitutionMember).filter_by(id=data.student_member_id, institution_id=inst.id, role="student").first():
        raise HTTPException(404, "Student not found.")
    if not db.query(ExamCycle).filter_by(id=data.exam_cycle_id, institution_id=inst.id).first():
        raise HTTPException(404, "Exam cycle not found.")
    if db.query(CampusCondonation).filter_by(
        institution_id=inst.id, student_member_id=data.student_member_id, exam_cycle_id=data.exam_cycle_id, status="ACTIVE"
    ).first():
        raise HTTPException(409, "This student already has an active condonation for the cycle.")
    from app.services.campus_admin_academics import current_pct

    kind = getattr(data, "reason_type", "") or ""
    row = CampusCondonation(
        institution_id=inst.id, student_member_id=data.student_member_id, exam_cycle_id=data.exam_cycle_id,
        current_attendance_pct=current_pct(db, inst, data.student_member_id),  # the record, not what the form said
        reason=f"{kind}: {data.reason}" if kind else data.reason, approved_by=user.id,
        approved_at=datetime.now(timezone.utc), status="ACTIVE",
    )
    db.add(row)
    db.flush()
    institution_svc.audit(db, inst.id, user, "admin.condonation_granted", f"student #{data.student_member_id} cycle #{data.exam_cycle_id}")
    institution_svc.save(db)
    return condonation_dict(row)


def revoke_condonation(db, institution_id, user, condonation_id):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = db.query(CampusCondonation).filter_by(id=condonation_id, institution_id=inst.id).first()
    if not row:
        raise HTTPException(404, "Condonation not found.")
    if row.status == "REVOKED":
        raise HTTPException(409, "Already revoked.")
    row.status = "REVOKED"
    institution_svc.audit(db, inst.id, user, "admin.condonation_revoked", f"#{row.id}")
    institution_svc.save(db)
    return condonation_dict(row)


# ------------------------------------------------------------ live clash check
def check_slot(db, institution_id, user, data, exclude_id=None):
    """Dry run of save_slot's rules, for the modal: every booking that would clash, named. Writes nothing."""
    inst, _ = admin_scope(db, institution_id, user)
    problems = []
    if data.end_time <= data.start_time:
        problems.append({"kind": "time", "message": "A period must end after it starts."})
    if data.status == "CANCELLED":
        return {"ok": not problems, "clashes": problems}
    names = {}

    def teacher_name(mid):
        if mid not in names:
            m = db.get(InstitutionMember, mid)
            u = db.get(User, m.user_id) if m else None
            names[mid] = u.display_name if u else "Another teacher"
        return names[mid]

    batches = dict(db.query(InstitutionBatch.id, InstitutionBatch.name).filter_by(institution_id=inst.id))
    seen = set()
    for kind, other in clashes(db, inst.id, data, exclude_id=exclude_id):
        if (kind, other.id) in seen:
            continue
        seen.add((kind, other.id))
        where = f"{batches.get(other.batch_id, 'another batch')}, day {other.day_of_week}, period {other.period_no}"
        message = {"teacher": f"{teacher_name(other.teacher_member_id)} is already teaching {where}",
                   "room": f"Room {other.room_no} is already booked for {where}", "batch": f"This batch already has a class ({where})"}[kind]
        problems.append({"kind": kind, "slot_id": other.id, "message": message})
    return {"ok": not problems, "clashes": problems}


def rooms(db, institution_id, user):
    from app.models.campus_teacher_ops import CampusRoom

    inst, _ = admin_scope(db, institution_id, user)
    used = {r for (r,) in db.query(CampusMasterSlot.room_no).filter_by(institution_id=inst.id) if r}
    listed = {r.name for r in db.query(CampusRoom).filter_by(institution_id=inst.id, active=True)}  # the rooms managed on the Resources desk
    return sorted(used | listed)


def publish(db, institution_id, user, starts_on, ends_on):
    """Turn the master timetable into the weekly class events teachers and students see (their calendars read events).
    Re-publishing replaces what a previous publish made, so nothing doubles."""
    from app.models.campus_operations import CampusLearningCourse
    from app.models.campus_pilot import CampusEvent
    from app.services import tuition_service

    inst, _ = admin_scope(db, institution_id, user, lock=True)
    if ends_on < starts_on or (ends_on - starts_on).days > 190:
        raise HTTPException(422, "Choose a window of at most about six months.")
    zone = tuition_service._zone(inst)
    slots = db.query(CampusMasterSlot).filter(CampusMasterSlot.institution_id == inst.id, CampusMasterSlot.status != "CANCELLED").all()
    removed = db.query(CampusEvent).filter(CampusEvent.institution_id == inst.id, CampusEvent.series.like("mt-%"), CampusEvent.starts_at >= datetime.combine(starts_on, time(0, 0), tzinfo=zone).astimezone(timezone.utc)).delete(synchronize_session=False)
    titles = {c.id: c.title for c in db.query(CampusLearningCourse).filter_by(institution_id=inst.id)}
    holidays = set()
    for e in db.query(CampusEvent).filter_by(institution_id=inst.id, kind="holiday"):
        first, last = institution_svc.utc(e.starts_at).astimezone(zone).date(), institution_svc.utc(e.ends_at).astimezone(zone).date()
        holidays |= {first + timedelta(days=i) for i in range((last - first).days + 1)}
    created = 0
    day = starts_on
    while day <= ends_on:
        if day not in holidays:
            for s in slots:
                if s.day_of_week != day.isoweekday():
                    continue
                teacher = s.substitute_teacher_member_id if s.status == "SUBSTITUTE" and s.substitute_teacher_member_id and s.substitute_from and s.substitute_from <= day <= (s.substitute_to or day) else s.teacher_member_id
                db.add(CampusEvent(
                    institution_id=inst.id, batch_id=s.batch_id, teacher_id=teacher, title=titles.get(s.course_id) or "Class", kind="class", room=s.room_no or "", description="",
                    starts_at=datetime.combine(day, s.start_time, tzinfo=zone).astimezone(timezone.utc), ends_at=datetime.combine(day, s.end_time, tzinfo=zone).astimezone(timezone.utc), series=f"mt-{s.id}", created_by=user.id,
                ))
                created += 1
        day += timedelta(days=1)
    institution_svc.audit(db, inst.id, user, "admin.timetable_published", f"{created} class(es), {starts_on} to {ends_on}")
    institution_svc.save(db)
    return {"created": created, "replaced": removed, "slots": len(slots), "skipped_holidays": len(holidays & {starts_on + timedelta(days=i) for i in range((ends_on - starts_on).days + 1)})}
