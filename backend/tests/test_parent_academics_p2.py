"""Parent academics, leave, exam readiness and mentoring: real records, one child at a time."""
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from app.models.campus_finance import StudentInvoice
from app.models.campus_operations import CampusAttendance
from app.models.campus_student import ExamCycle, StudentLeaveRequest, StudentResult
from app.models.campus_teacher_ops import CampusIntervention
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)
from tests.test_parent_guardian_api import P, family  # noqa: F401  (family is a fixture)


def _today(f):
    return datetime.now(ZoneInfo(f["inst"].timezone)).date()


def _get(client, f, path, child="a"):
    r = client.get(f"{P}/students/{f[child]}/{path}", headers=f["h"])
    assert r.status_code == 200, f"{path}: {r.text}"
    return r.json()


def test_attendance_counts_the_daily_register_and_leaves_excused_days_out(client, db, family):
    today = _today(family)
    for back, status in enumerate(("absent", "present", "late", "excused")):
        db.add(CampusAttendance(batch_id=family["batch"].id, member_id=family["members"]["student"].id, day=today - timedelta(days=back),
                                status=status, recorded_by=family["users"]["teacher"].id))
    db.commit()
    body = _get(client, family, "attendance")
    assert (body["present"], body["total"], body["percent"]) == (2, 3, 66.7) and body["absences_this_month"] == 1, body
    assert len(body["records"]) == 4 and body["subjects"] == []
    other = _get(client, family, "attendance", "b")
    assert other["records"] == [] and other["total"] == 0, "nothing crosses to the sibling"


def test_leave_applied_by_a_parent_reaches_the_record_once(client, db, family):
    url = f"{P}/students/{family['a']}/leaves"
    day = _today(family) + timedelta(days=2)
    body = {"leave_type": "PERSONAL", "from_date": day.isoformat(), "to_date": day.isoformat(), "reason": "Family function"}
    r = client.post(url, headers=family["h"], json=body)
    assert r.status_code == 201 and r.json()["status"] == "PENDING" and "Submitted by parent" in r.json()["reason"], r.text
    assert client.post(url, headers=family["h"], json=body).status_code == 409
    assert client.post(url, headers=family["h"], json={**body, "to_date": (day - timedelta(days=1)).isoformat()}).status_code == 422
    assert client.post(url, headers=family["h"], json={**body, "attachment_url": "http://x.example/a"}).status_code == 422
    row = db.query(StudentLeaveRequest).one()
    assert row.student_member_id == family["members"]["student"].id
    assert len(_get(client, family, "leaves")) == 1 and _get(client, family, "leaves", "b") == []
    r = client.post(f"{P}/students/{family['stranger'].id}/leaves", headers=family["h"], json=body)
    assert r.status_code == 403, r.text


def test_readiness_follows_the_official_gate(client, db, family):
    admin, today = family["users"]["admin"], _today(family)
    assert _get(client, family, "exam-readiness")["eligible"] is True
    db.add(ExamCycle(institution_id=family["inst"].id, name="Finals", academic_year="2026-27", term_label="Sem 1",
                     starts_on=today + timedelta(days=5), ends_on=today + timedelta(days=15), status="PLANNED"))
    db.add(StudentInvoice(institution_id=family["inst"].id, invoice_number="EX-1", student_member_id=family["members"]["student"].id,
                          academic_year="2026-27", net_payable=700, balance_due=700, due_date=today, status="PUBLISHED", created_by=admin.id))
    db.commit()
    body = _get(client, family, "exam-readiness")
    assert body["cycle"] == "Finals" and body["finance_cleared"] is False and body["attendance_cleared"] is True and body["balance_due"] == 700, body
    assert _get(client, family, "exam-readiness", "b")["finance_cleared"] is True


def test_results_hide_unpublished_terms_and_mentoring_is_per_child(client, db, family):
    child, iid = family["members"]["student"].id, family["inst"].id
    db.add(StudentResult(institution_id=iid, student_member_id=child, term_label="Sem 1", sgpa=8.1, cgpa=8.0, result_status="PASS",
                         subjects='[{"subject": "Physics", "marks": 82, "max_marks": 100, "percentage": 82, "passed": true}]',
                         published_at=datetime.now(timezone.utc)))
    db.add(StudentResult(institution_id=iid, student_member_id=child, term_label="Sem 2", sgpa=0, cgpa=0))
    db.add(CampusIntervention(institution_id=iid, student_member_id=child, mentor_member_id=family["members"]["teacher"].id,
                              trigger_reason="Low marks", notes="Spoke with student", action_plan="Weekly revision",
                              follow_up_on=date(2030, 1, 15), status="open"))
    db.commit()
    assert [r["term_label"] for r in _get(client, family, "results")] == ["Sem 1"]
    mine = _get(client, family, "mentoring")
    assert mine["at_risk"] is True and mine["entries"][0]["action_plan"] == "Weekly revision" and mine["entries"][0]["follow_up_on"] == "2030-01-15"
    other = _get(client, family, "mentoring", "b")
    assert other == {"at_risk": False, "plan": "", "entries": []} and _get(client, family, "results", "b") == []


def test_children_carry_roll_number_and_batches_and_courses_read(client, family):
    listed = client.get(f"{P}/children", headers=family["h"]).json()
    assert all({"roll_no", "program", "batches"} <= set(c) for c in listed)
    assert _get(client, family, "courses") == []


def test_terms_stay_in_order_when_an_old_one_is_published_again(client, db, family):
    child, iid, today = family["members"]["student"].id, family["inst"].id, _today(family)
    now = datetime.now(timezone.utc)
    for label, published in (("Sem 9", now), ("Sem 10", now - timedelta(days=100))):  # Sem 9 was re-evaluated today
        db.add(StudentResult(institution_id=iid, student_member_id=child, term_label=label, sgpa=7, cgpa=7, published_at=published))
    db.commit()
    assert [r["term_label"] for r in _get(client, family, "results")] == ["Sem 10", "Sem 9"]
    for label, back in (("Sem 9", 10), ("Sem 10", 400)):  # real cycle dates win over the label
        db.add(ExamCycle(institution_id=iid, name=label, academic_year="2026-27", term_label=label, starts_on=today - timedelta(days=back),
                         ends_on=today - timedelta(days=back - 5), status="COMPLETED"))
    db.commit()
    assert [r["term_label"] for r in _get(client, family, "results")] == ["Sem 9", "Sem 10"]
