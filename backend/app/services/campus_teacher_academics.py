"""Teacher Timetable & Attendance (Phase TC6): this week's classes, the class register, the lecture log, student leave / OD queue.

The timetable is the campus calendar (`campus_events`, kind "class"), the register is `campus_attendance` (the table the
student portal, report cards and the dashboards already read), so a saved register reaches camp_student with no copy.
OD is stored as "excused" (counted as attended everywhere else).
"""
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.campus_operations import CampusAttendance, CampusLearningCourse
from app.models.campus_pilot import CampusEvent
from app.models.campus_student import (
    CampusSyllabusUnit, LeaveRequestStatus, LeaveType, StudentLeaveRequest,
)
from app.models.campus_teacher_ops import CampusLectureLog
from app.models.institution import InstitutionBatch
from app.services import institution_service as institution_svc
from app.services.campus_staff import substituted_event_ids
from app.services.campus_teacher_courses import _code, course_for, set_unit_completed
from app.services.campus_teacher_roster import (
    batch_ids_for, names, require_batch, roll_number, scope, stats_for, students_by_batch,
)

TO_DB = {"PRESENT": "present", "ABSENT": "absent", "LATE": "late", "OD": "excused"}
FROM_DB = {v: k for k, v in TO_DB.items()}
MODES = ("LECTURE", "LAB", "TUTORIAL")
LEAVE_TYPE_OUT = {LeaveType.ON_DUTY_EVENT: "ON_DUTY_EVENT"}


def _teacher(db, institution_id, user):
    institution, member = scope(db, institution_id, user)
    if member.role != "teacher":
        raise HTTPException(403, "Only teachers have a timetable and class register.")
    return institution, member


def _utc(v):
    return v if v is None or v.tzinfo else v.replace(tzinfo=timezone.utc)


def _zone(institution):
    try:
        return ZoneInfo(institution.timezone or "Asia/Kolkata")
    except Exception:
        return ZoneInfo("Asia/Kolkata")


def _local_today(institution) -> date:
    return datetime.now(timezone.utc).astimezone(_zone(institution)).date()


def _mine(db, member, event_id: int):
    return event_id in substituted_event_ids(db, member.id)


# ---------------------------------------------------------------- timetable


def _course_for_event(db, institution, event, cache) -> Optional[CampusLearningCourse]:
    if event.batch_id not in cache:
        cache[event.batch_id] = db.query(CampusLearningCourse).filter_by(institution_id=institution.id, batch_id=event.batch_id).all()
    rows = cache[event.batch_id]
    title = (event.title or "").strip().lower()    # events are titled "Data Structures" or "Data Structures - B.E. CSE - Year 2"
    matches = sorted((c for c in rows if title.startswith(c.title.strip().lower())), key=lambda c: -len(c.title))
    return (matches or rows or [None])[0]


def timetable(db: Session, institution_id: int, user) -> List[dict]:
    institution, member = _teacher(db, institution_id, user)
    tz = _zone(institution)
    today = _local_today(institution)
    monday = today - timedelta(days=today.weekday())
    start = datetime.combine(monday, datetime.min.time(), tz).astimezone(timezone.utc)
    covering = substituted_event_ids(db, member.id)
    from sqlalchemy import or_
    rows = (db.query(CampusEvent).filter(CampusEvent.institution_id == institution.id, CampusEvent.kind == "class", CampusEvent.batch_id.isnot(None),
                                         CampusEvent.starts_at >= start, CampusEvent.starts_at < start + timedelta(days=7),
                                         or_(CampusEvent.teacher_id == member.id, CampusEvent.id.in_(covering or [0])))
            .order_by(CampusEvent.starts_at).all())
    bnames = {b.id: b.name for b in db.query(InstitutionBatch).filter(InstitutionBatch.id.in_({e.batch_id for e in rows} or {0}))}
    registered = {(b, d) for b, d in db.query(CampusAttendance.batch_id, CampusAttendance.day).filter(
        CampusAttendance.batch_id.in_(set(bnames) or {0}), CampusAttendance.day >= monday, CampusAttendance.day <= monday + timedelta(days=6))}
    cache, out, per_day = {}, [], {}
    for e in rows:
        local = _utc(e.starts_at).astimezone(tz)
        dow = local.weekday() + 1
        if dow > 6:
            continue
        per_day[dow] = per_day.get(dow, 0) + 1
        course = _course_for_event(db, institution, e, cache)
        out.append({"id": e.id, "day_of_week": dow, "period_no": per_day[dow], "start_time": local.strftime("%H:%M"),
                    "end_time": _utc(e.ends_at).astimezone(tz).strftime("%H:%M"), "course_id": course.id if course else 0,
                    "course_code": _code(db, course) if course else "", "course_name": course.title if course else e.title,
                    "batch_id": e.batch_id, "batch_name": bnames.get(e.batch_id, ""), "room_no": e.room or None,
                    "status": "SUBSTITUTE" if e.teacher_id != member.id else "REGULAR",
                    "attendance_status": "SUBMITTED" if (e.batch_id, local.date()) in registered else "PENDING", "date": local.date().isoformat()})
    return out


# ---------------------------------------------------------------- register


def _event(db, institution, member, slot_id: int) -> CampusEvent:
    e = db.get(CampusEvent, slot_id)
    if not e or e.institution_id != institution.id or e.kind != "class" or not e.batch_id or not (e.teacher_id == member.id or _mine(db, member, e.id)):
        raise HTTPException(404, "Class not found.")
    return e


def _od_students(db, institution, student_ids, day: date) -> set:
    if not student_ids:
        return set()
    rows = db.query(StudentLeaveRequest.student_member_id).filter(
        StudentLeaveRequest.institution_id == institution.id, StudentLeaveRequest.student_member_id.in_(list(student_ids)),
        StudentLeaveRequest.status == LeaveRequestStatus.APPROVED, StudentLeaveRequest.leave_type == LeaveType.ON_DUTY_EVENT,
        StudentLeaveRequest.from_date <= day, StudentLeaveRequest.to_date >= day)
    return {r[0] for r in rows}


def batch_roster(db: Session, institution_id: int, user, batch_id: int, day: Optional[date] = None) -> List[dict]:
    institution, member = _teacher(db, institution_id, user)
    require_batch(db, institution, member, batch_id)
    ids = [m for m, b in students_by_batch(db, [batch_id]).items() if b == batch_id]
    nm, od = names(db, ids), _od_students(db, institution, ids, day or _local_today(institution))
    return sorted(({"student_id": m, "student_name": nm.get(m, ""), "pre_tagged_od": m in od} for m in ids), key=lambda r: r["student_name"])


def session(db: Session, institution_id: int, user, slot_id: int, day: date) -> dict:
    institution, member = _teacher(db, institution_id, user)
    e = _event(db, institution, member, slot_id)
    local = _utc(e.starts_at).astimezone(_zone(institution)).date()
    if day != local:
        raise HTTPException(422, f"This class is on {local.isoformat()}.")
    saved = {r.member_id: r for r in db.query(CampusAttendance).filter_by(batch_id=e.batch_id, day=day)}
    roster = batch_roster(db, institution_id, user, e.batch_id, day)
    entries = [{"student_id": r["student_id"], "student_name": r["student_name"], "status": FROM_DB.get(saved[r["student_id"]].status, "PRESENT"),
                "remark": "", "pre_tagged_od": r["pre_tagged_od"]} for r in roster if r["student_id"] in saved]
    course = _course_for_event(db, institution, e, {})
    return {"id": e.id, "date": day.isoformat(), "slot_id": e.id, "course_id": course.id if course else 0, "batch_id": e.batch_id, "teacher_id": member.id,
            "status": "SUBMITTED" if entries else "OPEN", "entries": entries, "submitted_at": None}


def submit(db: Session, institution_id: int, user, session_id: int, entries: List[dict]) -> dict:
    institution, member = _teacher(db, institution_id, user)
    e = _event(db, institution, member, session_id)
    day = _utc(e.starts_at).astimezone(_zone(institution)).date()
    if day > _local_today(institution):
        raise HTTPException(422, "Attendance cannot be recorded for a class that has not happened yet.")
    ids = {m for m, b in students_by_batch(db, [e.batch_id]).items() if b == e.batch_id}
    got = [x["student_id"] for x in entries]
    if len(set(got)) != len(got) or not set(got) <= ids:
        raise HTTPException(422, "Choose students of this batch only, once each.")
    if set(got) != ids:
        raise HTTPException(422, "Mark every student in the batch before submitting.")
    for x in entries:
        if x["status"] not in TO_DB:
            raise HTTPException(422, "Status must be PRESENT, ABSENT, LATE or OD.")
        row = db.query(CampusAttendance).filter_by(batch_id=e.batch_id, member_id=x["student_id"], day=day).first()
        if not row:
            row = CampusAttendance(batch_id=e.batch_id, member_id=x["student_id"], day=day)
            db.add(row)
        row.status, row.recorded_by = TO_DB[x["status"]], user.id
    institution_svc.audit(db, institution_id, user, "attendance.saved", f"{e.title} · {day}")
    institution_svc.save(db)
    return {"saved": len(entries), "status": "SUBMITTED"}


# ---------------------------------------------------------------- lecture log


def _log_out(db, row: CampusLectureLog, course, batch, unit) -> dict:
    return {"id": row.id, "date": row.day.isoformat(), "course_id": row.course_id, "course_code": _code(db, course) if course else "",
            "course_name": course.title if course else "", "batch_id": row.batch_id, "batch_name": batch.name if batch else "",
            "unit_id": row.unit_id, "unit_no": unit.unit_no if unit else None, "unit_title": unit.title if unit else "",
            "topic_covered": row.topic_covered, "delivery_mode": row.delivery_mode, "notes": row.notes or None,
            "teacher_id": row.teacher_member_id, "unit_completed": bool(row.unit_completed)}


def list_logs(db: Session, institution_id: int, user) -> List[dict]:
    institution, member = _teacher(db, institution_id, user)
    rows = db.query(CampusLectureLog).filter_by(institution_id=institution.id, teacher_member_id=member.id).order_by(
        CampusLectureLog.day.desc(), CampusLectureLog.id.desc()).limit(200).all()
    courses = {c.id: c for c in db.query(CampusLearningCourse).filter(CampusLearningCourse.id.in_({r.course_id for r in rows} or {0}))}
    batches = {b.id: b for b in db.query(InstitutionBatch).filter(InstitutionBatch.id.in_({r.batch_id for r in rows} or {0}))}
    units = {u.id: u for u in db.query(CampusSyllabusUnit).filter(CampusSyllabusUnit.id.in_({r.unit_id for r in rows if r.unit_id} or {0}))}
    return [_log_out(db, r, courses.get(r.course_id), batches.get(r.batch_id), units.get(r.unit_id)) for r in rows]


def add_log(db: Session, institution_id: int, user, data: dict) -> dict:
    institution, member = _teacher(db, institution_id, user)
    course = course_for(db, institution, member, data["course_id"])
    if data["batch_id"] not in batch_ids_for(db, institution, member) or (course.batch_id and course.batch_id != data["batch_id"]):
        raise HTTPException(404, "Batch not found for this course.")
    if data["date"] > _local_today(institution):
        raise HTTPException(422, "A lecture cannot be logged for a future date.")
    if data["delivery_mode"] not in MODES:
        raise HTTPException(422, "Delivery mode must be LECTURE, LAB or TUTORIAL.")
    unit = None
    if data.get("unit_id"):
        unit = db.get(CampusSyllabusUnit, data["unit_id"])
        if not unit or unit.course_id != course.id:
            raise HTTPException(422, "That unit does not belong to this course.")
    row = CampusLectureLog(institution_id=institution.id, teacher_member_id=member.id, course_id=course.id, batch_id=data["batch_id"], day=data["date"],
                           unit_id=unit.id if unit else None, topic_covered=data["topic_covered"].strip(), delivery_mode=data["delivery_mode"],
                           notes=(data.get("notes") or "").strip(), unit_completed=bool(unit and data.get("mark_unit_completed")))
    db.add(row)
    db.flush()
    if row.unit_completed:
        set_unit_completed(db, institution_id, user, unit.id, True)   # keeps the student syllabus % in step; commits
    else:
        institution_svc.save(db)
    return _log_out(db, row, course, db.get(InstitutionBatch, row.batch_id), unit)


# ---------------------------------------------------------------- student leave / OD queue


def _request_out(r: StudentLeaveRequest, nm, bid, st) -> dict:
    return {"id": r.id, "student_member_id": r.student_member_id, "student_name": nm.get(r.student_member_id, ""),
            "student_admission_no": roll_number(bid, r.student_member_id), "batch_id": bid, "batch_name": "", "leave_type": r.leave_type.value,
            "from_date": r.from_date.isoformat(), "to_date": r.to_date.isoformat(), "reason": r.reason or "", "attachment_url": r.attachment_url,
            "status": r.status.value, "reviewed_by": r.reviewed_by, "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
            "review_remark": r.review_remark, "attendance_pct": (st.get("attendance_pct") or 0)}


def od_requests(db: Session, institution_id: int, user) -> List[dict]:
    institution, member = _teacher(db, institution_id, user)
    bids = batch_ids_for(db, institution, member)
    mine = students_by_batch(db, bids)
    rows = db.query(StudentLeaveRequest).filter(StudentLeaveRequest.institution_id == institution.id,
                                                StudentLeaveRequest.student_member_id.in_(list(mine) or [0])).order_by(StudentLeaveRequest.id.desc()).limit(200).all()
    rows.sort(key=lambda r: r.status != LeaveRequestStatus.PENDING)
    nm, st = names(db, [r.student_member_id for r in rows]), stats_for(db, {r.student_member_id for r in rows})
    bnames = {b.id: b.name for b in db.query(InstitutionBatch).filter(InstitutionBatch.id.in_(bids or [0]))}
    out = [_request_out(r, nm, mine[r.student_member_id], st[r.student_member_id]) for r in rows]
    for o in out:
        o["batch_name"] = bnames.get(o["batch_id"], "")
    return out


def decide_od(db: Session, institution_id: int, user, request_id: int, approve: bool, remark: Optional[str]) -> dict:
    institution, member = _teacher(db, institution_id, user)
    row = db.get(StudentLeaveRequest, request_id)
    mine = students_by_batch(db, batch_ids_for(db, institution, member))
    if not row or row.institution_id != institution.id or row.student_member_id not in mine:
        raise HTTPException(404, "Request not found.")
    if row.status != LeaveRequestStatus.PENDING:
        raise HTTPException(409, "This request has already been decided.")
    remark = (remark or "").strip()
    if not approve and len(remark) < 3:
        raise HTTPException(422, "Give a short reason when rejecting a request.")
    row.status = LeaveRequestStatus.APPROVED if approve else LeaveRequestStatus.REJECTED
    row.reviewed_by, row.review_remark, row.reviewed_at = user.id, remark or None, datetime.now(timezone.utc)
    institution_svc.audit(db, institution_id, user, "student_leave.reviewed", f"{row.id} {row.status.value}")
    institution_svc.save(db)
    return {"id": row.id, "status": row.status.value}
