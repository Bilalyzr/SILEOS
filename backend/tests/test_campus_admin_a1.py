"""Phase A1: the Campus admin API. Atomic enrollment, timetable clash detection, leave-to-timetable sync,
exam publish math, the unified approvals inbox, the executive dashboard, and the admin vs Superadmin boundary."""
import json
from datetime import date, datetime, time, timedelta, timezone
from types import SimpleNamespace

import pytest

from app.models.admissions import AdmissionApplication, AdmissionIntake, AdmissionProgram
from app.models.campus_admin import CampusMasterSlot
from app.models.campus_exams import CampusExam, CampusExamMark, CampusExamPaper
from app.models.campus_operations import CampusAttendance, CampusTerm
from app.models.campus_pilot import CampusEvent
from app.models.campus_staff import CampusLeaveRequest, CampusLeaveType
from app.models.campus_student import ExamCycle, ServiceRequestStatus, ServiceRequestType, StudentResult, StudentServiceRequest
from app.models.campus_teacher_ops import CampusLeaveHandover, CampusRoom, CampusRoomBooking
from app.models.institution import Institution, InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.user import User

ROOT = "/api/v1/institutions"


@pytest.fixture
def world(db, make_user):
    inst = Institution(name=f"Admin College {datetime.now().microsecond}", slug=f"admin-{datetime.now().microsecond}", academic_year="2026-27")
    db.add(inst)
    db.flush()
    people = {
        "owner": ("camp_admin", "owner"), "admin": ("camp_admin", "admin"), "teacher": ("camp_teacher", "teacher"),
        "teacher2": ("camp_teacher", "teacher"), "student": ("camp_student", "student"), "student2": ("camp_student", "student"),
        "finance": ("camp_finance", "finance"), "warden": ("camp_warden", "warden"), "manager": ("camp_manager", "manager"),
    }
    users, members = {}, {}
    for key, (account, member_role) in people.items():
        users[key] = make_user(role=account, email=f"a1-{key}@example.com")
        members[key] = InstitutionMember(institution_id=inst.id, user_id=users[key].id, role=member_role, status="active", department="")
        db.add(members[key])
    users["super"] = make_user(role="camp_superadmin", email="a1-super@example.com")  # platform account: no membership
    batch = InstitutionBatch(institution_id=inst.id, name="CSE-A", academic_year="2026-27", max_capacity=2, department="CSE")
    db.add(batch)
    db.commit()
    for m in members.values():
        db.refresh(m)
    return {"inst": inst, "users": users, "members": members, "batch": batch}


def _h(client, user):
    r = client.post("/api/v1/auth/login", json={"email": user.user_email, "password": "Test@123"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _url(w, path):
    return f"{ROOT}/{w['inst'].id}/admin{path}"


def _application(db, w, **over):
    admin = w["users"]["admin"]
    program = AdmissionProgram(institution_id=w["inst"].id, name="B.Tech", code=f"BT{datetime.now().microsecond}", duration_months=48, status="active", created_by=admin.id)
    db.add(program)
    db.flush()
    intake = AdmissionIntake(
        institution_id=w["inst"].id, program_id=program.id, name="2026", academic_year="2026-27",
        starts_on=date(2026, 8, 1), closes_on=date(2026, 6, 1), capacity=100  # the model's own check is closes_on <= starts_on, created_by=admin.id,
    )
    db.add(intake)
    db.flush()
    values = dict(
        institution_id=w["inst"].id, program_id=program.id, intake_id=intake.id, application_number=f"APP-{datetime.now().microsecond}",
        full_name="Asha Rao", email=f"asha{datetime.now().microsecond}@example.com", stage="admitted", tuition_amount=50000,
    )
    values.update(over)
    app = AdmissionApplication(**values)
    db.add(app)
    db.commit()
    return app


# ------------------------------------------------------- atomic enrollment


def test_enrollment_creates_student_seat_and_invoices(client, db, world):
    w = world
    app = _application(db, w)
    r = client.post(_url(w, f"/applications/{app.id}/enroll"), headers=_h(client, w["users"]["admin"]),
                    json={"batch_id": w["batch"].id, "admission_fee": 5000})
    assert r.status_code == 201, r.text
    body = r.json()
    account = db.query(User).filter_by(user_email=app.email.lower()).one()
    assert account.role == "camp_student" and body["temporary_password"]
    member = db.get(InstitutionMember, body["student_member_id"])
    assert member.role == "student" and member.institution_id == w["inst"].id
    assert db.query(InstitutionBatchMember).filter_by(batch_id=w["batch"].id, member_id=member.id).count() == 1
    db.refresh(w["batch"])
    assert w["batch"].current_strength == 1
    assert body["invoice"]["source_module"] == "ADMISSIONS" and body["invoice"]["gross_amount"] == 55000
    db.refresh(app)
    assert app.stage == "enrolled" and app.created_student_id == member.id
    # a second click is refused, not duplicated
    again = client.post(_url(w, f"/applications/{app.id}/enroll"), headers=_h(client, w["users"]["admin"]), json={"batch_id": w["batch"].id})
    assert again.status_code == 409


def test_enrollment_refuses_a_full_batch_and_leaves_nothing_behind(client, db, world):
    w = world
    for key in ("student", "student2"):
        db.add(InstitutionBatchMember(batch_id=w["batch"].id, member_id=w["members"][key].id))
    db.commit()
    app = _application(db, w)
    r = client.post(_url(w, f"/applications/{app.id}/enroll"), headers=_h(client, w["users"]["admin"]), json={"batch_id": w["batch"].id})
    assert r.status_code == 409 and "full" in r.json()["detail"].lower()
    assert db.query(User).filter_by(user_email=app.email.lower()).count() == 0
    db.refresh(app)
    assert app.stage == "admitted" and app.created_student_id is None


def test_enrollment_rolls_back_everything_when_the_invoice_fails(client, db, world, monkeypatch):
    from fastapi import HTTPException

    from app.services import campus_finance

    def boom(*a, **k):
        raise HTTPException(500, "ledger unavailable")

    monkeypatch.setattr(campus_finance, "create_invoice", boom)
    w = world
    app = _application(db, w)
    r = client.post(_url(w, f"/applications/{app.id}/enroll"), headers=_h(client, w["users"]["admin"]), json={"batch_id": w["batch"].id})
    assert r.status_code == 500
    assert db.query(User).filter_by(user_email=app.email.lower()).count() == 0
    assert db.query(InstitutionBatchMember).filter_by(batch_id=w["batch"].id).count() == 0
    db.refresh(app)
    assert app.stage == "admitted" and app.created_student_id is None


def test_enrollment_needs_an_admitted_applicant(client, db, world):
    w = world
    app = _application(db, w, stage="screening")
    r = client.post(_url(w, f"/applications/{app.id}/enroll"), headers=_h(client, w["users"]["admin"]), json={"batch_id": w["batch"].id})
    assert r.status_code == 409


# ------------------------------------------------------------ clash detector


def _slot(w, **over):
    body = dict(batch_id=w["batch"].id, teacher_member_id=w["members"]["teacher"].id, room_no="R101", day_of_week=1, period_no=2, start_time="10:00", end_time="10:50")
    body.update(over)
    return body


def test_timetable_rejects_teacher_room_and_batch_clashes(client, db, world):
    w = world
    h = _h(client, w["users"]["admin"])
    other = InstitutionBatch(institution_id=w["inst"].id, name="ECE-A", academic_year="2026-27")
    db.add(other)
    db.commit()
    first = client.post(_url(w, "/timetable"), headers=h, json=_slot(w))
    assert first.status_code == 201, first.text
    # same teacher, same period, another batch and room
    t = client.post(_url(w, "/timetable"), headers=h, json=_slot(w, batch_id=other.id, room_no="R202"))
    assert t.status_code == 409 and "teacher" in t.json()["detail"].lower()
    # same room, another teacher
    r = client.post(_url(w, "/timetable"), headers=h, json=_slot(w, batch_id=other.id, teacher_member_id=w["members"]["teacher2"].id))
    assert r.status_code == 409 and "room" in r.json()["detail"].lower()
    # same batch, another teacher and room
    b = client.post(_url(w, "/timetable"), headers=h, json=_slot(w, teacher_member_id=w["members"]["teacher2"].id, room_no="R303"))
    assert b.status_code == 409 and "batch" in b.json()["detail"].lower()
    # a different period is fine
    ok = client.post(_url(w, "/timetable"), headers=h, json=_slot(w, period_no=3, start_time="11:00", end_time="11:50"))
    assert ok.status_code == 201
    # updating a slot onto another slot's period clashes; onto its own does not
    clash = client.put(_url(w, f"/timetable/{ok.json()['id']}"), headers=h, json=_slot(w, period_no=2))
    assert clash.status_code == 409
    own = client.put(_url(w, f"/timetable/{first.json()['id']}"), headers=h, json=_slot(w, room_no="R105"))
    assert own.status_code == 200
    # a cancelled slot frees its teacher and room
    assert client.put(_url(w, f"/timetable/{first.json()['id']}"), headers=h, json=_slot(w, status="CANCELLED")).status_code == 200
    assert client.post(_url(w, "/timetable"), headers=h, json=_slot(w, batch_id=other.id)).status_code == 201


# ------------------------------------------------- faculty leave -> timetable


def test_approving_leave_updates_substitute_on_the_master_timetable(client, db, world):
    from app.services import campus_staff

    w = world
    inst, teacher, sub = w["inst"], w["members"]["teacher"], w["members"]["teacher2"]
    slot = CampusMasterSlot(institution_id=inst.id, batch_id=w["batch"].id, teacher_member_id=teacher.id, room_no="R1", day_of_week=1,
                            period_no=1, start_time=time(10, 0), end_time=time(10, 50), status="REGULAR")
    other_day = CampusMasterSlot(institution_id=inst.id, batch_id=w["batch"].id, teacher_member_id=teacher.id, room_no="R1", day_of_week=3,
                                 period_no=1, start_time=time(10, 0), end_time=time(10, 50), status="REGULAR")
    db.add_all([slot, other_day])
    monday = date.today() + timedelta(days=(7 - date.today().weekday()) % 7 or 7)
    ltype = CampusLeaveType(institution_id=inst.id, academic_year="2026-27", code="CL", name="Casual", annual_quota=12, created_by=w["users"]["admin"].id)
    db.add(ltype)
    db.flush()
    leave = CampusLeaveRequest(institution_id=inst.id, member_id=teacher.id, type_id=ltype.id, starts_on=monday, ends_on=monday, days=1, status="pending")
    event = CampusEvent(
        institution_id=inst.id, batch_id=w["batch"].id, teacher_id=teacher.id, title="Maths", kind="class", series="s1", created_by=w["users"]["admin"].id,
        starts_at=datetime.combine(monday, time(4, 30), tzinfo=timezone.utc), ends_at=datetime.combine(monday, time(5, 20), tzinfo=timezone.utc),  # 10:00 IST
    )
    db.add_all([leave, event])
    db.flush()
    db.add(CampusLeaveHandover(leave_id=leave.id, event_id=event.id, proposed_member_id=sub.id))
    db.commit()

    campus_staff.approve_leave(db, inst.id, w["users"]["admin"], leave.id, SimpleNamespace(note="ok", override=False))
    db.refresh(slot), db.refresh(other_day)
    assert (slot.status, slot.substitute_teacher_member_id, slot.leave_id) == ("SUBSTITUTE", sub.id, leave.id)
    assert slot.substitute_from == monday
    assert other_day.status == "REGULAR"  # Wednesday is not on the leave
    # the substitute is now busy at that period, so a clash for them is caught
    r = client.post(_url(w, "/timetable"), headers=_h(client, w["users"]["admin"]),
                    json=_slot(w, batch_id=db.query(InstitutionBatch).filter_by(name="CSE-A").one().id, teacher_member_id=sub.id, day_of_week=1, period_no=1, room_no="R9"))
    assert r.status_code == 409
    # cancelling the leave hands the slot back
    campus_staff.cancel_leave(db, inst.id, w["users"]["admin"], leave.id)
    db.refresh(slot)
    assert (slot.status, slot.substitute_teacher_member_id) == ("REGULAR", None)


# --------------------------------------------------------------- exam publish


def _exam_world(db, w):
    inst = w["inst"]
    admin = w["users"]["admin"]
    term = CampusTerm(institution_id=inst.id, name="Sem 1", starts_on=date(2026, 6, 1), ends_on=date(2026, 12, 1))
    db.add(term)
    db.flush()
    cycle = ExamCycle(institution_id=inst.id, name="Mid Sem", academic_year="2026-27", term_label="Sem 1", starts_on=date(2026, 11, 1), ends_on=date(2026, 11, 20), status="MODERATION")
    exam = CampusExam(institution_id=inst.id, term_id=term.id, name="Mid Sem exam", kind="internal", status="draft", created_by=admin.id)
    db.add_all([cycle, exam])
    db.flush()
    exam.cycle_id = cycle.id
    papers = []
    for subject in ("Maths", "Physics"):
        p = CampusExamPaper(exam_id=exam.id, batch_id=w["batch"].id, subject=subject, max_marks=100, pass_marks=40, created_by=admin.id,
                            starts_at=datetime(2026, 11, 5, 4, 30, tzinfo=timezone.utc), duration_minutes=180, room="H1",
                            locked_at=datetime.now(timezone.utc), locked_by=admin.id, approved_at=datetime.now(timezone.utc), approved_by=admin.id)
        db.add(p)
        papers.append(p)
    db.flush()
    s1, s2 = w["members"]["student"], w["members"]["student2"]
    for paper, a, b in ((papers[0], 92, 30), (papers[1], 70, None)):
        db.add(CampusExamMark(paper_id=paper.id, member_id=s1.id, marks=a, absent=False, graded_by=admin.id))
        db.add(CampusExamMark(paper_id=paper.id, member_id=s2.id, marks=b, absent=b is None, graded_by=admin.id))
    db.commit()
    return cycle, exam, papers


SCALE = {"rules": [
    {"grade": "O", "min_pct": 90, "max_pct": 100, "grade_point": 10, "is_pass": True},
    {"grade": "A", "min_pct": 75, "max_pct": 89.99, "grade_point": 8, "is_pass": True},
    {"grade": "B", "min_pct": 40, "max_pct": 74.99, "grade_point": 6, "is_pass": True},
    {"grade": "F", "min_pct": 0, "max_pct": 39.99, "grade_point": 0, "is_pass": False},
]}


def test_publish_computes_sgpa_cgpa_and_exposes_results(client, db, world):
    w = world
    h = _h(client, w["users"]["admin"])
    cycle, exam, papers = _exam_world(db, w)
    # no grading scale yet
    assert client.post(_url(w, f"/exam-cycles/{cycle.id}/publish"), headers=h).status_code == 409
    assert client.put(_url(w, "/grading-scale"), headers=h, json=SCALE).status_code == 200
    # an earlier published term feeds the CGPA: 2 subjects at SGPA 6.0
    db.add(StudentResult(institution_id=w["inst"].id, student_member_id=w["members"]["student"].id, term_label="Sem 0", sgpa=6.0, cgpa=6.0,
                         result_status="PASS", subjects=json.dumps([{}, {}]), published_at=datetime.now(timezone.utc)))
    db.commit()
    r = client.post(_url(w, f"/exam-cycles/{cycle.id}/publish"), headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["results_published"] == 2 and r.json()["cycle"]["status"] == "PUBLISHED"
    s1 = db.query(StudentResult).filter_by(student_member_id=w["members"]["student"].id, term_label="Sem 1").one()
    # Maths 92% -> O (10), Physics 70% -> B (6): SGPA 8.0; CGPA = (6*2 + 8*2) / 4 = 7.0
    assert (s1.sgpa, s1.cgpa, s1.result_status) == (8.0, 7.0, "PASS")
    s2 = db.query(StudentResult).filter_by(student_member_id=w["members"]["student2"].id, term_label="Sem 1").one()
    assert (s2.sgpa, s2.result_status) == (0.0, "ARREAR")  # 30% and absent: both F
    subjects = json.loads(s1.subjects)
    assert {s["subject"]: s["grade"] for s in subjects} == {"Maths": "O", "Physics": "B"}
    assert s1.published_at is not None
    # published is final
    assert client.post(_url(w, f"/exam-cycles/{cycle.id}/publish"), headers=h).status_code == 409
    assert client.post(_url(w, f"/marks-sheets/{papers[0].id}/unlock"), headers=h, json={"reason": "late correction"}).status_code == 409


def test_publish_needs_every_sheet_locked_and_unlock_needs_a_reason(client, db, world):
    w = world
    h = _h(client, w["users"]["admin"])
    cycle, exam, papers = _exam_world(db, w)
    client.put(_url(w, "/grading-scale"), headers=h, json=SCALE)
    assert client.post(_url(w, f"/marks-sheets/{papers[0].id}/unlock"), headers=h, json={"reason": "x"}).status_code == 422
    ok = client.post(_url(w, f"/marks-sheets/{papers[0].id}/unlock"), headers=h, json={"reason": "Marks entry error in Q4"})
    assert ok.status_code == 200 and ok.json()["locked"] is False
    blocked = client.post(_url(w, f"/exam-cycles/{cycle.id}/publish"), headers=h)
    assert blocked.status_code == 409 and "locked" in blocked.json()["detail"]
    assert client.post(_url(w, f"/marks-sheets/{papers[0].id}/unlock"), headers=h, json={"reason": "again please"}).status_code == 409  # already unlocked
    assert db.query(StudentResult).filter_by(institution_id=w["inst"].id).count() == 0


def test_low_attendance_withholds_unless_condoned(client, db, world):
    w = world
    h = _h(client, w["users"]["admin"])
    cycle, exam, papers = _exam_world(db, w)
    client.put(_url(w, "/grading-scale"), headers=h, json=SCALE)
    client.post(_url(w, "/academic-years"), headers=h, json={"label": "2026-27", "start_date": "2026-01-01", "end_date": "2026-12-31", "is_active": True, "min_attendance_pct": 75})
    s2 = w["members"]["student2"]
    today = date.today()
    for i in range(10):  # 4 of 10 present = 40%
        db.add(CampusAttendance(batch_id=w["batch"].id, member_id=s2.id, day=today - timedelta(days=i), status="present" if i < 4 else "absent", recorded_by=w["users"]["admin"].id))
    db.commit()
    assert client.post(_url(w, "/condonations"), headers=h, json={"student_member_id": s2.id, "exam_cycle_id": cycle.id, "current_attendance_pct": 40, "reason": "Medical, certificate on file"}).status_code == 201
    r = client.post(_url(w, f"/exam-cycles/{cycle.id}/publish"), headers=h)
    assert r.status_code == 200, r.text
    assert db.query(StudentResult).filter_by(student_member_id=s2.id).one().result_status == "ARREAR"  # condoned: judged on marks only


def test_without_condonation_low_attendance_is_withheld(client, db, world):
    w = world
    h = _h(client, w["users"]["admin"])
    cycle, exam, papers = _exam_world(db, w)
    client.put(_url(w, "/grading-scale"), headers=h, json=SCALE)
    s2 = w["members"]["student2"]
    for i in range(10):
        db.add(CampusAttendance(batch_id=w["batch"].id, member_id=s2.id, day=date.today() - timedelta(days=i), status="present" if i < 4 else "absent", recorded_by=w["users"]["admin"].id))
    db.commit()
    client.post(_url(w, f"/exam-cycles/{cycle.id}/publish"), headers=h)
    assert db.query(StudentResult).filter_by(student_member_id=s2.id).one().result_status == "WITHHELD"


def test_grading_scale_rejects_overlapping_bands(client, world):
    w = world
    bad = {"rules": [{"grade": "A", "min_pct": 50, "max_pct": 100, "grade_point": 10}, {"grade": "B", "min_pct": 40, "max_pct": 60, "grade_point": 6}]}
    assert client.put(_url(w, "/grading-scale"), headers=_h(client, w["users"]["admin"]), json=bad).status_code == 422


# ------------------------------------------------------------ approvals inbox


def test_unified_approvals_inbox_and_decisions(client, db, world):
    w = world
    fin, adm = _h(client, w["users"]["finance"]), _h(client, w["users"]["admin"])
    iid, student = w["inst"].id, w["members"]["student"]
    assert client.post(f"{ROOT}/{iid}/finance/concessions", headers=fin, json={"student_member_id": student.id, "request_type": "SCHOLARSHIP", "amount": 900, "reason": "Merit"}).status_code == 201
    assert client.post(f"{ROOT}/{iid}/finance/refunds", headers=fin, json={"student_member_id": student.id, "refund_type": "EXCESS_PAYMENT", "amount": 300}).status_code == 201
    assert client.post(f"{ROOT}/{iid}/finance/expenses", headers=fin, json={"expense_date": date.today().isoformat(), "description": "Lab kit", "amount": 20000}).status_code == 201
    ltype = CampusLeaveType(institution_id=iid, academic_year="2026-27", code="CL", name="Casual", annual_quota=12, created_by=w["users"]["admin"].id)
    db.add(ltype)
    db.flush()
    leave = CampusLeaveRequest(institution_id=iid, member_id=w["members"]["teacher"].id, type_id=ltype.id, starts_on=date.today() + timedelta(days=9), ends_on=date.today() + timedelta(days=9), days=1, status="pending")
    cert = StudentServiceRequest(institution_id=iid, student_member_id=student.id, request_type=ServiceRequestType.BONAFIDE, purpose="Bank loan", status=ServiceRequestStatus.SUBMITTED)
    room = CampusRoom(institution_id=iid, name="Seminar Hall", kind="SEMINAR_HALL", capacity=80, needs_approval=True)
    db.add_all([leave, cert, room])
    db.flush()
    booking = CampusRoomBooking(institution_id=iid, room_id=room.id, member_id=w["members"]["teacher"].id, purpose="Guest lecture",
                                starts_at=datetime.now(timezone.utc) + timedelta(days=3), ends_at=datetime.now(timezone.utc) + timedelta(days=3, hours=2), status="pending")
    db.add(booking)
    db.commit()

    inbox = client.get(_url(w, "/approvals"), headers=adm).json()
    assert inbox["total"] == 6
    assert inbox["counts"] == {"concession": 1, "refund": 1, "expense": 1, "leave": 1, "certificate": 1, "facility_booking": 1}
    only = client.get(_url(w, "/approvals?kind=leave"), headers=adm).json()
    assert [i["kind"] for i in only["items"]] == ["leave"] and only["total"] == 6

    for item in inbox["items"]:
        verb = "reject" if item["kind"] == "refund" else "approve"
        r = client.post(_url(w, f"/approvals/{item['kind']}/{item['id']}/{verb}"), headers=adm, json={"note": "Not eligible" if verb == "reject" else "ok"})
        assert r.status_code == 200, (item["kind"], r.text)
    assert client.get(_url(w, "/approvals"), headers=adm).json()["total"] == 0
    db.expire_all()
    assert db.get(CampusRoomBooking, booking.id).status == "approved"
    assert db.get(StudentServiceRequest, cert.id).status == ServiceRequestStatus.READY
    assert db.get(CampusLeaveRequest, leave.id).status == "approved"
    # a second decision on the same item is refused
    assert client.post(_url(w, f"/approvals/leave/{leave.id}/approve"), headers=adm, json={}).status_code == 409


def test_certificate_rejection_needs_a_reason(client, db, world):
    w = world
    cert = StudentServiceRequest(institution_id=w["inst"].id, student_member_id=w["members"]["student"].id, request_type=ServiceRequestType.STUDY_CERT, purpose="Visa", status=ServiceRequestStatus.SUBMITTED)
    db.add(cert)
    db.commit()
    r = client.post(_url(w, f"/approvals/certificate/{cert.id}/reject"), headers=_h(client, w["users"]["admin"]), json={})
    assert r.status_code == 422


def test_finance_cannot_decide_through_the_inbox(client, db, world):
    w = world
    assert client.get(_url(w, "/approvals"), headers=_h(client, w["users"]["finance"])).status_code == 403
    assert client.post(_url(w, "/approvals/leave/1/approve"), headers=_h(client, w["users"]["finance"]), json={}).status_code == 403


# ------------------------------------------------------- executive dashboard


def test_dashboard_is_zero_safe_on_an_empty_campus(client, world):
    w = world
    r = client.get(_url(w, "/dashboard"), headers=_h(client, w["users"]["admin"]))
    assert r.status_code == 200, r.text
    body = r.json()
    k = body["kpis"]
    assert set(k) == {"active_students", "active_staff", "campus_attendance_pct", "fee_collection_rate", "total_collected", "pending_approvals"}
    assert k["active_students"] == 2 and k["active_staff"] >= 5
    assert k["campus_attendance_pct"] == 0 and k["fee_collection_rate"] == 0 and k["total_collected"] == 0
    for chart in ("admissions_funnel", "collection_trend", "hostel_utilization", "transport_utilization", "attendance_trend"):
        assert isinstance(body["charts"][chart], list), chart

    def walk(node):
        if isinstance(node, dict):
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)
        elif isinstance(node, float):
            assert node == node and abs(node) != float("inf")

    walk(body)
    assert body["top_approvals"] == [] and body["top_alerts"] == []


def test_dashboard_counts_pending_approvals_and_funnel(client, db, world):
    w = world
    _application(db, w, stage="offered", offer_status="issued")
    client.post(f"{ROOT}/{w['inst'].id}/finance/expenses", headers=_h(client, w["users"]["finance"]), json={"expense_date": date.today().isoformat(), "description": "Kit", "amount": 20000})
    body = client.get(_url(w, "/dashboard"), headers=_h(client, w["users"]["admin"])).json()
    assert body["kpis"]["pending_approvals"] == 1 and len(body["top_approvals"]) == 1
    funnel = {p["label"]: p["value"] for p in body["charts"]["admissions_funnel"]}
    assert funnel["Offer Sent"] == 1


def test_dashboard_rejects_an_unknown_period(client, world):
    assert client.get(_url(world, "/dashboard?days=5"), headers=_h(client, world["users"]["admin"])).status_code == 422


# ------------------------------------------------ admin vs Superadmin guards

ADMIN_ONLY_READS = ["/dashboard", "/approvals", "/academic-years", "/departments", "/batches", "/staff", "/applications", "/timetable",
                    "/condonations", "/exam-cycles", "/exam-slots", "/grading-scale", "/facilities", "/library/books", "/library/transactions", "/notices"]
RETENTION = {"inactive_account_days": 365, "learning_record_days": 365, "financial_record_days": 2555, "application_record_days": 365, "legal_hold": False}
SUPERADMIN_ONLY = ["/plan-usage", "/role-matrix", "/system-audit"]


@pytest.mark.parametrize("role", ["teacher", "student", "finance", "warden", "manager"])
def test_other_roles_get_403_on_every_admin_read(client, world, role):
    w = world
    h = _h(client, w["users"][role])
    for path in ADMIN_ONLY_READS + SUPERADMIN_ONLY:
        assert client.get(_url(w, path), headers=h).status_code == 403, (role, path)


def test_other_roles_get_403_on_admin_writes(client, world):
    w = world
    for role in ("teacher", "finance", "student"):
        h = _h(client, w["users"][role])
        assert client.post(_url(w, "/notices"), headers=h, json={"title": "x", "body": "y"}).status_code == 403
        assert client.post(_url(w, "/timetable"), headers=h, json=_slot(w)).status_code == 403
        assert client.put(_url(w, "/grading-scale"), headers=h, json=SCALE).status_code == 403


@pytest.mark.parametrize("who", ["owner", "admin"])
def test_admin_and_owner_get_403_on_superadmin_surfaces(client, world, who):
    w = world
    h = _h(client, w["users"][who])
    for path in SUPERADMIN_ONLY:
        assert client.get(_url(w, path), headers=h).status_code == 403, path
    iid = w["inst"].id
    assert client.get(f"{ROOT}/{iid}/audit", headers=h).status_code == 403
    assert client.get(f"{ROOT}/{iid}/control-plane", headers=h).status_code == 403
    assert client.put(f"{ROOT}/{iid}/control-plane/retention", headers=h, json=RETENTION).status_code == 403
    assert client.post(f"{ROOT}/{iid}/control-plane/domains", headers=h, json={"hostname": "x.example.org"}).status_code == 403


def test_superadmin_opens_the_platform_surfaces_and_every_admin_page(client, world):
    w = world
    h = _h(client, w["users"]["super"])
    for path in SUPERADMIN_ONLY + ADMIN_ONLY_READS:
        assert client.get(_url(w, path), headers=h).status_code == 200, path
    iid = w["inst"].id
    assert client.get(f"{ROOT}/{iid}/audit", headers=h).status_code == 200
    assert client.get(f"{ROOT}/{iid}/control-plane", headers=h).status_code == 200
    matrix = client.get(_url(w, "/role-matrix"), headers=h).json()
    assert matrix["editable"] is False and "MANAGERS" in matrix["audiences"]
    assert "limits" in client.get(_url(w, "/plan-usage"), headers=h).json()


def test_admin_cannot_edit_or_demote_a_superadmin_account(client, db, world):
    w = world
    # a Superadmin account that also holds a membership row in the campus
    row = InstitutionMember(institution_id=w["inst"].id, user_id=w["users"]["super"].id, role="teacher", status="active", department="")
    db.add(row)
    db.commit()
    h = _h(client, w["users"]["owner"])
    r = client.patch(f"{ROOT}/{w['inst'].id}/members/{row.id}", headers=h, json={"role": "student", "status": "active", "department": ""})
    assert r.status_code == 403 and "superadmin" in r.json()["detail"].lower()
    # nor through the staff profile editor
    r = client.put(_url(w, f"/staff/{row.id}"), headers=h, json={"designation": "Head"})
    assert r.status_code == 403
    # and a Superadmin cannot be minted as a campus account
    r = client.post(f"{ROOT}/{w['inst'].id}/accounts", headers=h, json={"email": "new-super@example.com", "full_name": "New Super", "role": "superadmin"})
    assert r.status_code in (403, 422)


# ----------------------------------------------------- structure and records


def test_batch_capacity_cannot_drop_below_strength(client, db, world):
    w = world
    for key in ("student", "student2"):
        db.add(InstitutionBatchMember(batch_id=w["batch"].id, member_id=w["members"][key].id))
    db.commit()
    h = _h(client, w["users"]["admin"])
    r = client.put(_url(w, f"/batches/{w['batch'].id}"), headers=h, json={"name": "CSE-A", "academic_year": "2026-27", "max_capacity": 1})
    assert r.status_code == 409
    ok = client.put(_url(w, f"/batches/{w['batch'].id}"), headers=h, json={"name": "CSE-A", "academic_year": "2026-27", "max_capacity": 60, "mentor_member_id": w["members"]["teacher"].id})
    assert ok.status_code == 200 and ok.json()["current_strength"] == 2 and ok.json()["mentor_member_id"] == w["members"]["teacher"].id


def test_one_active_academic_year_and_unique_codes(client, world):
    w = world
    h = _h(client, w["users"]["admin"])
    a = client.post(_url(w, "/academic-years"), headers=h, json={"label": "2026-27", "start_date": "2026-06-01", "end_date": "2027-05-31", "is_active": True})
    b = client.post(_url(w, "/academic-years"), headers=h, json={"label": "2027-28", "start_date": "2027-06-01", "end_date": "2028-05-31", "is_active": True})
    assert a.status_code == b.status_code == 201
    years = {y["label"]: y["is_active"] for y in client.get(_url(w, "/academic-years"), headers=h).json()}
    assert years == {"2026-27": False, "2027-28": True}
    assert client.post(_url(w, "/academic-years"), headers=h, json={"label": "2027-28", "start_date": "2027-06-01", "end_date": "2028-05-31"}).status_code == 409
    assert client.post(_url(w, "/departments"), headers=h, json={"code": "CSE", "name": "Computer Science"}).status_code == 201
    assert client.post(_url(w, "/departments"), headers=h, json={"code": "CSE", "name": "Again"}).status_code == 409


def test_exam_slots_reject_hall_and_invigilator_clashes(client, db, world):
    w = world
    h = _h(client, w["users"]["admin"])
    cycle = ExamCycle(institution_id=w["inst"].id, name="Final", academic_year="2026-27", starts_on=date(2026, 12, 1), ends_on=date(2026, 12, 20), status="SCHEDULED")
    db.add(cycle)
    db.commit()
    base = {"exam_cycle_id": cycle.id, "batch_id": w["batch"].id, "exam_date": "2026-12-05", "start_time": "09:00", "end_time": "12:00", "hall_no": "H1", "invigilator_member_id": w["members"]["teacher"].id}
    assert client.post(_url(w, "/exam-slots"), headers=h, json=base).status_code == 201
    other = InstitutionBatch(institution_id=w["inst"].id, name="ECE-A", academic_year="2026-27")
    db.add(other)
    db.commit()
    assert client.post(_url(w, "/exam-slots"), headers=h, json={**base, "batch_id": other.id, "invigilator_member_id": w["members"]["teacher2"].id}).status_code == 409  # same hall
    assert client.post(_url(w, "/exam-slots"), headers=h, json={**base, "batch_id": other.id, "hall_no": "H2"}).status_code == 409  # same invigilator
    assert client.post(_url(w, "/exam-slots"), headers=h, json={**base, "batch_id": other.id, "hall_no": "H2", "invigilator_member_id": w["members"]["teacher2"].id}).status_code == 201
    assert client.post(_url(w, "/exam-slots"), headers=h, json={**base, "exam_date": "2027-01-01"}).status_code == 422  # outside the cycle


def test_library_issue_return_and_fine(client, db, world):
    w = world
    h = _h(client, w["users"]["admin"])
    book = client.post(_url(w, "/library/books"), headers=h, json={"title": "Algorithms", "author": "CLRS", "total_copies": 1}).json()
    issued = client.post(_url(w, "/library/issue"), headers=h, json={"book_id": book["id"], "borrower_member_id": w["members"]["student"].id, "days": 7})
    assert issued.status_code == 201
    assert client.post(_url(w, "/library/issue"), headers=h, json={"book_id": book["id"], "borrower_member_id": w["members"]["student2"].id}).status_code == 409  # no copy left
    from app.models.campus_admin import CampusLibraryTxn

    txn = db.get(CampusLibraryTxn, issued.json()["id"])
    txn.due_at = datetime.now(timezone.utc) - timedelta(days=5)
    from app.models.campus_student import StudentLibraryBorrow

    db.get(StudentLibraryBorrow, txn.borrow_id).due_at = date.today() - timedelta(days=5)  # the borrower's own loan row carries the due date
    db.commit()
    overdue = client.get(_url(w, "/library/transactions?status=OVERDUE"), headers=h).json()
    assert len(overdue) == 1 and overdue[0]["fine_amount"] == 10.0
    back = client.post(_url(w, f"/library/transactions/{txn.id}/return"), headers=h).json()
    assert back["status"] == "RETURNED" and back["fine_amount"] == 10.0
    assert client.get(_url(w, "/library/books"), headers=h).json()[0]["available_copies"] == 1


def test_notice_targets_are_validated(client, world):
    w = world
    h = _h(client, w["users"]["admin"])
    ok = client.post(_url(w, "/notices"), headers=h, json={"title": "Holiday", "body": "Closed Friday", "priority": "IMPORTANT", "target_roles": ["student", "teacher"], "target_batch_ids": [w["batch"].id]})
    assert ok.status_code == 201 and ok.json()["target_roles"] == ["student", "teacher"]
    assert client.post(_url(w, "/notices"), headers=h, json={"title": "x", "body": "y", "target_roles": ["hacker"]}).status_code == 422
    assert client.post(_url(w, "/notices"), headers=h, json={"title": "x", "body": "y", "target_batch_ids": [99999]}).status_code == 422
