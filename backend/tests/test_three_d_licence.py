"""3D model pricing, phase 6: campus licences.

Uses the real campus, tenant and licence workflow (offer, contract, invoice, payment,
delivery); only the card payment itself is recorded by the test.
"""
from decimal import Decimal

import pytest

from app.models.commercial import CommercialContract
from app.models.growth import CommercialDelivery
from app.models.institution import Institution, InstitutionMember
from app.models.platform_tenant import PlatformTenant
from app.models.three_d import ThreeDModel
from app.schemas.commercial import ContractCreate, PaymentRecord, RefundRecord
from app.schemas.growth import PolicyCommand
from app.services import commercial_service as commerce, growth_billing as billing, growth_service as growth
from tests.test_lab_models import auth, glb

ADMIN = "/api/v1/admin/content-library/three-d"
TENANTS = "/api/v1/platform/tenants"
PRICE, CAMPUS_PRICE = 499, 4999


@pytest.fixture
def storage(tmp_path, monkeypatch):
    from app.routers import three_d

    monkeypatch.setattr(three_d, "BASE_DIR", str(tmp_path))
    return tmp_path


@pytest.fixture
def world(client, db, make_user, storage):
    admin = make_user(role="admin")
    (storage / str(admin.id)).mkdir(exist_ok=True)
    relative = f"{admin.id}/heart.glb"
    (storage / relative).write_bytes(glb())
    model = ThreeDModel(owner_id=admin.id, title="Heart", file_path=relative, format="glb", file_size_bytes=len(glb()),
                        is_library=True, price_inr=PRICE, campus_price_inr=CAMPUS_PRICE, is_for_sale=True)
    db.add(model)
    owner = make_user(role="instructor")
    db.commit()
    db.refresh(model)
    # A real campus made through the API, with a student in it.
    auth(client, owner)
    created = client.post("/api/v1/institutions", json={"name": "Greenwood College", "kind": "college", "academic_year": "2026-2027"})
    assert created.status_code == 201, created.text
    institution_id = created.json()["id"]
    student, outsider = make_user(role="student"), make_user(role="student")
    db.add(InstitutionMember(institution_id=institution_id, user_id=student.id, role="student", status="active", department=""))
    db.commit()
    client.headers.pop("Authorization", None)
    return type("World", (), dict(admin=admin, owner=owner, student=student, outsider=outsider, model=model, institution_id=institution_id))


def _provision(client, admin, institution_id):
    auth(client, admin)
    return client.post(f"{TENANTS}/institutions/{institution_id}/provision")


def _get(client, user, model):
    auth(client, user)
    return client.get(f"/api/v1/three-d/models/{model.id}/file").status_code


def _licence(db, client, w, tenant_id):
    """Offer from the admin route, then the existing workflow up to an active delivery."""
    auth(client, w.admin)
    offer = client.post(f"{ADMIN}/{w.model.id}/licence-offer").json()
    contract = commerce.create_contract(db, ContractCreate(tenant_id=tenant_id, offer_id=offer["id"], starts_on=billing.today()), w.admin.id)
    policy = PolicyCommand(tax_profile={"supplier_name": "Sasha Test", "supplier_address": "Test address Chennai",
        "supplier_gstin": "33ABCDE1234F1Z5", "supplier_state": "33", "customer_name": "Greenwood College",
        "customer_address": "Test Chennai address", "place_of_supply": "33", "hsn_sac": "9992", "rate_bps": 1800,
        "reviewed_by": "Test-only profile"}, resource_type="asset_license", resource_reference=str(w.model.id))
    billing.set_policy(db, contract["id"], policy, w.admin)
    invoice = billing.issue(db, contract["id"], "initial", w.admin.id)
    event = commerce.record_payment(db, invoice["id"], PaymentRecord(source_event_key=f"test:pay:{invoice['id']}",
        payment_reference="test-payment", occurred_at=growth.now(), reason="Test payment"), w.admin.id)
    delivery = db.query(CommercialDelivery).one()
    return invoice, event, delivery


# --------------------------------------------------------------- giving a campus its tenant

def _legacy_campus(db, owner):
    """A campus made before tenants were set up at creation: no tenant, just an owner."""
    campus = Institution(name="Old College", slug="old-college", academic_year="2025-26")
    db.add(campus)
    db.flush()
    db.add(InstitutionMember(institution_id=campus.id, user_id=owner.id, role="owner", status="active", department=""))
    db.commit()
    return campus


class TestProvisionCampus:
    def test_a_new_campus_already_has_its_tenant_and_provisioning_finds_it(self, client, db, world):
        campus = db.get(Institution, world.institution_id)
        assert campus.tenant_id is not None and db.get(PlatformTenant, campus.tenant_id).kind == "institution"
        body = _provision(client, world.admin, world.institution_id).json()
        assert body["created"] is False and body["tenant_id"] == campus.tenant_id
        assert db.query(PlatformTenant).count() == 1

    def test_an_admin_gives_an_older_campus_its_tenant_once(self, client, db, world):
        legacy = _legacy_campus(db, world.owner)
        first = _provision(client, world.admin, legacy.id)
        assert first.status_code == 201, first.text
        body = first.json()
        assert body["created"] is True and body["institution_id"] == legacy.id
        db.refresh(legacy)
        assert legacy.tenant_id == body["tenant_id"] and db.get(PlatformTenant, body["tenant_id"]).kind == "institution"
        again = _provision(client, world.admin, legacy.id).json()
        assert again["created"] is False and again["tenant_id"] == body["tenant_id"]

    def test_only_admins_can_do_it(self, client, db, world):
        legacy = _legacy_campus(db, world.owner)
        auth(client, world.student)
        assert client.post(f"{TENANTS}/institutions/{legacy.id}/provision").status_code == 403
        client.headers.pop("Authorization", None)
        assert client.post(f"{TENANTS}/institutions/{legacy.id}/provision").status_code == 401
        db.refresh(legacy)
        assert legacy.tenant_id is None

    def test_unknown_campus_and_ownerless_campus(self, client, db, world):
        assert _provision(client, world.admin, 99999).status_code == 404
        legacy = _legacy_campus(db, world.owner)
        db.query(InstitutionMember).filter_by(institution_id=legacy.id, role="owner").delete()
        db.commit()
        response = _provision(client, world.admin, legacy.id)
        assert response.status_code == 409 and "owner" in response.json()["detail"]


# ---------------------------------------------------------------- the licence offer

class TestLicenceOffer:
    def test_the_offer_is_priced_at_the_campus_price(self, client, db, world):
        auth(client, world.admin)
        response = client.post(f"{ADMIN}/{world.model.id}/licence-offer")
        assert response.status_code == 201, response.text
        offer = response.json()
        assert offer["sku"] == f"MODEL-{world.model.id}-CAMPUS-{CAMPUS_PRICE}"
        assert offer["unit_amount"] == CAMPUS_PRICE and offer["billing_model"] == "one_time"
        assert offer["revenue_stream"] == "asset_licensing" and offer["created"] is True

    def test_asking_again_returns_the_same_offer_and_a_new_price_makes_a_new_one(self, client, db, world):
        auth(client, world.admin)
        first = client.post(f"{ADMIN}/{world.model.id}/licence-offer").json()
        again = client.post(f"{ADMIN}/{world.model.id}/licence-offer")
        assert again.status_code == 200 and again.json()["id"] == first["id"] and again.json()["created"] is False
        client.patch(f"{ADMIN}/{world.model.id}/pricing", json={"price_inr": PRICE, "campus_price_inr": 6000, "is_for_sale": True})
        second = client.post(f"{ADMIN}/{world.model.id}/licence-offer").json()
        assert second["id"] != first["id"] and second["unit_amount"] == 6000

    def test_it_needs_a_campus_price_and_a_library_model(self, client, db, world):
        auth(client, world.admin)
        client.patch(f"{ADMIN}/{world.model.id}/pricing", json={"price_inr": PRICE, "is_for_sale": True})   # campus price cleared
        response = client.post(f"{ADMIN}/{world.model.id}/licence-offer")
        assert response.status_code == 422 and "campus licence price" in response.json()["detail"]
        assert client.post(f"{ADMIN}/99999/licence-offer").status_code == 404

    def test_only_admins_can_create_it(self, client, db, world):
        auth(client, world.student)
        assert client.post(f"{ADMIN}/{world.model.id}/licence-offer").status_code == 403


# ---------------------------------------------------- licence to campus members, end to end

class TestCampusLicence:
    def test_a_campus_licence_opens_the_model_for_its_members_only(self, client, db, world):
        tenant_id = _provision(client, world.admin, world.institution_id).json()["tenant_id"]
        assert _get(client, world.student, world.model) == 403                  # before any licence
        _, _, delivery = _licence(db, client, world, tenant_id)
        assert _get(client, world.student, world.model) == 403                  # paid, but not delivered yet
        billing.complete_delivery(db, delivery.id, "Licence delivered and accepted", world.admin)
        assert _get(client, world.student, world.model) == 200                  # a campus member
        assert _get(client, world.owner, world.model) == 200                    # the campus owner is a member too
        assert _get(client, world.outsider, world.model) == 403                 # someone outside the campus

    def test_members_see_the_licence_and_the_campus_price_before_it(self, client, db, world):
        tenant_id = _provision(client, world.admin, world.institution_id).json()["tenant_id"]
        auth(client, world.student)
        before = client.get(f"/api/v1/three-d/models/{world.model.id}/offer").json()
        assert before["campus_price_inr"] == CAMPUS_PRICE and before["campuses"] == ["Greenwood College"] and before["has_access"] is False
        auth(client, world.outsider)
        outside = client.get(f"/api/v1/three-d/models/{world.model.id}/offer").json()
        assert outside["campus_price_inr"] is None and outside["campuses"] == []        # the campus price is for campus members only

        _, _, delivery = _licence(db, client, world, tenant_id)
        billing.complete_delivery(db, delivery.id, "Delivered", world.admin)
        auth(client, world.student)
        after = client.get(f"/api/v1/three-d/models/{world.model.id}/offer").json()
        assert after["has_access"] is True and after["access_reason"] == "campus_license" and after["campus_price_inr"] is None
        listed = client.get("/api/v1/three-d/purchases").json()["purchases"]
        assert [(p["model_id"], p["source"], p["campus"]) for p in listed] == [(world.model.id, "campus_license", "Greenwood College")]
        assert listed[0]["amount_inr"] is None and listed[0]["order_id"] is None

    def test_a_buyer_who_is_also_licensed_is_listed_once(self, client, db, world):
        from app.models.three_d import ThreeDModelGrant

        tenant_id = _provision(client, world.admin, world.institution_id).json()["tenant_id"]
        _, _, delivery = _licence(db, client, world, tenant_id)
        billing.complete_delivery(db, delivery.id, "Delivered", world.admin)
        db.add(ThreeDModelGrant(model_id=world.model.id, user_id=world.student.id, source="purchase"))
        db.commit()
        auth(client, world.student)
        listed = client.get("/api/v1/three-d/purchases").json()["purchases"]
        assert [(p["model_id"], p["source"]) for p in listed] == [(world.model.id, "purchase")]

    def test_leaving_the_campus_or_a_suspended_campus_closes_access(self, client, db, world):
        tenant_id = _provision(client, world.admin, world.institution_id).json()["tenant_id"]
        _, _, delivery = _licence(db, client, world, tenant_id)
        billing.complete_delivery(db, delivery.id, "Delivered", world.admin)
        assert _get(client, world.student, world.model) == 200
        member = db.query(InstitutionMember).filter_by(institution_id=world.institution_id, user_id=world.student.id).one()
        member.status = "suspended"
        db.commit()
        assert _get(client, world.student, world.model) == 403
        member.status = "active"
        db.get(PlatformTenant, tenant_id).status = "suspended"
        db.commit()
        assert _get(client, world.student, world.model) == 403

    def test_a_refund_takes_the_licence_away(self, client, db, world):
        tenant_id = _provision(client, world.admin, world.institution_id).json()["tenant_id"]
        invoice, event, delivery = _licence(db, client, world, tenant_id)
        billing.complete_delivery(db, delivery.id, "Delivered", world.admin)
        assert _get(client, world.student, world.model) == 200
        total = Decimal(str(invoice["total_amount"])).quantize(Decimal("0.01"))
        tax = (total - Decimal(CAMPUS_PRICE)).quantize(Decimal("0.01"))
        commerce.record_refund(db, event["id"], RefundRecord(source_event_key="test:refund", refund_reference="refund-1",
            amount=total, tax_amount=tax, occurred_at=growth.now(), reason="Full test refund"), world.admin.id)
        assert _get(client, world.student, world.model) == 403
        auth(client, world.student)
        assert client.get("/api/v1/three-d/purchases").json()["purchases"] == []

    def test_the_admin_list_counts_active_licences(self, client, db, world):
        tenant_id = _provision(client, world.admin, world.institution_id).json()["tenant_id"]
        auth(client, world.admin)
        assert client.get(ADMIN).json()["models"][0]["sales"]["licences"] == 0
        _, _, delivery = _licence(db, client, world, tenant_id)
        assert client.get(ADMIN).json()["models"][0]["sales"]["licences"] == 0      # paid but not delivered
        billing.complete_delivery(db, delivery.id, "Delivered", world.admin)
        assert client.get(ADMIN).json()["models"][0]["sales"]["licences"] == 1

    def test_a_licence_for_another_model_does_not_open_this_one(self, client, db, world, storage):
        other = ThreeDModel(owner_id=world.admin.id, title="Lung", file_path=world.model.file_path, format="glb", file_size_bytes=1,
                            is_library=True, price_inr=300, is_for_sale=True)
        db.add(other)
        db.commit()
        tenant_id = _provision(client, world.admin, world.institution_id).json()["tenant_id"]
        _, _, delivery = _licence(db, client, world, tenant_id)
        billing.complete_delivery(db, delivery.id, "Delivered", world.admin)
        assert _get(client, world.student, world.model) == 200
        assert _get(client, world.student, other) == 403


def test_direct_tenant_membership_still_works(db, make_user):
    """The existing rule (a user who belongs to the tenant directly) is unchanged."""
    from app.models.platform_tenant import PlatformTenantMembership
    from app.services.growth_fulfillment import user_tenant_ids

    admin, direct, campus = make_user(role="admin"), make_user(role="student"), make_user(role="student")
    tenant = PlatformTenant(slug="direct-co", name="Direct Co", status="active", created_by=admin.id)
    db.add(tenant)
    db.flush()
    db.add(PlatformTenantMembership(tenant_id=tenant.id, user_id=direct.id, role="owner", status="active"))
    institution = Institution(name="Linked", slug="linked", academic_year="2026-27", tenant_id=tenant.id)
    db.add(institution)
    db.flush()
    db.add(InstitutionMember(institution_id=institution.id, user_id=campus.id, role="student", status="active", department=""))
    db.commit()
    assert user_tenant_ids(db, direct.id) == [tenant.id]
    assert user_tenant_ids(db, campus.id) == [tenant.id]
    assert user_tenant_ids(db, admin.id) == []
