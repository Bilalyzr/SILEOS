"""Read-only academics for one linked child. Each function takes a `Child` that the guard has already authorised."""
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import HTTPException

from app.models.institution import InstitutionBatch, InstitutionBatchMember
from app.services import campus_exams, campus_student, parent_portal

WINDOW_DAYS = 30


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


def attendance(db, child):
    subjects = campus_student.get_attendance_summary(db, child.institution.id, child.member.id)
    daily = parent_portal._attendance(db, child.member, [b.id for b in batches(db, child)], local_now(child).date())
    held = sum(s["total_sessions"] or 0 for s in subjects)
    if held:
        attended = sum((s["attended_sessions"] or 0) + (s["od_excused_sessions"] or 0) for s in subjects)
        percent = round(min(attended, held) * 100 / held, 1)
    else:
        percent = daily["percent"] if daily else 0
    return {"percent": percent, "recorded": bool(held or daily), "subjects": subjects, "daily": daily}


def timetable(db, child, day_of_week=None):
    today = local_now(child).date()
    slots = campus_student.get_timetable(db, child.institution.id, child.member.id, day_of_week)
    iso = today.isoformat()
    return [s for s in slots if (not s["effective_from"] or s["effective_from"] <= iso) and (not s["effective_to"] or s["effective_to"] >= iso)]


def assignments(db, child):
    return campus_student.list_assignments(db, child.institution.id, child.member.id)


def exams(db, child):
    """Scheduled and published cycles, with the child's marks where results are out."""
    out = []
    for exam in campus_exams.list_exams(db, child.institution.id, child.parent, None, child.student.id):
        result = None
        if exam["status"] == "published":
            try:
                found = campus_exams.my_results(db, child.institution.id, child.parent, exam["id"], child.student.id)
                result = {k: found[k] for k in ("total", "max_total", "percent", "passed", "rank", "students")}
            except HTTPException:
                result = None
        out.append({"id": exam["id"], "name": exam["name"], "status": exam["status"], "published_at": exam["published_at"], "result": result})
    return out


def term_results(db, child):
    return campus_student.get_student_results(db, child.institution.id, child.member.id)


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
