"""Read-only academics for one linked child. Each function takes a `Child` that the guard has already authorised."""
import re
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import HTTPException

from app.models.campus_admin import CampusAcademicYear
from app.models.campus_operations import CampusAttendance
from app.models.campus_student import ExamCycle, StudentExamSchedule
from app.models.institution import InstitutionBatch, InstitutionBatchMember
from app.services import campus_exams, campus_metrics, campus_student


def zone(institution):
    try:
        return ZoneInfo(institution.timezone)
    except Exception:  # noqa: BLE001 - a bad stored zone must not break the page
        return timezone.utc


def local_now(child):
    return datetime.now(zone(child.institution))


def batches(db, child):
    return (db.query(InstitutionBatch).join(InstitutionBatchMember, InstitutionBatchMember.batch_id == InstitutionBatch.id)
            .filter(InstitutionBatchMember.member_id == child.member.id).order_by(InstitutionBatch.id).all())


def register(db, child, since=None):
    """The daily class register since the academic year began (else 90 days): one mark a day, the same rows the
    hall ticket gate counts. It is not kept per subject."""
    today = local_now(child).date()
    if since is None:
        year = active_year(db, child)
        since = year.start_date if year and year.start_date <= today else today - timedelta(days=90)
    rows = (db.query(CampusAttendance.day, CampusAttendance.status)
            .filter(CampusAttendance.member_id == child.member.id, CampusAttendance.day >= since, CampusAttendance.day <= today)
            .order_by(CampusAttendance.day.desc()).all())
    return [{"day": day.isoformat(), "status": (status or "").lower()} for day, status in rows]


def active_year(db, child):
    return db.query(CampusAcademicYear).filter_by(institution_id=child.institution.id, is_active=True).first()


def _subjects(db, child):
    rows = campus_student.get_attendance_summary(db, child.institution.id, child.member.id)
    out = [r for r in rows if r["course_id"] and r["total_sessions"]]  # course 0 is the old whole-register roll-up
    for r in out:
        held, attended = r["total_sessions"], (r["attended_sessions"] or 0) + (r["od_excused_sessions"] or 0)
        r["percentage"] = round(min(attended, held) * 100 / held, 1)  # OD counts as attended, here and below
        r["classes_needed"] = max(0, 3 * held - 4 * attended)  # consecutive classes to get back to 75%
    return out


def attendance(db, child, since=None, use_totals=True):
    subjects, records = _subjects(db, child), register(db, child, since)
    marked = [r for r in records if r["status"] != "excused"]
    present = sum(r["status"] in campus_metrics.ATTENDED for r in marked)
    total = len(marked)
    if not total and use_totals:  # no register yet: fall back to the uploaded subject totals
        total = sum(s["total_sessions"] for s in subjects)
        present = min(total, sum((s["attended_sessions"] or 0) + (s["od_excused_sessions"] or 0) for s in subjects))
    month = local_now(child).date().isoformat()[:7]
    return {"percent": round(present * 100 / total, 1) if total else 0, "recorded": bool(total), "present": present, "total": total,
            "absences_this_month": sum(r["status"] == "absent" and r["day"].startswith(month) for r in records),
            "below_75": sum(s["percentage"] < 75 for s in subjects), "subjects": subjects, "records": records}


def timetable(db, child, day_of_week=None):
    today = local_now(child).date()
    slots = campus_student.get_timetable(db, child.institution.id, child.member.id, day_of_week)
    iso = today.isoformat()
    return [s for s in slots if (not s["effective_from"] or s["effective_from"] <= iso) and (not s["effective_to"] or s["effective_to"] >= iso)]


def assignments(db, child):
    return campus_student.list_assignments(db, child.institution.id, child.member.id)


def _seat(seats, exam_id, paper):
    """(seat, hall) from the exam desk's allocation for this child; the paper's own room when none was made."""
    rows = [r for r in seats if r.exam_id == exam_id and r.course_name == paper["subject"]]
    if len(rows) > 1:  # two papers of one subject in a cycle: tell them apart by date
        rows = [r for r in rows if r.date.isoformat() == str(paper["starts_at"])[:10]]
    return (rows[0].seat_no, rows[0].hall_no or paper["room"]) if rows else ("", paper["room"])


def exams(db, child):
    """Scheduled and published cycles, with the child's marks where results are out."""
    seats = db.query(StudentExamSchedule).filter_by(institution_id=child.institution.id, student_member_id=child.member.id).all()
    out = []
    for exam in campus_exams.list_exams(db, child.institution.id, child.parent, None, child.student.id):
        result = None
        if exam["status"] == "published":
            try:
                found = campus_exams.my_results(db, child.institution.id, child.parent, exam["id"], child.student.id)
                result = {k: found[k] for k in ("total", "max_total", "percent", "passed", "rank", "students")}
            except HTTPException:
                result = None
        papers = [{k: p[k] for k in ("subject", "starts_at", "ends_at", "room", "max_marks")} for p in exam["papers"]]
        for paper in papers:
            paper["seat_no"], paper["room"] = _seat(seats, exam["id"], paper)
        out.append({"id": exam["id"], "name": exam["name"], "kind": exam["kind"], "status": exam["status"], "published_at": exam["published_at"],
                    "papers": papers, "result": result})
    return out


def term_results(db, child):
    """Published term results, newest term first: by the exam cycle's dates, else by the numbers in the label.
    Publish time is no guide, because a re-evaluation publishes an old term again."""
    rows = [r for r in campus_student.get_student_results(db, child.institution.id, child.member.id) if r["published_at"]]
    starts = {}
    for c in db.query(ExamCycle).filter_by(institution_id=child.institution.id):
        label = c.term_label or c.name
        starts[label] = max(starts.get(label, c.starts_on), c.starts_on)

    def when(r):
        label = r["term_label"]
        return starts.get(label, date.min), [int(n) for n in re.findall(r"\d+", label)], label

    return sorted(rows, key=when, reverse=True)


def courses(db, child):
    return campus_student.list_enrolled_courses(db, child.institution.id, child.member.id)


def hall_ticket(db, child, exam_id):
    return campus_exams.hall_ticket(db, child.institution.id, child.parent, exam_id, None, child.student.id)


def performance(db, child):
    """Latest CGPA if term results are published, otherwise the latest exam average, otherwise zero."""
    if not child.enabled("EXAMS"):
        return {"value": 0, "kind": "NONE"}, []
    rows = sorted(term_results(db, child), key=lambda r: r["published_at"] or "")
    if rows:
        terms = [{"term": r["term_label"], "sgpa": r["sgpa"] or 0, "cgpa": r["cgpa"] or 0, "percent": 0} for r in rows]
        return {"value": terms[-1]["cgpa"], "kind": "CGPA"}, terms
    marked = sorted((e for e in exams(db, child) if e["result"]), key=lambda e: e["published_at"] or "")
    terms = [{"term": e["name"], "sgpa": 0, "cgpa": 0, "percent": e["result"]["percent"] or 0} for e in marked]
    return ({"value": terms[-1]["percent"], "kind": "PERCENT"} if terms else {"value": 0, "kind": "NONE"}), terms


def upcoming_assignments(db, child, days=7):
    now = datetime.now(timezone.utc)
    due = []
    for row in assignments(db, child):
        at = datetime.fromisoformat(row["due_at"])
        at = at if at.tzinfo else at.replace(tzinfo=timezone.utc)
        if now <= at <= now + timedelta(days=days) and not (row["submission"] or {}).get("submitted_at"):
            due.append(row)
    return due
