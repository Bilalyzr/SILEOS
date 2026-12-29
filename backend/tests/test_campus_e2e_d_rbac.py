"""Every campus read route, as every campus role: no crash, nothing from another institution, workspaces isolated."""
import re
from collections import defaultdict

from app.main import app
from app.models.institution import Institution, InstitutionBatch
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)

ROOT = "/api/v1/institutions/{institution_id}"
ROLES = ("owner", "teacher", "student", "finance", "warden", "manager")


def _get_routes():
    for r in app.routes:
        if "GET" in (getattr(r, "methods", None) or []) and r.path.startswith(ROOT + "/"):
            yield r.path


def _fill(path, iid):
    return re.sub(r"\{[^}]+\}", "1", path.replace("{institution_id}", str(iid)))


def test_no_read_route_crashes_or_crosses_institutions(client, db, world):
    other = Institution(name="Other College", slug="other-college-e2e", academic_year="2026-27")
    db.add(other)
    db.flush()
    db.add(InstitutionBatch(institution_id=other.id, name="Secret Batch", academic_year="2026-27", max_capacity=5, department="X"))
    db.commit()
    heads = {role: _h(client, world["users"][role]) for role in ROLES}
    crashed, leaked, seen = [], [], defaultdict(list)
    for path in _get_routes():
        for role, head in heads.items():
            own = client.get(_fill(path, world["inst"].id), headers=head)
            if own.status_code >= 500 and not (own.status_code == 503 and "/billing/plans/" in path):  # 503 = plan not configured, by design
                crashed.append((role, path, own.status_code))
            if own.status_code == 200:
                seen[role].append(path[len(ROOT):])
            foreign = client.get(_fill(path, other.id), headers=head)
            if foreign.status_code < 400 or foreign.status_code >= 500:
                leaked.append((role, path, foreign.status_code))
    for role in ROLES:
        print("\n##", role, len(seen[role]), "readable:", " ".join(sorted(seen[role])))
    assert not crashed, crashed
    assert not leaked, leaked


def test_admin_and_below_cannot_reach_the_platform_routes(client, world):
    paths = [r.path for r in app.routes if "GET" in (getattr(r, "methods", None) or [])
             and r.path.startswith(("/api/v1/superadmin", "/api/v1/platform/growth/admin"))]
    heads = {role: _h(client, world["users"][role]) for role in ROLES}
    open_to = [(role, p) for p in paths for role, head in heads.items()
               if client.get(re.sub(r"\{[^}]+\}", "1", p), headers=head).status_code < 400]
    assert paths and not open_to, open_to


WORKSPACES = {"admin": ("owner",), "teacher": ("owner", "teacher"), "finance": ("owner", "finance"),
              # teachers keep two documented duties here: passes for blocks with no warden, and bus boarding
              "hostel": ("owner", "warden", "finance", "student", "teacher"), "transport": ("owner", "manager", "finance", "student", "teacher"),
              "student": ("owner", "student", "teacher", "finance")}


def test_no_write_route_accepts_a_role_outside_its_workspace(client, db, world):
    """An empty body against ids that may not exist: anything but a refusal (or validation error) is a finding."""
    heads = {role: _h(client, world["users"][role]) for role in ROLES}
    accepted, crashed, inconclusive = [], [], 0
    for r in app.routes:
        for method in set(getattr(r, "methods", None) or []) & {"POST", "PUT", "PATCH", "DELETE"}:
            area = r.path[len(ROOT) + 1:].split("/")[0] if r.path.startswith(ROOT + "/") else ""
            for role in ROLES:
                if area not in WORKSPACES or role in WORKSPACES[area]:
                    continue
                res = client.request(method, _fill(r.path, world["inst"].id), headers=heads[role], json={})
                inconclusive += res.status_code == 422
                if res.status_code < 300:
                    accepted.append((role, method, r.path))
                if res.status_code >= 500:
                    crashed.append((role, method, r.path))
    print("\ninconclusive (body validated before the role check):", inconclusive)
    assert not crashed, crashed
    assert not accepted, accepted
