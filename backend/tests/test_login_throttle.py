"""Sign-in must not lock out valid users: only failures count, per account, and emails match any case."""
import pytest
import redis as redis_lib

from app.core import login_throttle
from app.core.config import get_settings
from app.models.user import User

LOGIN = "/api/v1/auth/login"
GOOD = "Test@123"


class FakeRedis:
    """Just enough Redis for the throttle: counters with a TTL."""

    def __init__(self):
        self.data, self.ttls = {}, {}

    def get(self, key):
        return self.data.get(key)

    def ttl(self, key):
        return self.ttls.get(key, -2)

    def delete(self, key):
        self.data.pop(key, None)

    def register_script(self, _source):
        def run(keys, args):
            key = keys[0]
            self.data[key] = int(self.data.get(key, 0)) + 1
            if self.data[key] == 1:
                self.ttls[key] = int(args[0])
            return self.data[key]
        return run


@pytest.fixture
def fake(monkeypatch):
    store = FakeRedis()
    monkeypatch.setattr(login_throttle, "_redis", lambda: store)
    monkeypatch.setattr(login_throttle, "_down_until", 0.0)
    return store


def _post(client, email, password=GOOD, ip="203.0.113.7", **extra):
    return client.post(LOGIN, json={"email": email, "password": password, **extra}, headers={"CF-Connecting-IP": ip})


def test_a_whole_lab_behind_one_address_can_sign_in(client, make_user, fake):
    users = [make_user(email=f"lab{i}@example.org") for i in range(12)]
    for user in users:  # the old guard stopped everyone after the fifth
        assert _post(client, user.user_email).status_code == 200, user.user_email
    assert fake.data == {}  # nothing was counted: no one failed


def test_five_wrong_passwords_block_that_account_only(client, make_user, fake):
    a, b = make_user(email="a@example.org"), make_user(email="b@example.org")
    for _ in range(5):
        assert _post(client, a.user_email, "wrong").status_code == 401
    blocked = _post(client, a.user_email)  # even the right password waits
    assert blocked.status_code == 429
    assert blocked.headers["Retry-After"].isdigit() and int(blocked.headers["Retry-After"]) <= 300
    assert "wait" in blocked.json()["detail"].lower() and "minute" in blocked.json()["detail"]
    assert _post(client, b.user_email).status_code == 200  # a classmate on the same address is unaffected
    assert _post(client, a.user_email, ip="198.51.100.9").status_code == 200  # and so is the same account elsewhere


def test_a_good_login_forgets_earlier_mistakes(client, make_user, fake):
    user = make_user(email="forgetful@example.org")
    for _ in range(4):
        assert _post(client, user.user_email, "wrong").status_code == 401
    assert _post(client, user.user_email).status_code == 200
    for _ in range(4):  # four more would have been eight in a row
        assert _post(client, user.user_email, "wrong").status_code == 401
    assert _post(client, user.user_email).status_code == 200


def test_one_address_cannot_spray_guesses_across_many_accounts(client, make_user, fake, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "RATE_LIMIT_LOGIN_ATTEMPTS", 2)
    monkeypatch.setattr(settings, "RATE_LIMIT_LOGIN_IP_FAILURES", 4)
    for i in range(4):
        assert _post(client, f"victim{i}@example.org", "guess").status_code == 401  # unknown accounts count too
    real = make_user(email="innocent@example.org")
    assert _post(client, real.user_email).status_code == 429  # the address has used up its failures


def test_the_two_factor_prompt_is_not_a_failure(client, make_user, fake, db):
    user = make_user(email="twofa@example.org")
    user.totp_enabled = True
    user.totp_secret = "JBSWY3DPEHPK3PXP"
    db.commit()
    for _ in range(8):
        prompt = _post(client, user.user_email)
        assert prompt.status_code == 401 and prompt.json()["detail"] == "otp_required"
    assert fake.data == {}
    assert _post(client, user.user_email, otp_code="000000").status_code == 401  # a wrong code is a failure
    assert sum(fake.data.values()) > 0


def test_email_case_and_padding_do_not_matter(client, make_user, fake, db):
    user = make_user(email="mixed.case@example.org")
    for typed in ("Mixed.Case@Example.org", "MIXED.CASE@EXAMPLE.ORG", "  mixed.case@example.org  "):
        assert _post(client, typed).status_code == 200, typed
    # An account written before emails were normalised still signs in.
    old = make_user(email="legacy@example.org")
    db.execute(User.__table__.update().where(User.id == old.id).values(user_email="Legacy@Example.org"))
    db.commit()
    assert _post(client, "legacy@example.org").status_code == 200
    assert _post(client, "LEGACY@example.org").status_code == 200


def test_every_address_is_stored_lower_case(db, make_user):
    user = make_user(email="Capital.Letters@Example.ORG")
    db.refresh(user)
    assert user.user_email == "capital.letters@example.org"
    user.user_email = "  Changed@Example.org "
    db.commit()
    assert db.query(User).filter_by(id=user.id).one().user_email == "changed@example.org"


def test_a_redis_outage_does_not_lock_anyone_out(client, make_user, monkeypatch):
    class Down:
        def __getattr__(self, name):
            raise redis_lib.ConnectionError("redis is down")

    monkeypatch.setattr(login_throttle, "_redis", lambda: Down())
    monkeypatch.setattr(login_throttle, "_down_until", 0.0)
    user = make_user(email="still-in@example.org")
    assert _post(client, user.user_email, "wrong").status_code == 401  # failing to count is not a failure to answer
    assert _post(client, user.user_email).status_code == 200


def test_check_email_has_its_own_bucket_and_the_login_flood_limit_is_generous():
    from app.core.security_middleware import RateLimitMiddleware, is_login_path
    import asyncio

    assert is_login_path("/api/v1/auth/check-email") and is_login_path("/auth/login/")  # the existing contract
    seen = []
    middleware = RateLimitMiddleware.__new__(RateLimitMiddleware)
    middleware._redis_down_until = 0.0
    middleware._hit = lambda key, window: seen.append(key) or 1
    asyncio.run(middleware._check_login_rate_limit("203.0.113.7", "/api/v1/auth/check-email"))
    asyncio.run(middleware._check_login_rate_limit("203.0.113.7", "/api/v1/auth/login"))
    assert seen == ["rate_limit:check_email:203.0.113.7", "rate_limit:login_flood:203.0.113.7"]  # not one shared bucket
    settings = get_settings()
    assert settings.RATE_LIMIT_LOGIN_FLOOD >= 100 and settings.RATE_LIMIT_CHECK_EMAIL >= 10
