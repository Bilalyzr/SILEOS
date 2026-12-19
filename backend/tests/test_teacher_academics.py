"""Teacher Timetable & Attendance (TC6): week view, class register sync, lecture log, student leave / OD queue."""
from datetime import date, datetime, timedelta, timezone

from app.models.campus_operations import CampusAttendance, CampusLearningCourse
from app.models.campus_pilot import CampusEvent
from app.models.campus_student import (
    CampusSyllabusUnit, EnrolledCourse, LeaveRequestStatus, LeaveType, StudentLeaveRequest,
)
from tests.test_teacher_ops import ROOT, H, world  # noqa: F401


def _class(db, w, title, when, teacher="t1", batch="b1"):
    e = CampusEvent(institution_id=w["inst"].id, batch_id=w[batch].id, teacher_id=w["m"][teacher].id, title=title, kind="class", room="R1",
                    starts_at=when, ends_at=when + timedelta(hours=1), series=title, created_by=w["u"]["admin"].id)
    db.add(e)
    db.flush()
    return e


def _url(w, p):
    return f"{ROOT}/{w['inst'].id}{p}"


def test_timetable_register_syncs_and_is_scoped(client, db, world):  # noqa: F811
    w = world
    now = datetime.now(timezone.utc)
    course = CampusLearningCourse(institution_id=w["inst"].id, batch_id=w["b1"].id, title="Data Structures", created_by=w["u"]["t1"].id)
    db.add(course)
    past = _class(db, w, "Data Structures", now - timedelta(hours=3))
    other = _class(db, w, "Signals", now - timedelta(hours=3), teacher="t2", batch="b2")
    db.commit()
    h1 = H(client, w["u"]["t1"])

    tt = client.get(_url(w, "/teacher/timetable"), headers=h1).json()
    mine = [s for s in tt if s["id"] == past.id]
    if mine:   # a run just after local Monday midnight can put a 3-hour-old class in last week
        assert mine[0]["course_name"] == "Data Structures" and mine[0]["status"] == "REGULAR" and mine[0]["attendance_status"] == "PENDING"
    assert all(s["id"] != other.id for s in tt)

    day = past.starts_at.astimezone().date().isoformat()
    # the roster pre-tags a student with an approved OD
    db.add(StudentLeaveRequest(institution_id=w["inst"].id, student_member_id=w["m"]["s2"].id, leave_type=LeaveType.ON_DUTY_EVENT,
                               from_date=date.fromisoformat(day), to_date=date.fromisoformat(day), reason="Hackathon", status=LeaveRequestStatus.APPROVED))
    db.commit()
    roster = client.get(_url(w, f"/teacher/students/batch/{w['b1'].id}?date={day}"), headers=h1).json()
    assert {r["student_id"]: r["pre_tagged_od"] for r in roster} == {w["m"]["s1"].id: False, w["m"]["s2"].id: True}
    assert client.get(_url(w, f"/teacher/students/batch/{w['b2'].id}"), headers=h1).status_code == 404

    s = client.get(_url(w, f"/teacher/attendance/session?slot_id={past.id}&date={day}"), headers=h1)
    assert s.status_code == 200 and s.json()["status"] == "OPEN" and s.json()["entries"] == []
    assert client.get(_url(w, f"/teacher/attendance/session?slot_id={other.id}&date={day}"), headers=h1).status_code == 404

    body = {"session_id": past.id, "entries": [{"student_id": w["m"]["s1"].id, "status": "LATE"}, {"student_id": w["m"]["s2"].id, "status": "OD"}]}
    assert client.post(_url(w, "/teacher/attendance/submit"), json={**body, "entries": body["entries"][:1]}, headers=h1).status_code == 422   # incomplete register
    assert client.post(_url(w, "/teacher/attendance/submit"), json={"session_id": past.id, "entries": [{"student_id": w["m"]["s3"].id, "status": "PRESENT"}]}, headers=h1).status_code == 422
    ok = client.post(_url(w, "/teacher/attendance/submit"), json=body, headers=h1)
    assert ok.status_code == 200 and ok.json()["saved"] == 2
    day_d = date.fromisoformat(day)
    rows = {r.member_id: r.status for r in db.query(CampusAttendance).filter_by(batch_id=w["b1"].id, day=day_d)}
    assert rows[w["m"]["s1"].id] == "late" and rows[w["m"]["s2"].id] == "excused"      # what the student portal reads
    again = client.get(_url(w, f"/teacher/attendance/session?slot_id={past.id}&date={day}"), headers=h1).json()
    assert again["status"] == "SUBMITTED" and {e["status"] for e in again["entries"]} == {"LATE", "OD"}
    assert client.post(_url(w, "/teacher/attendance/submit"), json=body, headers=H(client, w["u"]["t2"])).status_code == 404   # another teacher
    assert client.get(_url(w, "/teacher/timetable"), headers=H(client, w["u"]["admin"])).status_code == 403


def test_future_class_cannot_be_registered(client, db, world):  # noqa: F811
    w = world
    soon = _class(db, w, "Later", datetime.now(timezone.utc) + timedelta(days=3))
    db.commit()
    r = client.post(_url(w, "/teacher/attendance/submit"), json={"session_id": soon.id, "entries": [{"student_id": w["m"]["s1"].id, "status": "PRESENT"}]}, headers=H(client, w["u"]["t1"]))
    assert r.status_code == 422


def test_lecture_log_updates_student_syllabus(client, db, world):  # noqa: F811
    w = world
    course = CampusLearningCourse(institution_id=w["inst"].id, batch_id=w["b1"].id, title="Algorithms", created_by=w["u"]["t1"].id)
    db.add(course)
    db.flush()
    unit = CampusSyllabusUnit(institution_id=w["inst"].id, course_id=course.id, unit_no=1, title="Sorting", topics="Merge sort")
    db.add(unit)
    db.add(EnrolledCourse(institution_id=w["inst"].id, student_member_id=w["m"]["s1"].id, course_id=course.id, course_code="CS1", title="Algorithms", enrollment_date=date.today(), status="ACTIVE"))
    db.commit()
    h1 = H(client, w["u"]["t1"])
    base = {"course_id": course.id, "batch_id": w["b1"].id, "date": date.today().isoformat(), "unit_id": unit.id, "topic_covered": "Merge sort analysis", "delivery_mode": "LECTURE", "notes": "", "mark_unit_completed": True}
    assert client.post(_url(w, "/teacher/lecture-logs"), json={**base, "date": (date.today() + timedelta(days=2)).isoformat()}, headers=h1).status_code == 422
    assert client.post(_url(w, "/teacher/lecture-logs"), json={**base, "batch_id": w["b2"].id}, headers=h1).status_code == 404
    assert client.post(_url(w, "/teacher/lecture-logs"), json=base, headers=H(client, w["u"]["t2"])).status_code == 404
    r = client.post(_url(w, "/teacher/lecture-logs"), json=base, headers=h1)
    assert r.status_code == 201 and r.json()["unit_title"] == "Sorting" and r.json()["unit_completed"] is True
    db.expire_all()
    assert db.get(CampusSyllabusUnit, unit.id).completed_at is not None
    assert db.query(EnrolledCourse).filter_by(course_id=course.id).first().syllabus_pct == 100
    logs = client.get(_url(w, "/teacher/lecture-logs"), headers=h1).json()
    assert len(logs) == 1 and logs[0]["course_name"] == "Algorithms" and logs[0]["batch_name"] == "CSE-A"
    assert client.get(_url(w, "/teacher/lecture-logs"), headers=H(client, w["u"]["t2"])).json() == []


def test_student_leave_queue_is_scoped_and_decisions_stick(client, db, world):  # noqa: F811
    w = world
    mk = lambda key, kind: StudentLeaveRequest(institution_id=w["inst"].id, student_member_id=w["m"][key].id, leave_type=kind, from_date=date.today(),
                                               to_date=date.today(), reason="x", status=LeaveRequestStatus.PENDING)
    a, b = mk("s1", LeaveType.ON_DUTY_EVENT), mk("s3", LeaveType.MEDICAL)
    db.add_all([a, b])
    db.commit()
    h1 = H(client, w["u"]["t1"])
    q = client.get(_url(w, "/teacher/od-requests"), headers=h1).json()
    assert [r["id"] for r in q] == [a.id] and q[0]["student_name"] and q[0]["batch_name"] == "CSE-A" and q[0]["attendance_pct"] == 60
    assert client.post(_url(w, f"/teacher/od-requests/{b.id}/approve"), json={}, headers=h1).status_code == 404       # another batch
    assert client.post(_url(w, f"/teacher/od-requests/{a.id}/reject"), json={}, headers=h1).status_code == 422       # a reason is required
    assert client.post(_url(w, f"/teacher/od-requests/{a.id}/approve"), json={"remark": "ok"}, headers=h1).json()["status"] == "APPROVED"
    assert client.post(_url(w, f"/teacher/od-requests/{a.id}/reject"), json={"remark": "late"}, headers=h1).status_code == 409
    db.expire_all()
    assert db.get(StudentLeaveRequest, a.id).reviewed_by == w["u"]["t1"].id


def test_intervention_reaches_the_student_and_marks_the_mentor(client, db, world):  # noqa: F811
    w = world
    h1 = H(client, w["u"]["t1"])
    before = client.get(_url(w, "/student/progress"), headers=H(client, w["u"]["s1"])).json()
    assert before["mentor_feedback"] == [] and before["at_risk_flag"] is False
    r = client.post(_url(w, "/teacher/interventions"), json={"student_member_id": w["m"]["s1"].id, "trigger_reason": "Low attendance", "notes": "Health issues",
                                                             "action_plan": "Weekly check-in", "follow_up_on": (date.today() + timedelta(days=7)).isoformat()}, headers=h1)
    assert r.status_code == 201, r.text
    mine = client.get(_url(w, "/student/progress"), headers=H(client, w["u"]["s1"])).json()
    assert mine["at_risk_flag"] is True and mine["intervention_plan"] == "Weekly check-in"
    note = mine["mentor_feedback"][0]
    assert "Low attendance" in note["feedback"] and "Weekly check-in" in note["feedback"] and "Follow-up on" in note["feedback"] and note["mentor"]
    assert client.get(_url(w, "/student/progress"), headers=H(client, w["u"]["s2"])).json()["mentor_feedback"] == []     # only that student
    client.patch(_url(w, f"/teacher/interventions/{r.json()['id']}"), json={"status": "resolved"}, headers=h1)
    assert client.get(_url(w, "/student/progress"), headers=H(client, w["u"]["s1"])).json()["at_risk_flag"] is False

    batches = {b["name"]: b for b in client.get(_url(w, "/teacher/batches"), headers=h1).json()}
    assert batches["CSE-A"]["is_mentor"] is True and batches["CSE-A"]["mentee_count"] == 1
    other = {b["name"]: b for b in client.get(_url(w, "/teacher/batches"), headers=H(client, w["u"]["t3"])).json()}
    assert other["CSE-A"]["is_mentor"] is False

    stats = client.get(_url(w, "/teacher/progress/analytics"), headers=h1).json()["pass_fail"]
    assert stats == {"pass": 1, "fail": 1, "threshold": 40.0}      # s1 average 90, s2 average 20


def test_legacy_leave_review_is_limited_to_the_teachers_batches(client, db, world):  # noqa: F811
    w = world
    row = StudentLeaveRequest(institution_id=w["inst"].id, student_member_id=w["m"]["s3"].id, leave_type=LeaveType.MEDICAL, from_date=date.today(),
                              to_date=date.today(), reason="x", status=LeaveRequestStatus.PENDING)
    db.add(row)
    db.commit()
    r = client.post(_url(w, f"/student/leave/{row.id}/review"), json={"status": "APPROVED"}, headers=H(client, w["u"]["t1"]))
    assert r.status_code == 404
