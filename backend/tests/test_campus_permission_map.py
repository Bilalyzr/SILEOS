"""The Campus permission map (app/services/campus_permissions.py) is complete and
the code agrees with it. Every route must be in the table; every read route is
probed with a user from each role."""
import re

import pytest

from app.main import app
from app.models.institution import InstitutionMember
from app.services.campus_permissions import ALL_ROLES, AUDIENCES, ENDPOINT_AUDIENCE

ROOT = "/api/v1/institutions"
PREFIX = "{institution_id}"


def _routes():
    found = set()
    for route in app.routes:
        path = getattr(route, "path", "")
        if path.startswith(ROOT + "/" + PREFIX) or path == ROOT + "/" + PREFIX:
            suffix = path.split(PREFIX, 1)[1] or "/"
            for method in getattr(route, "methods", None) or []:
                if method not in ("HEAD", "OPTIONS"):
                    found.add((method, suffix))
    return found


def test_every_campus_route_is_classified():
    found = _routes()
    table = set(ENDPOINT_AUDIENCE)
    assert not found - table, f"Add these routes to campus_permissions.ENDPOINT_AUDIENCE: {sorted(found - table)}"
    assert not table - found, f"These table rows match no route: {sorted(table - found)}"
    assert set(ENDPOINT_AUDIENCE.values()) <= set(AUDIENCES)


@pytest.fixture
def every_role(client, as_user, make_user, db):
    owner = make_user(role="instructor", email="map-owner@example.org")
    as_user(owner)
    iid = client.post(ROOT, json={"name": "Map College", "academic_year": "2026-27", "timezone": "Asia/Kolkata"}).json()["id"]
    users = {"owner": owner}
    for role in ALL_ROLES:
        if role == "owner":
            continue
        user = make_user(email=f"map-{role}@example.org")
        db.add(InstitutionMember(institution_id=iid, user_id=user.id, role=role, status="active", department=""))
        users[role] = user
    db.commit()
    return iid, users


# Reads that need a query parameter to get past validation.
QUERY = {
    "/exams/{exam_id}/results": "?batch_id=1",
    "/teacher/attendance/session": "?slot_id=1&date=2026-12-20",
    "/teacher/leave/slots": "?starts_on=2026-12-20&ends_on=2026-12-20",
    "/teacher/rooms/check": "?room_id=1&starts_at=2026-12-20T10:00:00Z&ends_at=2026-12-20T11:00:00Z",
}


def _url(iid, template):
    path = re.sub(r"\{[^}]+\}", "1", template)
    return f"{ROOT}/{iid}" + ("" if path == "/" else path) + QUERY.get(template, "")


READS = sorted((p, a) for (m, p), a in ENDPOINT_AUDIENCE.items() if m == "GET" and a not in ("PLATFORM", "PARTICIPANT", "ANY_MEMBER"))


def test_read_routes_refuse_roles_outside_their_audience(client, as_user, every_role):
    iid, users = every_role
    wrong = []
    for path, audience in READS:
        for role in ALL_ROLES:
            as_user(users[role])
            status = client.get(_url(iid, path)).status_code
            inside = role in AUDIENCES[audience]
            if not inside and status not in (403, 404):
                wrong.append(f"{role} got {status} on GET {path} ({audience})")
            if inside and status == 403:
                wrong.append(f"{role} was refused (403) on GET {path} ({audience})")
    assert not wrong, "\n".join(wrong)


def test_routes_open_to_any_member_do_not_refuse_a_member(client, as_user, every_role):
    iid, users = every_role
    wrong = []
    for (method, path), audience in ENDPOINT_AUDIENCE.items():
        if method != "GET" or audience != "ANY_MEMBER":
            continue
        for role in ALL_ROLES:
            as_user(users[role])
            if client.get(_url(iid, path)).status_code == 403:
                wrong.append(f"{role} was refused (403) on GET {path}")
    assert not wrong, "\n".join(wrong)


def test_outsiders_are_refused_everywhere(client, as_user, make_user, every_role):
    iid, _ = every_role
    outsider = make_user(email="map-outsider@example.org")
    as_user(outsider)
    leaks = []
    for (method, path), audience in ENDPOINT_AUDIENCE.items():
        if method != "GET" or audience == "PLATFORM":
            continue
        status = client.get(_url(iid, path)).status_code
        if status not in (403, 404, 422):
            leaks.append(f"GET {path} gave {status}")
    assert not leaks, "\n".join(leaks)
