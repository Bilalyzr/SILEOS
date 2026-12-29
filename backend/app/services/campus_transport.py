"""Campus transport: routes, stops, assignments, boarding, and the fee link.

A route with a fee owns one published tuition plan; assigning a student
assigns that plan, so the existing ledger, reminders and receipts apply.
"""

import csv
from datetime import datetime, timedelta, timezone
from io import StringIO
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import func

from app.models.campus_transport import (
    CampusTransportAssignment,
    CampusTransportLog,
    CampusTransportRoute,
    CampusTransportStop,
)
from app.models.institution import InstitutionMember
from app.models.tuition import TuitionFeePlan
from app.models.user import User
from app.schemas.tuition import FeeAssignmentCreate, FeePlanCreate
from app.services import institution_service as institution_svc
from app.services.campus_guardian import is_guardian, is_linked_in_campus
from app.services import tuition_service


# ---------------------------------------------------------------- helpers


def _zone(institution):
    try:
        return ZoneInfo(institution.timezone)
    except Exception:
        return timezone.utc


def _today(institution):
    return datetime.now(_zone(institution)).date()


def _route(db, institution, route_id, *, lock=False):
    query = db.query(CampusTransportRoute).filter_by(id=route_id, institution_id=institution.id)
    row = query.with_for_update().first() if lock else query.first()
    if not row:
        raise HTTPException(404, "Route not found.")
    return row


def _member_name(db, member_id):
    row = (
        db.query(User.display_name)
        .join(InstitutionMember, InstitutionMember.user_id == User.id)
        .filter(InstitutionMember.id == member_id)
        .first()
    )
    return row[0] if row else None


def _active_count(db, route_id):
    return (
        db.query(func.count(CampusTransportAssignment.id))
        .filter_by(route_id=route_id, status="active")
        .scalar()
        or 0
    )


def _learner_member(db, institution, user, student_user_id=None):
    if is_guardian(user):
        if not student_user_id:
            raise HTTPException(422, "Choose an approved student account.")
        if not is_linked_in_campus(db, user, student_user_id, institution.id):
            raise HTTPException(404, "Approved student account not found.")
        target = student_user_id
    else:
        if student_user_id and student_user_id != user.id:
            raise HTTPException(404, "Student account not found.")
        target = user.id
    member = (
        db.query(InstitutionMember)
        .filter_by(institution_id=institution.id, user_id=target, role="student", status="active")
        .first()
    )
    if not member:
        raise HTTPException(404, "Active student account not found in this institution.")
    return member


# --------------------------------------------------------------- fee plan


def _ensure_fee_plan(db, institution, user, name, amount, currency, code, label):
    """Create and publish a single-installment plan for a transport or hostel fee.

    Runs through the fee service with internal=True: the caller has already
    passed its own role check (TRANSPORT_OPS or WARDEN_OPS), and only this
    module's fee shape is created here (decision T1, internal fee call)."""
    if amount is None or tuition_service.money(amount) <= tuition_service.ZERO:
        return None
    plan_name = f"{label} · {name}"[:160]
    due_on = _today(institution) + timedelta(days=30)
    data = FeePlanCreate(
        name=plan_name,
        academic_year=institution.academic_year,
        currency=currency.upper(),
        description=f"{label} fee for {name}",
        components=[{"code": code, "name": f"{label} fee", "amount": str(tuition_service.money(amount))}],
        installments=[{"name": f"{label} fee", "due_on": due_on, "amount": str(tuition_service.money(amount))}],
    )
    existing = (
        db.query(TuitionFeePlan)
        .filter_by(institution_id=institution.id, name=plan_name, academic_year=institution.academic_year)
        .first()
    )
    if existing:
        if existing.status != "published":
            tuition_service.publish_plan(db, institution.id, existing.id, user, internal=True)
        return existing.id
    created = tuition_service.create_plan(db, institution.id, user, data, internal=True)
    tuition_service.publish_plan(db, institution.id, created["id"], user, internal=True)
    return created["id"]


def _assign_fee(db, institution, user, member, plan_id, note):
    if not plan_id:
        return None
    result = tuition_service.assign_plan(
        db, institution.id, user, FeeAssignmentCreate(student_member_id=member.id, plan_id=plan_id, note=note), internal=True
    )
    return result["id"]


# ----------------------------------------------------------------- routes


def stop_dict(row):
    return {
        "id": row.id,
        "sequence": row.sequence,
        "name": row.name,
        "pickup_time": row.pickup_time,
        "drop_time": row.drop_time,
        "landmark": row.landmark,
        "distance_from_campus_km": float(row.distance_from_campus_km) if row.distance_from_campus_km is not None else None,
        "fee_zone_id": row.fee_zone_id,
        "monthly_fee": tuition_service.number(row.monthly_fee) if row.monthly_fee is not None else None,
    }


def route_dict(db, row):
    stops = db.query(CampusTransportStop).filter_by(route_id=row.id).order_by(CampusTransportStop.sequence).all()
    return {
        "id": row.id,
        "name": row.name,
        "vehicle_number": row.vehicle_number,
        "driver_name": row.driver_name,
        "driver_phone": row.driver_phone,
        "capacity": row.capacity,
        "occupied": int(_active_count(db, row.id)),
        "fee_amount": tuition_service.number(row.fee_amount) if row.fee_amount is not None else None,
        "currency": row.currency,
        "fee_plan_id": row.fee_plan_id,
        "active": bool(row.active),
        "route_code": row.route_code,
        "shift": row.shift,
        "start_point": row.start_point,
        "end_point": row.end_point,
        "total_distance_km": float(row.total_distance_km) if row.total_distance_km is not None else None,
        "estimated_minutes": row.estimated_minutes,
        "assigned_vehicle_id": row.assigned_vehicle_id,
        "primary_driver_id": row.primary_driver_id,
        "attendant_id": row.attendant_id,
        "route_status": row.route_status,
        "stops": [stop_dict(s) for s in stops],
    }


def list_routes(db, institution_id, user):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.TRANSPORT_STAFF)
    rows = (
        db.query(CampusTransportRoute)
        .filter_by(institution_id=institution.id)
        .order_by(CampusTransportRoute.active.desc(), CampusTransportRoute.name)
        .all()
    )
    return [route_dict(db, row) for row in rows]


def _replace_stops(db, route, stops):
    existing = {s.id: s for s in db.query(CampusTransportStop).filter_by(route_id=route.id)}
    in_use = {
        sid
        for sid, in db.query(CampusTransportAssignment.stop_id).filter_by(route_id=route.id, status="active")
    }
    by_name = {s.name.strip().lower(): s for s in existing.values()}
    keep = set()
    for sequence, item in enumerate(stops, 1):
        row = by_name.get(item.name.strip().lower())
        if row is None:
            row = CampusTransportStop(route_id=route.id, name=item.name.strip())
            db.add(row)
        row.sequence = sequence + 1000  # park sequences to avoid unique clashes mid-update
        row.pickup_time = item.pickup_time
        row.drop_time = item.drop_time
        row.landmark = item.landmark.strip()
        row.distance_from_campus_km = item.distance_from_campus_km
        row.fee_zone_id = item.fee_zone_id
        row.monthly_fee = tuition_service.money(item.monthly_fee) if item.monthly_fee is not None else None
        db.flush()
        keep.add(row.id)
    for sid, row in existing.items():
        if sid not in keep:
            if sid in in_use:
                raise HTTPException(409, f"Stop '{row.name}' has students assigned and cannot be removed.")
            db.delete(row)
    db.flush()
    for sequence, row in enumerate(
        sorted(
            (r for r in db.query(CampusTransportStop).filter_by(route_id=route.id)),
            key=lambda r: r.sequence,
        ),
        1,
    ):
        row.sequence = sequence
    db.flush()


def create_route(db, institution_id, user, data):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.TRANSPORT_OPS, lock=True)
    if db.query(CampusTransportRoute).filter_by(institution_id=institution.id, name=data.name.strip()).first():
        raise HTTPException(409, "A route with this name already exists.")
    row = CampusTransportRoute(
        institution_id=institution.id,
        name=data.name.strip(),
        vehicle_number=data.vehicle_number.strip(),
        driver_name=data.driver_name.strip(),
        driver_phone=data.driver_phone.strip(),
        capacity=data.capacity,
        fee_amount=tuition_service.money(data.fee_amount) if data.fee_amount is not None else None,
        currency=data.currency.upper(),
        created_by=user.id,
        route_code=data.route_code.strip(),
        shift=data.shift,
        start_point=data.start_point.strip(),
        end_point=data.end_point.strip(),
        total_distance_km=data.total_distance_km,
        estimated_minutes=data.estimated_minutes,
        assigned_vehicle_id=data.assigned_vehicle_id,
        primary_driver_id=data.primary_driver_id,
        attendant_id=data.attendant_id,
        route_status=data.route_status,
    )
    db.add(row)
    db.flush()
    _replace_stops(db, row, data.stops)
    row.fee_plan_id = _ensure_fee_plan(db, institution, user, row.name, row.fee_amount, row.currency, "TRANSPORT", "Transport")
    institution_svc.audit(db, institution.id, user, "transport.route_created", f"{row.name} ({len(data.stops)} stops)")
    institution_svc.save(db)
    return route_dict(db, row)


def update_route(db, institution_id, user, route_id, data):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.TRANSPORT_OPS, lock=True)
    row = _route(db, institution, route_id, lock=True)
    changes = data.model_dump(exclude_unset=True)
    stops = changes.pop("stops", None)
    for key, value in changes.items():
        setattr(row, key, value.strip() if isinstance(value, str) else value)
    if row.capacity < _active_count(db, row.id):
        raise HTTPException(422, "Capacity cannot be lower than the students already assigned.")
    if stops is not None:
        _replace_stops(db, row, data.stops)
    institution_svc.audit(db, institution.id, user, "transport.route_updated", row.name)
    institution_svc.save(db)
    return route_dict(db, row)


# ------------------------------------------------------------ assignments


def assignment_dict(db, row, log=None):
    stop = db.get(CampusTransportStop, row.stop_id)
    route = db.get(CampusTransportRoute, row.route_id)
    return {
        "id": row.id,
        "route_id": row.route_id,
        "route_name": route.name if route else None,
        "route_code": route.route_code if route else "",
        "stop_id": row.stop_id,
        "stop_name": stop.name if stop else None,
        "pickup_time": stop.pickup_time if stop else "",
        "drop_time": stop.drop_time if stop else "",
        "member_id": row.member_id,
        "student_name": _member_name(db, row.member_id),
        "fee_assignment_id": row.fee_assignment_id,
        "status": row.status,
        "started_on": row.started_on.isoformat(),
        "ended_on": row.ended_on.isoformat() if row.ended_on else None,
        # Phase T3 rider-pass fields
        "pass_number": row.pass_number or f"TP-{row.route_id}-{row.member_id}",
        "shift": row.shift or "BOTH",
        "valid_to": row.valid_to.isoformat() if row.valid_to else None,
        "fee_zone_id": row.fee_zone_id,
        "boarded": bool(log.boarded) if log else None,
        "dropped": bool(log.dropped) if log else None,
    }


def _rider_fee_status(db, fee_assignment_id):
    """Read-only Finance badge: paid | due | unbilled (spec T3 tab 1)."""
    from app.models.tuition import (
        TuitionFeeAssignment,
        TuitionInstallment,
        TuitionLedgerEntry,
    )
    from decimal import Decimal

    if not fee_assignment_id:
        return "unbilled"
    row = db.get(TuitionFeeAssignment, fee_assignment_id)
    if row is None:
        return "unbilled"
    assessed = db.query(func.coalesce(func.sum(TuitionInstallment.amount_due), 0)).filter_by(
        assignment_id=fee_assignment_id
    ).scalar() or Decimal(0)
    credited = db.query(func.coalesce(func.sum(-TuitionLedgerEntry.amount), 0)).filter(
        TuitionLedgerEntry.assignment_id == fee_assignment_id,
        TuitionLedgerEntry.entry_type.in_(("payment", "discount", "waiver")),
    ).scalar() or Decimal(0)
    if assessed <= 0:
        return "unbilled"
    return "paid" if credited >= assessed else "due"


def assign_student(db, institution_id, user, route_id, data):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.TRANSPORT_OPS, lock=True)
    route = _route(db, institution, route_id, lock=True)
    if not route.active:
        raise HTTPException(409, "This route is inactive.")
    stop = db.query(CampusTransportStop).filter_by(id=data.stop_id, route_id=route.id).first()
    if not stop:
        raise HTTPException(404, "Stop not found on this route.")
    member, _account = tuition_service._student(db, institution.id, data.member_id)
    if db.query(CampusTransportAssignment).filter_by(member_id=member.id, status="active").first():
        raise HTTPException(409, "This student already has an active transport assignment.")
    if _active_count(db, route.id) >= route.capacity:
        raise HTTPException(409, "This route is full.")
    from app.services.campus_transport_fleet import assert_route_capacity

    assert_route_capacity(db, route)  # the bus on the route may seat fewer than the route's own cap
    plan_id, fee_label = route.fee_plan_id, route.name
    if stop.fee_zone_id:  # a stop's fee zone prices the pass; bill what the pass shows
        from app.models.campus_transport_fleet import CampusTransportFeeZone

        zone = db.query(CampusTransportFeeZone).filter_by(id=stop.fee_zone_id, institution_id=institution.id).first()
        if zone and zone.monthly_fee and zone.monthly_fee > 0:
            fee_label = f"{route.name} · {zone.name} · {tuition_service.money(zone.monthly_fee)}"  # a new price is a new plan
            plan_id = _ensure_fee_plan(db, institution, user, fee_label, zone.monthly_fee, zone.currency, "TRANSPORT", "Transport")
    row = CampusTransportAssignment(
        institution_id=institution.id,
        route_id=route.id,
        stop_id=stop.id,
        member_id=member.id,
        status="active",
        started_on=_today(institution),
        created_by=user.id,
        pass_number=f"TP-{route.id}-{member.id}-{_today(institution).strftime('%y%m%d')}",
        shift=data.shift or route.shift or "BOTH",
        valid_to=getattr(data, "valid_to", None),
        fee_zone_id=stop.fee_zone_id,
    )
    db.add(row)
    db.flush()
    row.fee_assignment_id = _assign_fee(db, institution, user, member, plan_id, f"Transport · {fee_label}")
    institution_svc.audit(db, institution.id, user, "transport.student_assigned", f"member {member.id} → {route.name} / {stop.name}")
    institution_svc.save(db)
    return assignment_dict(db, row)


def list_assignments(db, institution_id, user, status="active", route_id=None):
    """Campus-wide rider roster (Phase T3 tab 1): every allocation with its
    pass, route/stop, shift and the read-only Finance fee badge."""
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.TRANSPORT_STAFF)
    query = db.query(CampusTransportAssignment).filter_by(institution_id=institution.id)
    if status:
        query = query.filter_by(status=status)
    if route_id:
        query = query.filter_by(route_id=route_id)
    rows = query.order_by(CampusTransportAssignment.id.desc()).limit(500).all()
    out = []
    for row in rows:
        item = assignment_dict(db, row)
        item["fee_status"] = _rider_fee_status(db, row.fee_assignment_id)
        out.append(item)
    return out


def generate_trips(db, institution_id, user, trip_date, shift):
    """Populate the dispatch board: one scheduled trip per active route for
    the date+shift (skips duplicates; flags routes whose vehicle is grounded).
    Spec T3: 'Generate Today's Trips'."""
    from app.models.campus_transport_fleet import CampusTransportVehicle
    from app.models.campus_transport_fleet import CampusTransportTripLog as TripLog

    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.TRANSPORT_OPS, lock=True)
    routes = (
        db.query(CampusTransportRoute)
        .filter_by(institution_id=institution.id, active=True)
        .all()
    )
    created, skipped = 0, 0
    for route in routes:
        grounded = db.get(CampusTransportVehicle, route.assigned_vehicle_id) if route.assigned_vehicle_id else None
        # A route suspended only because its bus is in the garage still gets a trip, flagged for a substitute.
        if route.route_status == "SUSPENDED" and not (grounded and grounded.status == "UNDER_MAINTENANCE"):
            skipped += 1
            continue
        exists = (
            db.query(TripLog)
            .filter_by(route_id=route.id, trip_date=trip_date, shift=shift)
            .first()
        )
        if exists:
            skipped += 1
            continue
        trip = TripLog(
            institution_id=institution.id,
            route_id=route.id,
            trip_date=trip_date,
            shift=shift,
            vehicle_id=route.assigned_vehicle_id,
            driver_id=route.primary_driver_id,
            planned_departure="",
            status="SCHEDULED",
        )
        if trip.vehicle_id:
            vehicle = db.get(CampusTransportVehicle, trip.vehicle_id)
            if vehicle is not None and vehicle.status == "UNDER_MAINTENANCE":
                trip.needs_substitute_vehicle = True
        db.add(trip)
        created += 1
    institution_svc.audit(db, institution.id, user, "transport.trips_generated", f"{created} trips for {trip_date} {shift}")
    institution_svc.save(db)
    return {"created": created, "skipped": skipped}


def end_assignment(db, institution_id, user, assignment_id):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.TRANSPORT_OPS, lock=True)
    row = db.query(CampusTransportAssignment).filter_by(id=assignment_id, institution_id=institution.id).with_for_update().first()
    if not row:
        raise HTTPException(404, "Transport assignment not found.")
    if row.status != "active":
        raise HTTPException(409, "This assignment has already ended.")
    row.status = "ended"
    row.ended_on = _today(institution)
    institution_svc.audit(db, institution.id, user, "transport.student_removed", f"assignment #{row.id}")
    institution_svc.save(db)
    return assignment_dict(db, row)


# ---------------------------------------------------------------- boarding


def roster(db, institution_id, user, route_id, day=None):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.TRANSPORT_STAFF)
    route = _route(db, institution, route_id)
    day = day or _today(institution)
    rows = (
        db.query(CampusTransportAssignment)
        .filter_by(route_id=route.id, status="active")
        .all()
    )
    logs = {
        log.member_id: log
        for log in db.query(CampusTransportLog).filter_by(route_id=route.id, day=day)
    }
    stops = {s.id: s for s in db.query(CampusTransportStop).filter_by(route_id=route.id)}
    items = [assignment_dict(db, row, logs.get(row.member_id)) for row in rows]
    items.sort(key=lambda item: (stops[item["stop_id"]].sequence if item["stop_id"] in stops else 0, item["student_name"] or ""))
    return {"route": route_dict(db, route), "day": day.isoformat(), "students": items}


def put_boarding(db, institution_id, user, route_id, data):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.TRANSPORT_STAFF, lock=True)
    route = _route(db, institution, route_id)
    if data.day > _today(institution):
        raise HTTPException(422, "Boarding cannot be recorded for a future day.")
    active = {
        row.member_id
        for row in db.query(CampusTransportAssignment).filter_by(route_id=route.id, status="active")
    }
    for entry in data.entries:
        if entry.member_id not in active:
            raise HTTPException(422, "Every student must be actively assigned to this route.")
    existing = {
        log.member_id: log
        for log in db.query(CampusTransportLog).filter(
            CampusTransportLog.route_id == route.id,
            CampusTransportLog.day == data.day,
            CampusTransportLog.member_id.in_([e.member_id for e in data.entries]),
        )
    }
    for entry in data.entries:
        log = existing.get(entry.member_id)
        if log is None:
            log = CampusTransportLog(institution_id=institution.id, route_id=route.id, member_id=entry.member_id, day=data.day)
            db.add(log)
        log.boarded = entry.boarded
        log.dropped = entry.dropped
        log.recorded_by = user.id
    institution_svc.audit(db, institution.id, user, "transport.boarding_recorded", f"{route.name} {data.day}: {len(data.entries)} row(s)")
    institution_svc.save(db)
    return roster(db, institution_id, user, route_id, data.day)


# --------------------------------------------------------------------- me


def me(db, institution_id, user, student_user_id=None):
    if user.role == "parent":
        from app.models.institution import Institution

        institution = db.get(Institution, institution_id)
        if not institution:
            raise HTTPException(404, "Institution not found.")
    else:
        institution, _ = institution_svc.scope(db, institution_id, user)
    member = _learner_member(db, institution, user, student_user_id)
    row = db.query(CampusTransportAssignment).filter_by(member_id=member.id, status="active").first()
    if not row:
        return {"assigned": False, "route": None, "stop": None, "today": None}
    route = db.get(CampusTransportRoute, row.route_id)
    stop = db.get(CampusTransportStop, row.stop_id)
    today = _today(institution)
    log = db.query(CampusTransportLog).filter_by(route_id=route.id, member_id=member.id, day=today).first()
    return {
        "assigned": True,
        "route": {
            "id": route.id,
            "name": route.name,
            "vehicle_number": route.vehicle_number,
            "driver_name": route.driver_name,
            "driver_phone": route.driver_phone,
        },
        "stop": stop_dict(stop) if stop else None,
        "today": {"day": today.isoformat(), "boarded": bool(log.boarded), "dropped": bool(log.dropped)} if log else None,
    }


# ------------------------------------------------------------ integration


def routes_without_boarding_today(db, institution, today):
    routes = db.query(CampusTransportRoute).filter_by(institution_id=institution.id, active=True).all()
    missing = 0
    for route in routes:
        if not _active_count(db, route.id):
            continue
        if not db.query(CampusTransportLog).filter_by(route_id=route.id, day=today).first():
            missing += 1
    return missing


# ------------------------------------------------------------------ report


def roster_csv(db, institution_id, user, route_id):
    from app.services import campus_csv

    data = roster(db, institution_id, user, route_id)
    rows = [
        [
            campus_csv.cell(data["route"]["name"]),
            campus_csv.cell(item["stop_name"] or ""),
            campus_csv.cell(item["student_name"] or ""),
            item["started_on"],
            "" if item["boarded"] is None else ("yes" if item["boarded"] else "no"),
            "" if item["dropped"] is None else ("yes" if item["dropped"] else "no"),
        ]
        for item in data["students"]
    ]
    header = ["Route", "Stop", "Student", "Started on", "Boarded today", "Dropped today"]
    return campus_csv.build(header, rows), data["route"]["name"]


def boarding_csv(db, institution_id, user, route_id, start, end):
    """Boarding log of one route: who boarded and was dropped on each day."""
    from app.services import campus_csv

    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.TRANSPORT_STAFF)
    route = _route(db, institution, route_id)
    if end < start:
        raise HTTPException(422, "The end date is before the start date.")
    if (end - start).days > 92:
        raise HTTPException(422, "Choose a range of at most 92 days.")
    stops = {s.id: s.name for s in db.query(CampusTransportStop).filter_by(route_id=route.id)}
    stop_of = {
        a.member_id: stops.get(a.stop_id, "")
        for a in db.query(CampusTransportAssignment).filter_by(route_id=route.id).order_by(CampusTransportAssignment.id)
    }
    logs = (
        db.query(CampusTransportLog, User)
        .join(InstitutionMember, InstitutionMember.id == CampusTransportLog.member_id)
        .join(User, User.id == InstitutionMember.user_id)
        .filter(CampusTransportLog.route_id == route.id, CampusTransportLog.day >= start, CampusTransportLog.day <= end)
        .order_by(CampusTransportLog.day, User.display_name)
        .limit(20000)
        .all()
    )
    out = [
        [
            log.day.isoformat(),
            campus_csv.cell(route.name),
            campus_csv.cell(stop_of.get(log.member_id, "")),
            campus_csv.cell(user_row.display_name or "Student"),
            "yes" if log.boarded else "no",
            "yes" if log.dropped else "no",
        ]
        for log, user_row in logs
    ]
    header = ["Day", "Route", "Stop", "Student", "Boarded", "Dropped"]
    return campus_csv.build(header, out), route.name


def occupancy_csv(db, institution_id, user):
    """Seats used on every route, with the students waiting at each stop."""
    from app.services import campus_csv

    institution_svc.scope(db, institution_id, user, institution_svc.TRANSPORT_STAFF)
    out = []
    for route in list_routes(db, institution_id, user):
        counts = dict(
            db.query(CampusTransportAssignment.stop_id, func.count(CampusTransportAssignment.id))
            .filter_by(route_id=route["id"], status="active")
            .group_by(CampusTransportAssignment.stop_id)
            .all()
        )
        free = max(route["capacity"] - route["occupied"], 0)
        base = [
            campus_csv.cell(route["name"]),
            "active" if route["active"] else "inactive",
            campus_csv.cell(route["vehicle_number"]),
            campus_csv.cell(route["driver_name"]),
            route["capacity"],
            route["occupied"],
            free,
        ]
        if not route["stops"]:
            out.append(base + ["", "", "", 0])
        for stop in route["stops"]:
            out.append(base + [campus_csv.cell(stop["name"]), stop.get("pickup_time") or "", stop.get("drop_time") or "", counts.get(stop["id"], 0)])
    header = ["Route", "State", "Vehicle", "Driver", "Capacity", "Occupied", "Free seats", "Stop", "Pickup", "Drop", "Students at stop"]
    return campus_csv.build(header, out)
