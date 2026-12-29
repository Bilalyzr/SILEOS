"""Shared plumbing for the Campus OS lifecycle chains (test_campus_e2e_*.py).

One test, two modes. By default it drives the app in-process on the SQLite test database. With E2E_BASE_URL set it
drives a running server over HTTP, on that server's own Postgres (throwaway stacks only: it creates records).
Everything after the platform account must be created through the API, as a user would.
"""
import os
import uuid

import httpx
import pytest

from app.models.user import User
from app.core.security import get_password_hash

PASSWORD = "Test@12345"
LIVE = os.environ.get("E2E_BASE_URL")


def tag():
    """A short unique suffix, so a chain can run twice against one database."""
    return uuid.uuid4().hex[:8]


class World:
    def __init__(self, client, session):
        self.client, self.session = client, session

    def platform_admin(self):
        """The one record no API can create: the SILEOS platform owner (camp_superadmin)."""
        key = tag()
        db = self.session()
        try:
            db.add(User(user_login=f"super{key}", user_pass=get_password_hash(PASSWORD), user_nicename=f"super{key}",
                        user_email=f"super-{key}@example.com", display_name="Platform Admin", role="camp_superadmin",
                        is_active=True, is_verified=True))
            db.commit()
        finally:
            db.close()
        return self.login(f"super-{key}@example.com")

    def login(self, email, password=PASSWORD):
        """Authorization header for one account, through the real login route."""
        r = self.client.post("/api/v1/auth/login", json={"email": email, "password": password})
        assert r.status_code == 200, f"login {email}: {r.status_code} {r.text}"
        return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def e2e(request):
    if LIVE:
        from app.core.database import SessionLocal

        with httpx.Client(base_url=LIVE, timeout=60) as client:
            yield World(client, SessionLocal)
    else:
        request.getfixturevalue("db")  # creates the schema before the client is used
        yield World(request.getfixturevalue("client"), request.getfixturevalue("TestingSessionLocal"))
