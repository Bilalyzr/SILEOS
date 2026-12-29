"""Student Operational Blueprint: access fixes, re-evaluation, profile, notices."""
from datetime import date, timedelta

import pytest

from app.models.campus_operations import CampusLearningCourse
from app.models.institution import InstitutionBatch, InstitutionBatchMember
from app.models.campus_exams import CampusExam, CampusExamPaper
from app.models.campus_student import (
    CampusNotice, EnrolledCourse, StudentLibraryBorrow,
)
from app.models.institution import Institution, InstitutionBatch, InstitutionMember

ROOT = "/api/v1/institutions"


@pytest.fixture
def world(db, make_user):
    inst = Institution(name=f"Blueprint College {date.today().toordinal()}", slug=f"bp-{date.today().toordinal()}", academic_year="2026-27")
    db.add(inst)
    db.flush()
    users = {}
    for key, role, mrole in (
        ("admin", "camp_admin", "admin"), ("teacher", "camp_teacher", "teacher"),
        ("finance", "camp_finance", "finance"), ("a", "camp_student", "student"), ("b", "camp_student", "student"),
    ):
        u = make_user(role=role, email=f"bp-{key}@example.com")
        m = InstitutionMember(institution_id=inst.id, user_id=u.id, role=mrole, status="active", department="")
        db.add(m)
        db.flush()
        users[key] = (u, m)
    db.commit()
    return {"inst": inst, "u": users}


def H(client, user):
    r = client.post("/api/v1/auth/login", json={"email": user.user_email, "password": "Test@123"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def U(w, k):
    return w["u"][k][0]


def M(w, k):
    return w["u"][k][1]


def url(w, path):
    return f"{ROOT}/{w['inst'].id}{path}"


def test_students_cannot_run_staff_mutations(client, world):
    w = world
    slot = {
        "student_member_id": M(w, "b").id, "day_of_week": 1, "period_no": 1, "start_time": "09:00:00",
        "end_time": "10:00:00", "course_id": 1, "course_name": "Math", "faculty_name": "T",
    }
    assert client.post(url(w, "/student/timetable"), headers=H(client, U(w, "a")), json=slot).status_code == 403
    assert client.post(url(w, "/student/timetable"), headers=H(client, U(w, "teacher")), json=slot).status_code == 201
    # the target must be a student of this campus
    bad = dict(slot, student_member_id=M(w, "teacher").id)
    assert client.post(url(w, "/student/timetable"), headers=H(client, U(w, "teacher")), json=bad).status_code == 404
    recalc = {"student_member_id": M(w, "b").id}
    assert client.post(url(w, "/student/attendance/recalculate"), headers=H(client, U(w, "a")), json=recalc).status_code == 403
    assert client.post(url(w, "/student/attendance/recalculate"), headers=H(client, U(w, "teacher")), json=recalc).status_code == 200


def test_library_return_is_staff_only_and_fine_is_server_side(client, db, world):
    w = world
    borrow = StudentLibraryBorrow(
        institution_id=w["inst"].id, student_member_id=M(w, "a").id, book_title="Maths",
        issued_at=date.today() - timedelta(days=20), due_at=date.today() - timedelta(days=5), status="OVERDUE",
    )
    db.add(borrow)
    db.commit()
    path = url(w, f"/student/library/{borrow.id}/return")
    assert client.post(path, headers=H(client, U(w, "a")), json={"fine_per_day": 0}).status_code == 403
    r = client.post(path, headers=H(client, U(w, "admin")), json={"fine_per_day": 2})
    assert r.status_code == 200, r.text
    assert r.json()["fine_amount"] == 10.0 and r.json()["overdue_days"] == 5
    assert client.post(path, headers=H(client, U(w, "admin")), json={"fine_per_day": 2}).status_code == 409


def test_notice_read_state_is_per_student(client, db, world):
    w = world
    n = CampusNotice(institution_id=w["inst"].id, title="Holiday", body="Closed", category="GENERAL", priority="NORMAL", target_scope="ALL")
    db.add(n)
    db.commit()
    assert client.post(url(w, f"/student/notices/{n.id}/read"), headers=H(client, U(w, "a"))).status_code == 200
    a = client.get(url(w, "/student/notices"), headers=H(client, U(w, "a"))).json()
    b = client.get(url(w, "/student/notices"), headers=H(client, U(w, "b"))).json()
    assert a[0]["is_read"] is True
    assert b[0]["is_read"] is False
    unread_b = client.get(url(w, "/student/notices?is_read=false"), headers=H(client, U(w, "b"))).json()
    assert len(unread_b) == 1


def test_dashboard_endpoint_serves_only_the_caller(client, world):
    w = world
    r = client.get(url(w, "/student/dashboard"), headers=H(client, U(w, "a")))
    assert r.status_code == 200, r.text
    assert client.get(url(w, "/student/dashboard"), headers=H(client, U(w, "teacher"))).status_code == 403


def test_grading_cannot_exceed_max_and_grader_is_the_caller(client, db, world):
    w = world
    batch = InstitutionBatch(institution_id=w["inst"].id, name="BP-A", academic_year="2026-27", max_capacity=0, department="")
    db.add(batch)
    db.flush()
    db.add(InstitutionBatchMember(batch_id=batch.id, member_id=M(w, "teacher").id))  # the teacher's own course
    db.add(CampusLearningCourse(id=7, institution_id=w["inst"].id, batch_id=batch.id, title="Course 7", created_by=U(w, "admin").id))
    db.commit()
    body = {"course_id": 7, "title": "HW", "instructions": "x", "due_at": (date.today() + timedelta(days=3)).isoformat(), "max_marks": 50, "allow_late": False}
    a = client.post(url(w, "/campus-assignments"), headers=H(client, U(w, "teacher")), json=body)
    assert a.status_code == 201, a.text
    aid = a.json()["id"]
    sub = url(w, f"/student/assignments/{aid}/submit")
    # not enrolled -> refused
    assert client.post(sub, headers=H(client, U(w, "a")), json={"file_url": "https://x.test/f.pdf"}).status_code == 403
    db.add(EnrolledCourse(institution_id=w["inst"].id, student_member_id=M(w, "a").id, course_id=7, course_code="C7", title="C", credits=3, faculty_name="F", enrollment_date=date.today()))
    db.commit()
    assert client.post(sub, headers=H(client, U(w, "a")), json={"file_url": "https://x.test/f.pdf"}).status_code == 201
    grade = url(w, f"/student/assignments/{aid}/grade?student_member_id={M(w, 'a').id}")
    assert client.post(grade, headers=H(client, U(w, "teacher")), json={"marks_obtained": 99}).status_code == 422
    ok = client.post(grade, headers=H(client, U(w, "teacher")), json={"marks_obtained": 45, "graded_by": 9999})
    assert ok.status_code == 200, ok.text
    # a graded submission cannot be silently reset by re-submitting
    assert client.post(sub, headers=H(client, U(w, "a")), json={"file_url": "https://x.test/g.pdf"}).status_code == 409


def _published_exam(db, w):
    from datetime import datetime, timezone
    from app.models.campus_operations import CampusTerm
    batch = InstitutionBatch(institution_id=w["inst"].id, name="B1", academic_year="2026-27")
    term = CampusTerm(institution_id=w["inst"].id, name="T1", starts_on=date.today(), ends_on=date.today() + timedelta(days=90))
    db.add_all([batch, term])
    db.flush()
    exam = CampusExam(institution_id=w["inst"].id, term_id=term.id, name="Final", kind="final", status="published",
                      published_at=datetime.now(timezone.utc), created_by=U(w, "admin").id)
    db.add(exam)
    db.flush()
    db.add(CampusExamPaper(exam_id=exam.id, batch_id=batch.id, subject="Maths", max_marks=100, pass_marks=35,
                           starts_at=datetime.now(timezone.utc), duration_minutes=120, room="R1", created_by=U(w, "admin").id))
    db.commit()
    return exam


def test_reevaluation_flow(client, db, world):
    w = world
    exam = _published_exam(db, w)
    path = url(w, "/student/reevaluation-requests")
    body = {"exam_id": exam.id, "subject": "Maths", "reason": "Totals look wrong"}
    r = client.post(path, headers=H(client, U(w, "a")), json=body)
    assert r.status_code == 201, r.text
    rid = r.json()["id"]
    assert r.json()["status"] == "PENDING"
    # a duplicate open request and a subject outside the exam are refused
    assert client.post(path, headers=H(client, U(w, "a")), json=body).status_code == 409
    assert client.post(path, headers=H(client, U(w, "b")), json=dict(body, subject="Chemistry")).status_code == 422
    # students see only their own; staff see all
    assert [x["id"] for x in client.get(path, headers=H(client, U(w, "b"))).json()] == []
    assert [x["id"] for x in client.get(path, headers=H(client, U(w, "a"))).json()] == [rid]
    assert len(client.get(path + "/all", headers=H(client, U(w, "teacher"))).json()) == 1
    assert client.get(path + "/all", headers=H(client, U(w, "a"))).status_code == 403
    # only owner/admin decide, and the fee is set by staff
    review = path + f"/{rid}/review"
    assert client.post(review, headers=H(client, U(w, "a")), json={"status": "APPROVED"}).status_code == 403
    assert client.post(review, headers=H(client, U(w, "teacher")), json={"status": "APPROVED"}).status_code == 403
    ok = client.post(review, headers=H(client, U(w, "admin")), json={"status": "APPROVED", "fee_amount": 300})
    assert ok.status_code == 200 and ok.json()["fee_amount"] == 300.0
    assert client.post(review, headers=H(client, U(w, "admin")), json={"status": "TOTALLY_FAKE"}).status_code == 422


def test_profile_self_service_and_staff_verified_fields(client, world):
    w = world
    mine = url(w, "/student/profile")
    first = client.get(mine, headers=H(client, U(w, "a")))
    assert first.status_code == 200 and first.json()["guardian_name"] == ""
    assert first.json()["id_qr_payload"].endswith(f":{M(w, 'a').id}")
    # the student may update contact and notification preferences only
    r = client.put(mine, headers=H(client, U(w, "a")), json={"phone": "9000000001", "notify_sms": True, "guardian_name": "Hacker", "blood_group": "Z"})
    assert r.status_code == 200, r.text
    assert r.json()["phone"] == "9000000001" and r.json()["notify_sms"] is True
    assert r.json()["guardian_name"] == "" and r.json()["blood_group"] == ""
    # admin writes the verified fields; teachers can read but not write
    other = url(w, f"/student/profile/{M(w, 'a').id}")
    staff = {"guardian_name": "R. Kumar", "guardian_relation": "Father", "guardian_phone": "9000000002", "guardian_verified": True, "blood_group": "O+"}
    assert client.put(other, headers=H(client, U(w, "a")), json=staff).status_code == 403
    assert client.put(other, headers=H(client, U(w, "teacher")), json=staff).status_code == 403
    assert client.put(other, headers=H(client, U(w, "admin")), json=staff).status_code == 200
    assert client.get(other, headers=H(client, U(w, "teacher"))).json()["guardian_name"] == "R. Kumar"
    assert client.get(other, headers=H(client, U(w, "b"))).status_code == 403
    again = client.get(mine, headers=H(client, U(w, "a"))).json()
    assert again["guardian_verified"] is True and again["blood_group"] == "O+"
