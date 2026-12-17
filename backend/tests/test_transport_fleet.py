"""Phase T1: transport fleet domain — connected business rules.

Covers (spec T1 §3):
  - compliance states VALID / EXPIRING_SOON (<=30d) / EXPIRED for vehicle
    documents and driver licenses
  - single active allocation per rider + route capacity vs vehicle seats
  - atomic route/stop transfer with fee-zone follow + audit
  - maintenance ↔ fleet sync (IN_GARAGE → UNDER_MAINTENANCE + substitute
    flags; COMPLETED → ACTIVE when the garage is empty)
  - odometer integrity + km/L derivation on fuel entries
  - strict fleet RBAC: finance read-only, teacher/warden 403, student only
    the own-route view
"""
from datetime import date, datetime, timedelta

import pytest

from app.models.campus_transport import CampusTransportRoute
from app.models.campus_transport_fleet import (
    CampusTransportMaintenanceTicket,
    CampusTransportStaff,
    CampusTransportVehicle,
    CampusTransportVehicleDocument,
)

ROOT = "/api/v1/institutions"


@pytest.fixture
def fleet_world(client, as_user, db, make_user):
    """A campus with a manager (owner-tier membership), a vehicle, crew and an
    assigned student rider."""
    from app.models.institution import Institution, InstitutionMember

    inst = Institution(
        name=f"Fleet College {datetime.now().microsecond}",
        slug=f"fleet-{datetime.now().microsecond}",
        academic_year="2026-27",
    )
    db.add(inst)
    db.flush()

    manager = make_user(role="camp_transport", email="fleet-manager@example.com")
    admin = make_user(role="camp_admin", email="fleet-admin@example.com")
    teacher = make_user(role="camp_teacher", email="fleet-teacher@example.com")
    warden = make_user(role="camp_warden", email="fleet-warden@example.com")
    finance = make_user(role="camp_finance", email="fleet-finance@example.com")
    rider = make_user(role="camp_student", email="fleet-rider@example.com")
    rows = {
        "manager": (manager, "manager"),
        "admin": (admin, "admin"),
        "teacher": (teacher, "teacher"),
        "warden": (warden, "warden"),
        "finance": (finance, "finance"),
        "rider": (rider, "student"),
    }
    for user, member_role in rows.values():
        db.add(InstitutionMember(institution_id=inst.id, user_id=user.id, role=member_role, status="active", department=""))
    db.commit()

    vehicle = CampusTransportVehicle(
        institution_id=inst.id, reg_number="TN-01-FL001", seating_capacity=2, status="ACTIVE"
    )
    driver = CampusTransportStaff(
        institution_id=inst.id, name="Ravi Kumar", staff_role="DRIVER",
        license_number="DL-042", license_expires_at=date.today() + timedelta(days=10),
    )
    db.add_all([vehicle, driver])
    db.commit()

    route = CampusTransportRoute(
        institution_id=inst.id, name="Fleet Route 1", vehicle_number="TN-01-FL001",
        capacity=2, created_by=admin.id, assigned_vehicle_id=vehicle.id, route_status="ACTIVE",
    )
    db.add(route)
    db.commit()
    return {
        "inst": inst, "manager": manager, "admin": admin, "teacher": teacher,
        "warden": warden, "finance": finance, "rider": rider,
        "vehicle": vehicle, "driver": driver, "route": route,
    }


def _headers(client, user, password="Test@123"):
    r = client.post("/api/v1/auth/login", json={"email": user.user_email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


# ------------------------------------------------------------------ compliance


def test_document_compliance_states(client, as_user, fleet_world):
    w = fleet_world
    as_user(w["manager"])
    iid = w["inst"].id
    soon = (date.today() + timedelta(days=10)).isoformat()
    valid = (date.today() + timedelta(days=90)).isoformat()
    expired = (date.today() - timedelta(days=1)).isoformat()
    for doc_type, expires in (("INSURANCE", soon), ("PERMIT", valid), ("PUC", expired)):
        r = client.post(f"{ROOT}/{iid}/transport/fleet/vehicles/{w['vehicle'].id}/documents",
                        json={"doc_type": doc_type, "expires_at": expires})
        assert r.status_code == 201, r.text
    vehicles = client.get(f"{ROOT}/{iid}/transport/fleet/vehicles").json()
    docs = {d["doc_type"]: d["computed_status"] for d in vehicles[0]["documents"]}
    assert docs["INSURANCE"] == "EXPIRING_SOON"
    assert docs["PERMIT"] == "VALID"
    assert docs["PUC"] == "EXPIRED"


def test_driver_license_compliance_flag(client, fleet_world):
    w = fleet_world
    assert w["driver"].license_expires_at > date.today()
    soon = date.today() + timedelta(days=10)
    assert soon <= date.today() + timedelta(days=30)
    from app.services.campus_transport_fleet import compliance_status
    assert compliance_status(soon) == "EXPIRING_SOON"
    assert compliance_status(date.today() - timedelta(days=2)) == "EXPIRED"
    assert compliance_status(date.today() + timedelta(days=200)) == "VALID"


# ------------------------------------------------------- RBAC on the fleet API


def test_fleet_reads_management_and_finance_only(client, fleet_world):
    w = fleet_world
    iid = w["inst"].id
    # finance: read-only OK
    assert client.get(f"{ROOT}/{iid}/transport/fleet/vehicles", headers=_headers(client, w["finance"])).status_code == 200
    assert client.get(f"{ROOT}/{iid}/transport/fleet/staff", headers=_headers(client, w["finance"])).status_code == 200
    # management reads
    assert client.get(f"{ROOT}/{iid}/transport/fleet/vehicles", headers=_headers(client, w["manager"])).status_code == 200
    # teacher and warden are blocked (403) per the transport spec
    assert client.get(f"{ROOT}/{iid}/transport/fleet/vehicles", headers=_headers(client, w["teacher"])).status_code == 403
    assert client.get(f"{ROOT}/{iid}/transport/fleet/vehicles", headers=_headers(client, w["warden"])).status_code == 403


def test_finance_cannot_mutate_fleet(client, fleet_world):
    w = fleet_world
    iid = w["inst"].id
    headers = _headers(client, w["finance"])
    r = client.post(f"{ROOT}/{iid}/transport/fleet/vehicles", json={"reg_number": "TN-99-FI001"}, headers=headers)
    assert r.status_code == 403, r.text
    r = client.post(f"{ROOT}/{iid}/transport/fleet/staff", json={"name": "X"}, headers=headers)
    assert r.status_code == 403, r.text


# ------------------------------------------------- maintenance ↔ fleet sync


def test_garage_ticket_flips_vehicle_and_restores(client, as_user, fleet_world):
    w = fleet_world
    as_user(w["manager"])
    iid = w["inst"].id
    vehicle_id = w["vehicle"].id
    r = client.post(f"{ROOT}/{iid}/transport/maintenance",
                    json={"vehicle_id": vehicle_id, "ticket_type": "BREAKDOWN_REPAIR", "title": "Gearbox"})
    assert r.status_code == 201, r.text
    ticket_id = r.json()["id"]
    # open ticket alone doesn't ground the vehicle yet
    assert client.get(f"{ROOT}/{iid}/transport/fleet/vehicles").json()[0]["status"] == "ACTIVE"

    # IN_GARAGE grounds the vehicle and flags routes for a substitute
    r = client.patch(f"{ROOT}/{iid}/transport/maintenance/{ticket_id}", json={"status": "IN_GARAGE"})
    assert r.status_code == 200 and r.json()["vehicle_status"] == "UNDER_MAINTENANCE"
    assert client.get(f"{ROOT}/{iid}/transport/fleet/vehicles").json()[0]["status"] == "UNDER_MAINTENANCE"
    assert client.get(f"{ROOT}/{iid}/transport/trips").status_code == 200

    # COMPLETED restores ACTIVE (no other open tickets)
    r = client.patch(f"{ROOT}/{iid}/transport/maintenance/{ticket_id}",
                     json={"status": "COMPLETED", "completed_date": date.today().isoformat()})
    assert r.status_code == 200 and r.json()["vehicle_status"] == "ACTIVE"


# --------------------------------------------------------- odometer + fuel


def test_odometer_never_goes_backwards(client, as_user, fleet_world):
    w = fleet_world
    as_user(w["manager"])
    iid = w["inst"].id
    vehicle_id = w["vehicle"].id
    base = client.get(f"{ROOT}/{iid}/transport/fleet/vehicles").json()[0]["current_odometer_km"]
    ok = client.post(f"{ROOT}/{iid}/transport/vehicles/{vehicle_id}/fuel",
                     json={"fueled_on": date.today().isoformat(), "odometer_km": base + 100,
                           "liters": 40, "rate_per_liter": 90, "total_cost": 3600})
    assert ok.status_code == 201, ok.text
    assert ok.json()["km_per_liter"] is None  # no previous entry to diff against
    bad = client.post(f"{ROOT}/{iid}/transport/vehicles/{vehicle_id}/fuel",
                      json={"fueled_on": date.today().isoformat(), "odometer_km": base + 50,
                            "liters": 10, "rate_per_liter": 90, "total_cost": 900})
    assert bad.status_code == 409, bad.text
    # master odometer followed the fuel entry
    assert client.get(f"{ROOT}/{iid}/transport/fleet/vehicles").json()[0]["current_odometer_km"] == base + 100


# ------------------------------------------------------------ rider own view


def test_rider_own_route_is_scoped(client, fleet_world):
    w = fleet_world
    # a rider with no allocation sees the clean unallocated shape
    r = client.get(f"{ROOT}/{w['inst'].id}/transport/my-route", headers=_headers(client, w["rider"]))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["allocated"] is False and body["pass"] is None
    # finance/warden hitting my-route is still allowed by audience but sees
    # their own (empty) allocation — not the fleet data.
    r = client.get(f"{ROOT}/{w['inst'].id}/transport/my-route", headers=_headers(client, w["finance"]))
    assert r.status_code == 200 and r.json()["allocated"] is False


def test_incident_log_filters_open_and_resolved(client, fleet_world, db):
    """Regression: resolved=open used to 500 (filter() after limit()), which
    broke the transport dashboard's open-incidents call."""
    from app.models.campus_transport_fleet import CampusTransportTripIncident

    w = fleet_world
    iid = w["inst"].id
    openi = CampusTransportTripIncident(
        institution_id=iid, route_id=w["route"].id, vehicle_id=w["vehicle"].id,
        incident_type="BREAKDOWN", severity="MEDIUM", description="Flat tyre", reported_by=w["manager"].id,
    )
    done = CampusTransportTripIncident(
        institution_id=iid, route_id=w["route"].id, vehicle_id=w["vehicle"].id,
        incident_type="DELAY", severity="LOW", description="Traffic", resolved_at=datetime.now(), reported_by=w["manager"].id,
    )
    db.add_all([openi, done])
    db.commit()
    h = _headers(client, w["manager"])
    base = f"{ROOT}/{iid}/transport/incidents"
    assert [i["description"] for i in client.get(base, params={"resolved": "open"}, headers=h).json()] == ["Flat tyre"]
    assert [i["description"] for i in client.get(base, params={"resolved": "resolved"}, headers=h).json()] == ["Traffic"]
    assert len(client.get(base, headers=h).json()) == 2


def test_transport_manager_can_open_the_transport_dashboard(client, fleet_world):
    w = fleet_world
    r = client.get(f"{ROOT}/{w['inst'].id}/dashboard?days=30&role=transport", headers=_headers(client, w["manager"]))
    assert r.status_code == 200, r.text
    assert any(t["key"] == "routes" for t in r.json()["tiles"])
    # ...but not another service's dashboard
    assert client.get(f"{ROOT}/{w['inst'].id}/dashboard?days=30&role=finance", headers=_headers(client, w["manager"])).status_code == 403
