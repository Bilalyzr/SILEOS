"""Teacher courses workspace: syllabus tracker, material publisher, assignment & grading desk."""
import types
from datetime import date, datetime, timedelta, timezone

import pytest

from app.models.campus_operations import CampusLearningCourse
from app.models.campus_student import EnrolledCourse
from app.models.institution import Institution, InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.services import campus_teacher_courses as svc

ROOT = "/api/v1/institutions"
PDF = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n" + b"x" * 200


@pytest.fixture
def world(db, make_user, tmp_path, monkeypatch):
    monkeypatch.setattr(svc, "get_settings", lambda: types.SimpleNamespace(UPLOAD_DIR=str(tmp_path)))
    tag = f"{datetime.now().timestamp():.0f}"
    inst = Institution(name=f"Desk College {tag}", slug=f"desk-{tag}", academic_year="2026-27")
    db.add(inst)
    db.flush()
    mem, users = {}, {}
    for key, role, mrole in (
        ("admin", "camp_admin", "admin"), ("t1", "camp_teacher", "teacher"), ("t2", "camp_teacher", "teacher"),
        ("s1", "camp_student", "student"), ("s2", "camp_student", "student"), ("s3", "camp_student", "student"),
    ):
        u = make_user(role=role, email=f"desk-{key}-{tag}@example.com")
        m = InstitutionMember(institution_id=inst.id, user_id=u.id, role=mrole, status="active", department="")
        db.add(m)
        db.flush()
        users[key], mem[key] = u, m
    b1 = InstitutionBatch(institution_id=inst.id, name="CSE-A", academic_year="2026-27")
    b2 = InstitutionBatch(institution_id=inst.id, name="ECE-A", academic_year="2026-27")
    db.add_all([b1, b2])
    db.flush()
    for b, keys in ((b1, ("t1", "s1", "s2")), (b2, ("t2", "s3"))):
        for k in keys:
            db.add(InstitutionBatchMember(batch_id=b.id, member_id=mem[k].id))
    course = CampusLearningCourse(institution_id=inst.id, batch_id=b1.id, title="Data Structures", created_by=users["admin"].id)
    other = CampusLearningCourse(institution_id=inst.id, batch_id=b2.id, title="Signals", created_by=users["admin"].id)
    db.add_all([course, other])
    db.flush()
    for k in ("s1", "s2"):
        db.add(EnrolledCourse(institution_id=inst.id, student_member_id=mem[k].id, course_id=course.id,
                              course_code="CS201", title="Data Structures", enrollment_date=date.today()))
    db.commit()
    return {"inst": inst, "u": users, "m": mem, "course": course, "other": other, "b1": b1}


def H(client, user):
    r = client.post("/api/v1/auth/login", json={"email": user.user_email, "password": "Test@123"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


url = lambda w, p: f"{ROOT}/{w['inst'].id}{p}"  # noqa: E731


def test_courses_scope_and_syllabus_sync(client, db, world):
    w = world
    t1, t2, s1 = (H(client, w["u"][k]) for k in ("t1", "t2", "s1"))
    rows = client.get(url(w, "/teacher/courses"), headers=t1).json()
    assert [(r["course_code"], r["enrolled_count"], r["batch_name"]) for r in rows] == [("CS201", 2, "CSE-A")]
    assert [r["course_name"] for r in client.get(url(w, "/teacher/courses"), headers=t2).json()] == ["Signals"]
    assert len(client.get(url(w, "/teacher/courses"), headers=H(client, w["u"]["admin"])).json()) == 2
    assert client.get(url(w, "/teacher/courses"), headers=s1).status_code == 403

    cid = w["course"].id
    add = url(w, f"/teacher/courses/{cid}/syllabus-units")
    assert client.post(add, headers=t2, json={"title": "x"}).status_code == 404  # another batch's course
    u1 = client.post(add, headers=t1, json={"title": "Arrays", "topics": ["Lists", " ", "Stacks"]}).json()
    u2 = client.post(add, headers=t1, json={"title": "Trees"}).json()
    assert (u1["unit_no"], u2["unit_no"], u1["topics"]) == (1, 2, ["Lists", "Stacks"])
    done = client.post(url(w, f"/teacher/syllabus-units/{u1['id']}/complete"), headers=t1, json={"completed": True}).json()
    assert done["is_completed"] and done["completed_at"]
    row = client.get(url(w, "/teacher/courses"), headers=t1).json()[0]
    assert (row["syllabus_completed_units"], row["syllabus_total_units"], row["syllabus_pct"]) == (1, 2, 50)
    db.expire_all()
    ec = db.query(EnrolledCourse).filter_by(course_id=cid).first()
    assert (ec.syllabus_completed_units, ec.syllabus_total_units, ec.syllabus_pct) == (1, 2, 50.0)  # camp_student view in step
    client.post(url(w, f"/teacher/syllabus-units/{u1['id']}/complete"), headers=t1, json={"completed": False})
    assert client.get(url(w, "/teacher/syllabus-units"), headers=t1).json()[0]["is_completed"] is False


def test_materials_publish_draft_and_upload(client, db, world):
    w = world
    t1, s1 = H(client, w["u"]["t1"]), H(client, w["u"]["s1"])
    cid = w["course"].id
    unit = client.post(url(w, f"/teacher/courses/{cid}/syllabus-units"), headers=t1, json={"title": "Arrays"}).json()
    body = {"course_id": cid, "unit_id": unit["id"], "title": "Slides 1", "material_type": "LINK", "file_url": "https://example.com/a"}
    assert client.post(url(w, "/teacher/materials"), headers=t1, json={**body, "file_url": "javascript:alert(1)"}).status_code == 422
    assert client.post(url(w, "/teacher/materials"), headers=t1, json={**body, "unit_id": 99999}).status_code == 422
    live = client.post(url(w, "/teacher/materials"), headers=t1, json=body).json()
    draft = client.post(url(w, "/teacher/materials"), headers=t1, json={**body, "title": "Draft", "publish_immediately": False}).json()
    assert live["published"] and not draft["published"] and live["unit_no"] == 1
    seen = client.get(url(w, f"/student/courses/{cid}/materials"), headers=s1).json()
    assert [m["title"] for m in seen] == ["Slides 1"]  # drafts stay hidden from students
    client.patch(url(w, f"/teacher/materials/{draft['id']}"), headers=t1, json={"published": True})
    assert len(client.get(url(w, f"/student/courses/{cid}/materials"), headers=s1).json()) == 2
    # unit with material cannot be deleted; material can
    assert client.delete(url(w, f"/teacher/syllabus-units/{unit['id']}"), headers=t1).status_code == 409
    assert client.delete(url(w, f"/teacher/materials/{draft['id']}"), headers=t1).status_code == 204
    # real upload, type sniffed from bytes; an executable is refused; the enrolled student can open it
    bad = client.post(url(w, "/teacher/materials/upload"), headers=t1, files={"file": ("a.pdf", b"MZ" + b"0" * 50)})
    assert bad.status_code == 415
    up = client.post(url(w, "/teacher/materials/upload"), headers=t1, files={"file": ("n.pdf", PDF)})
    assert up.status_code == 201, up.text
    m = client.post(url(w, "/teacher/materials"), headers=t1, json={**body, "title": "Notes", "material_type": "PDF", "file_url": up.json()["file_url"]}).json()
    name = m["file_url"][9:]
    assert client.get(url(w, f"/course-materials/files/{name}"), headers=s1).status_code == 200
    assert client.get(url(w, f"/course-materials/files/{name}"), headers=H(client, w["u"]["s3"])).status_code == 404


def test_assignment_lifecycle_grading_and_counters(client, db, world):
    w = world
    t1, t2, s1, s2 = (H(client, w["u"][k]) for k in ("t1", "t2", "s1", "s2"))
    cid, bid = w["course"].id, w["b1"].id
    due = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()
    body = {"course_id": cid, "batch_id": bid, "title": "Lab 1", "instructions": "Do it", "due_at": due, "max_marks": 20, "allow_late": False}
    P = url(w, "/teacher/assignments")
    assert client.post(P, headers=t1, json={**body, "max_marks": 0}).status_code == 422
    assert client.post(P, headers=t1, json={**body, "due_at": "2020-01-01T00:00:00Z"}).status_code == 422
    assert client.post(P, headers=t2, json=body).status_code == 404
    assert client.post(P, headers=t1, json={**body, "batch_id": w["other"].batch_id}).status_code == 422
    draft = client.post(P, headers=t1, json={**body, "save_as_draft": True}).json()
    assert draft["status"] == "DRAFT" and draft["total_students"] == 2
    assert client.get(url(w, "/student/assignments"), headers=s1).json() == []  # draft hidden
    pub = client.post(url(w, f"/teacher/assignments/{draft['id']}/status"), headers=t1, json={"status": "PUBLISHED"}).json()
    aid = pub["id"]
    assert pub["status"] == "PUBLISHED"
    assert client.post(url(w, f"/student/assignments/{aid}/submit"), headers=s1, json={"file_url": "https://x.example/a", "student_note": "done"}).status_code == 201
    assert client.post(url(w, f"/student/assignments/{aid}/submit"), headers=s2, json={"student_note": "mine"}).status_code == 201
    first = client.get(P, headers=t1).json()[0]
    assert (first["submitted_count"], first["graded_count"], first["total_students"]) == (2, 0, 2)
    G = lambda sid: url(w, f"/teacher/assignments/{aid}/submissions/{sid}/grade")  # noqa: E731
    m1, m2, m3 = (w["m"][k].id for k in ("s1", "s2", "s3"))
    for bad in (-1, 20.5, 1e9):
        assert client.post(G(m1), headers=t1, json={"marks_obtained": bad}).status_code == 422
    assert client.post(G(m1), headers=t1, json={"action": "grade"}).status_code == 422
    assert client.post(G(m3), headers=t1, json={"marks_obtained": 5}).status_code == 404  # not on this roster
    assert client.post(G(m1), headers=t2, json={"marks_obtained": 5}).status_code == 404
    ok = client.post(G(m1), headers=t1, json={"marks_obtained": 17.5, "feedback": "Good"}).json()
    assert ok["submission"]["status"] == "GRADED" and ok["submission"]["marks_obtained"] == 17.5
    assert ok["counters"] == {"total_students": 2, "submitted_count": 2, "graded_count": 1}
    assert client.post(G(m2), headers=t1, json={"action": "return"}).status_code == 422  # feedback required
    ret = client.post(G(m2), headers=t1, json={"action": "return", "feedback": "Add the proof"}).json()
    assert ret["submission"]["status"] == "RETURNED_FOR_REVISION"
    sub = {r["student_id"]: r for r in client.get(url(w, f"/teacher/assignments/{aid}/submissions"), headers=t1).json()["submissions"]}
    assert sub[m1]["status"] == "GRADED" and sub[m2]["status"] == "RETURNED_FOR_REVISION"
    mine = client.get(url(w, "/student/assignments"), headers=s1).json()[0]["submission"]
    assert mine["marks_obtained"] == 17.5
    assert client.get(url(w, "/student/assignments"), headers=s2).json()[0]["submission"]["needs_revision"] is True
    # student resubmits the returned work; it shows as submitted again
    assert client.post(url(w, f"/student/assignments/{aid}/submit"), headers=s2, json={"student_note": "fixed"}).status_code == 201
    sub = {r["student_id"]: r for r in client.get(url(w, f"/teacher/assignments/{aid}/submissions"), headers=t1).json()["submissions"]}
    assert sub[m2]["status"] == "SUBMITTED"
    # closing blocks further submissions
    assert client.post(url(w, f"/teacher/assignments/{aid}/status"), headers=t1, json={"status": "CLOSED"}).json()["status"] == "CLOSED"
    assert client.post(url(w, f"/student/assignments/{aid}/submit"), headers=s2, json={"student_note": "late"}).status_code == 409
    assert client.get(url(w, "/teacher/assignments?status=CLOSED"), headers=t1).json()[0]["id"] == aid
    assert client.get(url(w, "/teacher/assignments?status=BOGUS"), headers=t1).status_code == 422


def test_teacher_home_routes_work_for_a_teacher_with_a_batch(client, db, world):
    """/teacher/today, /attendance and /progress filter on columns this phase touched; a batch-less teacher hid breakage."""
    from app.models.campus_student import LeaveRequestStatus, LeaveType, StudentLeaveRequest
    w = world
    db.add(StudentLeaveRequest(institution_id=w["inst"].id, student_member_id=w["m"]["s1"].id, leave_type=LeaveType.ON_DUTY_EVENT,
                               from_date=date.today(), to_date=date.today(), reason="Hackathon", status=LeaveRequestStatus.PENDING))
    db.commit()
    t1 = H(client, w["u"]["t1"])
    for path in ("today", "attendance"):  # /progress uses a Postgres-only row count; verified on the live database
        r = client.get(url(w, f"/teacher/{path}"), headers=t1)
        assert r.status_code == 200, (path, r.text)
    assert any(a["kind"] == "od_approval" for a in client.get(url(w, "/teacher/today"), headers=t1).json()["actions"])
    assert client.get(url(w, "/teacher/today"), headers=H(client, w["u"]["admin"])).status_code == 403
