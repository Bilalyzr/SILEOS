"""Dual-pipeline sign-in: product memberships, scoped tokens and isolated sessions."""
from datetime import datetime, timedelta, timezone

import pytest

from app.core import security
from app.models.institution import Institution, InstitutionInvite, InstitutionMember
from app.models.product_membership import ProductMembership
from app.models.user import User
from app.services import campus_invites, product_scope as scope
from scripts.backfill_product_memberships import run as backfill

PASSWORD = "Test@12345!"
CAMPUS_URL, LMS_URL = "/api/v1/auth/campus", "/api/v1/auth/lms"


@pytest.fixture(autouse=True)
def revocations(monkeypatch):
    """Sign-outs are recorded in Redis, which the offline suite does not run."""
    store = {}
    fake = type("Redis", (), {"setex": lambda self, k, ttl, v: store.__setitem__(k, v),
                              "get": lambda self, k: store.get(k)})()
    monkeypatch.setattr(security, "_get_revocation_redis", lambda: fake)


@pytest.fixture
def account(db, make_user):
    def build(email, role="student", member_role=None, slug="ui-college"):
        user = make_user(email=email, role=role)
        user.user_pass = security.get_password_hash(PASSWORD)
        user.is_verified = True
        if member_role:
            inst = db.query(Institution).filter_by(slug=slug).first()
            if not inst:
                inst = Institution(name="UI College", slug=slug, kind="college", academic_year="2026-27")
                db.add(inst)
                db.flush()
            db.add(InstitutionMember(institution_id=inst.id, user_id=user.id, role=member_role, status="active"))
        db.commit()
        return user
    return build


def sign_in(client, base, email, **extra):
    return client.post(f"{base}/login", json={"email": email, "password": PASSWORD, **extra})


def bearer(response):
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_campus_account_signs_in_to_campus_only(client, account):
    account("campus@example.com", role="camp_teacher", member_role="teacher")
    ok = sign_in(client, CAMPUS_URL, "campus@example.com")
    assert ok.status_code == 200, ok.text
    claims = security.verify_token(ok.json()["access_token"])
    assert claims["product"] == scope.CAMPUS and claims["role"] == "teacher" and claims["institution_id"]
    assert "sileos_campus_refresh" in ok.cookies and "sasha_sso_refresh" not in ok.cookies
    wrong = sign_in(client, LMS_URL, "campus@example.com")
    assert wrong.status_code == 403
    assert wrong.json()["detail"]["code"] == "WRONG_PORTAL"
    assert wrong.json()["detail"]["suggestedPortal"] == scope.CAMPUS


def test_lms_account_signs_in_to_lms_only(client, account):
    account("learner@example.com")
    ok = sign_in(client, LMS_URL, "learner@example.com")
    assert ok.status_code == 200, ok.text
    assert security.verify_token(ok.json()["access_token"])["product"] == scope.LMS
    wrong = sign_in(client, CAMPUS_URL, "learner@example.com")
    assert wrong.json()["detail"]["code"] == "WRONG_PORTAL"
    assert wrong.json()["detail"]["suggestedPortal"] == scope.LMS


def test_wrong_password_reveals_nothing_about_portals(client, account):
    account("quiet@example.com")
    for base in (CAMPUS_URL, LMS_URL):
        refused = client.post(f"{base}/login", json={"email": "quiet@example.com", "password": "nope-nope-1"})
        assert refused.status_code == 401 and "Portal" not in refused.text


def test_cross_product_tokens_are_refused_and_logout_is_isolated(client, account):
    account("both@example.com", role="student", member_role="teacher")
    campus = sign_in(client, CAMPUS_URL, "both@example.com")
    lms = sign_in(client, LMS_URL, "both@example.com")
    assert campus.status_code == lms.status_code == 200
    campus_auth, lms_auth = bearer(campus), bearer(lms)

    assert client.get("/api/v1/institutions", headers=campus_auth).status_code == 200
    refused = client.get("/api/v1/institutions", headers=lms_auth)
    assert refused.status_code == 403 and "WRONG_PRODUCT_SCOPE" in refused.text
    assert client.get("/api/v1/wishlist/", headers=lms_auth).status_code == 200
    assert "WRONG_PRODUCT_SCOPE" in client.get("/api/v1/wishlist/", headers=campus_auth).text
    for headers in (campus_auth, lms_auth):
        assert client.get("/api/v1/auth/me", headers=headers).status_code == 200

    swapped = client.post(f"{LMS_URL}/refresh", json={"refresh_token": campus.json()["refresh_token"]})
    assert swapped.status_code == 403

    out = client.post(f"{CAMPUS_URL}/logout", headers=campus_auth, json={"refresh_token": campus.json()["refresh_token"]})
    assert out.status_code == 200
    assert client.get("/api/v1/auth/me", headers=campus_auth).status_code == 401
    assert client.get("/api/v1/auth/me", headers=lms_auth).status_code == 200
    again = client.post(f"{LMS_URL}/refresh", json={"refresh_token": lms.json()["refresh_token"]})
    assert again.status_code == 200, again.text


def test_old_session_is_upgraded_not_logged_out(client, account):
    user = account("old@example.com", role="camp_student", member_role="student")
    legacy = security.create_refresh_token({"sub": str(user.id)})
    upgraded = client.post(f"{CAMPUS_URL}/refresh", json={"refresh_token": legacy})
    assert upgraded.status_code == 200, upgraded.text
    assert security.verify_token(upgraded.json()["refresh_token"], expected_type="refresh")["product"] == scope.CAMPUS


def test_lms_signup_gives_no_campus_access(client, db):
    made = client.post(f"{LMS_URL}/signup", json={"email": "new@example.com", "password": PASSWORD, "first_name": "New", "last_name": "Learner"})
    assert made.status_code == 200, made.text
    user = db.query(User).filter_by(user_email="new@example.com").one()
    assert scope.membership(db, user, scope.CAMPUS) is None
    assert scope.membership(db, user, scope.LMS)


def test_campus_signup_needs_an_invitation_and_works_once(client, db, account):
    owner = account("owner@example.com", role="camp_admin", member_role="owner")
    inst = db.query(Institution).one()
    invite = InstitutionInvite(institution_id=inst.id, email="joiner@example.com", role="teacher",
                               expires_at=datetime.now(timezone.utc) + timedelta(days=1))
    db.add(invite)
    db.commit()
    body = {"token": campus_invites.invite_token(invite), "full_name": "Join Er", "password": PASSWORD}
    forged = {**body, "token": security.create_access_token({"sub": str(owner.id)})}
    assert client.post(f"{CAMPUS_URL}/signup", json=forged).status_code == 400
    made = client.post(f"{CAMPUS_URL}/signup", json=body)
    assert made.status_code == 201, made.text
    assert sign_in(client, CAMPUS_URL, "joiner@example.com", institution_slug="ui-college").status_code == 200
    assert client.post(f"{CAMPUS_URL}/signup", json=body).status_code == 400


def test_backfill_maps_everyone_and_reruns_cleanly(db, account):
    account("a@example.com", role="camp_admin", member_role="owner")
    account("b@example.com", role="student")
    account("c@example.com", role="instructor", member_role="teacher")
    first, second = backfill(db), backfill(db)
    assert (first["CAMPUS_OS"], first["SASHALMS"], first["without_membership"]) == (2, 2, 0)
    assert first["changed"] == 4 and second["changed"] == 0
    assert db.query(ProductMembership).count() == 4


def test_suspended_membership_is_refused(client, db, account):
    user = account("gone@example.com")
    db.add(ProductMembership(user_id=user.id, product=scope.LMS, role="student", status="SUSPENDED"))
    db.commit()
    assert sign_in(client, LMS_URL, "gone@example.com").status_code == 403


def test_invitation_email_waits_for_the_commit(db, account, monkeypatch):
    account("owner@example.com", role="camp_admin", member_role="owner")
    sent = []
    monkeypatch.setattr(campus_invites.threading, "Thread",
                        lambda target, args, daemon: type("T", (), {"start": lambda self: sent.append(args[0])})())
    inst = db.query(Institution).one()
    expires = datetime.now(timezone.utc) + timedelta(days=1)
    for email, finish in (("kept@example.com", db.commit), ("dropped@example.com", db.rollback)):
        invite = InstitutionInvite(institution_id=inst.id, email=email, role="teacher", expires_at=expires)
        db.add(invite)
        campus_invites.queue_email(db, invite)
        assert email not in sent
        finish()
    assert sent == ["kept@example.com"]
