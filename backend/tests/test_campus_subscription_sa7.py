"""Phase SA7: the platform owner sets the subscription; the campus admin runs the campus inside it."""
from datetime import date

import pytest

from app.models.campus_finance import PaymentReceipt
from app.models.institution import Institution, InstitutionMember
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)

P = "/api/v1/superadmin"
A = "/api/v1/administration"


def _plan(**over):
    body = {"tier": "GROWTH", "billingCycle": "ANNUAL", "status": "ACTIVE", "price": 120000,
            "limits": {"maxStudents": 50, "maxStaff": 50}}
    body.update(over)
    return body


def _save(client, w, **over):
    r = client.put(f"{P}/subscriptions/{w['inst'].id}", headers=_h(client, w["users"]["super"]), json=_plan(**over))
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture
def other(db, make_user):
    inst = Institution(name="Other College", slug="other-college", academic_year="2026-27")
    db.add(inst)
    db.flush()
    boss = make_user(role="camp_admin", email="other-admin@example.com")
    member = InstitutionMember(institution_id=inst.id, user_id=boss.id, role="owner", status="active", department="")
    db.add(member)
    db.commit()
    return {"inst": inst, "admin": boss, "member": member}


def test_a_saved_plan_is_what_the_campus_admin_sees(client, world):
    saved = _save(client, world)
    assert saved["tier"] == "GROWTH" and saved["price"] == 120000 and saved["seats"]["students"]["limit"] == 50
    r = client.get(f"{A}/plan", headers=_h(client, world["users"]["admin"]))
    assert r.status_code == 200 and r.json()["tier"] == "GROWTH" and r.json()["limits"]["maxStudents"] == 50


@pytest.mark.parametrize("who", ["admin", "teacher", "student", "finance", "warden", "manager"])
def test_campus_roles_are_refused_the_platform(client, world, who):
    h = _h(client, world["users"][who])
    for path in (f"{P}/tenants", f"{P}/subscriptions/{world['inst'].id}", f"{P}/subscriptions/dashboard", f"{P}/dashboard", f"{P}/audit-logs"):
        assert client.get(path, headers=h).status_code == 403, path
    assert client.put(f"{P}/subscriptions/{world['inst'].id}", headers=h, json=_plan()).status_code == 403
    assert client.put(f"{A}/plan", headers=h, json={}).status_code == 403
    assert client.put(f"{A}/feature-flags/HOSTEL", headers=h, json={"enabled": True}).status_code == 403
    assert client.get(f"{A}/backups", headers=h).status_code == 403
    assert client.put(f"{A}/security-policy", headers=h, json={}).status_code == 403


def test_admin_is_pinned_to_their_own_campus(client, db, world, other):
    h = _h(client, world["users"]["admin"])
    theirs = {"institutionId": other["inst"].id}
    for path in ("plan", "integrations", "audit-logs", "overrides", "people-access/accounts", "institution-profile"):
        assert client.get(f"{A}/{path}", headers=h, params=theirs).status_code == 403, path
    seen = client.get(f"{A}/people-access/accounts", headers=h).json()
    emails = {a["email"] for a in seen}
    assert "other-admin@example.com" not in emails and "a1-super@example.com" not in emails and "a1-teacher@example.com" in emails
    for target, code in ((other["admin"], 404), (world["users"]["super"], 404)):
        r = client.post(f"{A}/people-access/accounts/{target.id}/status", headers=h, json={"status": "suspended"})
        assert r.status_code == code, r.text
    r = client.post(f"{A}/people-access/accounts/{world['users']['teacher'].id}/role", headers=h, json={"role": "superadmin"})
    assert r.status_code == 403, r.text
    db.add(PaymentReceipt(institution_id=other["inst"].id, receipt_number="OTHER-1", student_member_id=other["member"].id,
                          total_amount=10, collected_by=other["admin"].id))
    db.commit()
    assert client.get(f"{A}/lookup/receipts", headers=h, params={"q": "OTHER"}).json() == []
    receipt = db.query(PaymentReceipt).filter_by(receipt_number="OTHER-1").one()
    r = client.post(f"{A}/overrides", headers=h, json={"overrideType": "RECEIPT_REVERSAL", "targetId": receipt.id,
                                                       "reason": "Trying another campus receipt"})
    assert r.status_code == 404, r.text
    r = client.post(f"{A}/overrides", headers=h, json={"overrideType": "MAINTENANCE_TOGGLE", "targetId": 0, "enabled": True,
                                                       "reason": "Trying to stop the platform"})
    assert r.status_code == 403, r.text


def test_a_campus_admins_role_limits_stay_on_their_campus(client, world, other):
    mine, theirs = _h(client, world["users"]["admin"]), _h(client, other["admin"])
    r = client.put(f"{A}/people-access/permissions/camp_teacher", headers=mine, json={"revoked": ["exams.marks.enter"]})
    assert r.status_code == 200, r.text
    assert client.get(f"{A}/people-access/permissions", headers=theirs).json()["camp_teacher"] == []
    teacher = client.get("/api/v1/access/my-permissions", headers=_h(client, world["users"]["teacher"])).json()
    assert teacher["revoked"] == ["exams.marks.enter"]
    assert client.put(f"{A}/people-access/permissions/admin", headers=mine, json={"revoked": []}).status_code == 409


def test_seat_limits_stop_new_students_and_staff(client, db, world, make_user):
    inst = world["inst"]
    _save(client, world, limits={"maxStudents": 2, "maxStaff": 100})
    extra = make_user(role="camp_student", email="third@example.com")
    r = client.post(f"{A}/people-access/accounts", headers=_h(client, world["users"]["admin"]),
                    json={"fullName": "Third Student", "email": "new-student@example.com", "role": "student", "institutionId": inst.id})
    assert r.status_code == 409 and "Seat limit reached" in r.json()["detail"], r.text
    from fastapi import HTTPException

    db.add(InstitutionMember(institution_id=inst.id, user_id=extra.id, role="student", status="active", department=""))
    with pytest.raises(HTTPException):
        db.commit()
    db.rollback()
    seats = client.get(f"{P}/subscriptions/{inst.id}", headers=_h(client, world["users"]["super"])).json()["seats"]
    assert seats["students"]["used"] == 2 and seats["students"]["warning"] is True


MODULE_ROUTES = [("HOSTEL", "hostel/blocks"), ("TRANSPORT", "transport/routes"), ("FINANCE", "finance/receipts"), ("EXAMS", "exams")]


@pytest.mark.parametrize("key,path", MODULE_ROUTES)
def test_an_unpaid_module_is_closed_and_reopens(client, world, key, path):
    w = world
    h, boss = _h(client, w["users"]["super"]), _h(client, w["users"]["admin"])
    url = f"/api/v1/institutions/{w['inst'].id}/{path}"
    assert client.get(url, headers=boss).status_code == 200
    assert client.put(f"{P}/subscriptions/{w['inst'].id}/modules/{key}", headers=h, json={"enabled": False}).status_code == 200
    r = client.get(url, headers=boss)
    assert r.status_code == 403 and r.json()["moduleDisabled"] == key, r.text
    client.put(f"{P}/subscriptions/{w['inst'].id}/modules/{key}", headers=h, json={"enabled": True})
    assert client.get(url, headers=boss).status_code == 200


def test_suspension_locks_the_campus_but_not_sileos(client, world, other):
    w = world
    _save(client, w, status="SUSPENDED")
    for who in ("admin", "teacher", "student"):
        r = client.get(f"/api/v1/institutions/{w['inst'].id}", headers=_h(client, w["users"][who]))
        assert r.status_code == 403 and r.json()["subscriptionSuspended"] is True, f"{who} {r.text}"
    assert client.get(f"{P}/subscriptions/{w['inst'].id}", headers=_h(client, w["users"]["super"])).status_code == 200
    assert client.get(f"/api/v1/institutions/{w['inst'].id}", headers=_h(client, w["users"]["super"])).status_code == 200
    assert client.get(f"/api/v1/institutions/{other['inst'].id}", headers=_h(client, other["admin"])).status_code == 200
    _save(client, w, status="ACTIVE")
    assert client.get(f"/api/v1/institutions/{w['inst'].id}", headers=_h(client, w["users"]["admin"])).status_code == 200


def test_the_superadmin_does_not_run_daily_campus_work(client, world):
    w = world
    h = _h(client, w["users"]["super"])
    for path in ("hostel/blocks", "finance/receipts", "exams", "admin/dashboard", "today"):
        r = client.get(f"/api/v1/institutions/{w['inst'].id}/{path}", headers=h)
        assert r.status_code == 403 and r.json()["platformOwnerOnly"] is True, f"{path} {r.text}"


def test_connected_admin_reset_and_invoices(client, world):
    w = world
    iid, h = w["inst"].id, _h(client, w["users"]["super"])
    admins = client.get(f"{P}/tenants/{iid}/admins", headers=h).json()
    assert [a["primary"] for a in admins].count(True) == 1
    primary = next(a for a in admins if a["primary"])
    r = client.post(f"{P}/tenants/{iid}/admins/{primary['userId']}/reset-access", headers=h)
    assert r.status_code == 200 and r.json()["temporaryPassword"]
    assert client.post(f"{P}/tenants/{iid}/admins/{w['users']['teacher'].id}/reset-access", headers=h).status_code == 404
    period = {"periodStart": str(date(2026, 1, 1)), "periodEnd": str(date(2026, 12, 31)), "amount": 120000}
    made = client.post(f"{P}/subscriptions/{iid}/invoices", headers=h, json=period)
    assert made.status_code == 201, made.text
    assert client.post(f"{P}/subscriptions/{iid}/invoices", headers=h, json=period).status_code == 409
    paid = client.post(f"{P}/subscriptions/{iid}/invoices/{made.json()['id']}/paid", headers=h)
    assert paid.json()["status"] == "PAID"
    assert "SILEOS subscription" in client.get(f"{P}/subscriptions/{iid}/invoices/{made.json()['id']}/download", headers=h).text
    actions = [e["action"] for e in client.get(f"{P}/subscriptions/{iid}/events", headers=h).json()]
    assert {"invoice.paid", "campus_admin.access_reset"} <= set(actions)
    assert client.get(f"{P}/subscriptions/dashboard", headers=h).status_code == 200


def test_suspension_and_unpaid_modules_reach_the_administration_routes(client, world):
    w = world
    boss, owner = _h(client, w["users"]["admin"]), _h(client, w["users"]["super"])
    client.put(f"{P}/subscriptions/{w['inst'].id}/modules/FINANCE", headers=owner, json={"enabled": False})
    r = client.post(f"{A}/overrides", headers=boss, json={"overrideType": "RECEIPT_REVERSAL", "targetId": 1, "reason": "Module is not paid for"})
    assert r.status_code == 403 and "not part" in r.json()["detail"], r.text
    _save(client, w, status="SUSPENDED")
    for path in ("people-access/accounts", "integrations", "audit-logs", "overrides"):
        assert client.get(f"{A}/{path}", headers=boss).status_code == 403, path
    assert client.get(f"{A}/plan", headers=boss).status_code == 200
    assert client.get(f"{A}/audit-logs", headers=owner).status_code == 200


def test_a_campus_admin_cannot_mint_a_superadmin_and_can_ask_for_an_upgrade(client, world):
    w = world
    boss = _h(client, w["users"]["admin"])
    for mode in ("ACCOUNT", "INVITE"):
        r = client.post(f"{A}/people-access/accounts", headers=boss, json={"fullName": "Sneaky", "email": "sneaky@example.com", "role": "superadmin",
                                                                          "institutionId": w["inst"].id, "mode": mode})
        assert r.status_code == 422, r.text
    r = client.post(f"/api/v1/institutions/{w['inst'].id}/plan-requests", headers=boss, json={"plan": "campus", "note": "more seats"})
    assert r.status_code == 201, r.text
    queue = client.get("/api/v1/institutions/platform/plan-requests", headers=_h(client, w["users"]["super"]))
    assert queue.status_code == 200 and queue.json()[0]["note"] == "more seats"


def test_a_campus_admin_cannot_buy_their_way_to_another_plan(client, db, world):
    w = world
    r = client.post(f"/api/v1/institutions/{w['inst'].id}/billing/subscribe", headers=_h(client, w["users"]["owner"]),
                    json={"plan": "enterprise", "expected_plan_id": "plan_x"})
    assert r.status_code == 403 and "SILEOS sets your plan" in r.json()["detail"], r.text


@pytest.mark.parametrize("who", ["owner", "admin"])
def test_every_admin_screen_can_read_what_it_shows(client, world, who):
    """One address per admin screen and tab: a screen that 403s for its own user is a missing access."""
    h = _h(client, world["users"][who])
    pa = "people-access"
    for path in ("plan", "usage", "seats", "feature-flags", "subscription-invoices", "integrations", "api-keys", "webhooks", "institution-profile",
                 "academic-periods", "activity", "sessions", "audit-logs", "audit-logs/export", "overrides", "lookup/receipts?q=RC",
                 f"{pa}/institutions", f"{pa}/accounts", f"{pa}/permissions", f"{pa}/invitations", f"{pa}/audit"):
        r = client.get(f"{A}/{path}", headers=h)
        assert r.status_code == 200, f"{who} {path} {r.status_code} {r.text[:200]}"


def test_admin_sessions_and_invoices_stay_on_their_campus(client, world, other):
    w = world
    iid = w["inst"].id
    boss, owner = _h(client, w["users"]["admin"]), _h(client, w["users"]["super"])
    for user in (w["users"]["teacher"], other["admin"]):
        client.get("/api/v1/access/my-permissions", headers=_h(client, user))
    rows = client.get(f"{A}/sessions", headers=boss).json()
    ids = {r["userId"] for r in rows}
    assert w["users"]["teacher"].id in ids and other["admin"].id not in ids and w["users"]["super"].id not in ids
    everyone = client.get(f"{A}/sessions", headers=owner).json()
    foreign = next(r for r in everyone if r["userId"] == other["admin"].id)
    assert client.delete(f"{A}/sessions/{foreign['sessionId']}", headers=boss).status_code == 404
    mine = next(r for r in rows if r["userId"] == w["users"]["teacher"].id)
    assert client.delete(f"{A}/sessions/{mine['sessionId']}", headers=boss).status_code == 200
    period = {"periodStart": "2026-01-01", "periodEnd": "2026-12-31", "amount": 5000}
    made = client.post(f"{P}/subscriptions/{iid}/invoices", headers=owner, json=period).json()
    assert [i["number"] for i in client.get(f"{A}/subscription-invoices", headers=boss).json()] == [made["number"]]
    assert client.get(f"{A}/subscription-invoices", headers=_h(client, other["admin"])).json() == []
    assert client.get(f"{A}/subscription-invoices/{made['id']}/download", headers=_h(client, other["admin"])).status_code == 404
    _save(client, w, status="SUSPENDED")
    assert client.get(f"{A}/subscription-invoices/{made['id']}/download", headers=boss).status_code == 200
    assert client.get(f"{A}/sessions", headers=boss).status_code == 403
