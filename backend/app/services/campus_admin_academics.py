"""Course catalog, syllabus monitor, attendance monitor and academic calendar for the admin (Phase A3)."""
import secrets
from datetime import date, datetime, time, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import func

from app.models.campus_admin import CampusAcademicYear, CampusCondonation, CampusDepartment
from app.models.campus_operations import CampusAttendance, CampusLearningCourse, CampusTerm
from app.models.campus_pilot import CampusEvent
from app.models.campus_student import ExamCycle, CampusSyllabusUnit
from app.models.campus_teacher_ops import CampusStaffProfile
from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.user import User
from app.services import campus_metrics, institution_service as institution_svc, tuition_service
from app.services.campus_admin_common import admin_scope, money

DEFAULT_FLOOR = 75.0


# ------------------------------------------------------------------- catalog
def course_dict(c, units=0, done=0):
    return {"id": c.id, "code": c.code, "title": c.title, "credits": c.credits, "department_id": c.department_id, "total_units": c.total_units,
            "batch_id": c.batch_id, "published": bool(c.published), "units_defined": units, "units_completed": done}


def list_courses(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    counts = {}
    for course_id, completed in db.query(CampusSyllabusUnit.course_id, CampusSyllabusUnit.completed_at).filter_by(institution_id=inst.id):
        t = counts.setdefault(course_id, [0, 0])
        t[0] += 1
        t[1] += completed is not None
    return [course_dict(c, *counts.get(c.id, (0, 0))) for c in db.query(CampusLearningCourse).filter_by(institution_id=inst.id).order_by(CampusLearningCourse.title)]


def save_course(db, institution_id, user, data, course_id=None):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = db.query(CampusLearningCourse).filter_by(id=course_id, institution_id=inst.id).first() if course_id else None
    if course_id and not row:
        raise HTTPException(404, "Course not found.")
    if data.department_id and not db.query(CampusDepartment).filter_by(id=data.department_id, institution_id=inst.id).first():
        raise HTTPException(422, "The department does not belong to this campus.")
    if data.code:
        dup = db.query(CampusLearningCourse).filter(CampusLearningCourse.institution_id == inst.id, func.lower(CampusLearningCourse.code) == data.code.lower())
        if row:
            dup = dup.filter(CampusLearningCourse.id != row.id)
        if dup.first():
            raise HTTPException(409, "A course with this code already exists.")
    if row is None:
        institution_svc.capacity(db, inst, "courses")
        row = CampusLearningCourse(institution_id=inst.id, title=data.title, summary="", created_by=user.id)
        db.add(row)
    row.code, row.title, row.credits, row.department_id, row.total_units = data.code.strip().upper(), data.title.strip(), data.credits, data.department_id, data.total_units
    db.flush()
    institution_svc.audit(db, inst.id, user, "admin.course_saved", row.title[:80])
    institution_svc.save(db)
    return course_dict(row)


def syllabus_progress(db, institution_id, user):
    """Completion per course, with the faculty carrying it. A course counts against its planned units when set, else the units defined."""
    inst, _ = admin_scope(db, institution_id, user)
    courses = db.query(CampusLearningCourse).filter_by(institution_id=inst.id).order_by(CampusLearningCourse.title).all()
    units = {}
    for course_id, done in db.query(CampusSyllabusUnit.course_id, CampusSyllabusUnit.completed_at).filter_by(institution_id=inst.id):
        t = units.setdefault(course_id, [0, 0])
        t[0] += 1
        t[1] += done is not None
    faculty = {}
    for p in db.query(CampusStaffProfile).filter_by(institution_id=inst.id):
        for cid in p.assigned_course_ids or []:
            m = db.get(InstitutionMember, p.member_id)
            u = db.get(User, m.user_id) if m else None
            faculty.setdefault(cid, []).append(u.display_name if u else "")
    out = []
    for c in courses:
        defined, done = units.get(c.id, (0, 0))
        planned = max(c.total_units, defined)
        out.append({"course_id": c.id, "code": c.code, "title": c.title, "faculty": sorted(faculty.get(c.id, [])), "units_planned": planned, "units_defined": defined,
                    "units_completed": done, "completion_pct": round(done / planned * 100, 1) if planned else 0.0})
    return out


# ---------------------------------------------------------------- attendance
def _window(db, inst):
    year = db.query(CampusAcademicYear).filter_by(institution_id=inst.id, is_active=True).first()
    today = tuition_service.local_today(inst)
    return (money(year.min_attendance_pct) if year else DEFAULT_FLOOR), (year.start_date if year and year.start_date <= today else today - timedelta(days=90)), today


def student_attendance(db, inst, member_ids, since, today):
    rows = {}
    for member_id, status in db.query(CampusAttendance.member_id, CampusAttendance.status).filter(
        CampusAttendance.member_id.in_(member_ids or [0]), CampusAttendance.day >= since, CampusAttendance.day <= today,
    ):
        if status == "excused":
            continue
        t = rows.setdefault(member_id, [0, 0])
        t[1] += 1
        t[0] += status in campus_metrics.ATTENDED
    return rows


def attendance_monitor(db, institution_id, user, batch_id=None, department_id=None):
    inst, _ = admin_scope(db, institution_id, user)
    floor, since, today = _window(db, inst)
    batches = {b.id: b for b in db.query(InstitutionBatch).filter_by(institution_id=inst.id)}
    wanted = {i for i, b in batches.items() if (not batch_id or i == batch_id) and (not department_id or b.department_id == department_id)}
    seats = (
        db.query(InstitutionBatchMember).join(InstitutionMember, InstitutionMember.id == InstitutionBatchMember.member_id)
        .filter(InstitutionBatchMember.batch_id.in_(wanted or [0]), InstitutionMember.role == "student", InstitutionMember.status == "active").all()
    )
    att = student_attendance(db, inst, [s.member_id for s in seats], since, today)
    users = {m.id: u for m, u in db.query(InstitutionMember, User).join(User, User.id == InstitutionMember.user_id).filter(InstitutionMember.id.in_([s.member_id for s in seats] or [0]))}
    condoned = {c.student_member_id for c in db.query(CampusCondonation).filter_by(institution_id=inst.id, status="ACTIVE")}
    rows = []
    for s in seats:
        attended, marked = att.get(s.member_id, (0, 0))
        pct = round(attended / marked * 100, 1) if marked else 0.0
        rows.append({"member_id": s.member_id, "name": users[s.member_id].display_name if s.member_id in users else "", "roll_no": s.roll_no, "batch_id": s.batch_id,
                     "batch": batches[s.batch_id].name, "attended": attended, "marked": marked, "pct": pct, "below": bool(marked) and pct < floor, "condoned": s.member_id in condoned})
    rows.sort(key=lambda r: (not r["below"], r["pct"]))
    return {"threshold": floor, "since": since.isoformat(), "until": today.isoformat(), "students": len(rows), "below": sum(r["below"] for r in rows), "rows": rows}


def current_pct(db, inst, member_id) -> float:
    _, since, today = _window(db, inst)
    attended, marked = student_attendance(db, inst, [member_id], since, today).get(member_id, (0, 0))
    return round(attended / marked * 100, 1) if marked else 0.0


def condonation_history(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    out = []
    for c in db.query(CampusCondonation).filter_by(institution_id=inst.id).order_by(CampusCondonation.id.desc()).limit(300):
        m = db.get(InstitutionMember, c.student_member_id)
        u = db.get(User, m.user_id) if m else None
        cycle = db.get(ExamCycle, c.exam_cycle_id)
        by = db.get(User, c.approved_by) if c.approved_by else None
        out.append({"id": c.id, "student_member_id": c.student_member_id, "student": u.display_name if u else "", "exam_cycle_id": c.exam_cycle_id, "cycle": cycle.name if cycle else "",
                    "attendance_pct": money(c.current_attendance_pct), "reason": c.reason, "approved_by": by.display_name if by else "",
                    "approved_at": institution_svc.utc(c.approved_at).isoformat() if c.approved_at else None, "status": c.status})
    return out


# ------------------------------------------------------------ terms and calendar
CALENDAR_KINDS = ("holiday", "exam", "event")


def _zone(inst):
    return tuition_service._zone(inst)


def term_dict(t):
    return {"id": t.id, "name": t.name, "starts_on": t.starts_on.isoformat(), "ends_on": t.ends_on.isoformat()}


def save_term(db, institution_id, user, data, term_id=None):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    if data.ends_on < data.starts_on:
        raise HTTPException(422, "A term must end on or after its start.")
    row = db.query(CampusTerm).filter_by(id=term_id, institution_id=inst.id).first() if term_id else None
    if term_id and not row:
        raise HTTPException(404, "Term not found.")
    dup = db.query(CampusTerm).filter_by(institution_id=inst.id, name=data.name)
    if row:
        dup = dup.filter(CampusTerm.id != row.id)
    if dup.first():
        raise HTTPException(409, "A term with this name already exists.")
    for other in db.query(CampusTerm).filter_by(institution_id=inst.id):
        if (not row or other.id != row.id) and data.starts_on <= other.ends_on and other.starts_on <= data.ends_on:
            raise HTTPException(409, f"This term overlaps {other.name}.")
    if row is None:
        row = CampusTerm(institution_id=inst.id, name=data.name, starts_on=data.starts_on, ends_on=data.ends_on)
        db.add(row)
    row.name, row.starts_on, row.ends_on = data.name, data.starts_on, data.ends_on
    db.flush()
    institution_svc.audit(db, inst.id, user, "admin.term_saved", row.name)
    institution_svc.save(db)
    return term_dict(row)


def list_terms(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    return [term_dict(t) for t in db.query(CampusTerm).filter_by(institution_id=inst.id).order_by(CampusTerm.starts_on)]


def _entry(inst, e):
    z = _zone(inst)
    s, en = institution_svc.utc(e.starts_at).astimezone(z), institution_svc.utc(e.ends_at).astimezone(z)
    return {"id": e.id, "title": e.title, "kind": e.kind, "starts_on": s.date().isoformat(), "ends_on": en.date().isoformat(), "description": e.description}


def list_calendar(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    q = db.query(CampusEvent).filter(CampusEvent.institution_id == inst.id, CampusEvent.kind.in_(CALENDAR_KINDS), CampusEvent.batch_id.is_(None), CampusEvent.teacher_id.is_(None)).order_by(CampusEvent.starts_at)
    return {"entries": [_entry(inst, e) for e in q.limit(500)], "terms": list_terms(db, institution_id, user)}


def add_calendar_entry(db, institution_id, user, data):
    """An all-campus, all-day entry. Teachers and students read it from the shared calendar feed."""
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    if data.ends_on < data.starts_on:
        raise HTTPException(422, "The entry must end on or after its start.")
    if (data.ends_on - data.starts_on).days > 366:
        raise HTTPException(422, "An entry can span at most a year.")
    z = _zone(inst)
    row = CampusEvent(
        institution_id=inst.id, batch_id=None, teacher_id=None, title=data.title.strip(), kind=data.kind, room="", description=data.description.strip(),
        starts_at=datetime.combine(data.starts_on, time(0, 0), tzinfo=z).astimezone(timezone.utc), ends_at=datetime.combine(data.ends_on, time(23, 59), tzinfo=z).astimezone(timezone.utc),
        series=f"adm-{secrets.token_hex(8)}", created_by=user.id,
    )
    db.add(row)
    db.flush()
    institution_svc.audit(db, inst.id, user, "admin.calendar_entry_added", f"{data.kind}: {row.title[:80]}")
    institution_svc.save(db)
    return _entry(inst, row)


def delete_calendar_entry(db, institution_id, user, entry_id):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = db.query(CampusEvent).filter(CampusEvent.id == entry_id, CampusEvent.institution_id == inst.id, CampusEvent.kind.in_(CALENDAR_KINDS), CampusEvent.batch_id.is_(None)).first()
    if not row:
        raise HTTPException(404, "Calendar entry not found.")
    db.delete(row)
    institution_svc.audit(db, inst.id, user, "admin.calendar_entry_deleted", row.title[:80])
    institution_svc.save(db)
    return {"deleted": entry_id}
