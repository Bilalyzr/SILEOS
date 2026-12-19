"""Teacher dashboard payload (TC5): KPIs, charts, schedule states and the pending queue, scoped to the teacher's batches."""
from datetime import date, datetime, timedelta, timezone

from app.models.campus_operations import CampusLearningCourse
from app.models.campus_pilot import CampusEvent
from app.models.campus_student import (
    CampusAssignment, CampusAssignmentSubmission, LeaveRequestStatus, LeaveType, StudentLeaveRequest, SubmissionStatus,
)
from tests.test_teacher_ops import ROOT, NOW, H, world  # noqa: F401


def test_dashboard_numbers_and_scope(client, db, world):  # noqa: F811
    w = world
    now = datetime.now(timezone.utc)
    course = CampusLearningCourse(institution_id=w["inst"].id, batch_id=w["b1"].id, title="Data Structures", created_by=w["u"]["t1"].id)
    db.add(course)
    db.flush()
    a = CampusAssignment(institution_id=w["inst"].id, course_id=course.id, batch_id=w["b1"].id, title="Lab 1", due_at=now + timedelta(days=2), max_marks=10, created_by=w["u"]["t1"].id)
    db.add(a)
    db.flush()
    for k, graded in (("s1", False), ("s2", True)):
        db.add(CampusAssignmentSubmission(institution_id=w["inst"].id, assignment_id=a.id, student_member_id=w["m"][k].id, submitted_at=now,
                                          submission_status=SubmissionStatus.GRADED if graded else SubmissionStatus.SUBMITTED, marks_obtained=8 if graded else None))
    db.add(StudentLeaveRequest(institution_id=w["inst"].id, student_member_id=w["m"]["s1"].id, leave_type=LeaveType.ON_DUTY_EVENT,
                               from_date=date.today(), to_date=date.today(), reason="Hackathon", status=LeaveRequestStatus.PENDING))
    db.add(StudentLeaveRequest(institution_id=w["inst"].id, student_member_id=w["m"]["s3"].id, leave_type=LeaveType.ON_DUTY_EVENT,
                               from_date=date.today(), to_date=date.today(), reason="Other batch", status=LeaveRequestStatus.PENDING))
    db.commit()

    r = client.get(f"{ROOT}/{w['inst'].id}/teacher/dashboard?period=term", headers=H(client, w["u"]["t1"]))
    assert r.status_code == 200, r.text
    d = r.json()
    assert set(d["kpis"]) >= {"classes_today", "avg_attendance", "pending_grading", "at_risk"}
    assert d["kpis"]["avg_attendance"] == 80           # (6 + 10 present of 20 records)
    assert d["kpis"]["pending_grading"] == 1           # only the ungraded submission; the paper starts in the future
    assert d["kpis"]["at_risk"] == 2                   # s1 attendance 60%, s2 average 20%
    assert d["attendance_by_course"][0]["label"] == "Data Structures" and d["target"] == 75   # one course in the batch
    assert any(i["detail"].startswith("Midterm") for i in d["queue"] if i["kind"] == "marks")
    assert sum(b["count"] for b in d["score_distribution"]) == d["scored_count"] == 2
    kinds = {i["kind"] for i in d["queue"]}
    assert kinds == {"grading", "marks", "od"} and sum(1 for i in d["queue"] if i["kind"] == "od") == 1   # other batch's OD hidden
    assert d["department"] == "CSE" and d["term"] == "2026-27"

    other = client.get(f"{ROOT}/{w['inst'].id}/teacher/dashboard", headers=H(client, w["u"]["t2"])).json()
    assert other["kpis"]["pending_grading"] == 0 and other["queue"] == [] or all(i["kind"] != "grading" for i in other["queue"])
    for key in ("s1", "admin"):
        assert client.get(f"{ROOT}/{w['inst'].id}/teacher/dashboard", headers=H(client, w["u"][key])).status_code == 403


def test_schedule_now_and_next(client, db, world):  # noqa: F811
    w = world
    now = datetime.now(timezone.utc)
    for title, off in (("Past", -3), ("Live", -0.2), ("Later", 1), ("Latest", 3)):
        s = now + timedelta(hours=off)
        db.add(CampusEvent(institution_id=w["inst"].id, batch_id=w["b1"].id, teacher_id=w["m"]["t1"].id, title=title, kind="class", room="R",
                           starts_at=s, ends_at=s + timedelta(hours=0.5 if off < 0 else 1), series=title, created_by=w["u"]["admin"].id))
    db.commit()
    d = client.get(f"{ROOT}/{w['inst'].id}/teacher/dashboard", headers=H(client, w["u"]["t1"])).json()
    states = {s["title"]: s["state"] for s in d["schedule"]}
    if "Live" in states:   # a test run just after local midnight can push events onto another day
        assert states["Live"] == "now" and states["Later"] == "next" and states["Latest"] == "upcoming"
    assert d["kpis"]["classes_pending"] == d["kpis"]["classes_today"] - d["kpis"]["classes_marked"]


def test_greeting_name_keeps_a_title():
    import types
    from app.services.campus_teacher_dashboard import _greeting_name
    for name, want in (("Dr. Karthik Subramanian", "Dr. Karthik"), ("Anita Deshmukh", "Anita"), ("Prof Rao", "Prof Rao"), ("Dr.", "Dr.")):
        assert _greeting_name(None, None, types.SimpleNamespace(display_name=name)) == want
