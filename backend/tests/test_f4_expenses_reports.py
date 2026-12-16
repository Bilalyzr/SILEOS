"""Phase F4: expenses, vendors, petty cash, cross-module cost feed, reports."""

from datetime import date, timedelta

import pytest

from app.models.institution import Institution, InstitutionMember

ROOT = "/api/v1/institutions"


@pytest.fixture
def f4_world(db, make_user):
    inst = Institution(
        name=f"F4 College {date.today().toordinal()}",
        slug=f"f4-{date.today().toordinal()}",
        academic_year="2026-27",
    )
    db.add(inst)
    db.flush()

    finance = make_user(role="camp_finance", email="f4-finance@example.com")
    admin = make_user(role="camp_admin", email="f4-admin@example.com")
    student = make_user(role="camp_student", email="f4-student@example.com")
    for user, role in ((finance, "finance"), (admin, "admin"), (student, "student")):
        db.add(InstitutionMember(institution_id=inst.id, user_id=user.id, role=role, status="active", department=""))
    db.commit()
    return {"inst": inst, "finance": finance, "admin": admin, "student": student}


def _headers(client, user):
    r = client.post(
        "/api/v1/auth/login",
        json={"email": user.user_email, "password": "Test@123"},
    )
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_vendor_crud_and_list(client, f4_world):
    w = f4_world
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/vendors",
        headers=_headers(client, w["finance"]),
        json={"name": "ABC Suppliers", "category": "Lab Supplies", "gst_or_tax_id": "GST123", "contact_phone": "9876543210", "bank_details": "HDFC 1234"},
    )
    assert r.status_code == 201, r.text
    vid = r.json()["id"]
    r = client.get(f"{ROOT}/{w['inst'].id}/finance/vendors", headers=_headers(client, w["finance"]))
    assert r.status_code == 200
    assert any(v["id"] == vid for v in r.json())
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/vendors/{vid}",
        headers=_headers(client, w["finance"]),
        json={"name": "ABC Suppliers Ltd", "status": "ACTIVE"},
    )
    assert r.status_code == 200
    assert r.json()["name"] == "ABC Suppliers Ltd"


def test_expense_create_pending_approve_pay(client, f4_world):
    w = f4_world
    # Create vendor first
    v = client.post(
        f"{ROOT}/{w['inst'].id}/finance/vendors",
        headers=_headers(client, w["finance"]),
        json={"name": "Power Co", "category": "UTILITIES"},
    )
    assert v.status_code == 201
    vid = v.json()["id"]
    # Create expense > threshold -> PENDING
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/expenses",
        headers=_headers(client, w["finance"]),
        json={"expense_date": date.today().isoformat(), "category": "UTILITIES", "vendor_id": vid, "description": "Electricity bill", "amount": 15000, "payment_mode": "BANK_TRANSFER", "source_module": "MANUAL"},
    )
    assert r.status_code == 201, r.text
    assert r.json()["approval_status"] == "PENDING"
    exp_id = r.json()["id"]
    # Finance cannot approve
    r = client.post(f"{ROOT}/{w['inst'].id}/finance/expenses/{exp_id}/review", headers=_headers(client, w["finance"]), json={"status": "APPROVED"})
    assert r.status_code == 403
    # Admin approves
    r = client.post(f"{ROOT}/{w['inst'].id}/finance/expenses/{exp_id}/review", headers=_headers(client, w["admin"]), json={"status": "APPROVED"})
    assert r.status_code == 200
    assert r.json()["approval_status"] == "APPROVED"
    # Finance cannot mark paid
    r = client.post(f"{ROOT}/{w['inst'].id}/finance/expenses/{exp_id}/review", headers=_headers(client, w["finance"]), json={"status": "PAID", "bank_ref": "UTR123"})
    assert r.status_code == 403
    # Admin marks paid
    r = client.post(f"{ROOT}/{w['inst'].id}/finance/expenses/{exp_id}/review", headers=_headers(client, w["admin"]), json={"status": "PAID", "bank_ref": "UTR123"})
    assert r.status_code == 200
    assert r.json()["approval_status"] == "PAID"


def test_petty_cash_upsert_and_list(client, f4_world):
    w = f4_world
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/petty-cash",
        headers=_headers(client, w["finance"]),
        json={"cashier_id": w["finance"].id, "date": date.today().isoformat(), "opening_float": 5000, "cash_outflows": 1200, "replenishments": 1000, "current_balance": 4800, "notes": "Day 1"},
    )
    assert r.status_code == 201, r.text
    r = client.get(f"{ROOT}/{w['inst'].id}/finance/petty-cash", headers=_headers(client, w["finance"]))
    assert r.status_code == 200
    assert len(r.json()) >= 1


def test_cost_feed_transport_hostel(client, f4_world):
    w = f4_world
    r = client.get(f"{ROOT}/{w['inst'].id}/finance/cost-feed", headers=_headers(client, w["finance"]))
    assert r.status_code == 200
    data = r.json()
    assert "transport" in data and "hostel" in data and "grand_total" in data


def test_collection_register_report(client, f4_world):
    w = f4_world
    # Create an invoice directly for the student and pay it
    head = client.post(f"{ROOT}/{w['inst'].id}/finance/heads", headers=_headers(client, w["finance"]), json={"code": "TUIT", "name": "Tuition", "category": "TUITION"}).json()["id"]
    inv = client.post(f"{ROOT}/{w['inst'].id}/finance/invoices", headers=_headers(client, w["finance"]), json={
        "student_member_id": w["student"].id,
        "academic_year": "2026-27",
        "term_label": "Term 1",
        "line_items": [{"feeHeadId": head, "description": "Tuition", "amount": 5000}],
        "due_date": (date.today() + timedelta(days=30)).isoformat(),
        "source_module": "ACADEMICS",
    }).json()
    client.post(f"{ROOT}/{w['inst'].id}/finance/payments", headers=_headers(client, w["finance"]), json={"student_member_id": w["student"].id, "invoice_allocations": [{"invoiceId": inv["id"], "amount": 5000}], "payment_mode": "CASH"})
    today = date.today()
    r = client.post(f"{ROOT}/{w['inst'].id}/finance/reports/collection-register", headers=_headers(client, w["finance"]), json={"date_from": today.isoformat(), "date_to": today.isoformat()})
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list)
    if len(data) >= 1:
        row = data[0]
        assert "receipt_number" in row and "fee_head" in row and "mode" in row


def test_fee_head_summary_report(client, f4_world):
    w = f4_world
    today = date.today()
    r = client.post(f"{ROOT}/{w['inst'].id}/finance/reports/fee-head-summary", headers=_headers(client, w["finance"]), json={"date_from": today.isoformat(), "date_to": today.isoformat()})
    assert r.status_code == 200
    # Should return array (may be empty if no invoices with line items)
    assert isinstance(r.json(), list)


def test_income_expense_report(client, f4_world):
    w = f4_world
    today = date.today()
    r = client.post(f"{ROOT}/{w['inst'].id}/finance/reports/income-expense", headers=_headers(client, w["finance"]), json={"date_from": today.isoformat(), "date_to": today.isoformat()})
    assert r.status_code == 200
    data = r.json()
    assert "income" in data and "expense" in data and "net_surplus" in data


def test_audit_log_report(client, f4_world):
    w = f4_world
    today = date.today()
    r = client.get(f"{ROOT}/{w['inst'].id}/finance/reports/audit-log", headers=_headers(client, w["finance"]), params={"date_from": today.isoformat(), "date_to": today.isoformat()})
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_expense_filters(client, f4_world):
    w = f4_world
    r = client.get(f"{ROOT}/{w['inst'].id}/finance/expenses", params={"approval_status": "PENDING", "category": "UTILITIES"}, headers=_headers(client, w["finance"]))
    assert r.status_code == 200
    for e in r.json():
        assert e["approval_status"] == "PENDING" or e["category"] == "UTILITIES"


def test_rbac_non_finance_blocked(client, db, make_user, f4_world):
    w = f4_world
    teacher = make_user(role="camp_teacher", email="f4-teacher@example.com")
    db.add(InstitutionMember(institution_id=w["inst"].id, user_id=teacher.id, role="teacher", status="active", department=""))
    db.commit()
    for path in ("finance/expenses", "finance/vendors", "finance/petty-cash", "finance/reports/collection-register"):
        if path.endswith("/collection-register"):
            r = client.post(f"{ROOT}/{w['inst'].id}/finance/reports/collection-register", headers=_headers(client, teacher), json={"date_from": date.today().isoformat(), "date_to": date.today().isoformat()})
        else:
            r = client.get(f"{ROOT}/{w['inst'].id}/{path}", headers=_headers(client, teacher))
        assert r.status_code == 403, (path, r.text)