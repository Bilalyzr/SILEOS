"""Campus transport fleet domain (Phase T1): vehicles + compliance, crew,
fee zones, trips + incidents, fuel logs, maintenance tickets — and the
connected business rules.

Rules implemented here (spec T1 §3):
  - Compliance states are computed on read: EXPIRING_SOON when expiry is
    within 30 days, EXPIRED when past. Applies to vehicle documents and
    driver licenses alike (`compliance_status`).
  - A rider holds at most ONE active allocation; `assign_student` (the
    operational core in campus_transport.py) already enforces that — the
    transfer path here keeps the invariant across routes.
  - Route assignment capacity: an allocation/transfer is refused when the
    target route's assigned vehicle cannot seat one more rider.
  - Atomic route transfer: end the old allocation and open the new one in
    one transaction, update fee-zone metadata, and log the swap into the
    institution audit trail.
  - Maintenance ↔ fleet sync: a ticket moving to IN_GARAGE flips the vehicle
    to UNDER_MAINTENANCE and flags the vehicle's routes for a substitute on
    the daily trip board; COMPLETED restores ACTIVE when no other ticket is
    still OPEN/IN_GARAGE.
  - Odometer integrity: fuel/odometer entries may never move the master
    odometer backwards; km/L is derived from the previous fuel entry.
"""

from datetime import date, timedelta
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.campus_transport import CampusTransportRoute
from app.models.campus_transport_fleet import (
    CampusTransportFeeZone,
    CampusTransportFuelLog,
    CampusTransportMaintenanceTicket,
    CampusTransportStaff,
    CampusTransportTripIncident,
    CampusTransportTripLog,
    CampusTransportVehicle,
    CampusTransportVehicleDocument,
)
from app.models.campus_transport_rider_requests import CampusTransportRiderRequest
from app.models.institution import InstitutionMember
from app.services.campus_transport import _member_name
from app.services import institution_service as institution_svc

EXPIRING_SOON_DAYS = 30

VEHICLE_STATUSES = ("ACTIVE", "UNDER_MAINTENANCE", "IDLE", "RETIRED")
DOC_TYPES = ("INSURANCE", "FITNESS_FC", "PERMIT", "PUC", "ROAD_TAX")
STAFF_ROLES = ("DRIVER", "ATTENDANT")
STAFF_STATUSES = ("ACTIVE", "ON_LEAVE", "SUSPENDED")
TRIP_STATUSES = ("SCHEDULED", "IN_TRANSIT", "COMPLETED", "DELAYED", "CANCELLED")
INCIDENT_TYPES = ("BREAKDOWN", "TRAFFIC_DELAY", "ACCIDENT", "BEHAVIOR", "ROUTE_DEVIATION")
SEVERITIES = ("LOW", "MEDIUM", "HIGH", "CRITICAL")
TICKET_TYPES = ("PREVENTIVE_SERVICE", "BREAKDOWN_REPAIR", "TYRE_BATTERY", "INSPECTION")
TICKET_STATUSES = ("OPEN", "IN_GARAGE", "COMPLETED")


# ----------------------------------------------------------------- helpers


def svc_utc(value):
    from app.services import institution_service as _svc
    return _svc.utc(value).isoformat() if value else None


def compliance_status(expires_at: date | None, today: date | None = None) -> str:
    """VALID | EXPIRING_SOON (<= 30 days) | EXPIRED (or UNKNOWN when unset)."""
    if expires_at is None:
        return "UNKNOWN"
    today = today or date.today()
    if expires_at < today:
        return "EXPIRED"
    if expires_at <= today + timedelta(days=EXPIRING_SOON_DAYS):
        return "EXPIRING_SOON"
    return "VALID"


def _ops(db: Session, institution_id: int, user):
    """Transport management gate: owner/admin/transport/manager (no teacher, no warden)."""
    return institution_svc.scope(db, institution_id, user, institution_svc.TRANSPORT_OPS)


def _fleet_read(db: Session, institution_id: int, user):
    """Read gate: management plus finance (fee zones / dues / fleet costs, read-only)."""
    return institution_svc.scope(db, institution_id, user, institution_svc.TRANSPORT_OPS + ("finance",))


def _vehicle_dict(vehicle: CampusTransportVehicle, documents: list | None = None) -> dict:
    out = {
        "id": vehicle.id,
        "reg_number": vehicle.reg_number,
        "vehicle_code": vehicle.vehicle_code,
        "vehicle_type": vehicle.vehicle_type,
        "make_model": vehicle.make_model,
        "seating_capacity": vehicle.seating_capacity,
        "fuel_type": vehicle.fuel_type,
        "gps_device_id": vehicle.gps_device_id,
        "current_odometer_km": vehicle.current_odometer_km,
        "asset_cost": float(vehicle.asset_cost) if vehicle.asset_cost is not None else None,
        "status": vehicle.status,
    }
    if documents is not None:
        today = date.today()
        out["documents"] = [
            {
                "id": d.id,
                "doc_type": d.doc_type,
                "policy_number": d.policy_number,
                "premium_cost": float(d.premium_cost) if d.premium_cost is not None else None,
                "issued_at": d.issued_at.isoformat() if d.issued_at else None,
                "expires_at": d.expires_at.isoformat(),
                "computed_status": compliance_status(d.expires_at, today),
            }
            for d in documents
        ]
    return out


def _staff_dict(member: CampusTransportStaff) -> dict:
    return {
        "id": member.id,
        "name": member.name,
        "phone": member.phone,
        "staff_role": member.staff_role,
        "license_number": member.license_number,
        "license_class": member.license_class,
        "license_expires_at": member.license_expires_at.isoformat() if member.license_expires_at else None,
        "license_status": compliance_status(member.license_expires_at),
        "badge_number": member.badge_number,
        "police_verified": member.police_verified,
        "emergency_contact": member.emergency_contact,
        "monthly_salary": float(member.monthly_salary) if member.monthly_salary is not None else None,
        "status": member.status,
    }


# ---------------------------------------------------------------- vehicles


def list_vehicles(db: Session, institution_id: int, user) -> list[dict]:
    institution, _ = _fleet_read(db, institution_id, user)
    vehicles = (
        db.query(CampusTransportVehicle)
        .filter_by(institution_id=institution.id)
        .order_by(CampusTransportVehicle.reg_number)
        .all()
    )
    docs = (
        db.query(CampusTransportVehicleDocument)
        .join(CampusTransportVehicle, CampusTransportVehicle.id == CampusTransportVehicleDocument.vehicle_id)
        .filter(CampusTransportVehicle.institution_id == institution.id)
        .all()
    )
    by_vehicle: dict[int, list] = {}
    for d in docs:
        by_vehicle.setdefault(d.vehicle_id, []).append(d)
    return [_vehicle_dict(v, by_vehicle.get(v.id, [])) for v in vehicles]


def create_vehicle(db: Session, institution_id: int, user, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    if data.reg_number and (
        db.query(CampusTransportVehicle)
        .filter_by(institution_id=institution.id, reg_number=data.reg_number)
        .first()
    ):
        raise HTTPException(409, "A vehicle with this registration number already exists.")
    vehicle = CampusTransportVehicle(
        institution_id=institution.id,
        reg_number=data.reg_number,
        vehicle_code=data.vehicle_code or "",
        vehicle_type=data.vehicle_type,
        make_model=data.make_model or "",
        seating_capacity=data.seating_capacity,
        fuel_type=data.fuel_type,
        gps_device_id=data.gps_device_id or "",
        current_odometer_km=data.current_odometer_km or 0,
        status=data.status or "ACTIVE",
    )
    db.add(vehicle)
    institution_svc.audit(db, institution.id, user, "transport.vehicle_created", vehicle.reg_number)
    institution_svc.save(db)
    return _vehicle_dict(vehicle)


def update_vehicle(db: Session, institution_id: int, user, vehicle_id: int, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    vehicle = db.query(CampusTransportVehicle).filter_by(id=vehicle_id, institution_id=institution.id).first()
    if not vehicle:
        raise HTTPException(404, "Vehicle not found.")
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(vehicle, key, value)
    institution_svc.audit(db, institution.id, user, "transport.vehicle_updated", vehicle.reg_number)
    institution_svc.save(db)
    return _vehicle_dict(vehicle)


def add_document(db: Session, institution_id: int, user, vehicle_id: int, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    vehicle = db.query(CampusTransportVehicle).filter_by(id=vehicle_id, institution_id=institution.id).first()
    if not vehicle:
        raise HTTPException(404, "Vehicle not found.")
    doc = CampusTransportVehicleDocument(
        vehicle_id=vehicle.id,
        doc_type=data.doc_type,
        policy_number=data.policy_number or "",
        issued_at=data.issued_at,
        expires_at=data.expires_at,
        premium_cost=data.premium_cost,
    )
    db.add(doc)
    institution_svc.save(db)
    return {
        "id": doc.id,
        "doc_type": doc.doc_type,
        "policy_number": doc.policy_number,
        "premium_cost": float(doc.premium_cost) if doc.premium_cost is not None else None,
        "expires_at": doc.expires_at.isoformat(),
        "computed_status": compliance_status(doc.expires_at),
    }


# -------------------------------------------------------------------- crew


def list_staff(db: Session, institution_id: int, user, staff_role: str | None = None) -> list[dict]:
    institution, _ = _fleet_read(db, institution_id, user)
    query = db.query(CampusTransportStaff).filter_by(institution_id=institution.id)
    if staff_role:
        query = query.filter_by(staff_role=staff_role)
    return [_staff_dict(s) for s in query.order_by(CampusTransportStaff.name).all()]


def create_staff(db: Session, institution_id: int, user, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    member = CampusTransportStaff(
        institution_id=institution.id,
        name=data.name,
        phone=data.phone or "",
        staff_role=data.staff_role,
        license_number=data.license_number or "",
        license_class=data.license_class or "",
        license_expires_at=data.license_expires_at,
        badge_number=data.badge_number or "",
        police_verified=bool(data.police_verified),
        emergency_contact=data.emergency_contact or "",
        status=data.status or "ACTIVE",
    )
    db.add(member)
    institution_svc.save(db)
    return _staff_dict(member)


def update_staff(db: Session, institution_id: int, user, staff_id: int, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    member = db.query(CampusTransportStaff).filter_by(id=staff_id, institution_id=institution.id).first()
    if not member:
        raise HTTPException(404, "Transport staff not found.")
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(member, key, value)
    institution_svc.save(db)
    return _staff_dict(member)


# ------------------------------------------------------ allocation + transfer


def _route_vehicle(db: Session, route: CampusTransportRoute) -> CampusTransportVehicle | None:
    if not route.assigned_vehicle_id:
        return None
    return db.get(CampusTransportVehicle, route.assigned_vehicle_id)


def assert_route_capacity(db: Session, route: CampusTransportRoute, extra: int = 1) -> None:
    """Refuse an allocation/transfer when the route's vehicle cannot seat it."""
    vehicle = _route_vehicle(db, route)
    if vehicle is None:
        return  # capacity unchecked until a vehicle is assigned
    from app.models.campus_transport import CampusTransportAssignment

    occupied = (
        db.query(CampusTransportAssignment)
        .filter_by(route_id=route.id, status="active")
        .count()
    )
    if occupied + extra > vehicle.seating_capacity:
        raise HTTPException(
            409,
            f"Route {route.name} is full: {occupied}/{vehicle.seating_capacity} seats taken on {vehicle.reg_number}.",
        )


def transfer_allocation(db: Session, institution_id: int, user, assignment_id: int, data) -> dict:
    """Atomic route/stop transfer: seat counts swap in one transaction, the fee
    zone follows the new stop, and the move is audited (spec T1 §3)."""
    from app.models.campus_transport import CampusTransportAssignment, CampusTransportStop

    institution, _ = _ops(db, institution_id, user)
    assignment = (
        db.query(CampusTransportAssignment)
        .filter_by(id=assignment_id, institution_id=institution.id, status="active")
        .with_for_update()
        .first()
    )
    if not assignment:
        raise HTTPException(404, "Active allocation not found.")
    target_route = (
        db.query(CampusTransportRoute).filter_by(id=data.route_id, institution_id=institution.id).first()
    )
    if not target_route:
        raise HTTPException(404, "Target route not found.")
    target_stop = (
        db.query(CampusTransportStop)
        .filter_by(id=data.stop_id, route_id=target_route.id)
        .first()
    )
    if not target_stop:
        raise HTTPException(409, "That stop does not belong to the target route.")

    assert_route_capacity(db, target_route, extra=1)

    old_route_id = assignment.route_id
    assignment.route_id = target_route.id
    assignment.stop_id = target_stop.id
    assignment.fee_zone_id = target_stop.fee_zone_id if target_stop.fee_zone_id is not None else assignment.fee_zone_id
    if getattr(data, "shift", None):
        assignment.shift = data.shift

    institution_svc.audit(
        db,
        institution.id,
        user,
        "transport.transfer",
        f"allocation #{assignment.id}: route {old_route_id} -> {target_route.id}, stop {target_stop.name}",
    )
    institution_svc.save(db)
    return {
        "id": assignment.id,
        "route_id": assignment.route_id,
        "stop_id": assignment.stop_id,
        "fee_zone_id": assignment.fee_zone_id,
        "shift": assignment.shift,
        "pass_number": assignment.pass_number,
        "status": assignment.status,
    }


# ------------------------------------------------------- trips + incidents


def list_trips(db: Session, institution_id: int, user, day: date | None = None) -> list[dict]:
    institution, _ = _fleet_read(db, institution_id, user)
    query = (
        db.query(CampusTransportTripLog)
        .filter_by(institution_id=institution.id)
        .order_by(CampusTransportTripLog.trip_date.desc(), CampusTransportTripLog.shift)
    )
    if day:
        query = query.filter(CampusTransportTripLog.trip_date == day)
    return [_trip_dict(t) for t in query.limit(200).all()]


def _trip_dict(trip: CampusTransportTripLog) -> dict:
    return {
        "id": trip.id,
        "route_id": trip.route_id,
        "trip_date": trip.trip_date.isoformat(),
        "shift": trip.shift,
        "vehicle_id": trip.vehicle_id,
        "driver_id": trip.driver_id,
        "is_substitute_vehicle": trip.is_substitute_vehicle,
        "is_substitute_driver": trip.is_substitute_driver,
        "needs_substitute_vehicle": trip.needs_substitute_vehicle,
        "planned_departure": trip.planned_departure,
        "actual_departure": trip.actual_departure,
        "actual_arrival": trip.actual_arrival,
        "start_odometer_km": trip.start_odometer_km,
        "end_odometer_km": trip.end_odometer_km,
        "riders_boarded_count": trip.riders_boarded_count,
        "status": trip.status,
    }


def create_trip(db: Session, institution_id: int, user, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    route = db.query(CampusTransportRoute).filter_by(id=data.route_id, institution_id=institution.id).first()
    if not route:
        raise HTTPException(404, "Route not found.")
    duplicate = (
        db.query(CampusTransportTripLog)
        .filter_by(route_id=route.id, trip_date=data.trip_date, shift=data.shift)
        .first()
    )
    if duplicate:
        raise HTTPException(409, "This route already has a trip for that date and shift.")
    trip = CampusTransportTripLog(
        institution_id=institution.id,
        route_id=route.id,
        trip_date=data.trip_date,
        shift=data.shift,
        vehicle_id=data.vehicle_id or route.assigned_vehicle_id,
        driver_id=data.driver_id or route.primary_driver_id,
        planned_departure=data.planned_departure or "",
        start_odometer_km=data.start_odometer_km,
        status="SCHEDULED",
    )
    # A vehicle in the garage must not be silently planned: flag the board.
    if trip.vehicle_id:
        vehicle = db.get(CampusTransportVehicle, trip.vehicle_id)
        if vehicle is not None and vehicle.status == "UNDER_MAINTENANCE":
            trip.needs_substitute_vehicle = True
    db.add(trip)
    institution_svc.save(db)
    return _trip_dict(trip)


def update_trip(db: Session, institution_id: int, user, trip_id: int, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    trip = db.query(CampusTransportTripLog).filter_by(id=trip_id, institution_id=institution.id).first()
    if not trip:
        raise HTTPException(404, "Trip not found.")
    values = data.model_dump(exclude_unset=True)
    for key in ("end_odometer_km", "start_odometer_km"):
        if values.get(key) is not None and trip.vehicle_id:
            vehicle = db.get(CampusTransportVehicle, trip.vehicle_id)
            if vehicle is not None and values[key] < vehicle.current_odometer_km:
                raise HTTPException(409, "Odometer readings may never go backwards.")
    for key, value in values.items():
        setattr(trip, key, value)
    if trip.end_odometer_km is not None and trip.vehicle_id:
        vehicle = db.get(CampusTransportVehicle, trip.vehicle_id)
        if vehicle is not None and trip.end_odometer_km > vehicle.current_odometer_km:
            vehicle.current_odometer_km = trip.end_odometer_km
    institution_svc.save(db)
    return _trip_dict(trip)


def create_incident(db: Session, institution_id: int, user, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    incident = CampusTransportTripIncident(
        institution_id=institution.id,
        trip_id=data.trip_id,
        route_id=data.route_id,
        vehicle_id=data.vehicle_id,
        incident_type=data.incident_type,
        severity=data.severity,
        description=data.description or "",
        reported_by=user.id,
    )
    db.add(incident)
    if data.trip_id:
        trip = db.get(CampusTransportTripLog, data.trip_id)
        if trip is not None and trip.status in ("SCHEDULED", "IN_TRANSIT"):
            trip.status = "DELAYED"
    institution_svc.audit(db, institution.id, user, "transport.incident", f"{data.incident_type}/{data.severity}")
    institution_svc.save(db)
    return {
        "id": incident.id,
        "trip_id": incident.trip_id,
        "route_id": incident.route_id,
        "incident_type": incident.incident_type,
        "severity": incident.severity,
        "description": incident.description,
        "resolved": False,
    }


def resolve_incident(db: Session, institution_id: int, user, incident_id: int, notes: str) -> dict:
    institution, _ = _ops(db, institution_id, user)
    incident = (
        db.query(CampusTransportTripIncident)
        .filter_by(id=incident_id, institution_id=institution.id)
        .first()
    )
    if not incident:
        raise HTTPException(404, "Incident not found.")
    from datetime import datetime, timezone

    incident.resolved_at = datetime.now(timezone.utc)
    incident.resolution_notes = notes or ""
    institution_svc.save(db)
    return {"id": incident.id, "resolved": True}


# ------------------------------------------------------- fuel + maintenance


def fuel_history(db: Session, institution_id: int, user, vehicle_id: int) -> list[dict]:
    institution, _ = _fleet_read(db, institution_id, user)
    vehicle = db.query(CampusTransportVehicle).filter_by(id=vehicle_id, institution_id=institution.id).first()
    if not vehicle:
        raise HTTPException(404, "Vehicle not found.")
    logs = (
        db.query(CampusTransportFuelLog)
        .filter_by(vehicle_id=vehicle.id)
        .order_by(CampusTransportFuelLog.fueled_on, CampusTransportFuelLog.id)
        .all()
    )
    out: list[dict] = []
    previous: CampusTransportFuelLog | None = None
    for log in logs:
        distance = None
        efficiency = None
        if previous is not None:
            distance = log.odometer_km - previous.odometer_km
            if distance > 0 and log.liters:
                efficiency = round(float(distance) / float(log.liters), 2)
        out.append(
            {
                "id": log.id,
                "fueled_on": log.fueled_on.isoformat(),
                "odometer_km": log.odometer_km,
                "liters": float(log.liters),
                "rate_per_liter": float(log.rate_per_liter),
                "total_cost": float(log.total_cost),
                "receipt_ref": log.receipt_ref,
                "distance_since_last_km": distance,
                "km_per_liter": efficiency,
            }
        )
        previous = log
    return out


def add_fuel(db: Session, institution_id: int, user, vehicle_id: int, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    vehicle = db.query(CampusTransportVehicle).filter_by(id=vehicle_id, institution_id=institution.id).first()
    if not vehicle:
        raise HTTPException(404, "Vehicle not found.")
    if data.odometer_km < vehicle.current_odometer_km:
        raise HTTPException(409, "Odometer readings may never go backwards.")
    previous = (
        db.query(CampusTransportFuelLog)
        .filter_by(vehicle_id=vehicle.id)
        .order_by(CampusTransportFuelLog.fueled_on.desc(), CampusTransportFuelLog.id.desc())
        .first()
    )
    if previous is not None and data.odometer_km <= previous.odometer_km:
        raise HTTPException(409, "This odometer reading is not ahead of the last fuel entry.")
    log = CampusTransportFuelLog(
        vehicle_id=vehicle.id,
        fueled_on=data.fueled_on,
        odometer_km=data.odometer_km,
        liters=data.liters,
        rate_per_liter=data.rate_per_liter,
        total_cost=data.total_cost,
        receipt_ref=data.receipt_ref or "",
    )
    vehicle.current_odometer_km = data.odometer_km
    db.add(log)
    institution_svc.save(db)
    distance = efficiency = None
    if previous is not None:
        distance = log.odometer_km - previous.odometer_km
        if distance > 0 and log.liters:
            efficiency = round(float(distance) / float(log.liters), 2)
    return {
        "id": log.id,
        "fueled_on": log.fueled_on.isoformat(),
        "odometer_km": log.odometer_km,
        "liters": float(log.liters),
        "total_cost": float(log.total_cost),
        "distance_since_last_km": distance,
        "km_per_liter": efficiency,
    }


def list_tickets(db: Session, institution_id: int, user) -> list[dict]:
    institution, _ = _fleet_read(db, institution_id, user)
    tickets = (
        db.query(CampusTransportMaintenanceTicket)
        .filter_by(institution_id=institution.id)
        .order_by(CampusTransportMaintenanceTicket.id.desc())
        .limit(200)
        .all()
    )
    vehicles = {
        v.id: v
        for v in db.query(CampusTransportVehicle)
        .filter(CampusTransportVehicle.institution_id == institution.id)
        .all()
    }
    return [
        {
            "id": t.id,
            "vehicle_id": t.vehicle_id,
            "reg_number": vehicles[t.vehicle_id].reg_number if t.vehicle_id in vehicles else "",
            "ticket_type": t.ticket_type,
            "title": t.title,
            "vendor_name": t.vendor_name,
            "estimated_cost": float(t.estimated_cost) if t.estimated_cost is not None else None,
            "actual_cost": float(t.actual_cost) if t.actual_cost is not None else None,
            "scheduled_date": t.scheduled_date.isoformat() if t.scheduled_date else None,
            "completed_date": t.completed_date.isoformat() if t.completed_date else None,
            "status": t.status,
        }
        for t in tickets
    ]


def _sync_vehicle_maintenance_state(db: Session, institution, vehicle: CampusTransportVehicle) -> None:
    """One vehicle's status mirrors its tickets: any OPEN/IN_GARAGE ticket keeps
    it UNDER_MAINTENANCE; with none left it returns to ACTIVE."""
    db.flush()  # sessions run autoflush=False — push pending status changes first
    # Only a vehicle actually IN THE GARAGE is grounded; an OPEN ticket is
    # still just scheduled work (spec T1 §3).
    in_garage = (
        db.query(CampusTransportMaintenanceTicket)
        .filter(
            CampusTransportMaintenanceTicket.vehicle_id == vehicle.id,
            CampusTransportMaintenanceTicket.institution_id == institution.id,
            CampusTransportMaintenanceTicket.status == "IN_GARAGE",
        )
        .count()
    )
    open_tickets = (
        db.query(CampusTransportMaintenanceTicket)
        .filter(
            CampusTransportMaintenanceTicket.vehicle_id == vehicle.id,
            CampusTransportMaintenanceTicket.institution_id == institution.id,
            CampusTransportMaintenanceTicket.status == "OPEN",
        )
        .count()
    )
    if in_garage > 0:
        vehicle.status = "UNDER_MAINTENANCE"
        _flag_routes_for_substitute(db, institution.id, vehicle.id)
    elif open_tickets == 0 and vehicle.status == "UNDER_MAINTENANCE":
        # garage empty and nothing scheduled — back to service
        vehicle.status = "ACTIVE"
        _clear_substitute_flags(db, institution.id, vehicle.id)


def _flag_routes_for_substitute(db: Session, institution_id: int, vehicle_id: int) -> None:
    from datetime import date as date_type

    db.query(CampusTransportRoute).filter(
        CampusTransportRoute.institution_id == institution_id,
        CampusTransportRoute.assigned_vehicle_id == vehicle_id,
    ).update({"route_status": "SUSPENDED"}, synchronize_session=False)
    today = date_type.today()
    db.query(CampusTransportTripLog).filter(
        CampusTransportTripLog.institution_id == institution_id,
        CampusTransportTripLog.vehicle_id == vehicle_id,
        CampusTransportTripLog.trip_date >= today,
        CampusTransportTripLog.status.in_(("SCHEDULED", "IN_TRANSIT")),
    ).update({"needs_substitute_vehicle": True}, synchronize_session=False)


def _clear_substitute_flags(db: Session, institution_id: int, vehicle_id: int) -> None:
    from datetime import date as date_type

    db.query(CampusTransportRoute).filter(
        CampusTransportRoute.institution_id == institution_id,
        CampusTransportRoute.assigned_vehicle_id == vehicle_id,
        CampusTransportRoute.route_status == "SUSPENDED",
    ).update({"route_status": "ACTIVE"}, synchronize_session=False)
    today = date_type.today()
    db.query(CampusTransportTripLog).filter(
        CampusTransportTripLog.institution_id == institution_id,
        CampusTransportTripLog.vehicle_id == vehicle_id,
        CampusTransportTripLog.trip_date >= today,
        CampusTransportTripLog.needs_substitute_vehicle.is_(True),
    ).update({"needs_substitute_vehicle": False}, synchronize_session=False)


def create_ticket(db: Session, institution_id: int, user, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    vehicle = db.query(CampusTransportVehicle).filter_by(id=data.vehicle_id, institution_id=institution.id).first()
    if not vehicle:
        raise HTTPException(404, "Vehicle not found.")
    ticket = CampusTransportMaintenanceTicket(
        institution_id=institution.id,
        vehicle_id=vehicle.id,
        ticket_type=data.ticket_type,
        title=data.title,
        vendor_name=data.vendor_name or "",
        estimated_cost=data.estimated_cost,
        actual_cost=data.actual_cost,
        scheduled_date=data.scheduled_date,
        status=data.status or "OPEN",
    )
    db.add(ticket)
    _sync_vehicle_maintenance_state(db, institution, vehicle)
    institution_svc.audit(db, institution.id, user, "transport.ticket_created", ticket.title)
    institution_svc.save(db)
    return {"id": ticket.id, "vehicle_id": vehicle.id, "status": ticket.status}


def update_ticket(db: Session, institution_id: int, user, ticket_id: int, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    ticket = (
        db.query(CampusTransportMaintenanceTicket)
        .filter_by(id=ticket_id, institution_id=institution.id)
        .first()
    )
    if not ticket:
        raise HTTPException(404, "Ticket not found.")
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(ticket, key, value)
    vehicle = db.get(CampusTransportVehicle, ticket.vehicle_id)
    if vehicle is not None:
        _sync_vehicle_maintenance_state(db, institution, vehicle)
    institution_svc.audit(db, institution.id, user, "transport.ticket_updated", f"#{ticket.id} {ticket.status}")
    institution_svc.save(db)
    return {"id": ticket.id, "status": ticket.status, "vehicle_status": vehicle.status if vehicle else None}


def my_route(db: Session, institution_id: int, user) -> dict:
    """The rider's own transport view (spec T1: camp_student scoped strictly to
    own pass / route / delay notices)."""
    from app.models.campus_transport import CampusTransportAssignment, CampusTransportStop

    from app.services.campus_transport import _rider_fee_status
    from app.services.certificate_html_renderer import _generate_qr_data_uri

    institution, member = institution_svc.scope(db, institution_id, user)
    assignment = (
        db.query(CampusTransportAssignment)
        .filter_by(institution_id=institution.id, member_id=member.id, status="active")
        .first()
    )
    if not assignment:
        return {"allocated": False, "pass": None, "route": None, "today_trips": [], "notices": []}

    route = db.get(CampusTransportRoute, assignment.route_id)
    stop = db.get(CampusTransportStop, assignment.stop_id)
    vehicle = _route_vehicle(db, route) if route else None

    from datetime import date as date_type

    today = date_type.today()
    trips = (
        db.query(CampusTransportTripLog)
        .filter_by(institution_id=institution.id, route_id=route.id)
        .filter(CampusTransportTripLog.trip_date >= today)
        .order_by(CampusTransportTripLog.trip_date)
        .limit(10)
        .all()
    )
    notices = (
        db.query(CampusTransportTripIncident)
        .filter(
            CampusTransportTripIncident.institution_id == institution.id,
            CampusTransportTripIncident.route_id == route.id,
            CampusTransportTripIncident.resolved_at.is_(None),
        )
        .order_by(CampusTransportTripIncident.id.desc())
        .limit(5)
        .all()
    )
    from app.models.campus_transport import CampusTransportStop

    stops = (
        db.query(CampusTransportStop)
        .filter_by(route_id=route.id)
        .order_by(CampusTransportStop.sequence)
        .all()
    )
    driver = db.get(CampusTransportStaff, route.primary_driver_id) if route.primary_driver_id else None
    attendant = db.get(CampusTransportStaff, route.attendant_id) if route.attendant_id else None
    zone = db.get(CampusTransportFeeZone, assignment.fee_zone_id) if assignment.fee_zone_id else None

    return {
        "allocated": True,
        "pass": {
            "pass_number": assignment.pass_number,
            "shift": assignment.shift,
            "started_on": assignment.started_on.isoformat() if assignment.started_on else None,
            "valid_to": assignment.valid_to.isoformat() if assignment.valid_to else None,
            "fee_zone_id": assignment.fee_zone_id,
            "fee_zone_name": zone.name if zone else None,
            "monthly_fee": float(zone.monthly_fee) if zone else None,
            "qr": _generate_qr_data_uri(assignment.pass_number or "", box_size=5),
        },
        "route": {
            "id": route.id,
            "name": route.name,
            "route_code": route.route_code,
            "shift": route.shift,
            "fee_status": _rider_fee_status(db, assignment.fee_assignment_id),
            "vehicle": vehicle.reg_number if vehicle else None,
            "vehicle_status": vehicle.status if vehicle else None,
            "stop": stop.name if stop else None,
            "pickup_time": stop.pickup_time if stop else "",
            "drop_time": stop.drop_time if stop else "",
            "stops": [
                {
                    "sequence": s.sequence,
                    "name": s.name,
                    "pickup_time": s.pickup_time,
                    "drop_time": s.drop_time,
                    "landmark": s.landmark,
                }
                for s in stops
            ],
            "crew": {
                "driver": {"name": driver.name, "phone": driver.phone} if driver else None,
                "attendant": {"name": attendant.name, "phone": attendant.phone} if attendant else None,
            },
        },
        "today_trips": [
            {
                "trip_date": t.trip_date.isoformat(),
                "shift": t.shift,
                "status": t.status,
                "needs_substitute_vehicle": t.needs_substitute_vehicle,
            }
            for t in trips
        ],
        "notices": [
            {
                "incident_type": n.incident_type,
                "severity": n.severity,
                "description": n.description,
            }
            for n in notices
        ],
    }


# ------------------------------------------------------------- fee zones

def list_fee_zones(db: Session, institution_id: int, user) -> list[dict]:
    """Fee zones + slabs — management and finance (read-only) per the spec."""
    institution, _ = _fleet_read(db, institution_id, user)
    zones = (
        db.query(CampusTransportFeeZone)
        .filter_by(institution_id=institution.id)
        .order_by(CampusTransportFeeZone.name)
        .all()
    )
    return [
        {
            "id": z.id,
            "name": z.name,
            "monthly_fee": float(z.monthly_fee),
            "currency": z.currency,
        }
        for z in zones
    ]


def create_fee_zone(db: Session, institution_id: int, user, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    if (
        db.query(CampusTransportFeeZone)
        .filter_by(institution_id=institution.id, name=data.name.strip())
        .first()
    ):
        raise HTTPException(409, "A fee zone with this name already exists.")
    zone = CampusTransportFeeZone(
        institution_id=institution.id,
        name=data.name.strip(),
        monthly_fee=data.monthly_fee,
        currency=data.currency.upper(),
    )
    db.add(zone)
    institution_svc.save(db)
    return {"id": zone.id, "name": zone.name, "monthly_fee": float(zone.monthly_fee), "currency": zone.currency}


def update_fee_zone(db: Session, institution_id: int, user, zone_id: int, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    zone = db.query(CampusTransportFeeZone).filter_by(id=zone_id, institution_id=institution.id).first()
    if not zone:
        raise HTTPException(404, "Fee zone not found.")
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(zone, key, value)
    institution_svc.save(db)
    return {"id": zone.id, "name": zone.name, "monthly_fee": float(zone.monthly_fee), "currency": zone.currency}


def list_incidents(db: Session, institution_id: int, user, resolved: str = "all") -> list[dict]:
    """Incident & breakdown log (spec T3): filterable all | open | resolved."""
    institution, _ = _fleet_read(db, institution_id, user)
    query = (
        db.query(CampusTransportTripIncident)
        .filter_by(institution_id=institution.id)
        .order_by(CampusTransportTripIncident.id.desc())
    )
    if resolved == "open":
        query = query.filter(CampusTransportTripIncident.resolved_at.is_(None))
    elif resolved == "resolved":
        query = query.filter(CampusTransportTripIncident.resolved_at.isnot(None))
    query = query.limit(200)  # limit last: filter() after limit() raises
    routes = {
        r.id: r.name
        for r in db.query(CampusTransportRoute).filter_by(institution_id=institution.id).all()
    }
    return [
        {
            "id": i.id,
            "trip_id": i.trip_id,
            "route_id": i.route_id,
            "route_name": routes.get(i.route_id, ""),
            "vehicle_id": i.vehicle_id,
            "incident_type": i.incident_type,
            "severity": i.severity,
            "description": i.description,
            "resolved": i.resolved_at is not None,
            "resolution_notes": i.resolution_notes,
        }
        for i in query.all()
    ]


# ------------------------------------------------------- fleet costs (T4)

def fuel_logs_all(db: Session, institution_id: int, user) -> list[dict]:
    """Fleet-wide fuel history (T4 tab 1) with per-fill km/L, matching the
    per-vehicle history in fuel_history."""
    institution, _ = _fleet_read(db, institution_id, user)
    vehicles = {
        v.id: v
        for v in db.query(CampusTransportVehicle)
        .filter(CampusTransportVehicle.institution_id == institution.id)
        .all()
    }
    logs = (
        db.query(CampusTransportFuelLog)
        .join(CampusTransportVehicle, CampusTransportVehicle.id == CampusTransportFuelLog.vehicle_id)
        .filter(CampusTransportVehicle.institution_id == institution.id)
        .order_by(CampusTransportFuelLog.fueled_on.desc(), CampusTransportFuelLog.id.desc())
        .limit(300)
        .all()
    )
    # km/L needs chronological neighbours — recompute forward per vehicle.
    by_vehicle: dict[int, list] = {}
    for log in reversed(logs):
        by_vehicle.setdefault(log.vehicle_id, []).append(log)
    computed: dict[int, dict] = {}
    for vehicle_id, group in by_vehicle.items():
        previous = None
        for log in group:
            distance = efficiency = None
            if previous is not None and log.odometer_km > previous.odometer_km and log.liters:
                distance = log.odometer_km - previous.odometer_km
                efficiency = round(float(distance) / float(log.liters), 2)
            computed[log.id] = {
                "vehicle_id": vehicle_id,
                "reg_number": vehicles[vehicle_id].reg_number,
                "fueled_on": log.fueled_on.isoformat(),
                "odometer_km": log.odometer_km,
                "liters": float(log.liters),
                "rate_per_liter": float(log.rate_per_liter),
                "total_cost": float(log.total_cost),
                "receipt_ref": log.receipt_ref,
                "distance_since_last_km": distance,
                "km_per_liter": efficiency,
            }
            previous = log
    return [computed[log.id] for log in logs]


def fleet_costs(db: Session, institution_id: int, user) -> list[dict]:
    """Per-vehicle cost breakdown (T4 tab 3): fuel + maintenance + total +
    cost per km — the read-only Finance visibility surface."""
    institution, _ = _fleet_read(db, institution_id, user)
    vehicles = (
        db.query(CampusTransportVehicle)
        .filter(CampusTransportVehicle.institution_id == institution.id)
        .order_by(CampusTransportVehicle.reg_number)
        .all()
    )
    out = []
    for vehicle in vehicles:
        fuel = (
            db.query(CampusTransportFuelLog)
            .filter_by(vehicle_id=vehicle.id)
            .order_by(CampusTransportFuelLog.fueled_on, CampusTransportFuelLog.id)
            .all()
        )
        fuel_cost = sum(float(l.total_cost) for l in fuel)
        liters = sum(float(l.liters) for l in fuel)
        distance = 0.0
        previous = None
        for l in fuel:
            if previous is not None and l.odometer_km > previous.odometer_km:
                distance += l.odometer_km - previous.odometer_km
            previous = l
        avg_mileage = round(distance / liters, 2) if liters > 0 else None
        tickets = (
            db.query(CampusTransportMaintenanceTicket)
            .filter_by(vehicle_id=vehicle.id)
            .all()
        )
        maint_cost = sum(float(t.actual_cost or t.estimated_cost or 0) for t in tickets)
        open_tickets = sum(1 for t in tickets if t.status in ("OPEN", "IN_GARAGE"))
        insurance_cost = sum(
            float(d.premium_cost or 0)
            for d in db.query(CampusTransportVehicleDocument).filter_by(vehicle_id=vehicle.id).all()
        )
        asset_cost = float(vehicle.asset_cost) if vehicle.asset_cost is not None else None
        total_cost = fuel_cost + maint_cost
        out.append(
            {
                "vehicle_id": vehicle.id,
                "reg_number": vehicle.reg_number,
                "vehicle_type": vehicle.vehicle_type,
                "status": vehicle.status,
                "asset_cost": asset_cost,
                "insurance_cost": round(insurance_cost, 2),
                "fuel_cost": round(fuel_cost, 2),
                "maintenance_cost": round(maint_cost, 2),
                "total_cost": round(total_cost, 2),
                "fuel_liters": round(liters, 1),
                "tracked_distance_km": distance or None,
                "avg_km_per_liter": avg_mileage,
                "open_tickets": open_tickets,
                "cost_per_km": round(total_cost / distance, 2) if distance > 0 else None,
            }
        )
    return out


# --------------------------------------------------------- rider requests (T5)

def create_rider_request(db: Session, institution_id: int, user, data) -> dict:
    """The rider raises a stop-change / cancellation request from the portal
    (spec T5 student self-service)."""
    from app.models.campus_transport import CampusTransportAssignment

    institution, member = institution_svc.scope(db, institution_id, user)
    active = (
        db.query(CampusTransportAssignment)
        .filter_by(institution_id=institution.id, member_id=member.id, status="active")
        .first()
    )
    if not active:
        raise HTTPException(409, "No active transport allocation to change.")
    request = CampusTransportRiderRequest(
        institution_id=institution.id,
        member_id=member.id,
        request_type=data.request_type,
        note=data.note or "",
    )
    db.add(request)
    institution_svc.audit(db, institution.id, user, "transport.rider_request", data.request_type)
    institution_svc.save(db)
    return {"id": request.id, "request_type": request.request_type, "status": request.status}


def list_rider_requests(db: Session, institution_id: int, user) -> list[dict]:
    """Transport management triage queue for rider requests."""
    institution, _ = _ops(db, institution_id, user)
    from app.models.campus_transport import CampusTransportAssignment

    rows = (
        db.query(CampusTransportRiderRequest)
        .filter_by(institution_id=institution.id)
        .order_by(CampusTransportRiderRequest.id.desc())
        .limit(200)
        .all()
    )
    names = {m.id: _member_name(db, m.id) for m in db.query(InstitutionMember).filter(
        InstitutionMember.institution_id == institution.id).all()}
    assignments = {
        a.member_id: a.pass_number
        for a in db.query(CampusTransportAssignment)
        .filter_by(institution_id=institution.id, status="active")
        .all()
    }
    return [
        {
            "id": r.id,
            "member_id": r.member_id,
            "rider_name": names.get(r.member_id, str(r.member_id)),
            "pass_number": assignments.get(r.member_id, ""),
            "request_type": r.request_type,
            "note": r.note,
            "status": r.status,
            "created_at": svc_utc(r.created_at),
        }
        for r in rows
    ]


def resolve_rider_request(db: Session, institution_id: int, user, request_id: int, status: str, note: str) -> dict:
    institution, _ = _ops(db, institution_id, user)
    from datetime import datetime, timezone

    request = (
        db.query(CampusTransportRiderRequest)
        .filter_by(id=request_id, institution_id=institution.id)
        .first()
    )
    if not request:
        raise HTTPException(404, "Request not found.")
    request.status = status
    request.resolution_note = note or ""
    request.resolved_at = datetime.now(timezone.utc)
    institution_svc.audit(db, institution.id, user, "transport.rider_request_resolved", f"#{request_id} {status}")
    institution_svc.save(db)
    return {"id": request.id, "status": request.status}
