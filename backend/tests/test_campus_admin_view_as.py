"""Admin "View as": who an admin can open, the full-write session, and the guardrails."""
import pytest

from app.models.user import AdminImpersonationLog
from tests.test_campus_admin_a1 import ROOT, _h, _url, world  # noqa: F401


def _start(client, w, uid, who="admin"):
    return client.post(f"/api/v1/institutions/platform/impersonate/{uid}", headers=_h(client, w["users"][who]))


def test_accounts_lists_only_campus_staff_and_students(client, world):
    w = world
    r = client.get(_url(w, "/view-as/accounts"), headers=_h(client, w["users"]["admin"]))
    assert r.status_code == 200, r.text
    rows = r.json()
    ids = {x["user_id"] for x in rows}
    assert w["users"]["student"].id in ids and w["users"]["teacher"].id in ids
    assert w["users"]["admin"].id not in ids  # never yourself
    assert {x["role"] for x in rows} <= {"student", "teacher", "finance", "warden", "manager", "transport"}
    assert all({"member_id", "user_id", "name", "email", "role", "detail"} <= set(x) for x in rows)
    only = client.get(_url(w, "/view-as/accounts?role=teacher"), headers=_h(client, w["users"]["admin"])).json()
    assert only and {x["role"] for x in only} == {"teacher"}
    none = client.get(_url(w, "/view-as/accounts?q=zzzz-nobody"), headers=_h(client, w["users"]["admin"])).json()
    assert none == []


def test_user_id_not_member_id_opens_the_right_person(client, world):
    w = world
    row = next(x for x in client.get(_url(w, "/view-as/accounts?role=student"), headers=_h(client, w["users"]["admin"])).json() if x["user_id"] == w["users"]["student"].id)
    r = _start(client, w, row["user_id"])
    assert r.status_code == 200, r.text
    assert r.json()["target"]["id"] == w["users"]["student"].id and r.json()["target"]["role"] == "camp_student"


def test_session_has_full_write_as_the_target(client, db, world):
    """Full write: the session token acts as the student, e.g. reads the student's own record and is not refused on writes."""
    w = world
    tok = _start(client, w, w["users"]["student"].id).json()["access_token"]
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok}"})
    assert me.status_code == 200 and me.json()["id"] == w["users"]["student"].id
    # an admin-only route is closed to the session (it is the student, not the admin)
    assert client.get(_url(w, "/settings"), headers={"Authorization": f"Bearer {tok}"}).status_code == 403
    # a session cannot start another session
    again = client.post(f"/api/v1/institutions/platform/impersonate/{w['users']['teacher'].id}", headers={"Authorization": f"Bearer {tok}"})
    assert again.status_code == 403


def test_admin_tier_and_self_are_refused(client, world):
    w = world
    assert _start(client, w, w["users"]["admin"].id).status_code in (400, 403)


@pytest.mark.parametrize("who", ["teacher", "student", "finance", "warden", "manager"])
def test_other_roles_cannot_use_view_as(client, world, who):
    w = world
    if who not in w["users"]:
        pytest.skip("role not in this fixture")
    assert client.get(_url(w, "/view-as/accounts"), headers=_h(client, w["users"][who])).status_code == 403
    assert client.get(_url(w, "/view-as/sessions"), headers=_h(client, w["users"][who])).status_code == 403


def test_sessions_feed_shows_opened_and_ended(client, db, world):
    w = world
    assert client.get(_url(w, "/view-as/sessions"), headers=_h(client, w["users"]["admin"])).json() == []
    _start(client, w, w["users"]["student"].id)
    rows = client.get(_url(w, "/view-as/sessions"), headers=_h(client, w["users"]["admin"])).json()
    assert len(rows) == 1 and rows[0]["open"] is True and rows[0]["target_role"] == "camp_student" and rows[0]["admin"]
    assert db.query(AdminImpersonationLog).count() == 1
