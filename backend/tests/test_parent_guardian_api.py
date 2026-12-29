"""Parent portal: a guardian reaches only their own linked children, and only what the campus allows."""
import re
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest

from app.models.institution import InstitutionBatch
from app.models.campus_exams import CampusExam, CampusExamMark, CampusExamPaper
from app.models.campus_finance import StudentInvoice
from app.models.campus_governance import GovFeatureFlag
from app.models.campus_hostel import CampusHostelPass
from app.models.campus_operations import CampusLearningCourse, CampusTerm, ParentStudent
from app.models.campus_parent import PtmSlot
from app.models.campus_student import CampusNotice, StudentAttendanceSummary, TimetableSlot
from app.models.institution import Institution, InstitutionBatchMember, InstitutionMember
from app.services import parent_fees
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)

P = "/api/v1/parent"


def _join(db, make_user, inst, key, account, role):
    user = make_user(role=account, email=f"pp-{key}@example.com")
    member = InstitutionMember(institution_id=inst.id, user_id=user.id, role=role, status="active", department="")
    db.add(member)
    db.commit()
    return user, member


@pytest.fixture
def family(client, db, world, make_user):
    """One parent with two children (student, student2), a second parent with their own child, and a stranger child."""
    inst = world["inst"]
    mum, mum_member = _join(db, make_user, inst, "mum", "camp_parent", "parent")
    other, other_member = _join(db, make_user, inst, "other", "camp_parent", "parent")
    stranger, stranger_member = _join(db, make_user, inst, "stranger", "camp_student", "student")
    for child in ("student", "student2"):
        db.add(ParentStudent(parent_user_id=mum.id, student_user_id=world["users"][child].id, can_approve_gate_pass=True))
    db.add(ParentStudent(parent_user_id=other.id, student_user_id=stranger.id, can_approve_gate_pass=True))
    db.commit()
    return {**world, "mum": mum, "mum_member": mum_member, "other": other, "other_member": other_member,
            "stranger": stranger, "stranger_member": stranger_member, "h": _h(client, mum),
            "a": world["users"]["student"].id, "b": world["users"]["student2"].id}


def _pass(db, f, who="student", **over):
    now = datetime.now(timezone.utc)
    values = dict(institution_id=f["inst"].id, member_id=f["members"][who].id, kind="home_leave", reason="Festival",
                  leaves_at=now + timedelta(hours=2), returns_at=now + timedelta(days=2), status="approved")
    values.update(over)
    row = CampusHostelPass(**values)
    db.add(row)
    db.commit()
    return row


STUDENT_ROUTES = ("attendance", "timetable", "assignments", "exams", "results", "fees", "hostel", "gate-passes", "transport",
                  "notices", "pickup-persons", "ptm-slots", "contacts")


def test_both_children_are_listed_and_the_dashboard_switches_between_them(client, family):
    listed = client.get(f"{P}/children", headers=family["h"]).json()
    assert sorted(c["student_id"] for c in listed) == sorted([family["a"], family["b"]])
    for sid in (family["a"], family["b"]):
        body = client.get(f"{P}/dashboard", headers=family["h"], params={"studentId": sid}).json()
        assert body["selected_student_id"] == sid
        kpis = body["kpis"]
        assert (kpis["attendance_percent"], kpis["pending_fee_balance"], kpis["latest_score"]["value"], kpis["urgent_alerts"]) == (0, 0, 0, 0)
    assert client.get(f"{P}/dashboard", headers=family["h"]).json()["selected_student_id"] in (family["a"], family["b"])


@pytest.mark.parametrize("route", STUDENT_ROUTES)
def test_every_child_route_works_for_a_linked_child(client, family, route):
    r = client.get(f"{P}/students/{family['a']}/{route}", headers=family["h"])
    assert r.status_code == 200, r.text


def test_an_unlinked_or_unknown_child_is_refused_the_same_way_everywhere(client, family):
    seen = set()
    for sid in (family["stranger"].id, 987654):
        for route in STUDENT_ROUTES:
            r = client.get(f"{P}/students/{sid}/{route}", headers=family["h"])
            assert r.status_code == 403, f"{route}: {r.text}"
            seen.add(r.json()["detail"])
        assert client.get(f"{P}/dashboard", headers=family["h"], params={"studentId": sid}).status_code == 403
        writes = [("post", "pickup-persons", {"full_name": "Sam Roe", "relation": "Uncle", "phone": "9876543210", "id_proof_type": "PASSPORT", "id_proof_last4": "1234"}),
                  ("post", "gate-passes/1/consent", {"decision": "VERIFIED"}), ("post", "fees/1/checkout", {}),
                  ("post", "ptm-slots/1/book", {}), ("post", "threads", {"recipient_user_id": 1, "recipient_role": "ADMIN", "subject": "Hello", "body": "Hi"})]
        for method, route, body in writes:
            r = getattr(client, method)(f"{P}/students/{sid}/{route}", headers=family["h"], json=body)
            assert r.status_code == 403, f"{route}: {r.text}"
    assert seen == {"You are not linked to this student."}


def test_a_revoked_link_closes_at_once_and_relinking_reopens(client, db, family):
    admin = _h(client, family["users"]["admin"])
    base = f"/api/v1/institutions/{family['inst'].id}"
    ids = f"{family['mum_member'].id}/children/{family['members']['student'].id}"
    link = db.query(ParentStudent).filter_by(parent_user_id=family["mum"].id, student_user_id=family["a"])
    from app.services import institution_service as svc

    svc.unlink_parent_child(db, family["inst"].id, family["users"]["admin"], family["mum_member"].id, family["members"]["student"].id)
    assert link.one().status == "REVOKED" and link.one().can_approve_gate_pass is False, (admin, base, ids)
    assert client.get(f"{P}/students/{family['a']}/attendance", headers=family["h"]).status_code == 403
    assert [c["student_id"] for c in client.get(f"{P}/children", headers=family["h"]).json()] == [family["b"]]
    svc.link_parent_child(db, family["inst"].id, family["users"]["admin"], family["mum_member"].id, family["members"]["student"].id)
    db.expire_all()
    assert link.one().status == "ACTIVE" and link.one().can_approve_gate_pass is False
    assert client.get(f"{P}/students/{family['a']}/attendance", headers=family["h"]).status_code == 200


def test_consent_reaches_the_warden_and_a_decline_cannot_be_overridden(client, db, family):
    row = _pass(db, family)
    url = f"{P}/students/{family['a']}/gate-passes/{row.id}/consent"
    warden = _h(client, family["users"]["admin"])  # who decides this pass at the desk
    base = f"/api/v1/institutions/{family['inst'].id}/hostel/passes/{row.id}"
    assert client.post(url, headers=family["h"], json={"decision": "DECLINED"}).status_code == 422
    r = client.post(url, headers=family["h"], json={"decision": "DECLINED", "reason": "We did not agree"})
    assert r.status_code == 200 and r.json()["guardian_decision"] == "DECLINED" and r.json()["guardian_verified"] is False, r.text
    assert client.post(f"{base}/verify-guardian", headers=warden).status_code == 409
    assert client.post(f"{base}/check-out", headers=warden).status_code == 409
    r = client.post(url, headers=family["h"], json={"decision": "VERIFIED"})
    assert r.status_code == 200 and r.json()["guardian_verified"] is True, r.text
    db.expire_all()
    stored = db.get(CampusHostelPass, row.id)
    assert stored.guardian_verified is True and stored.guardian_verified_by == family["mum"].id
    out = client.post(f"{base}/check-out", headers=warden)
    assert out.status_code == 200, out.text
    assert client.post(url, headers=family["h"], json={"decision": "DECLINED", "reason": "Too late"}).status_code == 409


def test_consent_needs_the_right_and_the_childs_own_pass(client, db, family):
    theirs = _pass(db, family, "student2")
    r = client.post(f"{P}/students/{family['a']}/gate-passes/{theirs.id}/consent", headers=family["h"], json={"decision": "VERIFIED"})
    assert r.status_code == 404, r.text
    link = db.query(ParentStudent).filter_by(parent_user_id=family["mum"].id, student_user_id=family["a"]).one()
    link.can_approve_gate_pass = False
    mine = _pass(db, family)
    r = client.post(f"{P}/students/{family['a']}/gate-passes/{mine.id}/consent", headers=family["h"], json={"decision": "VERIFIED"})
    assert r.status_code == 403, r.text
    db.expire_all()
    assert db.get(CampusHostelPass, mine.id).guardian_verified is False


def test_the_campus_grants_guardian_rights(client, db, family):
    admin = _h(client, family["users"]["admin"])
    url = f"/api/v1/institutions/{family['inst'].id}/parent-links"
    assert len(client.get(url, headers=admin).json()) == 3
    r = client.put(f"{url}/{family['mum_member'].id}/{family['members']['student'].id}", headers=admin,
                   json={"relation": "MOTHER", "is_primary_contact": True, "can_approve_gate_pass": False, "can_pay_fees": False})
    assert r.status_code == 200 and r.json()["relation"] == "MOTHER" and r.json()["can_pay_fees"] is False, r.text
    assert client.put(f"{url}/{family['mum_member'].id}/{family['stranger_member'].id}", headers=admin, json={}).status_code == 404
    assert client.get(url, headers=family["h"]).status_code == 403


def _teaches(db, f):
    """Both teachers belong to the batch of both families' first children, so they may be met and messaged."""
    for member in [f["members"][w].id for w in ("student", "teacher", "teacher2")] + [f["stranger_member"].id]:
        if not db.query(InstitutionBatchMember.id).filter_by(batch_id=f["batch"].id, member_id=member).first():
            db.add(InstitutionBatchMember(batch_id=f["batch"].id, member_id=member))
    db.commit()


def _slot(client, f, start="10:00", end="10:30", who="teacher"):
    day = (datetime.now(timezone.utc) + timedelta(days=3)).date().isoformat()
    return client.post(f"/api/v1/institutions/{f['inst'].id}/ptm-slots", headers=_h(client, f["users"][who]),
                       json={"day": day, "start_time": start, "end_time": end, "mode": "ONLINE", "room_or_link": "https://meet.example.com/x"})


def test_a_meeting_slot_is_booked_once_and_never_twice_at_one_time(client, db, family):
    _teaches(db, family)
    first = _slot(client, family)
    assert first.status_code == 201, first.text
    assert _slot(client, family, "10:15", "10:45").status_code == 409
    clash = _slot(client, family, who="teacher2").json()
    slot = first.json()["id"]
    open_slots = client.get(f"{P}/students/{family['a']}/ptm-slots", headers=family["h"]).json()
    assert {s["id"] for s in open_slots} == {slot, clash["id"]} and all("room_or_link" not in s for s in open_slots)
    r = client.post(f"{P}/students/{family['a']}/ptm-slots/{slot}/book", headers=family["h"], json={"agenda": "Progress"})
    assert r.status_code == 201 and r.json()["room_or_link"].startswith("https://"), r.text
    other = _h(client, family["other"])
    assert client.post(f"{P}/students/{family['stranger'].id}/ptm-slots/{slot}/book", headers=other, json={}).status_code == 409
    r = client.post(f"{P}/students/{family['a']}/ptm-slots/{clash['id']}/book", headers=family["h"], json={})
    assert r.status_code == 409, "the same parent cannot be in two meetings at once"
    assert client.delete(f"{P}/ptm-bookings/{slot}", headers=other).status_code == 404
    assert client.delete(f"{P}/ptm-bookings/{slot}", headers=family["h"]).status_code == 200
    assert db.get(PtmSlot, slot).status == "AVAILABLE"


def test_messages_stay_between_the_parent_and_the_chosen_contact(client, db, family):
    _teaches(db, family)
    teacher = family["users"]["teacher"]
    body = {"recipient_user_id": teacher.id, "recipient_role": "TEACHER", "subject": "Homework", "body": "Could we talk?"}
    bad = client.post(f"{P}/students/{family['a']}/threads", headers=family["h"], json={**body, "recipient_user_id": family["stranger"].id})
    assert bad.status_code == 422, bad.text
    made = client.post(f"{P}/students/{family['a']}/threads", headers=family["h"], json=body)
    assert made.status_code == 201, made.text
    tid = made.json()["id"]
    desk = f"/api/v1/institutions/{family['inst'].id}/parent-threads"
    staff = _h(client, teacher)
    assert [t["id"] for t in client.get(desk, headers=staff).json()] == [tid]
    assert client.get(desk, headers=_h(client, family["users"]["teacher2"])).json() == []
    assert client.get(f"{desk}/{tid}", headers=_h(client, family["users"]["teacher2"])).status_code == 404
    assert client.post(f"{desk}/{tid}/messages", headers=staff, json={"body": "Yes, Friday."}).status_code == 201
    seen = client.get(f"{P}/threads/{tid}", headers=family["h"]).json()
    assert [m["sender_role"] for m in seen["messages"]] == ["PARENT", "TEACHER"]
    assert client.get(f"{P}/threads/{tid}", headers=_h(client, family["other"])).status_code == 404


def test_pickup_people_keep_only_four_id_characters(client, family):
    url = f"{P}/students/{family['a']}/pickup-persons"
    body = {"full_name": "Sam Roe", "relation": "Uncle", "phone": "9876543210", "id_proof_type": "AADHAAR", "id_proof_last4": "123456789012"}
    assert client.post(url, headers=family["h"], json=body).status_code == 422
    r = client.post(url, headers=family["h"], json={**body, "id_proof_last4": "9012"})
    assert r.status_code == 201 and r.json()["id_proof_last4"] == "9012", r.text
    assert client.delete(f"{url}/{r.json()['id']}", headers=family["h"]).json()["status"] == "INACTIVE"


def test_preferences_and_the_fee_summary(client, family):
    assert client.get(f"{P}/preferences", headers=family["h"]).json()["channels"]["in_app"] is True
    r = client.put(f"{P}/preferences", headers=family["h"], json={"bus_delay_alert": False, "channels": {"sms": True}})
    assert r.status_code == 200, r.text
    assert client.get(f"{P}/preferences", headers=family["h"]).json()["bus_delay_alert"] is False
    summary = client.get(f"{P}/fees/summary", headers=family["h"]).json()
    assert len(summary["children"]) == 2 and summary["totals"] == {"billed": 0, "paid": 0, "balance": 0, "overdue": 0}


def test_a_module_left_off_and_a_suspended_campus_are_refused(client, db, family):
    db.add(GovFeatureFlag(institution_id=family["inst"].id, module_key="HOSTEL", enabled=False))
    db.commit()
    r = client.get(f"{P}/students/{family['a']}/hostel", headers=family["h"])
    assert r.status_code == 403 and "Hostel" in r.json()["detail"], r.text
    assert client.get(f"{P}/dashboard", headers=family["h"], params={"studentId": family["a"]}).status_code == 200
    boss = _h(client, family["users"]["super"])
    body = {"tier": "STARTER", "billingCycle": "ANNUAL", "status": "SUSPENDED", "limits": {}}
    r = client.put(f"/api/v1/superadmin/subscriptions/{family['inst'].id}", headers=boss, json=body)
    assert r.status_code == 200, r.text
    for path in (f"students/{family['a']}/attendance", "children", "fees/summary"):
        r = client.get(f"{P}/{path}", headers=family["h"])
        assert r.status_code == 403, f"{path}: {r.text}"


@pytest.mark.parametrize("who", ["admin", "teacher", "student", "warden", "finance", "super"])
def test_only_a_camp_parent_uses_the_parent_api(client, family, who):
    head = _h(client, family["users"][who])
    for path in ("children", "dashboard", "fees/summary", f"students/{family['a']}/attendance"):
        assert client.get(f"{P}/{path}", headers=head).status_code == 403, path


def test_a_camp_parent_is_shut_out_of_staff_and_student_areas(client, family):
    base = f"/api/v1/institutions/{family['inst'].id}"
    for path in ("/api/v1/administration/plan", "/api/v1/superadmin/institutions/provisioning-config", "/api/v1/superadmin/custom-fields",
                 f"{base}/admin/dashboard", f"{base}/admin/students", f"{base}/finance/invoices", f"{base}/finance/dues",
                 f"{base}/hostel/buildings", f"{base}/hostel/residents", f"{base}/transport/routes", f"{base}/transport/vehicles",
                 f"{base}/teacher/dashboard", f"{base}/student/dashboard", f"{base}/student/timetable", f"{base}/parent-threads",
                 f"{base}/ptm-slots", f"{base}/parent-links", f"{base}/members"):
        r = client.get(path, headers=family["h"])
        assert r.status_code in (403, 404, 405), f"{path}: {r.status_code} {r.text[:120]}"


def test_no_campus_read_hands_a_parent_another_familys_child(client, family):
    """Sweeps every campus GET as a parent, also naming the other family's child, and looks for that child in the answer."""
    from app.main import app

    stranger = family["stranger"]
    iid, leaked, tried = family["inst"].id, [], 0
    for route in app.routes:
        path = getattr(route, "path", "")
        if "GET" not in getattr(route, "methods", ()) or not re.match(r"/api/v1/(institutions|admin|superadmin|administration)", path):
            continue
        url = re.sub(r"\{[^}]+\}", "1", path.replace("{institution_id}", str(iid)))
        for params in ({}, {"student_user_id": stranger.id}, {"member_id": family["stranger_member"].id}):
            tried += 1
            r = client.get(url, headers=family["h"], params=params)
            if r.status_code == 200 and stranger.user_email in r.text:
                leaked.append(f"{path} {params}")
    assert tried > 300 and not leaked, leaked


def test_a_parent_who_may_not_pay_cannot_pay_by_either_route(client, db, family, monkeypatch):
    from app.services import tuition_collection

    monkeypatch.setattr(tuition_collection, "online_ready", lambda: True)
    monkeypatch.setattr(tuition_collection, "payments_switched_off", lambda *_a: False)

    class Row:
        id, student_member_id, status, currency, institution_id = 1, family["members"]["student"].id, "active", "INR", family["inst"].id

    monkeypatch.setattr(tuition_collection, "_viewable_assignment", lambda *_a: Row())
    link = db.query(ParentStudent).filter_by(parent_user_id=family["mum"].id, student_user_id=family["a"]).one()
    link.can_pay_fees = False
    db.commit()
    r = client.post(f"/api/v1/institutions/{family['inst'].id}/fees/assignments/1/online-orders", headers=family["h"], json={})
    assert r.status_code == 403 and "not allowed you to pay" in r.json()["detail"], r.text


def _records(db, f):
    """Real rows behind each connector, for the first child only."""
    iid, admin, child = f["inst"].id, f["users"]["admin"], f["members"]["student"]
    today = datetime.now(ZoneInfo(f["inst"].timezone)).date()
    db.add(InstitutionBatchMember(batch_id=f["batch"].id, member_id=child.id))
    course = CampusLearningCourse(institution_id=iid, title="Physics", summary="", created_by=admin.id)
    term = CampusTerm(institution_id=iid, name="Sem 1", starts_on=today - timedelta(days=90), ends_on=today + timedelta(days=90))
    db.add_all([course, term])
    db.flush()
    db.add(StudentAttendanceSummary(institution_id=iid, student_member_id=child.id, course_id=course.id, course_code="PHY", course_name="Physics",
                                    total_sessions=20, attended_sessions=12, od_excused_sessions=0, percentage=60.0))
    db.add(TimetableSlot(institution_id=iid, student_member_id=child.id, day_of_week=today.weekday(), period_no=1, start_time="09:00",
                         end_time="09:50", course_id=course.id, course_name="Physics"))
    db.add(StudentInvoice(institution_id=iid, invoice_number="INV-1", student_member_id=child.id, academic_year="2026-27", net_payable=5000,
                          paid_amount=1000, balance_due=4000, due_date=today - timedelta(days=3), status="OVERDUE", created_by=admin.id))
    db.add(StudentInvoice(institution_id=iid, invoice_number="INV-2", student_member_id=child.id, academic_year="2026-27", net_payable=900,
                          balance_due=900, due_date=today, status="DRAFT", created_by=admin.id))
    exam = CampusExam(institution_id=iid, term_id=term.id, name="Mid Sem", kind="internal", status="published", created_by=admin.id,
                      published_at=datetime.now(timezone.utc))
    db.add(exam)
    db.flush()
    paper = CampusExamPaper(exam_id=exam.id, batch_id=f["batch"].id, subject="Physics", max_marks=100, pass_marks=40, created_by=admin.id,
                            starts_at=datetime.now(timezone.utc) - timedelta(days=5), duration_minutes=180, room="H1")
    db.add(paper)
    db.flush()
    db.add(CampusExamMark(paper_id=paper.id, member_id=child.id, marks=82, absent=False, graded_by=admin.id))
    notice = CampusNotice(institution_id=iid, title="School closed Friday", body="Water works.", priority="URGENT")
    staff_only = CampusNotice(institution_id=iid, title="Staff meeting", body="Room 2.", target_roles=["teacher"])
    db.add_all([notice, staff_only])
    db.commit()
    return exam, notice


def test_the_connectors_report_the_childs_real_records(client, db, family):
    exam, notice = _records(db, family)
    _pass(db, family, status="pending")
    base, head = f"{P}/students/{family['a']}", family["h"]
    assert client.get(f"{base}/attendance", headers=head).json()["percent"] == 60.0
    assert [s["course_name"] for s in client.get(f"{base}/timetable", headers=head).json()] == ["Physics"]
    fees = client.get(f"{base}/fees", headers=head).json()
    assert [i["number"] for i in fees["invoices"]] == ["INV-1"] and fees["totals"] == {"billed": 5000, "paid": 1000, "balance": 4000, "overdue": 4000}
    exams = client.get(f"{base}/exams", headers=head).json()
    assert exams[0]["result"]["percent"] == 82, exams
    other = InstitutionBatch(institution_id=family["inst"].id, name="ECE-A", academic_year="2026-27")
    db.add(other)
    db.flush()
    db.add(CampusExamPaper(exam_id=exam.id, batch_id=other.id, subject="Circuits", max_marks=100, pass_marks=40, created_by=family["users"]["admin"].id,
                           starts_at=datetime.now(timezone.utc), duration_minutes=60))
    db.commit()
    papers = client.get(f"{base}/exams", headers=head).json()[0]["papers"]
    assert [(p["subject"], p["room"]) for p in papers] == [("Physics", "H1")] and papers[0]["ends_at"], "only the child's batch papers"
    ticket = client.get(f"{base}/exams/{exam.id}/hall-ticket", headers=head)
    assert ticket.status_code == 409 and "Outstanding dues" in ticket.text, ticket.text  # unpaid fees hold the ticket back for parents too
    assert [n["title"] for n in client.get(f"{base}/notices", headers=head).json()] == ["School closed Friday"]

    body = client.get(f"{P}/dashboard", headers=head, params={"studentId": family["a"]}).json()
    assert body["kpis"]["attendance_percent"] == 60.0 and body["kpis"]["pending_fee_balance"] == 4000
    assert body["kpis"]["latest_score"] == {"value": 82, "kind": "PERCENT"}
    assert [a["type"] for a in body["pending_actions"]] == ["GATE_PASS", "FEES_OVERDUE", "URGENT_NOTICE"]
    assert {a["type"] for a in body["alerts"]} == {"GATE_PASS", "FEES_OVERDUE", "URGENT_NOTICE", "LOW_ATTENDANCE"} and body["kpis"]["urgent_alerts"] == 4
    assert body["today"][0]["title"] == "Physics" and body["term_performance"][0]["percent"] == 82

    assert client.post(f"{base}/notices/{notice.id}/acknowledge", headers=head).status_code == 200
    after = client.get(f"{P}/dashboard", headers=head, params={"studentId": family["a"]}).json()
    assert "URGENT_NOTICE" not in [a["type"] for a in after["alerts"]]
    summary = client.get(f"{P}/fees/summary", headers=head).json()
    assert summary["totals"]["balance"] == 4000 and sorted(c["balance"] for c in summary["children"]) == [0, 4000]
    sibling = client.get(f"{P}/dashboard", headers=head, params={"studentId": family["b"]}).json()
    assert sibling["kpis"]["pending_fee_balance"] == 0 and sibling["subject_attendance"] == []


def test_a_guardian_without_the_right_is_not_asked_for_consent(client, db, family):
    _pass(db, family, status="pending")
    link = db.query(ParentStudent).filter_by(parent_user_id=family["mum"].id, student_user_id=family["a"]).one()
    link.can_approve_gate_pass = False
    db.commit()
    body = client.get(f"{P}/dashboard", headers=family["h"], params={"studentId": family["a"]}).json()
    assert body["pending_actions"] == [] and body["alerts"] == [] and body["kpis"]["urgent_alerts"] == 0


def test_a_cancelled_fee_account_is_not_owed():
    def account(status, balance):
        return {"status": status, "gross_amount": 1000, "discounts_total": 0, "waivers_total": 0, "paid_total": 0, "balance": balance,
                "installments": [{"status": "overdue", "balance": balance}]}

    assert parent_fees.totals([account("active", 600), account("cancelled", 900)], []) == {"billed": 1000, "paid": 0, "balance": 600, "overdue": 600}


def test_a_parent_cannot_use_resident_or_staff_writes(client, family):
    base = f"/api/v1/institutions/{family['inst'].id}"
    later = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    last = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    for path, body in (("hostel/passes", {"kind": "outpass", "reason": "Visit home", "leaves_at": later, "returns_at": last}),
                       ("ptm-slots", {"day": "2030-01-01", "start_time": "10:00", "end_time": "10:30"})):
        r = client.post(f"{base}/{path}", headers=family["h"], json=body)
        assert r.status_code == 403, f"{path}: {r.status_code} {r.text[:120]}"
