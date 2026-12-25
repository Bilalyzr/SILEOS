"""Institution creation wizard API: atomic, custom quotas honoured, Superadmin only."""
import pytest

from app.models.campus_governance import GovAuditLog, GovCustomField, GovFeatureFlag, GovSubscriptionPlan
from app.models.campus_subscription import GovSaasInvoice
from app.models.institution import Institution, InstitutionBatch, InstitutionMember
from app.models.user import User
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)

P = "/api/v1/superadmin"
A = "/api/v1/administration"
URL = f"{P}/institutions"


def _body(**over):
    body = {"name": "Riverdale College", "type": "COLLEGE", "slug": "riverdale", "planPreset": "STARTER",
            "quotas": {"maxMembers": 500, "maxStudents": 400, "maxStaff": 60, "maxBatches": 25, "maxCourses": 60},
            "subscription": {"priceAmount": 90000},
            "owner": {"name": "Rina Admin", "email": "rina@riverdale.example.com"},
            "seedOptions": {"seedFeeHeads": True, "seedSampleTerm": True}}
    body.update(over)
    return body


@pytest.fixture
def boss(client, world):
    return _h(client, world["users"]["super"])


def _make(client, boss, **over):
    r = client.post(URL, headers=boss, json=_body(**over))
    assert r.status_code == 201, r.text
    return r.json()


def _admin_of(client, made):
    """The new owner follows their setup link, then signs in."""
    assert made["ownerAccount"]["inviteUrl"].endswith("&next=campus")
    token = made["ownerAccount"]["inviteUrl"].split("token=")[1].split("&")[0]
    r = client.post("/api/v1/auth/reset-password", json={"token": token, "new_password": "Test@12345"})
    assert r.status_code == 200, r.text
    r = client.post("/api/v1/auth/login", json={"email": made["ownerAccount"]["email"], "password": "Test@12345"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_custom_quotas_are_kept_and_enforced_and_seen_by_the_admin(client, db, boss):
    made = _make(client, boss)
    iid = made["institution"]["id"]
    limits = made["subscription"]["limits"]
    assert (limits["maxMembers"], limits["maxBatches"], limits["maxCourses"], limits["maxStudents"]) == (500, 25, 60, 400)
    assert made["subscription"]["isCustomized"] is True and made["ownerAccount"]["status"] == "INVITED"
    assert any(s.startswith("Invoice SIL-") for s in made["seededItems"])
    admin = _admin_of(client, made)
    plan = client.get(f"{A}/plan", headers=admin).json()
    assert plan["limits"]["maxMembers"] == 500 and plan["limits"]["maxBatches"] == 25 and plan["limits"]["maxCourses"] == 60
    profile = client.get(f"{A}/campus-profile", headers=admin).json()
    assert profile["name"] == "Riverdale College" and profile["timezone"] == "Asia/Kolkata" and profile["gradingScale"]
    grading = client.get(f"/api/v1/institutions/{iid}/admin/grading-scale", headers=admin)
    assert grading.status_code == 200, grading.text
    overview = client.get(f"/api/v1/institutions/{iid}", headers=admin)
    assert overview.status_code == 200 and overview.json()["usage"]["limits"] == {"members": 500, "batches": 25, "courses": 60}
    for n in range(25):
        db.add(InstitutionBatch(institution_id=iid, name=f"B{n}", academic_year="2026-27"))
    db.commit()
    r = client.post(f"/api/v1/institutions/{iid}/batches", headers=admin, json={"name": "One more", "academic_year": "2026-27"})
    assert r.status_code == 409 and "(25)" in r.json()["detail"], r.text


def test_a_taken_web_address_is_refused(client, boss):
    _make(client, boss)
    assert client.get(f"{URL}/check-slug", headers=boss, params={"slug": "riverdale"}).json()["available"] is False
    r = client.post(URL, headers=boss, json=_body(owner={"name": "Other One", "email": "other@riverdale.example.com"}))
    assert r.status_code == 409, r.text


def test_a_failure_part_way_leaves_nothing_behind(client, db, boss, monkeypatch):
    from app.services import provisioning

    before = {m: db.query(m).count() for m in (Institution, User, InstitutionMember, GovSubscriptionPlan, GovFeatureFlag,
                                              GovSaasInvoice, GovAuditLog)}

    def boom(*_args, **_kwargs):
        raise RuntimeError("simulated")

    monkeypatch.setattr(provisioning, "record_audit_event", boom)  # the very last write
    with pytest.raises(RuntimeError):
        client.post(URL, headers=boss, json=_body())
    db.expire_all()
    assert {m: db.query(m).count() for m in before} == before


def test_online_payments_needs_finance(client, db, boss):
    r = client.post(URL, headers=boss, json=_body(enabledModules={"FINANCE": False, "ONLINE_PAYMENTS": True}))
    assert r.status_code == 422 and db.query(Institution).filter_by(slug="riverdale").first() is None, r.text
    iid = _make(client, boss, enabledModules={"ONLINE_PAYMENTS": True, "HOSTEL": False})["institution"]["id"]
    r = client.put(f"{P}/subscriptions/{iid}/modules/FINANCE", headers=boss, json={"enabled": False})
    assert {m["key"]: m["enabled"] for m in r.json()["modules"]}["ONLINE_PAYMENTS"] is False
    r = client.put(f"{P}/subscriptions/{iid}/modules/ONLINE_PAYMENTS", headers=boss, json={"enabled": True})
    assert r.status_code == 422, r.text


def test_a_module_left_off_is_blocked_for_that_campus(client, boss):
    made = _make(client, boss, enabledModules={"HOSTEL": False})
    admin = _admin_of(client, made)
    r = client.get(f"/api/v1/institutions/{made['institution']['id']}/hostel/blocks", headers=admin)
    assert r.status_code == 403 and r.json()["moduleDisabled"] == "HOSTEL", r.text


def test_custom_fields_are_validated_and_kept(client, db, boss):
    r = client.post(f"{URL}/custom-fields", headers=boss, json={"key": "board_no", "label": "Board number", "type": "NUMBER",
                                                                "required": True, "appliesToTypes": ["COLLEGE"]})
    assert r.status_code == 201, r.text
    field = r.json()["id"]
    r = client.post(URL, headers=boss, json=_body())
    assert r.status_code == 422 and "Board number is required" in r.json()["detail"], r.text
    r = client.post(URL, headers=boss, json=_body(customAttributes={"board_no": "abc"}))
    assert r.status_code == 422, r.text
    made = _make(client, boss, customAttributes={"board_no": "4410", "motto": "Learn"})
    url = f"{URL}/{made['institution']['id']}/custom-attributes"
    assert client.get(url, headers=boss).json()["customAttributes"] == {"board_no": 4410, "motto": "Learn"}
    assert client.delete(f"{URL}/custom-fields/{field}", headers=boss).status_code == 200
    r = client.put(url, headers=boss, json={"customAttributes": {"motto": "Grow"}})
    assert r.json()["customAttributes"] == {"board_no": 4410, "motto": "Grow"}, r.text
    assert db.query(GovCustomField).count() == 1


@pytest.mark.parametrize("who", ["owner", "admin", "teacher", "student", "finance", "warden", "manager"])
def test_only_the_superadmin_can_provision(client, world, who):
    h = _h(client, world["users"][who])
    for path in ("provisioning-config", "check-slug?slug=abc", "owner-candidates?q=ab", "custom-fields",
                 f"{world['inst'].id}/custom-attributes"):
        assert client.get(f"{URL}/{path}", headers=h).status_code == 403, path
    assert client.post(URL, headers=h, json=_body()).status_code == 403
    assert client.post(f"{URL}/custom-fields", headers=h, json={"key": "ab", "label": "Ab", "type": "TEXT"}).status_code == 403
    assert client.patch(f"{URL}/custom-fields/1", headers=h, json={"label": "No"}).status_code == 403
    assert client.delete(f"{URL}/custom-fields/1", headers=h).status_code == 403


def test_linking_and_self_assignment(client, world, boss):
    made = _make(client, boss, ownerMode="LINK_EXISTING", owner={"existingUserId": world["users"]["owner"].id})
    assert made["ownerAccount"]["status"] == "LINKED" and made["ownerAccount"]["inviteUrl"] is None
    r = client.post(URL, headers=boss, json=_body(slug="second", ownerMode="LINK_EXISTING",
                                                  owner={"existingUserId": world["users"]["teacher"].id}))
    assert r.status_code == 409, r.text
    mine = _make(client, boss, slug="third", ownerMode="ASSIGN_SELF", owner={})
    assert mine["ownerAccount"]["status"] == "SELF"


def test_later_edits_keep_or_change_quotas(client, boss):
    iid = _make(client, boss)["institution"]["id"]
    url = f"{P}/subscriptions/{iid}"
    body = {"tier": "GROWTH", "billingCycle": "LIFETIME", "status": "ACTIVE", "limits": {"maxStudents": 400, "maxStaff": 60}}
    got = client.put(url, headers=boss, json=body).json()
    assert got["limits"]["maxBatches"] == 25 and got["billingCycle"] == "LIFETIME"  # omitted: kept
    body["limits"] = {"maxStudents": 400, "maxStaff": 60, "maxBatches": None, "maxMembers": None}
    got = client.put(url, headers=boss, json=body).json()
    assert got["limits"]["maxBatches"] == 100 and got["limits"]["maxMembers"] == 1000  # cleared: the tier's own
    body["limits"] = {"maxStudents": 5000, "maxStaff": 60}
    assert client.put(url, headers=boss, json=body).status_code == 422


def test_an_older_campus_with_uneven_quotas_can_still_be_suspended(client, db, world, boss):
    db.add(GovSubscriptionPlan(institution_id=world["inst"].id, tier="STARTER", max_students=500))
    db.commit()
    body = {"tier": "STARTER", "billingCycle": "ANNUAL", "status": "SUSPENDED", "limits": {"maxStudents": 500}}
    r = client.put(f"{P}/subscriptions/{world['inst'].id}", headers=boss, json=body)
    assert r.status_code == 200, r.text


def test_the_course_limit_holds_on_the_admin_course_screen_too(client, boss):
    made = _make(client, boss, quotas={"maxMembers": 200, "maxCourses": 1})
    admin = _admin_of(client, made)
    url = f"/api/v1/institutions/{made['institution']['id']}/admin/catalog"
    first = client.post(url, headers=admin, json={"title": "Physics", "code": "PHY"})
    assert first.status_code in (200, 201), first.text
    r = client.post(url, headers=admin, json={"title": "Chemistry", "code": "CHE"})
    assert r.status_code == 409 and "(1)" in r.json()["detail"], r.text


def test_a_suspended_campus_can_still_read_its_profile(client, boss):
    made = _make(client, boss)
    admin = _admin_of(client, made)
    iid = made["institution"]["id"]
    body = {"tier": "STARTER", "billingCycle": "ANNUAL", "status": "SUSPENDED", "limits": {}}
    assert client.put(f"{P}/subscriptions/{iid}", headers=boss, json=body).status_code == 200
    assert client.get(f"{A}/campus-profile", headers=admin).status_code == 200


def test_billing_is_in_rupees_only(client, boss):
    r = client.post(URL, headers=boss, json=_body(subscription={"priceAmount": 10, "currency": "USD"}))
    assert r.status_code == 422, r.text


def test_the_owner_is_emailed_their_setup_link(client, boss, monkeypatch):
    from app.routers import platform_provisioning
    from app.utils.email import EmailService

    sent = []

    async def capture(self, to_email, subject, html_content, text_content=None):
        sent.append((to_email, subject, html_content, text_content))
        return True

    monkeypatch.setattr(platform_provisioning, "_mail_configured", lambda: True)
    monkeypatch.setattr(EmailService, "send_email", capture)
    made = _make(client, boss, seedOptions={"sendWelcomeEmail": True})
    link = made["ownerAccount"]["inviteUrl"]
    assert made["ownerAccount"]["emailStatus"] == "queued" and [m[0] for m in sent] == ["rina@riverdale.example.com"] * 2
    assert link in sent[0][3] and "/campus/login" in sent[1][3]
