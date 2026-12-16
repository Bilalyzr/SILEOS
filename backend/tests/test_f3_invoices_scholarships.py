"""Phase F3: invoices, bulk billing, scholarships, concessions, refunds tests."""

from datetime import date, timedelta

import pytest

from app.models.institution import Institution, InstitutionMember

ROOT = "/api/v1/institutions"


@pytest.fixture
def f3_world(db, make_user):
    inst = Institution(
        name=f"F3 College {date.today().toordinal()}",
        slug=f"f3-{date.today().toordinal()}",
        academic_year="2026-27",
    )
    db.add(inst)
    db.flush()

    finance = make_user(role="camp_finance", email="f3-finance@example.com")
    admin = make_user(role="camp_admin", email="f3-admin@example.com")
    student = make_user(role="camp_student", email="f3-student@example.com")
    for user, role in ((finance, "finance"), (admin, "admin"), (student, "student")):
        db.add(InstitutionMember(institution_id=inst.id, user_id=user.id, role=role, status="active", department="Grade 10"))
    db.commit()
    return {"inst": inst, "finance": finance, "admin": admin, "student": student}


def _headers(client, user):
    r = client.post(
        "/api/v1/auth/login",
        json={"email": user.user_email, "password": "Test@123"},
    )
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _fee_head(client, w, code, category="TUITION"):
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/heads",
        headers=_headers(client, w["finance"]),
        json={"code": code, "name": code, "category": category},
    )
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _fee_structure(client, w, head_id, installment_amt=5000):
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/structures",
        headers=_headers(client, w["finance"]),
        json={
            "academic_year": "2026-27",
            "program_or_grade": "Grade 10",
            "batch_id": None,
            "items": [{"feeHeadId": head_id, "amount": installment_amt, "frequency": "TERM"}],
            "installments": [{"label": "Term 1", "dueDate": (date.today() + timedelta(days=30)).isoformat(), "amount": installment_amt}],
            "late_fee_grace_days": 5,
            "late_fee_type": "FLAT",
            "late_fee_amount": 200,
            "late_fee_max_cap": 500,
        },
    )
    assert r.status_code == 201, r.text
    return r.json()["id"]


def test_invoice_detail_endpoint(client, f3_world):
    w = f3_world
    head_id = _fee_head(client, w, "TUIT")
    structure_id = _fee_structure(client, w, head_id)
    # Create invoice via bulk to get one
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/bulk-billing/generate",
        headers=_headers(client, w["finance"]),
        json={
            "academic_year": "2026-27",
            "fee_structure_id": structure_id,
            "term_label": "Term 1",
            "installment_label": "Term 1",
            "due_date": (date.today() + timedelta(days=30)).isoformat(),
        },
    )
    assert r.status_code == 201, r.text
    # Fetch invoices
    r = client.get(f"{ROOT}/{w['inst'].id}/finance/invoices", headers=_headers(client, w["finance"]))
    assert r.status_code == 200
    inv = r.json()[0]
    # Detail
    r = client.get(f"{ROOT}/{w['inst'].id}/finance/invoices/{inv['id']}", headers=_headers(client, w["finance"]))
    assert r.status_code == 200, r.text
    detail = r.json()
    assert "concessions" in detail and "receipts" in detail and "ledger" in detail


def test_bulk_billing_preview_and_generate(client, f3_world):
    w = f3_world
    head_id = _fee_head(client, w, "TUIT2")
    structure_id = _fee_structure(client, w, head_id)
    # Preview
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/bulk-billing/preview",
        headers=_headers(client, w["finance"]),
        json={
            "academic_year": "2026-27",
            "fee_structure_id": structure_id,
            "term_label": "Term 1",
            "installment_label": "Term 1",
            "due_date": (date.today() + timedelta(days=30)).isoformat(),
        },
    )
    assert r.status_code == 200, r.text
    preview = r.json()
    assert preview["eligible_count"] >= 1
    assert preview["total_billing_value"] > 0
    # Generate
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/bulk-billing/generate",
        headers=_headers(client, w["finance"]),
        json={
            "academic_year": "2026-27",
            "fee_structure_id": structure_id,
            "term_label": "Term 1",
            "installment_label": "Term 1",
            "due_date": (date.today() + timedelta(days=30)).isoformat(),
        },
    )
    assert r.status_code == 201, r.text
    gen = r.json()
    assert gen["created"] >= 1
    # Duplicate protection: second generate should skip
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/bulk-billing/generate",
        headers=_headers(client, w["finance"]),
        json={
            "academic_year": "2026-27",
            "fee_structure_id": structure_id,
            "term_label": "Term 1",
            "installment_label": "Term 1",
            "due_date": (date.today() + timedelta(days=30)).isoformat(),
        },
    )
    assert r.status_code == 201
    assert r.json()["created"] == 0
    assert r.json()["skipped_duplicates"] >= 1


def test_adhoc_invoice(client, f3_world):
    w = f3_world
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/invoices/adhoc",
        headers=_headers(client, w["finance"]),
        json={
            "student_member_id": w["student"].id,
            "academic_year": "2026-27",
            "term_label": "Library Fine",
            "line_items": [{"description": "Lost book", "amount": 300}],
            "due_date": (date.today() + timedelta(days=15)).isoformat(),
            "source_module": "MANUAL",
        },
    )
    assert r.status_code == 201, r.text
    inv = r.json()
    assert inv["source_module"] == "MANUAL"
    assert inv["line_items"][0]["description"] == "Lost book"
    assert inv["status"] == "ISSUED"


def test_scholarship_scheme_crud(client, f3_world):
    w = f3_world
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/scholarships",
        headers=_headers(client, w["finance"]),
        json={"name": "Merit Scholarship", "scheme_type": "PERCENTAGE", "value": 25, "applicable_fee_heads": [], "max_beneficiaries": 10},
    )
    assert r.status_code == 201, r.text
    scheme_id = r.json()["id"]
    r = client.get(f"{ROOT}/{w['inst'].id}/finance/scholarships", headers=_headers(client, w["finance"]))
    assert r.status_code == 200
    assert any(s["id"] == scheme_id for s in r.json())


def test_concession_maker_checker(client, f3_world):
    w = f3_world
    head_id = _fee_head(client, w, "TUIT3")
    structure_id = _fee_structure(client, w, head_id)
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/bulk-billing/generate",
        headers=_headers(client, w["finance"]),
        json={
            "academic_year": "2026-27",
            "fee_structure_id": structure_id,
            "term_label": "Term 1",
            "installment_label": "Term 1",
            "due_date": (date.today() + timedelta(days=30)).isoformat(),
        },
    )
    assert r.status_code == 201
    # Get the invoice
    r = client.get(f"{ROOT}/{w['inst'].id}/finance/invoices", headers=_headers(client, w["finance"]))
    inv = r.json()[0]
    # Finance requests concession
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/concessions",
        headers=_headers(client, w["finance"]),
        json={"student_member_id": w["student"].id, "invoice_id": inv["id"], "request_type": "SCHOLARSHIP", "amount": 1000, "reason": "Merit"},
    )
    assert r.status_code == 201
    conc_id = r.json()["id"]
    # Finance cannot approve
    r = client.post(f"{ROOT}/{w['inst'].id}/finance/concessions/{conc_id}/approve", headers=_headers(client, w["finance"]))
    assert r.status_code == 403
    # Admin approves
    r = client.post(f"{ROOT}/{w['inst'].id}/finance/concessions/{conc_id}/approve", headers=_headers(client, w["admin"]))
    assert r.status_code == 200, r.text
    # Verify invoice balance reduced
    r = client.get(f"{ROOT}/{w['inst'].id}/finance/invoices/{inv['id']}", headers=_headers(client, w["finance"]))
    assert r.status_code == 200
    assert r.json()["concession_amount"] == 1000


def test_refund_workflow(client, f3_world):
    w = f3_world
    # Request refund
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/refunds",
        headers=_headers(client, w["finance"]),
        json={"student_member_id": w["student"].id, "refund_type": "SECURITY_DEPOSIT", "amount": 5000, "payout_mode": "BANK_TRANSFER", "bank_ref": "UTR123"},
    )
    assert r.status_code == 201
    ref_id = r.json()["id"]
    # Finance cannot approve
    r = client.post(f"{ROOT}/{w['inst'].id}/finance/refunds/{ref_id}/approve", headers=_headers(client, w["finance"]))
    assert r.status_code == 403
    # Admin approves
    r = client.post(f"{ROOT}/{w['inst'].id}/finance/refunds/{ref_id}/approve", headers=_headers(client, w["admin"]))
    assert r.status_code == 200
    # Admin marks paid
    r = client.post(f"{ROOT}/{w['inst'].id}/finance/refunds/{ref_id}/pay", headers=_headers(client, w["admin"]))
    assert r.status_code == 200
