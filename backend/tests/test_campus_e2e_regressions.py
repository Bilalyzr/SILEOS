"""Regressions found by the end-to-end verification."""
from datetime import date
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)


def test_fee_staff_read_back_what_was_created_and_others_cannot(client, db, world):
    url = f"/api/v1/institutions/{world['inst'].id}/finance/structures"
    finance = _h(client, world["users"]["finance"])
    body = {"academic_year": "2026-27", "program_or_grade": "B.Tech", "items": [{"feeHeadId": 1, "amount": 500, "frequency": "TERM"}],
            "installments": [{"label": "Term 1", "due_date": "2026-09-01", "amount": 500}]}
    assert client.post(url, headers=finance, json=body).status_code == 201
    listed = client.get(url, headers=finance)
    assert listed.status_code == 200, listed.text
    assert [(r["program_or_grade"], r["installments"][0]["amount"]) for r in listed.json()] == [("B.Tech", 500)]
    for role in ("student", "teacher", "warden", "manager"):
        assert client.get(url, headers=_h(client, world["users"][role])).status_code == 403, role


def test_a_full_batch_takes_no_more_students(client, db, world):
    from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember

    batch = InstitutionBatch(institution_id=world["inst"].id, name="Tiny", academic_year="2026-27", max_capacity=1, department="X")
    db.add(batch)
    db.commit()
    students = db.query(InstitutionMember).filter_by(institution_id=world["inst"].id, role="student").all()
    assert students, "the fixture has a student"
    db.add(InstitutionBatchMember(batch_id=batch.id, member_id=students[0].id))
    owner = _h(client, world["users"]["owner"])
    from app.models.user import User
    extra = User(user_login="seat2", user_email="seat2@example.com", user_pass="x", user_nicename="seat2", display_name="Seat Two")
    db.add(extra)
    db.flush()
    second = InstitutionMember(institution_id=world["inst"].id, user_id=extra.id, role="student", status="active")
    db.add(second)
    db.commit()
    url = f"/api/v1/institutions/{world['inst'].id}/batches/{batch.id}/members"
    refused = client.post(url, headers=owner, json={"member_ids": [second.id]})
    assert refused.status_code == 409 and "full" in refused.text, refused.text
    assert client.post(url, headers=owner, json={"member_ids": [students[0].id]}).status_code < 300, "re-adding a seated student is fine"
    assert db.query(InstitutionBatchMember).filter_by(batch_id=batch.id).count() == 1


def test_trip_log_filters_by_day(client, db, world):
    url = f"/api/v1/institutions/{world['inst'].id}/transport/trips?day=2026-12-29"
    r = client.get(url, headers=_h(client, world["users"]["manager"]))
    assert r.status_code == 200 and r.json() == [], r.text


def test_paying_the_mirrored_hostel_invoice_clears_the_fee_account(db, world, monkeypatch):
    """The fee account stays open in tuition; the money Finance took on the invoice still counts."""
    from decimal import Decimal

    from app.models.campus_finance import StudentInvoice
    from app.services import campus_dues

    inst, member = world["inst"].id, world["members"]["student"].id
    monkeypatch.setattr(campus_dues, "account_due", lambda *_: Decimal(500))
    assert campus_dues.module_due(db, inst, member, "HOSTEL") == 500
    invoice = StudentInvoice(institution_id=inst, invoice_number="INV-H1", student_member_id=member, academic_year="2026-27",
                             net_payable=500, paid_amount=200, balance_due=300, source_module="HOSTEL", status="PARTIALLY_PAID",
                             due_date=date.today(), created_by=world["users"]["finance"].id)
    db.add(invoice)
    db.commit()
    assert campus_dues.module_due(db, inst, member, "HOSTEL") == 300
    invoice.paid_amount, invoice.balance_due, invoice.status = 500, 0, "PAID"
    db.commit()
    assert campus_dues.module_due(db, inst, member, "HOSTEL") == 0
