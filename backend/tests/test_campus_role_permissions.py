"""Campus role matrix (docs/CAMPUS_ROLE_PERMISSIONS_PLAN.md).

For every endpoint we state which institution roles may call it. A role that is
not allowed must get 403; an allowed role must get anything except 401/403
(the resource ids are fake, so 404/200/409 are all fine: authorization runs
before the lookup). Outsiders (non-members) must get 404 everywhere.
"""
import pytest
from app.models.institution import InstitutionMember

ROOT = "/api/v1/institutions"
ALL = ("owner", "admin", "teacher", "parent", "student")
STAFF = ("owner", "admin", "teacher")
MANAGERS = ("owner", "admin")
OWNER = ("owner",)
# Teachers and parents manage student Camp IDs (2026-12-03 role structure).
CREATORS = ("owner", "admin", "teacher", "parent")

BATCH = {"name": "Batch X", "department": "", "academic_year": "2026-2027"}
INVITE = {"email": "someone@college.edu", "role": "student"}

# (method, path template, json body or None, roles allowed)
RULES = [
    # Overview and shared reads: every member
    ("GET", "", None, ALL),
    ("GET", "/report.csv", None, STAFF),
    # People and membership
    ("POST", "/invitations", INVITE, MANAGERS),
    ("PATCH", "/members/999999", {"role": "student", "status": "active"}, MANAGERS),
    ("POST", "/accounts", {"full_name": "Camp Kid", "email": "kid@college.edu", "role": "student"}, CREATORS),
    ("GET", "/students", None, CREATORS),
    ("POST", "/students/999999/reset-password", None, CREATORS),
    ("POST", "/parents/999999/children", {"student_member_id": 1}, MANAGERS),
    ("DELETE", "/parents/999999/children/999999", None, MANAGERS),
    # Batches and courses
    ("POST", "/batches", BATCH, MANAGERS),
    ("POST", "/batches/999999/members", {"member_ids": [1]}, MANAGERS),
    ("GET", "/available-courses", None, STAFF),
    # Plan
    ("POST", "/plan-requests", {"plan": "campus", "note": "need more seats"}, MANAGERS),
    # Transport
    ("GET", "/transport/routes", None, STAFF),
    ("GET", "/transport/routes/999999/roster", None, STAFF),
    ("POST", "/transport/assignments/999999/end", None, MANAGERS),
    # Hostel
    ("GET", "/hostel/blocks", None, STAFF),
    ("GET", "/hostel/occupancy", None, STAFF),
    ("POST", "/hostel/allocations/999999/checkout", None, MANAGERS),
    # Staff leave
    ("GET", "/staff/leave/types", None, STAFF),
    ("POST", "/staff/leave/999999/approve", {}, MANAGERS),
    # Exams
    ("POST", "/exams/999999/publish", None, MANAGERS),
    ("POST", "/exams/999999/unpublish", None, MANAGERS),
]


def _id(rule):
    return f"{rule[0]} {rule[1] or '/'}"


@pytest.fixture
def world(client, as_user, make_user, db):
    owner = make_user(role="instructor", email="owner@perm.edu")
    as_user(owner)
    created = client.post(
        ROOT, json={"name": "Perm College", "kind": "college", "academic_year": "2026-2027"}
    )
    assert created.status_code == 201, created.text
    iid = created.json()["id"]
    users = {"owner": owner}
    for role, platform_role in (
        ("admin", "student"),
        ("teacher", "student"),
        ("parent", "camp_parent"),
        ("student", "student"),
    ):
        user = make_user(role=platform_role, email=f"{role}@perm.edu")
        db.add(InstitutionMember(institution_id=iid, user_id=user.id, role=role, status="active", department=""))
        users[role] = user
    db.commit()
    users["outsider"] = make_user(role="student", email="outsider@perm.edu")
    return iid, users


def call(client, method, url, body):
    return client.request(method, url, json=body) if body is not None else client.request(method, url)


@pytest.mark.parametrize("rule", RULES, ids=_id)
@pytest.mark.parametrize("role", ALL)
def test_role_matrix(rule, role, world, client, as_user):
    iid, users = world
    method, path, body, allowed = rule
    as_user(users[role])
    status = call(client, method, f"{ROOT}/{iid}{path}", body).status_code
    if role in allowed:
        assert status not in (401, 403), f"{role} should be allowed on {_id(rule)}, got {status}"
    else:
        assert status == 403, f"{role} must be refused on {_id(rule)}, got {status}"


@pytest.mark.parametrize("rule", RULES, ids=_id)
def test_non_members_get_404(rule, world, client, as_user):
    iid, users = world
    method, path, body, _ = rule
    as_user(users["outsider"])
    assert call(client, method, f"{ROOT}/{iid}{path}", body).status_code == 404


def test_only_owner_can_create_camp_admin(world, client, as_user, db):
    iid, users = world
    body = {"full_name": "New Admin", "email": "newadmin@college.edu", "role": "admin"}
    as_user(users["admin"])
    refused = client.post(f"{ROOT}/{iid}/accounts", json=body)
    assert refused.status_code == 403
    # Owner + one delegate (2026-12-11): while the delegate seat is held,
    # even the owner cannot mint a second Camp-Admin.
    as_user(users["owner"])
    held = client.post(f"{ROOT}/{iid}/accounts", json=body)
    assert held.status_code == 409, held.text
    db.query(InstitutionMember).filter_by(
        institution_id=iid, role="admin"
    ).update({"status": "suspended"})
    db.commit()
    as_user(users["owner"])
    assert client.post(f"{ROOT}/{iid}/accounts", json=body).status_code == 201


def test_admin_cannot_demote_or_promote_other_admins(world, db, client, as_user):
    iid, users = world
    admin_row = db.query(InstitutionMember).filter_by(institution_id=iid, user_id=users["admin"].id).one()
    as_user(users["teacher"])
    assert client.patch(
        f"{ROOT}/{iid}/members/{admin_row.id}", json={"role": "admin", "status": "suspended"}
    ).status_code == 403
    as_user(users["owner"])
    assert client.patch(
        f"{ROOT}/{iid}/members/{admin_row.id}", json={"role": "admin", "status": "active"}
    ).status_code != 403


def test_platform_plan_queue_is_camp_superadmin_only(world, client, as_user, make_user):
    _, users = world
    for role in ALL:
        as_user(users[role])
        assert client.get(f"{ROOT}/platform/plan-requests").status_code == 403
    as_user(make_user(role="camp_superadmin", email="platform@perm.edu"))
    assert client.get(f"{ROOT}/platform/plan-requests").status_code == 200


def test_camp_superadmin_has_owner_powers_everywhere(world, client, as_user, make_user, db):
    iid, _ = world
    as_user(make_user(role="camp_superadmin", email="platform2@perm.edu"))
    body = {"full_name": "Platform Made", "email": "pm@college.edu", "role": "admin"}
    # The delegate seat is already held in this campus (Owner + one delegate);
    # free it and the platform admin still mints with owner-level power.
    held = client.post(f"{ROOT}/{iid}/accounts", json=body)
    assert held.status_code == 409, held.text
    db.query(InstitutionMember).filter_by(
        institution_id=iid, role="admin"
    ).update({"status": "suspended"})
    db.commit()
    assert client.post(f"{ROOT}/{iid}/accounts", json=body).status_code == 201


def test_camp_roles_cannot_create_institutions(client, as_user, make_user):
    for role in ("camp_superadmin", "camp_admin", "camp_teacher", "camp_student", "camp_parent"):
        as_user(make_user(role=role, email=f"{role}@perm.edu"))
        response = client.post(
            ROOT, json={"name": "Nope College", "kind": "college", "academic_year": "2026-2027"}
        )
        assert response.status_code == 403, role


def test_only_camp_superadmin_creates_institutions(
    client, as_user, make_user, db, strict_institution_creation
):
    """Production guard: institution creation is exclusive to camp_superadmin."""
    as_user(make_user(role="instructor", email="plain-owner@perm.edu"))
    refused = client.post(
        ROOT, json={"name": "Nope College", "kind": "college", "academic_year": "2026-2027"}
    )
    assert refused.status_code == 403
    as_user(make_user(role="camp_superadmin", email="creator@perm.edu"))
    created = client.post(
        ROOT, json={"name": "Super College", "kind": "college", "academic_year": "2026-2027"}
    )
    assert created.status_code == 201, created.text
    iid = created.json()["id"]
    # The platform account never takes a member row — its stand-in is enough.
    assert (
        db.query(InstitutionMember)
        .filter_by(institution_id=iid, role="owner")
        .count()
        == 0
    )
