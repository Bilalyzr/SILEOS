"""Seven-role RBAC matrix (Campus OS RBAC QA).

The seven roles, mapped to the codebase:

| Requested role | Account role     | Membership role |
|----------------|------------------|-----------------|
| Superadmin     | camp_superadmin  | none (stand-in owner in every campus) |
| admin          | camp_admin       | admin           |
| camp_teacher   | camp_teacher     | teacher         |
| camp_student   | camp_student     | student         |
| finance        | camp_finance     | finance         |
| Hostel         | camp_warden      | warden          |
| Manager        | camp_manager     | manager         |

Expectations come from the permission groups in campus_permissions.py. A role that
is not allowed must get 403. An allowed role must not get 401/403. A non-member gets
404 everywhere. Authorization runs before the lookup, so fake ids are fine.
"""
import pytest

from app.models.institution import InstitutionMember

ROOT = "/api/v1/institutions"
SEVEN = ("superadmin", "admin", "teacher", "student", "finance", "warden", "manager")

# Permission groups, written out for the seven roles (owner is always allowed in a campus,
# and the superadmin is an owner stand-in, so both are listed where the group allows owner).
ANY = SEVEN
# `manager` is the Transport Manager (decision 2026-12-10): transport only.
MGR = ("superadmin", "admin")                                   # MANAGERS
OPS = MGR                                                        # OPERATIONS (same set today)
STAFF = ("superadmin", "admin", "teacher")                      # STAFF
FEE = ("superadmin", "admin", "finance")                        # FEE_OPS
WARDEN = ("superadmin", "admin", "warden")                      # WARDEN_OPS
HOSTEL_STAFF = ("superadmin", "admin", "teacher", "warden")
HOSTEL_BLOCKS = HOSTEL_STAFF + ("finance",)
TRANSPORT_STAFF = ("superadmin", "admin", "teacher", "manager")  # transport.routes: the Transport Manager is in
CREATORS = ("superadmin", "admin", "teacher")                   # CAMP_ID_CREATORS
PLATFORM = ("superadmin",)

RULES = [
    ("GET", "", None, ANY),
    ("POST", "/invitations", {"email": "someone@college.edu", "role": "student"}, MGR),
    ("POST", "/batches", {"name": "Batch Q", "department": "", "academic_year": "2026-2027"}, MGR),
    ("POST", "/batches/999999/members", {"member_ids": [1]}, MGR),
    ("POST", "/accounts", {"full_name": "Camp Kid", "email": "kid-q@college.edu", "role": "student"}, CREATORS),
    ("GET", "/students", None, CREATORS),
    ("PATCH", "/members/999999", {"role": "student", "status": "active"}, MGR),
    ("GET", "/report.csv", None, STAFF),
    ("GET", "/attendance.csv", None, STAFF),
    ("GET", "/staff/leave/report", None, OPS),
    ("GET", "/fees/summary", None, FEE),
    ("GET", "/fees/aging", None, FEE),
    ("GET", "/fees/collection.csv", None, FEE),
    ("GET", "/fees/discounts.csv", None, FEE),
    ("GET", "/hostel/blocks", None, HOSTEL_BLOCKS),
    ("GET", "/hostel/occupancy", None, HOSTEL_STAFF),
    ("GET", "/hostel/passes.csv", None, HOSTEL_STAFF),
    ("POST", "/hostel/allocations/999999/checkout", None, WARDEN),
    ("GET", "/transport/routes", None, TRANSPORT_STAFF),
    ("GET", "/available-courses", None, STAFF),
    ("POST", "/plan-requests", {"plan": "campus", "note": "need more seats"}, ("superadmin", "admin")),
    ("POST", "/staff/leave/999999/approve", {}, OPS),
    ("POST", "/exams/999999/publish", None, MGR),
    ("GET", "/exams/999999/results?batch_id=1", None, STAFF),
]

# Campus-wide superadmin-only platform routes (no institution id).
PLATFORM_RULES = [
    ("GET", "/platform/plan-requests", None, PLATFORM),
]

ROLE_ACCOUNTS = {
    "admin": ("camp_admin", "admin"),
    "teacher": ("camp_teacher", "teacher"),
    "student": ("camp_student", "student"),
    "finance": ("camp_finance", "finance"),
    "warden": ("camp_warden", "warden"),
    "manager": ("camp_manager", "manager"),
}
# Which requested role each membership-role user stands for.
REQUESTED = {"admin": "admin", "teacher": "teacher", "student": "student",
             "finance": "finance", "warden": "Hostel", "manager": "Manager"}


def _id(rule):
    return f"{rule[0]} {rule[1] or '/'}"


@pytest.fixture
def seven(client, as_user, make_user, db):
    owner = make_user(role="instructor", email="owner-q@rbac.edu")
    as_user(owner)
    created = client.post(ROOT, json={"name": "RBAC College", "kind": "college", "academic_year": "2026-2027"})
    assert created.status_code == 201, created.text
    iid = created.json()["id"]
    users = {"owner": owner}
    for key, (account_role, membership) in ROLE_ACCOUNTS.items():
        user = make_user(role=account_role, email=f"{key}-q@rbac.edu")
        db.add(InstitutionMember(institution_id=iid, user_id=user.id, role=membership, status="active", department=""))
        users[key] = user
    db.commit()
    users["superadmin"] = make_user(role="camp_superadmin", email="superadmin-q@rbac.edu")
    users["outsider"] = make_user(role="camp_student", email="outsider-q@rbac.edu")
    return iid, users


def _call(client, method, url, body):
    return client.request(method, url, json=body) if body is not None else client.request(method, url)


@pytest.mark.parametrize("rule", RULES, ids=_id)
@pytest.mark.parametrize("role", SEVEN)
def test_matrix_allows_and_refuses_each_role(rule, role, seven, client, as_user):
    iid, users = seven
    method, path, body, allowed = rule
    as_user(users[role])
    status = _call(client, method, f"{ROOT}/{iid}{path}", body).status_code
    if role in allowed:
        assert status not in (401, 403), f"{REQUESTED.get(role, role)} should be allowed on {_id(rule)}, got {status}"
    else:
        assert status == 403, f"{REQUESTED.get(role, role)} must be refused on {_id(rule)}, got {status}"


@pytest.mark.parametrize("rule", RULES, ids=_id)
def test_outsiders_get_404_on_every_campus_route(rule, seven, client, as_user):
    iid, users = seven
    method, path, body, _ = rule
    as_user(users["outsider"])
    assert _call(client, method, f"{ROOT}/{iid}{path}", body).status_code == 404


@pytest.mark.parametrize("rule", PLATFORM_RULES, ids=_id)
@pytest.mark.parametrize("role", SEVEN)
def test_platform_routes_are_superadmin_only(rule, role, seven, client, as_user):
    _, users = seven
    method, path, body, allowed = rule
    as_user(users[role])
    status = _call(client, method, f"{ROOT}{path}", body).status_code
    if role in allowed:
        assert status == 200, status
    else:
        assert status == 403, f"{REQUESTED.get(role, role)} must not open {path}, got {status}"


def test_admin_is_blocked_from_superadmin_only_creation(seven, client, as_user):
    _, users = seven
    as_user(users["admin"])
    response = client.post(ROOT, json={"name": "Admin College", "kind": "college", "academic_year": "2026-2027"})
    assert response.status_code == 403


def test_cross_role_urls_are_refused_with_403(seven, client, as_user):
    """Each role's blocked pages: the URL is refused, not just hidden."""
    iid, users = seven
    blocked = {
        "student": ["/fees/summary", "/hostel/passes.csv", "/staff/leave/report", "/transport/routes"],
        "teacher": ["/fees/summary", "/invitations", "/hostel/allocations/999999/checkout"],
        "finance": ["/hostel/passes.csv", "/batches"],
        "warden": ["/fees/summary", "/batches"],
        "manager": ["/fees/summary", "/batches", "/hostel/occupancy", "/plan-requests"],
    }
    for key, paths in blocked.items():
        as_user(users[key])
        for path in paths:
            method, body = ("POST", {"name": "Batch B", "department": "", "academic_year": "2026-2027"}) if path == "/batches" \
                else ("POST", {"email": "x@college.edu", "role": "student"}) if path == "/invitations" \
                else ("POST", {"plan": "campus", "note": "need more seats"}) if path == "/plan-requests" \
                else ("POST", None) if path.endswith("checkout") else ("GET", None)
            assert _call(client, method, f"{ROOT}/{iid}{path}", body).status_code == 403, (REQUESTED.get(key, key), path)


def test_manager_is_the_transport_manager_only(seven, client, as_user):
    """Transport Manager: runs routes, assignments and boarding; no fees, hostel, staff or plan."""
    iid, users = seven
    as_user(users["manager"])
    assert client.get(f"{ROOT}/{iid}/transport/routes").status_code == 200
    assert client.get(f"{ROOT}/{iid}/fees/summary").status_code == 403
    assert client.get(f"{ROOT}/{iid}/hostel/occupancy").status_code == 403
    assert client.get(f"{ROOT}/{iid}/staff/leave/report").status_code == 403
    assert client.post(f"{ROOT}/{iid}/plan-requests", json={"plan": "campus", "note": "need more seats"}).status_code == 403
