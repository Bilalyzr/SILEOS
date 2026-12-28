"""Fees, payment, receipts, gate consent and commute requests through the parent API, one child at a time."""
from datetime import datetime, timedelta, timezone

from app.models.campus_hostel import CampusHostelPass
from app.models.campus_transport import CampusTransportAssignment, CampusTransportRoute, CampusTransportStop
from app.models.campus_transport_rider_requests import CampusTransportRiderRequest
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)
from tests.test_fee_collection import _sign, gateway  # noqa: F401  (gateway is a fixture)
from tests.test_parent_guardian_api import P, _pass, family  # noqa: F401  (family is a fixture)


def _account(db, f, balance=5000):
    """A real tuition account for the first child, billed through the same service the office uses."""
    from app.models.tuition import TuitionFeeAssignment, TuitionFeePlan, TuitionInstallment, TuitionInstallmentTemplate, TuitionLedgerEntry

    iid, admin, child = f["inst"].id, f["users"]["admin"], f["members"]["student"]
    today = datetime.now(timezone.utc).date()
    plan = TuitionFeePlan(institution_id=iid, name="Annual tuition", academic_year="2026-27", currency="INR", created_by=admin.id)
    db.add(plan)
    db.flush()
    row = TuitionFeeAssignment(institution_id=iid, plan_id=plan.id, student_member_id=child.id, currency="INR", gross_amount=balance,
                               status="active", assigned_on=today, assigned_by=admin.id)
    db.add(row)
    db.flush()
    template = TuitionInstallmentTemplate(plan_id=plan.id, name="Term 1", sequence=1, due_on=today + timedelta(days=10), amount=balance)
    db.add(template)
    db.flush()
    part = TuitionInstallment(assignment_id=row.id, template_id=template.id, name="Term 1", sequence=1, due_on=today + timedelta(days=10), amount_due=balance)
    db.add(part)
    db.flush()
    db.add(TuitionLedgerEntry(institution_id=iid, assignment_id=row.id, installment_id=part.id, entry_type="charge", amount=balance,
                              effective_on=today, memo="Term 1", created_by=admin.id))
    db.commit()
    return row


def _discount(db, f, account, amount):
    """A posted discount, recorded the way the office records one."""
    from app.models.tuition import TuitionAdjustment, TuitionInstallment, TuitionLedgerEntry

    admin, today = f["users"]["admin"].id, datetime.now(timezone.utc).date()
    part = db.query(TuitionInstallment).filter_by(assignment_id=account.id).one()
    row = TuitionAdjustment(institution_id=account.institution_id, assignment_id=account.id, kind="discount", amount=amount,
                            reason="Sibling", status="posted", approved_by=admin,
                            idempotency_key="p3-discount", request_hash="0" * 64)
    db.add(row)
    db.flush()
    db.add(TuitionLedgerEntry(institution_id=account.institution_id, assignment_id=account.id, installment_id=part.id, adjustment_id=row.id,
                              entry_type="discount", amount=-amount, effective_on=today, memo="Sibling", created_by=admin))
    db.commit()


def _url(f, path, child="a"):
    return f"{P}/students/{f[child]}/{path}"


def test_paying_online_updates_the_balance_and_lists_a_receipt(client, db, family, gateway):
    account, h = _account(db, family), family["h"]
    before = client.get(_url(family, "fees"), headers=h).json()
    assert before["totals"]["balance"] == 5000 and before["onlinePayments"] is True, before
    r = client.post(_url(family, f"fees/{account.id}/checkout"), headers=h, json={"amount": 2000})
    assert r.status_code == 201, r.text
    order, gw = r.json()["order"], r.json()["checkout"]["order_id"]
    gateway.payments["pay_1"] = {"id": "pay_1", "order_id": gw, "amount": 200000, "currency": "INR", "status": "captured"}
    body = {"razorpay_order_id": gw, "razorpay_payment_id": "pay_1", "razorpay_signature": "0" * 64}
    assert client.post(_url(family, f"fee-orders/{order['id']}/verify"), headers=h, json=body).status_code == 400
    body["razorpay_signature"] = _sign(gw, "pay_1")
    assert client.post(_url(family, f"fee-orders/{order['id']}/verify"), headers=h, json=body, params={}).status_code == 200
    assert client.get(_url(family, "fees"), headers=h).json()["totals"]["balance"] == 3000
    statement = client.get(_url(family, "fee-statement"), headers=h).json()
    assert [(x["kind"], x["amount"]) for x in statement["receipts"]] == [("tuition", 2000)], statement
    assert [x["amount"] for x in statement["ledger"]] == [5000, -2000]
    _discount(db, family, account, 500)
    statement = client.get(_url(family, "fee-statement"), headers=h).json()
    now = client.get(_url(family, "fees"), headers=h).json()["totals"]["balance"]
    assert sum(x["amount"] for x in statement["ledger"]) == now == 2500 and statement["relief"] == 500, statement
    assert client.get(_url(family, f"receipts/{statement['receipts'][0]['id']}"), headers=h).status_code == 200
    # the sibling can see and settle none of it
    assert client.get(_url(family, "fee-statement", "b"), headers=h).json()["receipts"] == []
    assert client.post(_url(family, f"fee-orders/{order['id']}/verify", "b"), headers=h, json=body).status_code == 404


def test_consent_in_the_parent_api_is_what_the_warden_reads(client, db, family):
    row = _pass(db, family, status="pending")
    r = client.post(_url(family, f"gate-passes/{row.id}/consent"), headers=family["h"], json={"decision": "VERIFIED"})
    assert r.status_code == 200, r.text
    db.expire_all()
    assert db.get(CampusHostelPass, row.id).guardian_verified is True


def test_a_parent_asks_for_a_stop_change_once(client, db, family):
    iid, admin, child = family["inst"].id, family["users"]["admin"], family["members"]["student"]
    body = {"request_type": "stop_change", "note": "We moved house"}
    url = _url(family, "transport/requests")
    assert client.post(url, headers=family["h"], json=body).status_code == 409, "not a rider yet"
    route = CampusTransportRoute(institution_id=iid, name="North", route_code="N1", created_by=admin.id)
    db.add(route)
    db.flush()
    stop = CampusTransportStop(route_id=route.id, sequence=1, name="Market", pickup_time="07:30", drop_time="17:00")
    db.add(stop)
    db.flush()
    db.add(CampusTransportAssignment(institution_id=iid, route_id=route.id, stop_id=stop.id, member_id=child.id, status="active",
                                     started_on=datetime.now(timezone.utc).date(), pass_number="BP-1", created_by=admin.id))
    db.commit()
    seen = client.get(_url(family, "transport"), headers=family["h"]).json()
    assert seen["pass"]["pass_number"] == "BP-1" and seen["pass"]["route_code"] == "N1" and seen["stop"]["pickup_time"] == "07:30", seen
    assert client.post(url, headers=family["h"], json=body).status_code == 201
    assert client.post(url, headers=family["h"], json=body).status_code == 409
    assert db.query(CampusTransportRiderRequest).one().member_id == child.id
    assert client.get(_url(family, "transport/requests", "b"), headers=family["h"]).json() == []


def test_the_hostel_read_feeds_consent_for_that_child_only(client, db, family):
    row = _pass(db, family, status="pending")
    mine = client.get(_url(family, "hostel"), headers=family["h"]).json()
    assert [(p["id"], p["status"], p["guardian_decision"]) for p in mine["passes"]] == [(row.id, "pending", "")], mine
    assert client.get(_url(family, "hostel", "b"), headers=family["h"]).json()["passes"] == []


def test_a_delayed_trip_raises_the_alert_without_an_incident(client, db, family):
    from zoneinfo import ZoneInfo

    from app.models.campus_transport_fleet import CampusTransportTripLog

    iid, admin, child = family["inst"].id, family["users"]["admin"], family["members"]["student"]
    today = datetime.now(ZoneInfo(family["inst"].timezone)).date()
    route = CampusTransportRoute(institution_id=iid, name="North", created_by=admin.id)
    db.add(route)
    db.flush()
    stop = CampusTransportStop(route_id=route.id, sequence=1, name="Market")
    db.add(stop)
    db.flush()
    db.add(CampusTransportAssignment(institution_id=iid, route_id=route.id, stop_id=stop.id, member_id=child.id, status="active",
                                     started_on=today, created_by=admin.id))
    db.add(CampusTransportTripLog(institution_id=iid, route_id=route.id, trip_date=today, shift="MORNING", status="DELAYED"))
    db.commit()
    seen = client.get(_url(family, "transport"), headers=family["h"]).json()
    assert [i["type"] for i in seen["incidents"]] == ["MORNING_TRIP_DELAYED"], seen
