"""Campus impersonation + access-caps (Answers doc 2026-12-11).

Covers the sashalms-style guardrails on POST /institutions/platform/impersonate:
  - camp_superadmin → any campus account EXCEPT camp_superadmin/camp_admin
  - camp_admin → strictly-lower accounts inside their own campus only
  - plain members refused
  - sessions audited in the platform-level log; stale sessions lazily closed
  - audit feed visible to the campus superadmin only
And the Owner + one-delegate Camp-Admin cap on role assignment paths.
"""
from datetime import datetime, timedelta, timezone

import pytest

from app.models.institution import Institution, InstitutionMember
from app.models.user import AdminImpersonationLog

ROOT = "/api/v1/institutions"


def _make_campus(db, name="Answers College"):
    inst = Institution(
        name=name,
        slug=f"{name.lower().replace(' ', '-')}-{datetime.utcnow().microsecond}",
        academic_year="2026-27",
    )
    db.add(inst)
    db.flush()
    return inst


def _member(db, inst, user, role):
    row = InstitutionMember(
        institution_id=inst.id, user_id=user.id, role=role, status="active", department=""
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@pytest.fixture
def campus_world(db, make_user):
    """Superadmin (platform), camp admin (delegate), teacher, outsider."""
    world = {
        "superadmin": make_user(role="camp_superadmin", email="plat-admin@example.com"),
        "admin": make_user(role="camp_admin", email="dele-admin@example.com"),
        "teacher": make_user(role="camp_teacher", email="dele-teacher@example.com"),
        "outsider_teacher": make_user(role="camp_teacher", email="far-teacher@example.com"),
        "second_superadmin": make_user(role="camp_superadmin", email="other-super@example.com"),
    }
    inst = _make_campus(db)
    world["inst"] = inst
    world["admin_member"] = _member(db, inst, world["admin"], "admin")
    world["teacher_member"] = _member(db, inst, world["teacher"], "teacher")
    return world


def test_superadmin_impersonates_own_campus_teacher(client, as_user, campus_world):
    as_user(campus_world["superadmin"])
    r = client.post(f"{ROOT}/platform/impersonate/{campus_world['teacher'].id}")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["access_token"]
    assert body["expires_in"] == 30 * 60
    assert body["target"]["id"] == campus_world["teacher"].id
    assert body["target"]["role"] == "camp_teacher"


def test_superadmin_cannot_impersonate_admin_tier(client, as_user, campus_world):
    as_user(campus_world["superadmin"])
    for target in (campus_world["second_superadmin"], campus_world["admin"]):
        r = client.post(f"{ROOT}/platform/impersonate/{target.id}")
        assert r.status_code == 403, (target.role, r.text)


def test_admin_impersonates_own_campus_teacher(client, as_user, campus_world):
    as_user(campus_world["admin"])
    r = client.post(f"{ROOT}/platform/impersonate/{campus_world['teacher'].id}")
    assert r.status_code == 200, r.text
    assert r.json()["target"]["id"] == campus_world["teacher"].id


def test_admin_cannot_impersonate_outside_campus(client, as_user, campus_world):
    as_user(campus_world["admin"])
    r = client.post(f"{ROOT}/platform/impersonate/{campus_world['outsider_teacher'].id}")
    assert r.status_code == 403, r.text


def test_plain_member_cannot_impersonate(client, as_user, campus_world):
    as_user(campus_world["teacher"])
    r = client.post(f"{ROOT}/platform/impersonate/{campus_world['outsider_teacher'].id}")
    assert r.status_code == 403, r.text


def test_audit_feed_is_superadmin_only(client, as_user, campus_world):
    as_user(campus_world["admin"])
    assert client.get(f"{ROOT}/platform/impersonation-logs").status_code == 403
    as_user(campus_world["superadmin"])
    assert client.get(f"{ROOT}/platform/impersonation-logs").status_code == 200


def test_audit_feed_lists_sessions_and_lazily_closes_stale(db, client, as_user, campus_world):
    started = datetime.now(timezone.utc) - timedelta(hours=2)
    db.add(
        AdminImpersonationLog(
            admin_user_id=campus_world["superadmin"].id,
            target_user_id=campus_world["teacher"].id,
            started_at=started,
            ended_at=None,
            actor_role="camp_superadmin",
        )
    )
    db.commit()

    as_user(campus_world["superadmin"])
    rows = client.get(f"{ROOT}/platform/impersonation-logs").json()
    assert rows, "expected at least one audit row"
    stale = next(r for r in rows if r["target_email"] == campus_world["teacher"].user_email)
    assert stale["status"] == "stale"
    assert stale["ended_at"] is not None

    # The lazy close persisted: the row is no longer open in the DB.
    row = db.query(AdminImpersonationLog).filter_by(id=stale["id"]).one()
    assert row.ended_at is not None


def test_platform_rollup_is_superadmin_only(client, as_user, campus_world):
    as_user(campus_world["admin"])
    assert client.get(f"{ROOT}/platform/rollup").status_code == 403
    as_user(campus_world["superadmin"])
    body = client.get(f"{ROOT}/platform/rollup").json()
    assert body["campuses"] >= 1
    assert body["students"] >= 0


# --- Owner + one delegate Camp-Admin ---------------------------------------


def test_owner_plus_one_delegate_cap_on_promotion(client, as_user, db, make_user):
    inst = _make_campus(db, name="Delegate College")
    owner = make_user(role="camp_admin", email="cap-owner@example.com")
    a = make_user(role="camp_teacher", email="cap-a@example.com")
    b = make_user(role="camp_teacher", email="cap-b@example.com")
    _member(db, inst, owner, "owner")
    member_a = _member(db, inst, a, "teacher")
    member_b = _member(db, inst, b, "teacher")

    as_user(owner)
    ok = client.patch(
        f"{ROOT}/{inst.id}/members/{member_a.id}",
        json={"role": "admin", "status": "active", "department": ""},
    )
    assert ok.status_code == 200, ok.text

    second = client.patch(
        f"{ROOT}/{inst.id}/members/{member_b.id}",
        json={"role": "admin", "status": "active", "department": ""},
    )
    assert second.status_code == 409, second.text


def test_admin_invite_cap(client, as_user, db, make_user):
    inst = _make_campus(db, name="Invite Cap College")
    owner = make_user(role="camp_admin", email="inv-owner@example.com")
    _member(db, inst, owner, "owner")
    as_user(owner)
    first = client.post(
        f"{ROOT}/{inst.id}/invitations",
        json={"email": "delegate@example.com", "role": "admin", "department": ""},
    )
    assert first.status_code in (200, 201), first.text
    second = client.post(
        f"{ROOT}/{inst.id}/invitations",
        json={"email": "delegate2@example.com", "role": "admin", "department": ""},
    )
    assert second.status_code == 409, second.text
