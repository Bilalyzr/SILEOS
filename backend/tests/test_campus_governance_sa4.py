"""Phase SA4: masked secrets, honest connection checks, safe webhook targets, audit search, override rules."""
import pytest

from app.services import governance_outbound as outbound
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)

A = "/api/v1/administration"
S = "/api/v1/superadmin"


def _boss(client, w):
    return _h(client, w["users"]["super"])


def test_secret_stays_masked_and_health_needs_a_real_success(client, world, monkeypatch):
    w, h = world, _boss(client, world)
    q = {"institutionId": w["inst"].id}
    body = {"providerType": "SMTP_EMAIL", "providerName": "Mail", "publicConfigJson": {"host": "smtp.example.com", "port": 587, "username": "u"},
            "secret": "very-secret-value-9876"}
    made = client.post(f"{A}/integrations", headers=h, params=q, json=body)
    assert made.status_code == 201, made.text
    listed = client.get(f"{A}/integrations", headers=h, params=q).text
    assert "very-secret-value" not in listed and "9876" in listed
    url = f"{A}/integrations/{made.json()['id']}/test"

    def refuse(*_a):
        raise outbound.Refused("The mail server rejected the username or password.")

    monkeypatch.setattr(outbound, "_smtp", refuse)
    r = client.post(url, headers=h, params=q).json()
    assert r["lastTestStatus"] == "FAILED" and "very-secret" not in str(r)
    monkeypatch.setattr(outbound, "_smtp", lambda *_a: None)
    assert client.post(url, headers=h, params=q).json()["lastTestStatus"] == "HEALTHY"


@pytest.mark.parametrize("host", ["127.0.0.1", "10.0.0.5", "169.254.169.254", "::1", "localhost"])
def test_private_addresses_are_refused(host):
    with pytest.raises(outbound.Refused):
        outbound.public_host(host)


def test_webhook_test_refuses_local_target(client, world):
    w, h = world, _boss(client, world)
    q = {"institutionId": w["inst"].id}
    hook = client.post(f"{A}/webhooks", headers=h, params=q, json={"url": "https://127.0.0.1/hook", "events": ["a"]})
    assert hook.status_code == 201, hook.text
    assert client.post(f"{A}/webhooks/{hook.json()['id']}/test", headers=h, params=q).status_code == 422


def test_audit_search_dates_and_safe_csv(client, db, world):
    from app.services.governance_audit import record_audit_event

    h = _boss(client, world)
    record_audit_event(db, module="SYSTEM", action="probe.one", target_label="=HYPERLINK(1)", commit=True)
    found = client.get(f"{S}/audit-logs", headers=h, params={"q": "probe."}).json()
    assert found["total"] == 1 and found["items"][0]["action"] == "probe.one"
    assert client.get(f"{S}/audit-logs", headers=h, params={"end": "2000-01-01"}).json()["total"] == 0
    out = client.get(f"{S}/audit-logs/export", headers=h, params={"q": "probe."})
    assert out.status_code == 200 and "'=HYPERLINK(1)" in out.text


def test_override_reason_is_enforced_and_lookups_are_superadmin_only(client, world):
    w, h = world, _boss(client, world)
    body = {"overrideType": "RECEIPT_REVERSAL", "targetId": 1, "reason": "too short"}
    assert client.post(f"{S}/overrides", headers=h, json=body).status_code == 422
    assert client.post(f"{S}/overrides", headers=h, json={**body, "reason": "               "}).status_code == 422
    assert client.get(f"{S}/lookup/students", headers=h, params={"q": "a@"}).status_code == 200
    assert client.get(f"{S}/lookup/receipts", headers=h, params={"q": "%%"}).json() == []
    assert client.get(f"{S}/lookup/sheets", headers=_h(client, w["users"]["admin"]), params={"q": "ab"}).status_code == 403


def test_snapshots_need_postgres_and_missing_file_is_404(client, world):
    h = _boss(client, world)
    assert client.post(f"{A}/backups", headers=h).status_code == 501
    assert client.get(f"{A}/backups/999/download", headers=h).status_code == 404


def test_changing_the_destination_needs_the_secret_again(client, world):
    w, h = world, _boss(client, world)
    q = {"institutionId": w["inst"].id}
    body = {"providerType": "SMTP_EMAIL", "providerName": "Mail", "publicConfigJson": {"host": "smtp.example.com", "port": 587}}
    made = client.post(f"{A}/integrations", headers=h, params=q, json={**body, "secret": "very-secret-value-9876"}).json()
    url = f"{A}/integrations/{made['id']}"
    same = {**body, "publicConfigJson": {"host": "smtp.example.com", "port": "587"}, "isEnabled": True}
    assert client.put(url, headers=h, params=q, json=same).status_code == 200
    moved = {**body, "publicConfigJson": {"host": "evil.example.net", "port": 587}}
    assert client.put(url, headers=h, params=q, json=moved).status_code == 422
    assert client.put(url, headers=h, params=q, json={**moved, "secret": "another-secret-1111"}).status_code == 200


def test_lookups_find_real_records(client, db, world):
    from datetime import date, datetime, timezone

    from app.models.campus_exams import CampusExam, CampusExamPaper
    from app.models.campus_finance import PaymentReceipt
    from app.models.campus_student import ExamCycle

    w, h = world, _boss(client, world)
    inst, admin, member = w["inst"], w["users"]["admin"], w["members"]["student"]
    cycle = ExamCycle(institution_id=inst.id, name="Midterm cycle", academic_year="2026-27", starts_on=date(2026, 9, 1), ends_on=date(2026, 9, 9))
    exam = CampusExam(institution_id=inst.id, term_id=1, name="Midterm Alpha", created_by=admin.id)
    db.add_all([cycle, exam])
    db.flush()
    now = datetime.now(timezone.utc)
    paper = CampusExamPaper(exam_id=exam.id, batch_id=w["batch"].id, subject="Physics", max_marks=50, starts_at=now, duration_minutes=60,
                            created_by=admin.id, locked_at=now)
    receipt = PaymentReceipt(institution_id=inst.id, receipt_number="RC-LOOK-1", student_member_id=member.id, total_amount=500, collected_by=admin.id)
    db.add_all([paper, receipt])
    db.commit()

    def find(kind, term):
        return client.get(f"{S}/lookup/{kind}", headers=h, params={"q": term}).json()

    assert [r["id"] for r in find("receipts", "look-1")] == [receipt.id]
    assert [r["id"] for r in find("sheets", "physic")] == [paper.id]
    found = find("students", "a1-student@")
    assert [r["id"] for r in found] == [member.id] and found[0]["cycles"][0]["name"] == "Midterm cycle"
