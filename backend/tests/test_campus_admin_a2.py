"""Phase A2: admissions desk, people and certificate desk, promotion, staff onboarding, workload and the leave queue."""
from datetime import date, datetime, time, timedelta, timezone

from app.models.admissions import AdmissionDocument
from app.models.campus_admin import CampusMasterSlot
from app.models.campus_staff import CampusLeaveRequest, CampusLeaveType
from app.models.campus_student import ServiceRequestStatus, ServiceRequestType, StudentServiceRequest
from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.user import User
from tests.test_campus_admin_a1 import ROOT, _application, _h, _slot, _url, world  # noqa: F401  (world is a fixture)


def _admin(client, w):
    return _h(client, w["users"]["admin"])


# ------------------------------------------------------------ admissions desk
def test_application_walks_the_pipeline_and_enrolls_with_a_roll_number(client, db, world):
    w, h = world, _admin(client, world)
    app = _application(db, w, stage="draft", tuition_amount=None)
    db.add(AdmissionDocument(application_id=app.id, kind="id", label="ID proof", required=True, status="pending"))
    db.commit()
    url = lambda p="": _url(w, f"/applications/{app.id}{p}")
    assert client.get(url(), headers=h).json()["stage"] == "INQUIRY"
    assert client.post(url("/advance"), headers=h, json={"action": "next"}).json()["stage"] == "APPLIED"
    # documents block the next step until verified
    assert client.post(url("/advance"), headers=h, json={"action": "next"}).status_code == 409
    doc = client.get(url(), headers=h).json()["documents"][0]
    assert client.put(url(f"/documents/{doc['id']}"), headers=h, json={"status": "rejected"}).status_code == 422
    checked = client.put(url(f"/documents/{doc['id']}"), headers=h, json={"status": "verified"}).json()
    assert checked["documents"][0]["status"] == "verified" and checked["stage"] == "DOCS_VERIFIED"  # the pill follows the checklist
    # shortlisting needs a score; the offer needs a fee
    assert client.post(url("/advance"), headers=h, json={"action": "next"}).status_code == 409
    assert client.put(url("/score"), headers=h, json={"score": 88.5}).json()["entrance_score"] == 88.5
    assert client.post(url("/advance"), headers=h, json={"action": "next"}).json()["stage"] == "SHORTLISTED"
    assert client.post(url("/advance"), headers=h, json={"action": "next"}).status_code == 409
    client.put(url("/offer-fee"), headers=h, json={"amount": 60000})
    sent = client.post(url("/advance"), headers=h, json={"action": "next"}).json()
    assert sent["stage"] == "OFFER_SENT" and sent["can_enroll"] is False
    assert client.post(_url(w, f"/applications/{app.id}/enroll"), headers=h, json={"batch_id": w["batch"].id}).status_code == 409
    assert client.post(url("/advance"), headers=h, json={"action": "accept_offer"}).json()["can_enroll"] is True
    done = client.post(_url(w, f"/applications/{app.id}/enroll"), headers=h, json={"batch_id": w["batch"].id, "admission_fee": 1000})
    assert done.status_code == 201 and done.json()["roll_no"] == "CSEA-001"
    log = client.get(_url(w, "/enrollments"), headers=h).json()
    assert log[0]["roll_no"] == "CSEA-001" and log[0]["batch"] == "CSE-A" and log[0]["invoice_status"] != "NONE" and log[0]["balance_due"] == 61000
    quota = client.get(_url(w, "/seat-quotas"), headers=h).json()[0]
    assert quota["capacity"] == 100 and quota["filled"] == 1 and quota["enrolled"] == 1


def test_reject_and_waitlist_need_a_reason(client, db, world):
    w, h = world, _admin(client, world)
    app = _application(db, w, stage="submitted")
    u = _url(w, f"/applications/{app.id}/advance")
    assert client.post(u, headers=h, json={"action": "waitlist"}).status_code == 422
    assert client.post(u, headers=h, json={"action": "reject", "reason": "Incomplete"}).json()["stage"] == "REJECTED"


def test_desk_is_for_admins_only(client, db, world):
    w = world
    app = _application(db, w)
    for role in ("teacher", "finance", "student"):
        h = _h(client, w["users"][role])
        assert client.get(_url(w, "/seat-quotas"), headers=h).status_code == 403
        assert client.post(_url(w, f"/applications/{app.id}/advance"), headers=h, json={"action": "next"}).status_code == 403
        assert client.get(_url(w, "/students"), headers=h).status_code == 403
        assert client.get(_url(w, "/service-requests"), headers=h).status_code == 403


# ---------------------------------------------------------------------- people
def test_directory_detail_and_profile_edit(client, db, world):
    w, h = world, _admin(client, world)
    s = w["members"]["student"]
    db.add(InstitutionBatchMember(batch_id=w["batch"].id, member_id=s.id, roll_no="CSEA-001"))
    db.commit()
    rows = client.get(_url(w, "/students"), headers=h).json()
    me = next(r for r in rows if r["member_id"] == s.id)
    assert me["batch"] == "CSE-A" and me["roll_no"] == "CSEA-001" and me["finance_clearance"] == "CLEAR" and me["hostel"] is False
    saved = client.put(_url(w, f"/students/{s.id}/profile"), headers=h, json={"guardian_name": "R. Rao", "guardian_phone": "+919876543210", "guardian_verified": True, "medical_notes": "Asthma"})
    assert saved.status_code == 200 and saved.json()["profile"]["guardian_verified"] is True
    detail = client.get(_url(w, f"/students/{s.id}"), headers=h).json()
    assert detail["profile"]["medical_notes"] == "Asthma" and "attendance_pct" in detail["academic"]
    assert client.get(_url(w, f"/students/{w['members']['teacher'].id}"), headers=h).status_code == 404  # a teacher is not a student


def test_csv_import_validates_first_and_writes_all_or_nothing(client, db, world):
    w, h = world, _admin(client, world)
    good = {"full_name": "Meena K", "email": "meena@example.com", "batch": "CSE-A"}
    bad = [good, {"full_name": "", "email": "nope", "batch": "XYZ"}, {"full_name": "Dup", "email": "meena@example.com", "batch": ""}, {"full_name": "Exists", "email": "a1-student@example.com", "batch": ""}]
    preview = client.post(_url(w, "/students/import"), headers=h, json={"rows": bad, "dry_run": True}).json()
    assert preview["invalid"] == 3 and preview["valid"] == 1 and preview["report"][0]["ok"] is True
    assert any("does not exist" in p for p in preview["report"][1]["problems"])
    # a file with any bad row writes nothing, even when not a dry run
    assert client.post(_url(w, "/students/import"), headers=h, json={"rows": bad, "dry_run": False}).json()["created"] == []
    assert db.query(User).filter_by(user_email="meena@example.com").count() == 0
    ok = client.post(_url(w, "/students/import"), headers=h, json={"rows": [good, {"full_name": "Ravi S", "email": "ravi@example.com", "batch": ""}], "dry_run": False}).json()
    assert len(ok["created"]) == 2 and ok["created"][0]["roll_no"] == "CSEA-001" and ok["created"][0]["temporary_password"]
    assert db.query(User).filter_by(user_email="meena@example.com").one().role == "camp_student"
    # capacity (2 seats) is enforced across the file
    full = [{"full_name": f"S{i}", "email": f"s{i}@example.com", "batch": "CSE-A"} for i in range(3)]
    over = client.post(_url(w, "/students/import"), headers=h, json={"rows": full, "dry_run": True}).json()
    assert over["invalid"] >= 1 and any("full" in p for r in over["report"] for p in r["problems"])


def test_certificate_desk_flow_and_pdf(client, db, world):
    w, h = world, _admin(client, world)
    req = StudentServiceRequest(institution_id=w["inst"].id, student_member_id=w["members"]["student"].id, request_type=ServiceRequestType.BONAFIDE, purpose="Bank loan", status=ServiceRequestStatus.SUBMITTED)
    grievance = StudentServiceRequest(institution_id=w["inst"].id, student_member_id=w["members"]["student"].id, request_type=ServiceRequestType.GRIEVANCE, purpose="Hostel food", status=ServiceRequestStatus.SUBMITTED)
    db.add_all([req, grievance])
    db.commit()
    move = lambda rid, to, remark="": client.post(_url(w, f"/service-requests/{rid}/move"), headers=h, json={"to": to, "remark": remark})
    assert [r["request_type"] for r in client.get(_url(w, "/service-requests?request_type=BONAFIDE"), headers=h).json()] == ["BONAFIDE"]
    assert move(req.id, "READY").status_code == 409  # must be reviewed first
    assert move(req.id, "IN_REVIEW").json()["status"] == "IN_REVIEW"
    assert client.get(_url(w, f"/service-requests/{req.id}/certificate.pdf"), headers=h).status_code == 409  # not ready yet
    ready = move(req.id, "READY").json()
    assert ready["status"] == "READY" and ready["document_url"].endswith("certificate.pdf")
    pdf = client.get(_url(w, f"/service-requests/{req.id}/certificate.pdf"), headers=h)
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF") and pdf.headers["content-type"] == "application/pdf"
    assert move(req.id, "REJECTED", "x").status_code == 409  # decided requests are final
    assert move(grievance.id, "REJECTED").status_code == 422
    assert move(grievance.id, "REJECTED", "Not a campus matter").json()["status"] == "REJECTED"
    # the student sees the outcome on /student/requests
    mine = client.get(f"{ROOT}/{w['inst'].id}/student/service-requests", headers=_h(client, w["users"]["student"])).json()
    assert {r["id"]: r["status"] for r in mine}[req.id] == "READY"


def test_promotion_moves_students_keeps_detained_and_respects_capacity(client, db, world):
    w, h = world, _admin(client, world)
    inst = w["inst"]
    target = InstitutionBatch(institution_id=inst.id, name="CSE-B", academic_year="2027-28", max_capacity=1)
    db.add(target)
    db.commit()
    s1, s2 = w["members"]["student"], w["members"]["student2"]
    db.add_all([InstitutionBatchMember(batch_id=w["batch"].id, member_id=s1.id, roll_no="CSEA-001"), InstitutionBatchMember(batch_id=w["batch"].id, member_id=s2.id, roll_no="CSEA-002")])
    db.commit()
    body = {"source_batch_id": w["batch"].id, "target_batch_id": target.id, "exclude_member_ids": []}
    assert client.post(_url(w, "/promotions"), headers=h, json={**body, "dry_run": False}).status_code == 409  # 2 students, 1 seat
    body["exclude_member_ids"] = [s2.id]  # s2 is detained
    preview = client.post(_url(w, "/promotions"), headers=h, json=body).json()
    assert preview["moving"] == 1 and preview["detained"] == 1 and preview["dry_run"] is True
    assert db.query(InstitutionBatchMember).filter_by(batch_id=target.id).count() == 0  # a preview writes nothing
    done = client.post(_url(w, "/promotions"), headers=h, json={**body, "dry_run": False})
    assert done.status_code == 200, done.text
    db.expire_all()
    assert db.query(InstitutionBatchMember).filter_by(batch_id=target.id, member_id=s1.id).one().roll_no == "CSEB-001"
    assert db.query(InstitutionBatchMember).filter_by(batch_id=w["batch"].id, member_id=s2.id).count() == 1
    assert db.get(InstitutionBatch, target.id).current_strength == 1 and db.get(InstitutionBatch, w["batch"].id).status == "ACTIVE"
    assert client.post(_url(w, "/promotions"), headers=h, json={"source_batch_id": 1, "target_batch_id": 1}).status_code == 422
    assert client.post(_url(w, "/promotions"), headers=h, json={**body, "exclude_member_ids": [w["members"]["teacher"].id]}).status_code == 422


# ------------------------------------------------------------------- staff HR
def test_admin_cannot_see_or_assign_superadmin_when_onboarding(client, db, world):
    w = world
    admin_h, owner_h = _admin(client, w), _h(client, w["users"]["owner"])
    roles = client.get(_url(w, "/staff-roles"), headers=admin_h).json()
    assert "superadmin" not in roles and "camp_superadmin" not in roles and "admin" not in roles and "teacher" in roles  # admin mints no other admin
    assert "admin" in client.get(_url(w, "/staff-roles"), headers=owner_h).json()
    assert not any("super" in r for r in client.get(_url(w, "/staff-roles"), headers=owner_h).json())
    body = lambda role, email: {"full_name": "New Person", "email": email, "role": role, "profile": {"designation": "Lecturer", "staff_type": "TEACHING", "emp_code": "E-9"}}
    for role in ("superadmin", "camp_superadmin", "admin", "owner"):
        r = client.post(_url(w, "/staff"), headers=admin_h, json=body(role, f"{role}@example.com"))
        assert r.status_code in (403, 422), (role, r.status_code)
        assert db.query(User).filter_by(user_email=f"{role}@example.com").count() == 0
    ok = client.post(_url(w, "/staff"), headers=admin_h, json=body("teacher", "newteacher@example.com"))
    assert ok.status_code == 201, ok.text
    assert ok.json()["designation"] == "Lecturer" and ok.json()["temporary_password"] and ok.json()["member_role"] == "teacher"
    assert db.query(User).filter_by(user_email="newteacher@example.com").one().role == "camp_teacher"


def test_workload_hours_cap_and_allocation_reaches_the_teacher(client, db, world):
    w, h = world, _admin(client, world)
    inst, t = w["inst"], w["members"]["teacher"]
    for period, start in ((1, 9), (2, 10), (3, 11)):  # three one-hour periods
        db.add(CampusMasterSlot(institution_id=inst.id, batch_id=w["batch"].id, teacher_member_id=t.id, room_no=f"R{period}", day_of_week=1, period_no=period, start_time=time(start, 0), end_time=time(start + 1, 0), status="REGULAR"))
    db.commit()
    row = lambda: next(r for r in client.get(_url(w, "/workload"), headers=h).json() if r["member_id"] == t.id)
    assert row()["weekly_hours"] == 3.0 and row()["over_cap"] is False  # no cap set yet
    saved = client.put(_url(w, f"/workload/{t.id}"), headers=h, json={"batch_ids": [w["batch"].id], "course_ids": [], "max_weekly_hours": 2}).json()
    assert saved["over_cap"] is True and saved["max_weekly_hours"] == 2 and saved["batches"] == ["CSE-A"]
    # the batch is now one of the teacher's own, and the teacher is not counted as a student seat
    assert db.query(InstitutionBatchMember).filter_by(batch_id=w["batch"].id, member_id=t.id).count() == 1
    assert client.get(_url(w, "/batches"), headers=h).json()[0]["current_strength"] == 0
    cleared = client.put(_url(w, f"/workload/{t.id}"), headers=h, json={"batch_ids": [], "course_ids": []}).json()
    assert cleared["batches"] == [] and db.query(InstitutionBatchMember).filter_by(member_id=t.id).count() == 0
    assert client.put(_url(w, f"/workload/{t.id}"), headers=h, json={"batch_ids": [999999]}).status_code == 422
    assert client.put(_url(w, f"/workload/{w['members']['student'].id}"), headers=h, json={}).status_code == 404


def test_leave_queue_shows_affected_slots_and_approval_tags_the_substitute(client, db, world):
    from app.models.campus_pilot import CampusEvent
    from app.models.campus_teacher_ops import CampusLeaveHandover

    w, h = world, _admin(client, world)
    inst, t, sub = w["inst"], w["members"]["teacher"], w["members"]["teacher2"]
    monday = date.today() + timedelta(days=(7 - date.today().weekday()) % 7 or 7)
    slot = CampusMasterSlot(institution_id=inst.id, batch_id=w["batch"].id, teacher_member_id=t.id, room_no="R1", day_of_week=1, period_no=1, start_time=time(10, 0), end_time=time(10, 50), status="REGULAR")
    ltype = CampusLeaveType(institution_id=inst.id, academic_year="2026-27", code="CL", name="Casual", annual_quota=12, created_by=w["users"]["admin"].id)
    db.add_all([slot, ltype])
    db.flush()
    leave = CampusLeaveRequest(institution_id=inst.id, member_id=t.id, type_id=ltype.id, starts_on=monday, ends_on=monday, days=1, status="pending")
    event = CampusEvent(institution_id=inst.id, batch_id=w["batch"].id, teacher_id=t.id, title="Maths", kind="class", series="s1", created_by=w["users"]["admin"].id,
                        starts_at=datetime.combine(monday, time(4, 30), tzinfo=timezone.utc), ends_at=datetime.combine(monday, time(5, 20), tzinfo=timezone.utc))
    db.add_all([leave, event])
    db.flush()
    db.add(CampusLeaveHandover(leave_id=leave.id, event_id=event.id, proposed_member_id=sub.id))
    db.commit()
    q = client.get(_url(w, "/leaves?status=pending"), headers=h).json()
    assert len(q) == 1 and q[0]["teacher"] and len(q[0]["affected_slots"]) == 1 and q[0]["nominated_substitutes"] == [db.get(User, sub.user_id).display_name]
    assert client.post(_url(w, f"/approvals/leave/{leave.id}/approve"), headers=h, json={"note": "ok"}).status_code == 200
    after = client.get(_url(w, "/leaves"), headers=h).json()[0]
    assert after["status"] == "approved" and after["affected_slots"][0]["substitute"] == db.get(User, sub.user_id).display_name
    db.expire_all()
    assert db.get(CampusMasterSlot, slot.id).substitute_teacher_member_id == sub.id
