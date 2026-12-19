"""One payload for /teacher/dashboard (Phase TC5): header, four KPIs, two charts, today's classes, pending queue.

Attendance % and the at-risk rule come from campus_teacher_roster, so this page agrees with Batches and Progress.
"""
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models.campus_exams import CampusExam, CampusExamMark, CampusExamPaper
from app.models.campus_operations import CampusAttendance, CampusLearningCourse
from app.models.campus_pilot import CampusEvent
from app.models.campus_student import (
    CampusAssignment, CampusAssignmentSubmission as Sub, LeaveRequestStatus, LeaveType,
    StudentLeaveRequest, SubmissionStatus,
)
from app.models.institution import InstitutionBatch
from app.models.user import UserProfile
from app.services.campus_staff import substituted_event_ids
from app.services.campus_teacher_roster import ATTENDED, batch_ids_for, bucket_counts, names, scope, stats_for, students_by_batch

TARGET = 75
PERIODS = ("today", "7d", "term")
UNGRADED = (SubmissionStatus.SUBMITTED, SubmissionStatus.LATE_SUBMITTED)


TITLES = {"dr", "prof", "mr", "mrs", "ms", "mx", "er"}


def _greeting_name(db, member, user) -> str:
    """"Dr. Karthik" for a titled name, else the first name. The profile first_name can hold just the title."""
    parts = (user.display_name or "").split()
    if not parts:
        profile = db.query(UserProfile).filter_by(user_id=member.user_id).first()
        return (profile.first_name if profile else "") or ""
    if parts[0].rstrip(".").lower() in TITLES and len(parts) > 1:
        return f"{parts[0]} {parts[1]}"
    return parts[0]


def _utc(v):
    return v if v is None or v.tzinfo else v.replace(tzinfo=timezone.utc)


def _zone(institution):
    try:
        return ZoneInfo(institution.timezone or "Asia/Kolkata")
    except Exception:
        return ZoneInfo("Asia/Kolkata")


def _attendance_rows(db, batch_ids, period, today: date):
    q = db.query(CampusAttendance.batch_id, CampusAttendance.status).filter(CampusAttendance.batch_id.in_(batch_ids or [0]))
    if period == "today":
        q = q.filter(CampusAttendance.day == today)
    elif period == "7d":
        q = q.filter(CampusAttendance.day > today - timedelta(days=7))
    return q.all()


def _course_labels(db, institution, batch_ids, bnames) -> Dict[int, str]:
    """The course title when a batch has exactly one course, otherwise the batch name (attendance is recorded per batch)."""
    titles = defaultdict(list)
    for c in db.query(CampusLearningCourse).filter(CampusLearningCourse.institution_id == institution.id,
                                                   CampusLearningCourse.batch_id.in_(batch_ids or [0])):
        titles[c.batch_id].append(c.title)
    return {bid: titles[bid][0] if len(titles.get(bid, [])) == 1 else bnames.get(bid, "") for bid in batch_ids}


def _schedule(db, institution, member, batch_ids, local_day_start, now):
    start = local_day_start.astimezone(timezone.utc)
    covering = substituted_event_ids(db, member.id)
    rows = (db.query(CampusEvent).filter(CampusEvent.institution_id == institution.id, CampusEvent.kind == "class",
                                         CampusEvent.starts_at >= start, CampusEvent.starts_at < start + timedelta(days=1),
                                         or_(CampusEvent.teacher_id == member.id, CampusEvent.id.in_(covering or [0])))
            .order_by(CampusEvent.starts_at).all())
    marked = {bid for (bid,) in db.query(CampusAttendance.batch_id).filter(
        CampusAttendance.batch_id.in_([e.batch_id for e in rows if e.batch_id] or [0]), CampusAttendance.day == local_day_start.date())}
    bnames = {b.id: b.name for b in db.query(InstitutionBatch).filter(InstitutionBatch.id.in_([e.batch_id for e in rows if e.batch_id] or [0]))}
    nxt, out = None, []
    for e in rows:
        s, f = _utc(e.starts_at), _utc(e.ends_at)
        state = "now" if s <= now < f else "done" if f <= now else "upcoming"
        if state == "upcoming" and nxt is None:
            nxt, state = e.id, "next"
        out.append({"id": e.id, "title": e.title, "batch_name": bnames.get(e.batch_id, ""), "room": e.room, "starts_at": s.isoformat(),
                    "ends_at": f.isoformat(), "state": state, "attendance_marked": e.batch_id in marked})
    return out


def _queue(db, institution, member, batch_ids, now) -> List[dict]:
    items: List[dict] = []
    cids = [c.id for c in db.query(CampusLearningCourse).filter(CampusLearningCourse.institution_id == institution.id,
                                                                CampusLearningCourse.batch_id.in_(batch_ids or [0]))]
    for a in db.query(CampusAssignment).filter(CampusAssignment.course_id.in_(cids or [0]), CampusAssignment.status != "DRAFT"):
        n = db.query(Sub).filter(Sub.assignment_id == a.id, Sub.submitted_at.isnot(None), Sub.needs_revision.is_(False),
                                 Sub.submission_status.in_(UNGRADED)).count()
        if n:
            items.append({"id": f"grade-{a.id}", "kind": "grading", "title": f"Grade: {a.title}", "detail": f"{n} submission{'s' * (n != 1)}",
                          "href": "/teacher/courses", "rank": 0, "count": n})
    papers = (db.query(CampusExamPaper).join(InstitutionBatch, InstitutionBatch.id == CampusExamPaper.batch_id)
              .filter(InstitutionBatch.institution_id == institution.id, CampusExamPaper.batch_id.in_(batch_ids or [0]),
                      CampusExamPaper.locked_at.is_(None), CampusExamPaper.starts_at < now + timedelta(days=14))
              .order_by(CampusExamPaper.starts_at).all())
    exam_names = {e.id: e.name for e in db.query(CampusExam).filter(CampusExam.id.in_([p.exam_id for p in papers] or [0]))}
    for p in papers:
        when = _utc(p.starts_at)
        items.append({"id": f"marks-{p.id}", "kind": "marks", "title": f"Marks: {p.subject}",
                      "detail": f"{exam_names.get(p.exam_id, 'Exam')} · " + ("due now" if when <= now else when.date().isoformat()), "href": "/teacher/exams", "rank": 1 if when <= now else 2, "count": 0})
    ods = (db.query(StudentLeaveRequest).filter(StudentLeaveRequest.institution_id == institution.id,
                                                StudentLeaveRequest.status == LeaveRequestStatus.PENDING,
                                                StudentLeaveRequest.leave_type == LeaveType.ON_DUTY_EVENT).all())
    mine = students_by_batch(db, batch_ids)
    nm = names(db, [o.student_member_id for o in ods if o.student_member_id in mine])
    for o in ods:
        if o.student_member_id in mine:
            items.append({"id": f"od-{o.id}", "kind": "od", "title": f"OD request: {nm.get(o.student_member_id, 'Student')}",
                          "detail": o.from_date.isoformat(), "href": "/teacher/academics", "rank": 1, "count": 1})
    return sorted(items, key=lambda i: (i["rank"], i["id"]))


def _pending_marks(db, batch_ids, now) -> int:
    papers = db.query(CampusExamPaper).filter(CampusExamPaper.batch_id.in_(batch_ids or [0]), CampusExamPaper.locked_at.is_(None),
                                              CampusExamPaper.starts_at < now).all()
    total = 0
    for p in papers:
        roster = [m for m, b in students_by_batch(db, [p.batch_id]).items()]
        done = db.query(CampusExamMark).filter(CampusExamMark.paper_id == p.id, CampusExamMark.member_id.in_(roster or [0])).count()
        total += max(0, len(roster) - done)
    return total


def dashboard(db: Session, institution_id: int, user, period: str = "today") -> dict:
    period = period if period in PERIODS else "today"
    institution, member = scope(db, institution_id, user)
    if member.role != "teacher":
        raise HTTPException(403, "Only teachers have a teaching dashboard.")
    now = datetime.now(timezone.utc)
    local_now = now.astimezone(_zone(institution))
    local_start = datetime.combine(local_now.date(), datetime.min.time(), _zone(institution))
    batch_ids = batch_ids_for(db, institution, member)
    batches = {b.id: b for b in db.query(InstitutionBatch).filter(InstitutionBatch.id.in_(batch_ids or [0]))}
    labels = _course_labels(db, institution, batch_ids, {i: b.name for i, b in batches.items()})

    counts = defaultdict(lambda: [0, 0])
    for bid, status in _attendance_rows(db, batch_ids, period, local_now.date()):
        counts[bid][1] += 1
        counts[bid][0] += status in ATTENDED
    bars = [{"label": labels.get(bid, batches[bid].name), "percent": round(p * 100 / t), "present": p, "total": t} for bid, (p, t) in sorted(counts.items()) if t and bid in batches]
    all_p, all_t = sum(c[0] for c in counts.values()), sum(c[1] for c in counts.values())

    roster_map = students_by_batch(db, batch_ids)
    st = stats_for(db, list(roster_map))
    averages = [v["average"] for v in st.values() if v["average"] is not None]
    schedule = _schedule(db, institution, member, batch_ids, local_start, now)
    queue = _queue(db, institution, member, batch_ids, now)
    grading = sum(i["count"] for i in queue if i["kind"] == "grading") + _pending_marks(db, batch_ids, now)
    marked = sum(1 for s in schedule if s["attendance_marked"])

    first = _greeting_name(db, member, user)
    years = sorted({b.academic_year for b in batches.values() if b.academic_year})
    hour = local_now.hour
    return {"period": period, "greeting": "Good morning" if hour < 12 else "Good afternoon" if hour < 17 else "Good evening",
            "first_name": first, "department": member.department or "", "term": years[-1] if years else "",
            "kpis": {"classes_today": len(schedule), "classes_marked": marked, "classes_pending": len(schedule) - marked,
                     "avg_attendance": round(all_p * 100 / all_t) if all_t else 0, "attendance_records": all_t,
                     "pending_grading": grading, "at_risk": sum(1 for v in st.values() if v["at_risk"]), "student_count": len(roster_map)},
            "attendance_by_course": bars, "target": TARGET, "score_distribution": bucket_counts(averages), "scored_count": len(averages),
            "schedule": schedule, "queue": queue, "queue_total": len(queue)}
