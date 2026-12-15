"""Campus transport fleet endpoints (Phase T1).

Audiences (campus_permissions.ENDPOINT_AUDIENCE):
    FLEET_READ   owner/admin/transport/manager + finance read-only
                 (fee zones, dues and fleet costs) — NO teacher, NO warden.
    TRANSPORT_OPS owner/admin/transport/manager — every mutation.
    ANY_MEMBER   /transport/my-route is narrowed server-side to the caller's
                 own allocation, route board and delay notices.
"""

from datetime import date as date_type
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.campus_transport_fleet import (
    AllocationTransfer,
    FuelCreate,
    IncidentCreate,
    StaffCreate,
    StaffUpdate,
    TicketCreate,
    TicketUpdate,
    TripCreate,
    TripUpdate,
    VehicleCreate,
    VehicleDocumentCreate,
    VehicleUpdate,
    FeeZoneCreate,
    FeeZoneUpdate,
    RiderRequestCreate,
)
from app.services import campus_transport_fleet as fleet
from app.services.auth_service import AuthService

router = APIRouter()
Current = Depends(AuthService.get_current_active_user)


# ------------------------------------------------------------------ vehicles
@router.get("/{institution_id}/transport/fleet/vehicles")
def vehicles(institution_id: int, db: Session = Depends(get_db), user=Current):
    return fleet.list_vehicles(db, institution_id, user)


@router.post("/{institution_id}/transport/fleet/vehicles", status_code=201)
def vehicle_create(institution_id: int, data: VehicleCreate, db: Session = Depends(get_db), user=Current):
    return fleet.create_vehicle(db, institution_id, user, data)


@router.patch("/{institution_id}/transport/fleet/vehicles/{vehicle_id}")
def vehicle_update(institution_id: int, vehicle_id: int, data: VehicleUpdate, db: Session = Depends(get_db), user=Current):
    return fleet.update_vehicle(db, institution_id, user, vehicle_id, data)


@router.post("/{institution_id}/transport/fleet/vehicles/{vehicle_id}/documents", status_code=201)
def vehicle_document_create(institution_id: int, vehicle_id: int, data: VehicleDocumentCreate, db: Session = Depends(get_db), user=Current):
    return fleet.add_document(db, institution_id, user, vehicle_id, data)


# ---------------------------------------------------------------------- crew
@router.get("/{institution_id}/transport/fleet/staff")
def staff(institution_id: int, staff_role: Optional[str] = Query(default=None), db: Session = Depends(get_db), user=Current):
    return fleet.list_staff(db, institution_id, user, staff_role)


@router.post("/{institution_id}/transport/fleet/staff", status_code=201)
def staff_create(institution_id: int, data: StaffCreate, db: Session = Depends(get_db), user=Current):
    return fleet.create_staff(db, institution_id, user, data)


@router.patch("/{institution_id}/transport/fleet/staff/{staff_id}")
def staff_update(institution_id: int, staff_id: int, data: StaffUpdate, db: Session = Depends(get_db), user=Current):
    return fleet.update_staff(db, institution_id, user, staff_id, data)


# ---------------------------------------------------------------- allocation
@router.post("/{institution_id}/transport/assignments/{assignment_id}/transfer")
def assignment_transfer(institution_id: int, assignment_id: int, data: AllocationTransfer, db: Session = Depends(get_db), user=Current):
    return fleet.transfer_allocation(db, institution_id, user, assignment_id, data)


# ---------------------------------------------------------- trips + incidents
@router.get("/{institution_id}/transport/trips")
def trips(institution_id: int, day: date_type | None = None, db: Session = Depends(get_db), user=Current):
    return fleet.list_trips(db, institution_id, user, day)


@router.post("/{institution_id}/transport/trips", status_code=201)
def trip_create(institution_id: int, data: TripCreate, db: Session = Depends(get_db), user=Current):
    return fleet.create_trip(db, institution_id, user, data)


@router.patch("/{institution_id}/transport/trips/{trip_id}")
def trip_update(institution_id: int, trip_id: int, data: TripUpdate, db: Session = Depends(get_db), user=Current):
    return fleet.update_trip(db, institution_id, user, trip_id, data)


@router.get("/{institution_id}/transport/incidents")
def incidents(institution_id: int, resolved: str = Query(default="all"), db: Session = Depends(get_db), user=Current):
    return fleet.list_incidents(db, institution_id, user, resolved)


@router.post("/{institution_id}/transport/incidents", status_code=201)
def incident_create(institution_id: int, data: IncidentCreate, db: Session = Depends(get_db), user=Current):
    return fleet.create_incident(db, institution_id, user, data)


@router.post("/{institution_id}/transport/incidents/{incident_id}/resolve")
def incident_resolve(institution_id: int, incident_id: int, notes: str = Query(default=""), db: Session = Depends(get_db), user=Current):
    return fleet.resolve_incident(db, institution_id, user, incident_id, notes)


# --------------------------------------------------------- fuel + maintenance
@router.get("/{institution_id}/transport/vehicles/{vehicle_id}/fuel")
def fuel_history(institution_id: int, vehicle_id: int, db: Session = Depends(get_db), user=Current):
    return fleet.fuel_history(db, institution_id, user, vehicle_id)


@router.post("/{institution_id}/transport/vehicles/{vehicle_id}/fuel", status_code=201)
def fuel_create(institution_id: int, vehicle_id: int, data: FuelCreate, db: Session = Depends(get_db), user=Current):
    return fleet.add_fuel(db, institution_id, user, vehicle_id, data)


@router.get("/{institution_id}/transport/fleet/fuel")
def fuel_logs_all(institution_id: int, db: Session = Depends(get_db), user=Current):
    return fleet.fuel_logs_all(db, institution_id, user)


@router.get("/{institution_id}/transport/fleet/costs")
def fleet_costs(institution_id: int, db: Session = Depends(get_db), user=Current):
    return fleet.fleet_costs(db, institution_id, user)


@router.get("/{institution_id}/transport/maintenance")
def tickets(institution_id: int, db: Session = Depends(get_db), user=Current):
    return fleet.list_tickets(db, institution_id, user)


@router.post("/{institution_id}/transport/maintenance", status_code=201)
def ticket_create(institution_id: int, data: TicketCreate, db: Session = Depends(get_db), user=Current):
    return fleet.create_ticket(db, institution_id, user, data)


@router.patch("/{institution_id}/transport/maintenance/{ticket_id}")
def ticket_update(institution_id: int, ticket_id: int, data: TicketUpdate, db: Session = Depends(get_db), user=Current):
    return fleet.update_ticket(db, institution_id, user, ticket_id, data)


# ------------------------------------------------------------- rider (own)
@router.get("/{institution_id}/transport/my-route")
def my_route(institution_id: int, db: Session = Depends(get_db), user=Current):
    """The rider's own pass, route board and delay notices — strictly scoped to
    the caller's active allocation (camp_student / any member)."""
    return fleet.my_route(db, institution_id, user)


# ------------------------------------------------------------- fee zones
@router.get("/{institution_id}/transport/fleet/fee-zones")
def fee_zones(institution_id: int, db: Session = Depends(get_db), user=Current):
    return fleet.list_fee_zones(db, institution_id, user)


@router.post("/{institution_id}/transport/fleet/fee-zones", status_code=201)
def fee_zone_create(institution_id: int, data: FeeZoneCreate, db: Session = Depends(get_db), user=Current):
    return fleet.create_fee_zone(db, institution_id, user, data)


@router.patch("/{institution_id}/transport/fleet/fee-zones/{zone_id}")
def fee_zone_update(institution_id: int, zone_id: int, data: FeeZoneUpdate, db: Session = Depends(get_db), user=Current):
    return fleet.update_fee_zone(db, institution_id, user, zone_id, data)


# ------------------------------------------------- rider requests (T5)
@router.post("/{institution_id}/transport/my-route/requests", status_code=201)
def rider_request_create(institution_id: int, data: RiderRequestCreate, db: Session = Depends(get_db), user=Current):
    return fleet.create_rider_request(db, institution_id, user, data)


@router.get("/{institution_id}/transport/rider-requests")
def rider_requests(institution_id: int, db: Session = Depends(get_db), user=Current):
    return fleet.list_rider_requests(db, institution_id, user)


@router.post("/{institution_id}/transport/rider-requests/{request_id}/resolve")
def rider_request_resolve(institution_id: int, request_id: int, data: dict, db: Session = Depends(get_db), user=Current):
    return fleet.resolve_rider_request(
        db, institution_id, user, request_id,
        data.get("status", "approved"), data.get("note", ""),
    )
