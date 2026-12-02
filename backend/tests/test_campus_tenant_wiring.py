"""Every campus gets its platform workspace (tenant) when it is made, and its members are
mirrored into it. This wiring was removed once by accident; these tests keep it in place."""
from app.models.institution import Institution, InstitutionMember
from app.models.platform_tenant import PlatformTenant, PlatformTenantMembership
from tests.test_lab_models import auth

ROOT = "/api/v1/institutions"


def _campus(client, make_user):
    owner = make_user(role="instructor")
    auth(client, owner)
    created = client.post(ROOT, json={"name": "Greenwood College", "kind": "college", "academic_year": "2026-2027"})
    assert created.status_code == 201, created.text
    return owner, created.json()


def _tenant_member(db, tenant_id, user_id):
    return db.query(PlatformTenantMembership).filter_by(tenant_id=tenant_id, user_id=user_id).first()


def test_a_new_campus_gets_a_tenant_with_its_owner(client, db, make_user):
    owner, campus = _campus(client, make_user)
    assert campus["tenant_id"] is not None
    tenant = db.get(PlatformTenant, campus["tenant_id"])
    assert tenant.kind == "institution" and tenant.status == "trial"
    member = _tenant_member(db, tenant.id, owner.id)
    assert member is not None and member.role == "owner" and member.status == "active"
    assert db.get(Institution, campus["id"]).tenant_id == tenant.id


def test_each_campus_gets_its_own_tenant(client, db, make_user):
    _, first = _campus(client, make_user)
    _, second = _campus(client, make_user)
    assert first["tenant_id"] != second["tenant_id"]
    assert db.query(PlatformTenant).count() == 2


def test_a_camp_id_is_mirrored_into_the_tenant(client, db, make_user):
    owner, campus = _campus(client, make_user)
    auth(client, owner)
    made = client.post(f"{ROOT}/{campus['id']}/accounts", json={"full_name": "Camp Kid", "email": "kid@college.edu", "role": "student"})
    assert made.status_code == 201, made.text
    member = _tenant_member(db, campus["tenant_id"], made.json()["user_id"])
    assert member is not None and member.role == "student" and member.status == "active"


def test_suspending_a_member_suspends_them_in_the_tenant(client, db, make_user):
    owner, campus = _campus(client, make_user)
    auth(client, owner)
    made = client.post(f"{ROOT}/{campus['id']}/accounts", json={"full_name": "Camp Kid", "email": "kid@college.edu", "role": "student"}).json()
    row = db.query(InstitutionMember).filter_by(institution_id=campus["id"], user_id=made["user_id"]).one()
    changed = client.patch(f"{ROOT}/{campus['id']}/members/{row.id}", json={"role": "student", "status": "suspended"})
    assert changed.status_code == 200, changed.text
    assert _tenant_member(db, campus["tenant_id"], made["user_id"]).status == "suspended"


def test_the_overview_reports_the_tenant(client, db, make_user):
    owner, campus = _campus(client, make_user)
    auth(client, owner)
    detail = client.get(f"{ROOT}/{campus['id']}").json()
    assert detail["institution"]["tenant_id"] == campus["tenant_id"]
