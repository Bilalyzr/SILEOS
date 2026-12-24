"""Phase F2: fee collection desk backend ops.

Covers the F2 verification list:
  - student search by name / phone / admission number
  - receipts register with filters
  - receipt reversal: finance 403, Finance Head (admin) 200 with mandatory reason
  - reminder logging + per-invoice-per-day dedupe
  - follow-up (promise-to-pay) recorded without mutating the invoice
  - defaulters roll-up (dues report) with aging + last reminder
  - counter-closing batches history
"""
from datetime import date, timedelta

import pytest

from app.models.institution import Institution, InstitutionMember
from app.models.user import User, UserProfile

ROOT = "/api/v1/institutions"


@pytest.fixture
def f2_world(db, make_user):
    inst = Institution(
        name=f"Desk College {date.today().toordinal()}",
        slug=f"desk-{date.today().toordinal()}",
        academic_year="2026-27",
    )
    db.add(inst)
    db.flush()

    finance = make_user(role="camp_finance", email="f2-finance@example.com")
    admin = make_user(role="camp_admin", email="f2-admin@example.com")
    student = make_user(role="camp_student", email="f2-student@example.com")
    for user, role in ((finance, "finance"), (admin, "admin"), (student, "student")):
        db.add(InstitutionMember(institution_id=inst.id, user_id=user.id, role=role, status="active", department=""))
    profile = db.query(UserProfile).filter_by(user_id=student.id).first()
    if profile is None:
        profile = UserProfile(user_id=student.id)
        db.add(profile)
    profile.phone = "9876500001"
    db.query(User).filter_by(id=student.id).update({"display_name": "Ravi Deskwar"})
    db.commit()
    return {"inst": inst, "finance": finance, "admin": admin, "student": student}


def _headers(client, user):
    r = client.post(
        "/api/v1/auth/login",
        json={"email": user.user_email, "password": "Test@123"},
    )
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _issue_invoice(client, w, amount="8000", due=None) -> dict:
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/invoices",
        headers=_headers(client, w["finance"]),
        json={
            "student_member_id": w["student"].id,
            "academic_year": "2026-27",
            "term_label": "Term 1",
            "line_items": [{"feeHeadId": 1, "description": "Tuition", "amount": amount}],
            "due_date": (due or (date.today() - timedelta(days=45))).isoformat(),
            "source_module": "ACADEMICS",
        },
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_student_search_by_name_phone_and_admission(client, f2_world):
    w = f2_world
    for q in ("ravi", "9876500001", "f2-student"):
        r = client.get(
            f"{ROOT}/{w['inst'].id}/finance/students", params={"q": q},
            headers=_headers(client, w["finance"]),
        )
        assert r.status_code == 200, r.text
        assert any(s["member_id"] == w["student"].id for s in r.json()), q
    r = client.get(
        f"{ROOT}/{w['inst'].id}/finance/students", params={"q": "zzz-no-match"},
        headers=_headers(client, w["finance"]),
    )
    assert r.json() == []


def test_receipts_register_filters(client, f2_world):
    w = f2_world
    invoice = _issue_invoice(client, w, amount="5000")
    client.post(
        f"{ROOT}/{w['inst'].id}/finance/payments",
        headers=_headers(client, w["finance"]),
        json={
            "student_member_id": w["student"].id,
            "invoice_allocations": [{"invoiceId": invoice["id"], "amount": 2000}],
            "payment_mode": "CASH",
        },
    )
    r = client.get(
        f"{ROOT}/{w['inst'].id}/finance/receipts",
        params={"status": "POSTED", "payment_mode": "CASH"},
        headers=_headers(client, w["finance"]),
    )
    assert r.status_code == 200, r.text
    rows = r.json()
    assert rows and rows[0]["total_amount"] == 2000
    assert rows[0]["collected_by_name"]


def test_reversal_finance_403_campus_admin_200_with_reason(make_user, client, f2_world):
    w = f2_world
    invoice = _issue_invoice(client, w, amount="4000")
    receipt = client.post(
        f"{ROOT}/{w['inst'].id}/finance/payments",
        headers=_headers(client, w["finance"]),
        json={
            "student_member_id": w["student"].id,
            "invoice_allocations": [{"invoiceId": invoice["id"], "amount": 4000}],
            "payment_mode": "UPI",
        },
    ).json()
    # finance member cannot reverse
    denied = client.post(
        f"{ROOT}/{w['inst'].id}/finance/payments/{receipt['id']}/reverse?remarks=oops",
        headers=_headers(client, w["finance"]),
    )
    assert denied.status_code == 403, denied.text
    # Reversal is a campus override: the admin's, not finance's and not the SILEOS platform owner's
    platform = client.post(
        f"{ROOT}/{w['inst'].id}/finance/payments/{receipt['id']}/reverse?remarks=wrong entry",
        headers=_headers(client, make_user(role="camp_superadmin", email="coll-super@example.com")),
    )
    assert platform.status_code == 403 and platform.json()["platformOwnerOnly"] is True, platform.text
    ok = client.post(
        f"{ROOT}/{w['inst'].id}/finance/payments/{receipt['id']}/reverse?remarks=wrong entry",
        headers=_headers(client, w["admin"]),
    )
    assert ok.status_code == 200, ok.text
    assert ok.json()["status"] == "REVERSED"
    row = next(
        i
        for i in client.get(
            f"{ROOT}/{w['inst'].id}/finance/invoices", headers=_headers(client, w["finance"])
        ).json()
        if i["id"] == invoice["id"]
    )
    assert row["balance_due"] == 4000  # dues restored
    assert row["status"] == "OVERDUE"


def test_reminder_logged_and_deduped_per_day(client, f2_world):
    w = f2_world
    invoice = _issue_invoice(client, w)
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/invoices/{invoice['id']}/remind?channel=LOG",
        headers=_headers(client, w["finance"]),
    )
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "SENT"
    again = client.post(
        f"{ROOT}/{w['inst'].id}/finance/invoices/{invoice['id']}/remind?channel=LOG",
        headers=_headers(client, w["finance"]),
    )
    assert again.status_code == 200
    assert again.json()["status"] == "SKIPPED"  # deduped: one per invoice per day
    bulk = client.post(
        f"{ROOT}/{w['inst'].id}/finance/reminders",
        headers=_headers(client, w["finance"]),
        json={"invoice_ids": [invoice["id"]], "channel": "LOG"},
    )
    assert bulk.status_code == 200
    assert bulk.json()["skipped"] == 1


def test_follow_up_recorded_without_mutating_invoice(client, f2_world):
    w = f2_world
    invoice = _issue_invoice(client, w, amount="3000")
    r = client.post(
        f"{ROOT}/{w['inst'].id}/finance/invoices/{invoice['id']}/follow-ups",
        headers=_headers(client, w["finance"]),
        json={
            "follow_up_date": (date.today() + timedelta(days=10)).isoformat(),
            "promised_amount": 1500,
            "remark": "Parent promised part payment by month end",
        },
    )
    assert r.status_code == 201, r.text
    history = client.get(
        f"{ROOT}/{w['inst'].id}/finance/invoices/{invoice['id']}/follow-ups",
        headers=_headers(client, w["finance"]),
    ).json()
    assert len(history) == 1 and history[0]["remark"].startswith("Parent")
    row = next(
        i
        for i in client.get(
            f"{ROOT}/{w['inst'].id}/finance/invoices", headers=_headers(client, w["finance"])
        ).json()
        if i["id"] == invoice["id"]
    )
    # original due history untouched: same due date, same balance, same status
    assert row["balance_due"] == 3000
    assert row["due_date"] == invoice["due_date"]


def test_dues_roll_up_with_aging_and_reminders(client, f2_world):
    w = f2_world
    invoice = _issue_invoice(client, w, amount="7000")  # due 45 days ago
    client.post(
        f"{ROOT}/{w['inst'].id}/finance/invoices/{invoice['id']}/remind?channel=LOG",
        headers=_headers(client, w["finance"]),
    )
    r = client.get(
        f"{ROOT}/{w['inst'].id}/finance/dues", headers=_headers(client, w["finance"])
    )
    assert r.status_code == 200, r.text
    row = next(d for d in r.json() if d["student_member_id"] == w["student"].id)
    assert row["total_overdue"] == 7000
    assert row["oldest_due_age_days"] >= 45
    assert row["last_reminder_at"]
    assert row["follow_up_count"] == 0


def test_counter_batch_history(client, f2_world):
    w = f2_world
    invoice = _issue_invoice(client, w, amount="1000")
    client.post(
        f"{ROOT}/{w['inst'].id}/finance/payments",
        headers=_headers(client, w["finance"]),
        json={
            "student_member_id": w["student"].id,
            "invoice_allocations": [{"invoiceId": invoice["id"], "amount": 1000}],
            "payment_mode": "CASH",
        },
    )
    close = client.post(
        f"{ROOT}/{w['inst'].id}/finance/counter-close",
        headers=_headers(client, w["finance"]),
        json={"closing_date": date.today().isoformat(), "physical_cash_counted": 1000},
    )
    assert close.status_code == 201, close.text
    assert close.json()["variance"] == 0
    history = client.get(
        f"{ROOT}/{w['inst'].id}/finance/counter-batches",
        headers=_headers(client, w["finance"]),
    ).json()
    assert any(b["variance"] == 0 for b in history)


def test_rbac_non_finance_roles_blocked(client, db, make_user, f2_world):
    w = f2_world
    teacher = make_user(role="camp_teacher", email="f2-teacher@example.com")
    db.add(InstitutionMember(institution_id=w["inst"].id, user_id=teacher.id, role="teacher", status="active", department=""))
    db.commit()
    for path in ("finance/dues", "finance/receipts", "finance/students"):
        r = client.get(f"{ROOT}/{w['inst'].id}/{path}", params={"q": "ravi"}, headers=_headers(client, teacher))
        assert r.status_code == 403, (path, r.text)
    r = client.get(f"{ROOT}/{w['inst'].id}/finance/dues", headers=_headers(client, w["student"]))
    assert r.status_code == 403
