"""Finance RBAC sheet alignment: finance records and pays approved expenses,
only management approves, and a student sees only their own scholarships and
refund status."""
from datetime import date

import pytest

from app.models.institution import Institution, InstitutionMember

ROOT = "/api/v1/institutions"


@pytest.fixture
def world(db, make_user):
    inst = Institution(
        name=f"Sheet College {date.today().toordinal()}",
        slug=f"sheet-{date.today().toordinal()}",
        academic_year="2026-27",
    )
    db.add(inst)
    db.flush()
    users = {
        "finance": make_user(role="camp_finance", email="rs-finance@example.com"),
        "admin": make_user(role="camp_admin", email="rs-admin@example.com"),
        "student": make_user(role="camp_student", email="rs-student@example.com"),
        "other": make_user(role="camp_student", email="rs-other@example.com"),
    }
    roles = {"finance": "finance", "admin": "admin", "student": "student", "other": "student"}
    members = {}
    for key, user in users.items():
        m = InstitutionMember(institution_id=inst.id, user_id=user.id, role=roles[key], status="active", department="")
        db.add(m)
        members[key] = m
    db.commit()
    return {"inst": inst, "users": users, "members": members}


def _h(client, user):
    r = client.post("/api/v1/auth/login", json={"email": user.user_email, "password": "Test@123"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _expense(client, w, amount):
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/expenses",
        headers=_h(client, w["users"]["finance"]),
        json={"expense_date": date.today().isoformat(), "category": "OTHER", "description": "Lab", "amount": amount},
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_finance_records_and_pays_only_approved_expenses(client, world):
    w = world
    big = _expense(client, w, 20000)
    assert big["approval_status"] == "PENDING"
    base = f"{ROOT}/{w['inst'].id}/finance/expenses/{big['id']}"
    fin, adm = _h(client, w["users"]["finance"]), _h(client, w["users"]["admin"])

    assert client.post(f"{base}/review", headers=fin, json={"status": "APPROVED"}).status_code == 403
    assert client.post(f"{base}/pay", headers=fin, json={"bank_ref": "UTR1"}).status_code == 409
    assert client.post(f"{base}/review", headers=adm, json={"status": "APPROVED"}).status_code == 200
    paid = client.post(f"{base}/pay", headers=fin, json={"bank_ref": "UTR1"})
    assert paid.status_code == 200, paid.text
    assert paid.json()["approval_status"] == "PAID"
    # PAID is no longer reachable through the approver endpoint
    assert client.post(f"{base}/review", headers=adm, json={"status": "PAID"}).status_code == 422


def test_small_expense_is_auto_approved_then_paid_by_finance(client, world):
    w = world
    small = _expense(client, w, 5000)
    assert small["approval_status"] == "APPROVED"
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/expenses/{small['id']}/pay",
        headers=_h(client, w["users"]["finance"]), json={"bank_ref": "CASH-1"},
    )
    assert r.status_code == 200, r.text


def test_student_cannot_pay_or_approve_expenses(client, world):
    w = world
    big = _expense(client, w, 20000)
    stu = _h(client, w["users"]["student"])
    base = f"{ROOT}/{w['inst'].id}/finance/expenses/{big['id']}"
    assert client.post(f"{base}/pay", headers=stu, json={"bank_ref": "x"}).status_code == 403
    assert client.post(f"{base}/review", headers=stu, json={"status": "APPROVED"}).status_code == 403


def test_refund_flow_finance_requests_admin_approves_finance_pays(client, world):
    w = world
    base = f"{ROOT}/{w['inst'].id}/finance/refunds"
    fin, adm = _h(client, w["users"]["finance"]), _h(client, w["users"]["admin"])
    r = client.post(base, headers=fin, json={
        "student_member_id": w["members"]["student"].id, "refund_type": "SECURITY_DEPOSIT", "amount": 2500,
    })
    assert r.status_code == 201, r.text
    rid = r.json()["id"]
    assert client.post(f"{base}/{rid}/approve", headers=fin).status_code == 403
    assert client.post(f"{base}/{rid}/approve", headers=adm).status_code == 200
    assert client.post(f"{base}/{rid}/pay", headers=fin).status_code == 200


def test_student_sees_only_own_scholarships_and_refunds(client, world):
    w = world
    fin = _h(client, w["users"]["finance"])
    iid = w["inst"].id
    assert client.post(f"{ROOT}/{iid}/finance/concessions", headers=fin, json={
        "student_member_id": w["members"]["student"].id, "request_type": "SCHOLARSHIP",
        "amount": 900, "reason": "Merit",
    }).status_code == 201
    assert client.post(f"{ROOT}/{iid}/finance/refunds", headers=fin, json={
        "student_member_id": w["members"]["student"].id, "refund_type": "EXCESS_PAYMENT", "amount": 300,
    }).status_code == 201
    mine = client.get(f"{ROOT}/{iid}/finance/my", headers=_h(client, w["users"]["student"]))
    assert mine.status_code == 200, mine.text
    body = mine.json()
    assert [c["amount"] for c in body["concessions"]] == [900.0]
    assert [r["amount"] for r in body["refunds"]] == [300.0]
    assert "requested_by" not in body["concessions"][0] and "approved_by" not in body["refunds"][0]
    other = client.get(f"{ROOT}/{iid}/finance/my", headers=_h(client, w["users"]["other"])).json()
    assert other["concessions"] == [] and other["refunds"] == []


# ------------------------------------------------------------ dashboard contract


def _dash(client, w, who, query="role=finance"):
    return client.get(f"{ROOT}/{w['inst'].id}/dashboard?days=30&{query}", headers=_h(client, w["users"][who]))


def test_finance_dashboard_has_zero_safe_numbers_on_an_empty_campus(client, world):
    w = world
    for who in ("finance", "admin"):
        r = _dash(client, w, who)
        assert r.status_code == 200, r.text
        body = r.json()
        tiles = {t["key"]: t["value"] for t in body["tiles"]}
        for key in ("collected", "net_surplus", "pending_approvals", "collection_rate", "outstanding", "receipts_today"):
            assert key in tiles, key
            assert tiles[key] not in (None, "", "—", "NaN"), (key, tiles[key])
        assert tiles["collected"] == "INR 0" and tiles["collection_rate"] == "0%"
        assert {b["key"] for b in body["bars"]} >= {"aging", "payment_mix"}
        assert {t["key"] for t in body["tables"]} >= {"top_overdue", "pending_approvals"}


def test_dashboard_counts_pending_approvals_and_net_surplus(client, world):
    w = world
    _expense(client, w, 20000)  # above the threshold: waits for approval
    tiles = {t["key"]: t for t in _dash(client, w, "finance").json()["tiles"]}
    assert tiles["pending_approvals"]["value"] == "1"
    rows = {t["key"]: t["rows"] for t in _dash(client, w, "admin").json()["tables"]}["pending_approvals"]
    assert rows and rows[0][0].startswith("Expense")


def test_dashboard_role_access(client, world):
    w = world
    assert _dash(client, w, "student").status_code == 403
    assert _dash(client, w, "admin", "role=warden").status_code == 200
    assert _dash(client, w, "admin", "role=transport").status_code == 200
    assert _dash(client, w, "admin", "").status_code == 200
