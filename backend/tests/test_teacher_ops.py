"""Teacher operations (TC4): roster and progress, notices, marks sheets with locking, bookings, profile and leave."""
import types
from datetime import date, datetime, timedelta, timezone

import pytest

from app.models.campus_exams import CampusExam, CampusExamMark, CampusExamPaper
from app.models.campus_operations import CampusAssessment, CampusAttendance, CampusScore, CampusTerm
from app.models.campus_pilot import CampusEvent
from app.models.campus_staff import CampusLeaveType, CampusSubstitution
from app.models.campus_student import ExamReevalRequest, StudentProfileRecord
from app.models.institution import Institution, InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.services import campus_teacher_profile as profile_svc
from app.services.campus_teacher_roster import bucket_counts

ROOT = "/api/v1/institutions"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
NOW = datetime.now(timezone.utc)


@pytest.fixture
def world(db, make_user, tmp_path, monkeypatch):
    monkeypatch.setattr(profile_svc, "get_settings", lambda: types.SimpleNamespace(UPLOAD_DIR=str(tmp_path)))
    tag = f"{NOW.timestamp():.0f}"
    inst = Institution(name=f"Ops College {tag}", slug=f"ops-{tag}", academic_year="2026-27")
    db.add(inst)
    db.flush()
    u, m = {}, {}
    for key, role, mrole in (("admin", "camp_admin", "admin"), ("t1", "camp_teacher", "teacher"), ("t2", "camp_teacher", "teacher"), ("t3", "camp_teacher", "teacher"),
                             ("s1", "camp_student", "student"), ("s2", "camp_student", "student"), ("s3", "camp_student", "student")):
        u[key] = make_user(role=role, email=f"ops-{key}-{tag}@example.com")
        m[key] = InstitutionMember(institution_id=inst.id, user_id=u[key].id, role=mrole, status="active", department="CSE")
        db.add(m[key])
    db.flush()
    b1 = InstitutionBatch(institution_id=inst.id, name="CSE-A", academic_year="2026-27")
    b2 = InstitutionBatch(institution_id=inst.id, name="ECE-A", academic_year="2026-27")
    db.add_all([b1, b2])
    db.flush()
    for b, keys in ((b1, ("t1", "t3", "s1", "s2")), (b2, ("t2", "s3"))):
        for k in keys:
            db.add(InstitutionBatchMember(batch_id=b.id, member_id=m[k].id))
    # s1: poor attendance (6/10 = 60%), good scores; s2: full attendance, failing scores; s3: other batch
    for i in range(10):
        db.add(CampusAttendance(batch_id=b1.id, member_id=m["s1"].id, day=date(2026, 11, 1) + timedelta(days=i), status="present" if i < 6 else "absent", recorded_by=u["t1"].id))
        db.add(CampusAttendance(batch_id=b1.id, member_id=m["s2"].id, day=date(2026, 11, 1) + timedelta(days=i), status="present", recorded_by=u["t1"].id))
    a = CampusAssessment(batch_id=b1.id, title="Quiz 1", max_score=50, due_on=date(2026, 11, 20), created_by=u["t1"].id)
    db.add(a)
    db.flush()
    db.add_all([CampusScore(assessment_id=a.id, member_id=m["s1"].id, score=45, graded_by=u["t1"].id), CampusScore(assessment_id=a.id, member_id=m["s2"].id, score=10, graded_by=u["t1"].id)])
    term = CampusTerm(institution_id=inst.id, name="Odd", starts_on=date(2026, 7, 1), ends_on=date(2026, 12, 31))
    db.add(term)
    db.flush()
    exam = CampusExam(institution_id=inst.id, term_id=term.id, name="Midterm", kind="midterm", status="scheduled", created_by=u["admin"].id)
    db.add(exam)
    db.flush()
    paper = CampusExamPaper(exam_id=exam.id, batch_id=b1.id, subject="Data Structures", max_marks=100, pass_marks=40, starts_at=NOW + timedelta(days=5), duration_minutes=180, room="H1", created_by=u["admin"].id)
    db.add(paper)
    db.add(StudentProfileRecord(institution_id=inst.id, student_member_id=m["s1"].id, guardian_name="R. Kumar", guardian_relation="Father", guardian_phone="+919800000001", guardian_verified=True))
    for code, quota in (("CL", 12), ("OD", 15)):
        db.add(CampusLeaveType(institution_id=inst.id, academic_year="2026-27", code=code, name=code, annual_quota=quota, created_by=u["admin"].id))
    tomorrow = (NOW + timedelta(days=3)).replace(hour=9, minute=0, second=0, microsecond=0)
    ev = CampusEvent(institution_id=inst.id, batch_id=b1.id, teacher_id=m["t1"].id, title="Data Structures", kind="class", room="R1", starts_at=tomorrow, ends_at=tomorrow + timedelta(hours=1), series="s", created_by=u["admin"].id)
    db.add(ev)
    db.commit()
    return {"inst": inst, "u": u, "m": m, "b1": b1, "b2": b2, "exam": exam, "paper": paper, "event": ev, "term": term}


def H(client, user):
    r = client.post("/api/v1/auth/login", json={"email": user.user_email, "password": "Test@123"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


url = lambda w, p: f"{ROOT}/{w['inst'].id}{p}"  # noqa: E731


def test_histogram_buckets_have_no_gaps():
    pcts = [39.9, 40, 59.9, 60, 74.9, 75, 89.9, 90, 100, 0]
    got = {b["label"]: b["count"] for b in bucket_counts(pcts)}
    assert got == {"90+": 2, "75–89": 2, "60–74": 2, "40–59": 2, "<40": 2}
    assert sum(got.values()) == len(pcts)


def test_roster_drawer_progress_and_scope(client, db, world):
    w = world
    t1, t2 = H(client, w["u"]["t1"]), H(client, w["u"]["t2"])
    assert [b["name"] for b in client.get(url(w, "/teacher/batches"), headers=t1).json()] == ["CSE-A"]
    rows = {r["name"]: r for r in client.get(url(w, f"/teacher/batches/{w['b1'].id}/students"), headers=t1).json()}
    s1, s2 = rows[w["u"]["s1"].display_name], rows[w["u"]["s2"].display_name]
    assert (s1["attendance_pct"], s1["latest_score"], s1["at_risk"]) == (60.0, 90.0, True)  # low attendance only
    assert (s2["attendance_pct"], s2["average"], s2["at_risk"]) == (100.0, 20.0, True)  # failing average only
    assert client.get(url(w, f"/teacher/batches/{w['b1'].id}/students"), headers=t2).status_code == 404
    d = client.get(url(w, f"/teacher/students/{w['m']['s1'].id}/academic"), headers=t1).json()
    assert d["attendance_counts"] == {"present": 6, "absent": 4} and d["guardian"] == {"name": "R. Kumar", "relation": "Father", "phone": "+919800000001", "verified": True}
    assert d["recent_marks"][0]["pct"] == 90.0
    assert client.get(url(w, f"/teacher/students/{w['m']['s1'].id}/academic"), headers=t2).status_code == 404  # another teacher's student
    assert client.get(url(w, f"/teacher/students/{w['m']['s3'].id}/academic"), headers=t1).status_code == 404
    a = client.get(url(w, "/teacher/progress/analytics"), headers=t1).json()
    assert a["student_count"] == 2 and sum(x["count"] for x in a["distribution"]) == a["scored_count"] == 2
    assert {r["name"] for r in a["at_risk"]} == {w["u"]["s1"].display_name, w["u"]["s2"].display_name}
    assert client.get(url(w, f"/teacher/progress/analytics?batch_id={w['b2'].id}"), headers=t1).status_code == 404
    assert client.get(url(w, "/teacher/batches"), headers=H(client, w["u"]["s1"])).status_code == 403


def test_interventions_flow(client, db, world):
    w = world
    t1, t2 = H(client, w["u"]["t1"]), H(client, w["u"]["t2"])
    body = {"student_member_id": w["m"]["s1"].id, "trigger_reason": "Attendance 60%", "notes": "Spoke to parent", "action_plan": "Weekly check-in", "follow_up_on": "2027-01-10"}
    assert client.post(url(w, "/teacher/interventions"), headers=t2, json=body).status_code == 404
    iv = client.post(url(w, "/teacher/interventions"), headers=t1, json=body).json()
    assert iv["status"] == "open"
    P = url(w, f"/teacher/interventions/{iv['id']}")
    assert client.patch(P, headers=t1, json={"status": "in_progress"}).json()["status"] == "in_progress"
    assert client.patch(P, headers=t2, json={"status": "resolved"}).status_code == 404
    assert client.patch(P, headers=t1, json={"status": "resolved"}).json()["status"] == "resolved"
    assert client.patch(P, headers=t1, json={"status": "in_progress"}).status_code == 409
    assert client.get(url(w, f"/teacher/students/{w['m']['s1'].id}/academic"), headers=t1).json()["mentor_notes"][0]["action_plan"] == "Weekly check-in"
    assert len(client.get(url(w, "/teacher/interventions?status=resolved"), headers=t1).json()) == 1
    assert client.get(url(w, "/teacher/interventions"), headers=t2).json() == []


def test_class_notice_reaches_only_its_batch(client, db, world):
    w = world
    t1, t2 = H(client, w["u"]["t1"]), H(client, w["u"]["t2"])
    up = client.post(url(w, "/teacher/notices/upload"), headers=t1, files={"file": ("a.png", PNG)})
    assert up.status_code == 201, up.text
    body = {"batch_id": w["b1"].id, "title": "Lab moved", "body": "Lab is in R2 tomorrow.", "priority": "URGENT", "attachment": up.json()["attachment"]}
    assert client.post(url(w, "/teacher/notices"), headers=t2, json=body).status_code == 404  # not t2's batch
    assert client.post(url(w, "/teacher/notices"), headers=t1, json={**body, "attachment": "javascript:alert(1)"}).status_code == 422
    n = client.post(url(w, "/teacher/notices"), headers=t1, json=body)
    assert n.status_code == 201, n.text
    seen = client.get(url(w, "/pilot/announcements"), headers=H(client, w["u"]["s1"])).json()  # the feed the student portal reads
    assert [x["title"] for x in seen] == ["Lab moved"] and seen[0]["priority"] == "URGENT" and seen[0]["attachment_url"].startswith("notice:")
    assert client.get(url(w, "/pilot/announcements"), headers=H(client, w["u"]["s3"])).json() == []
    name = up.json()["name"]
    assert client.get(url(w, f"/notice-files/{name}"), headers=H(client, w["u"]["s1"])).status_code == 200
    assert client.get(url(w, f"/notice-files/{name}"), headers=H(client, w["u"]["s3"])).status_code == 404
    assert [x["title"] for x in client.get(url(w, "/teacher/notices"), headers=t1).json()] == ["Lab moved"]


def test_marks_sheet_draft_lock_unlock_and_reeval(client, db, world):
    w = world
    t1, t2, adm = H(client, w["u"]["t1"]), H(client, w["u"]["t2"]), H(client, w["u"]["admin"])
    pid = w["paper"].id
    S = url(w, f"/teacher/exam-papers/{pid}/sheet")
    assert client.get(S, headers=t2).status_code == 404
    assert [p["subject"] for p in client.get(url(w, "/teacher/exam-papers"), headers=t1).json()] == ["Data Structures"]
    m1, m2 = w["m"]["s1"].id, w["m"]["s2"].id
    for bad in (101, -1):
        assert client.put(S, headers=t1, json={"entries": [{"member_id": m1, "marks": bad}]}).status_code == 422
    assert client.put(S, headers=t2, json={"entries": []}).status_code == 404
    draft = client.put(S, headers=t1, json={"entries": [{"member_id": m1, "marks": 72.5, "remarks": "good"}, {"member_id": m2}]}).json()  # blank row is skipped
    assert draft["paper"]["marked_count"] == 1 and not draft["paper"]["locked"]
    assert client.put(S, headers=t1, json={"entries": [{"member_id": m1, "marks": 72.5}], "submit": True}).status_code == 422  # s2 has nothing yet
    done = client.put(S, headers=t1, json={"entries": [{"member_id": m1, "marks": 72.5}, {"member_id": m2, "absent": True}], "submit": True}).json()
    assert done["paper"]["locked"] and done["paper"]["marked_count"] == 2
    assert client.put(S, headers=t1, json={"entries": [{"member_id": m1, "marks": 80}]}).status_code == 409  # locked
    legacy = f"{ROOT}/{w['inst'].id}/exams/{w['exam'].id}/papers/{pid}/marks"
    assert client.put(legacy, headers=t1, json={"entries": [{"member_id": m1, "marks": 80}]}).status_code == 409
    assert client.get(legacy, headers=t2).status_code == 404  # the legacy grid no longer lets any teacher read any batch
    assert client.post(url(w, f"/teacher/exam-papers/{pid}/unlock"), headers=t1).status_code == 403
    assert client.post(url(w, f"/teacher/exam-papers/{pid}/unlock"), headers=adm).json()["paper"]["locked"] is False
    assert client.put(S, headers=t1, json={"entries": [{"member_id": m1, "marks": 80}]}).status_code == 200
    # re-evaluation: only the teacher of that batch sees and reviews it
    r = ExamReevalRequest(institution_id=w["inst"].id, student_member_id=m1, exam_id=w["exam"].id, subject="Data Structures", reason="Q3 unmarked", status="PENDING")
    db.add(r)
    db.commit()
    got = client.get(url(w, "/teacher/reevaluations"), headers=t1).json()
    assert got[0]["original_marks"] == 80 and got[0]["max_marks"] == 100
    assert client.get(url(w, "/teacher/reevaluations"), headers=t2).json() == []
    RV = url(w, f"/teacher/reevaluations/{r.id}/review")
    assert client.post(RV, headers=t1, json={"outcome": "revise", "revised_marks": 90}).status_code == 422  # remark required
    assert client.post(RV, headers=t1, json={"outcome": "revise", "revised_marks": 101, "remark": "x"}).status_code == 422
    ok = client.post(RV, headers=t1, json={"outcome": "revise", "revised_marks": 87.5, "remark": "Q3 re-added"}).json()
    assert (ok["status"], ok["revised_marks"]) == ("COMPLETED", 87.5)
    db.expire_all()
    assert db.query(CampusExamMark).filter_by(paper_id=pid, member_id=m1).one().marks == 87.5
    assert client.post(RV, headers=t1, json={"outcome": "reject", "remark": "again"}).status_code == 409


def test_invigilation_roster(client, db, world):
    w = world
    t1, t3, adm = H(client, w["u"]["t1"]), H(client, w["u"]["t3"]), H(client, w["u"]["admin"])
    P = url(w, f"/teacher/exam-papers/{w['paper'].id}/invigilators")
    rep = (NOW + timedelta(days=5, minutes=-30)).isoformat()
    assert client.post(P, headers=t1, json={"member_id": w["m"]["t1"].id, "reporting_at": rep}).status_code == 403
    assert client.post(P, headers=adm, json={"member_id": w["m"]["t1"].id, "hall": "H1", "reporting_at": (NOW + timedelta(days=6)).isoformat()}).status_code == 422
    assert client.post(P, headers=adm, json={"member_id": w["m"]["t1"].id, "hall": "H1", "reporting_at": rep}).status_code == 201
    assert client.post(P, headers=adm, json={"member_id": w["m"]["t1"].id, "hall": "H1", "reporting_at": rep}).status_code == 409
    duty = client.get(url(w, "/teacher/invigilation"), headers=t1).json()
    assert [(d["subject"], d["hall"]) for d in duty] == [("Data Structures", "H1")]
    assert client.get(url(w, "/teacher/invigilation"), headers=t3).json() == []


def test_room_booking_rejects_overlaps_and_needs_approval(client, db, world):
    w = world
    t1, t2, adm = H(client, w["u"]["t1"]), H(client, w["u"]["t2"]), H(client, w["u"]["admin"])
    lab = client.post(url(w, "/rooms"), headers=adm, json={"name": "Lab 1", "kind": "LAB", "capacity": 40}).json()["id"]
    hall = client.post(url(w, "/rooms"), headers=adm, json={"name": "Hall A", "kind": "SEMINAR_HALL", "capacity": 200}).json()["id"]
    assert client.post(url(w, "/rooms"), headers=t1, json={"name": "Xy", "kind": "LAB"}).status_code == 403
    start = (NOW + timedelta(days=2)).replace(hour=10, minute=0, second=0, microsecond=0)
    at = lambda h, mins=0: (start + timedelta(hours=h, minutes=mins)).isoformat()  # noqa: E731
    B = url(w, "/teacher/room-bookings")
    one = client.post(B, headers=t1, json={"room_id": lab, "starts_at": at(0), "ends_at": at(2), "purpose": "Lab"})
    assert one.status_code == 201 and one.json()["status"] == "approved"
    for s, e in ((0, 1), (1, 3), (-1, 1), (0, 2)):  # inside, tail overlap, head overlap, identical
        r = client.post(B, headers=t2, json={"room_id": lab, "starts_at": at(s), "ends_at": at(e)})
        assert r.status_code == 409, (s, e, r.text)
    assert client.post(B, headers=t2, json={"room_id": lab, "starts_at": at(2), "ends_at": at(3)}).status_code == 201  # back to back is fine
    chk = f"/teacher/rooms/check?room_id={lab}&starts_at={at(1)}&ends_at={at(2)}"
    assert client.get(url(w, chk).replace("+00:00", "%2B00:00"), headers=t2).json()["available"] is False
    assert client.post(B, headers=t1, json={"room_id": lab, "starts_at": at(5), "ends_at": at(4)}).status_code == 422
    assert client.post(B, headers=t1, json={"room_id": lab, "starts_at": at(0), "ends_at": at(12)}).status_code == 422
    past = (NOW - timedelta(days=1)).isoformat()
    assert client.post(B, headers=t1, json={"room_id": lab, "starts_at": past, "ends_at": (NOW - timedelta(hours=20)).isoformat()}).status_code == 422
    # cancelling frees the slot
    assert client.post(url(w, f"/teacher/room-bookings/{one.json()['id']}/cancel"), headers=t2).status_code == 404
    assert client.post(url(w, f"/teacher/room-bookings/{one.json()['id']}/cancel"), headers=t1).json()["status"] == "cancelled"
    assert client.post(B, headers=t2, json={"room_id": lab, "starts_at": at(0), "ends_at": at(1)}).status_code == 201
    # a seminar hall waits for approval, still holds the slot, and approval is recorded
    ph = client.post(B, headers=t1, json={"room_id": hall, "starts_at": at(0), "ends_at": at(1)}).json()
    assert ph["status"] == "pending"
    assert client.post(B, headers=t2, json={"room_id": hall, "starts_at": at(0), "ends_at": at(1)}).status_code == 409
    D = url(w, f"/room-bookings/{ph['id']}/decide")
    assert client.post(D, headers=t1, json={"approve": True}).status_code == 403
    assert client.post(D, headers=adm, json={"approve": True}).json()["status"] == "approved"
    assert client.post(D, headers=adm, json={"approve": False}).status_code == 409
    assert {b["status"] for b in client.get(B, headers=t1).json()} == {"cancelled", "approved"}
    assert len(client.get(url(w, "/teacher/rooms?kind=LAB"), headers=t1).json()) == 1


def test_library_profile_and_leave_handover(client, db, world):
    w = world
    t1, t2, t3, adm = (H(client, w["u"][k]) for k in ("t1", "t2", "t3", "admin"))
    assert client.post(url(w, "/teacher/library/reservations"), headers=t1, json={"book_title": "Operating Systems"}).status_code == 201
    assert client.post(url(w, "/teacher/library/reservations"), headers=t1, json={"book_title": "operating systems"}).status_code == 409
    assert client.get(url(w, "/teacher/library"), headers=t1).json()["reservations"][0]["status"] == "PENDING"
    # profile
    p = client.get(url(w, "/teacher/profile"), headers=t1).json()
    assert p["workload"]["course_count"] == 0 and p["employee_id"].startswith("EMP-") and p["notifications"]["email"] is True
    assert client.patch(url(w, "/teacher/profile"), headers=t1, json={"phone": "bad<script>"}).status_code == 422
    q = client.patch(url(w, "/teacher/profile"), headers=t1, json={"phone": "+91 98765 43210", "office_hours": "Mon 2-4 pm", "notify_digest": True}).json()
    assert (q["phone"], q["office_hours"], q["notifications"]["digest"]) == ("+91 98765 43210", "Mon 2-4 pm", True)
    # leave: affected slots list free colleagues; t2 teaches elsewhere so is free, t1 is not a candidate for own class
    day = (NOW + timedelta(days=3)).date().isoformat()
    slots = client.get(url(w, f"/teacher/leave/slots?starts_on={day}&ends_on={day}"), headers=t1).json()
    assert len(slots) == 1 and w["m"]["t1"].id not in {c["member_id"] for c in slots[0]["candidates"]}
    cands = {c["member_id"] for c in slots[0]["candidates"]}
    assert {w["m"]["t2"].id, w["m"]["t3"].id} <= cands and w["m"]["admin"].id not in cands
    types = {t["code"]: t["id"] for t in client.get(url(w, "/staff/leave/types"), headers=t1).json()["types"]}
    body = {"type_id": types["CL"], "starts_on": day, "ends_on": day, "note": "Conference"}
    ev = w["event"].id
    assert client.post(url(w, "/teacher/leave"), headers=t1, json={**body, "handovers": [{"event_id": ev, "member_id": w["m"]["t1"].id}]}).status_code == 422
    assert client.post(url(w, "/teacher/leave"), headers=t1, json={**body, "handovers": [{"event_id": 999999, "member_id": w["m"]["t2"].id}]}).status_code == 422
    made = client.post(url(w, "/teacher/leave"), headers=t1, json={**body, "handovers": [{"event_id": ev, "member_id": w["m"]["t2"].id}]})
    assert made.status_code == 201, made.text
    assert (made.json()["handover_count"], made.json()["classes_affected"]) == (1, 1)
    assert db.query(CampusSubstitution).count() == 0  # nothing reaches the admin lists before approval
    assert client.get(url(w, "/staff/leave/balances"), headers=t1).status_code == 200
    ok = client.post(url(w, f"/staff/leave/{made.json()['id']}/approve"), headers=adm, json={"note": "", "override": False})
    assert ok.status_code == 200, ok.text
    db.expire_all()
    sub = db.query(CampusSubstitution).one()
    assert (sub.status, sub.substitute_member_id) == ("assigned", w["m"]["t2"].id)
