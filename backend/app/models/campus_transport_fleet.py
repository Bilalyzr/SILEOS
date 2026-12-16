"""Campus transport fleet domain (Phase T1): vehicles + compliance documents,
crew, fee zones, daily trips + incidents, fuel logs and maintenance tickets.

These tables extend — never replace — the operational core in
`campus_transport.py` (routes/stops/assignments/boarding). Columns added to
those tables for this phase (route_code, shift, fee zone links, pass numbers,
vehicle/crew assignment) are reconciled by `core.database.ensure_schema`.

Status vocabularies (shared with the frontend types in
`services/transportService.ts`):
    vehicle        ACTIVE | UNDER_MAINTENANCE | IDLE | RETIRED
    document       computed at read: VALID | EXPIRING_SOON (<=30d) | EXPIRED
    staff          ACTIVE | ON_LEAVE | SUSPENDED
    trip           SCHEDULED | IN_TRANSIT | COMPLETED | DELAYED | CANCELLED
    incident       BREAKDOWN | TRAFFIC_DELAY | ACCIDENT | BEHAVIOR | ROUTE_DEVIATION
                   LOW | MEDIUM | HIGH | CRITICAL
    ticket         OPEN | IN_GARAGE | COMPLETED
"""

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)

from app.core.database import Base
from app.models.tuition import MONEY


class CampusTransportVehicle(Base):
    __tablename__ = "campus_transport_vehicles"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    reg_number = Column(String(40), nullable=False)
    vehicle_code = Column(String(40), nullable=False, default="")
    vehicle_type = Column(String(20), nullable=False, default="BUS")  # BUS | MINI_BUS | VAN | CAR
    make_model = Column(String(120), nullable=False, default="")
    seating_capacity = Column(Integer, nullable=False, default=40)
    fuel_type = Column(String(10), nullable=False, default="DIESEL")  # DIESEL | PETROL | CNG | EV
    gps_device_id = Column(String(60), nullable=False, default="")
    current_odometer_km = Column(Integer, nullable=False, default=0)
    asset_cost = Column(MONEY, nullable=True)  # purchase/asset value — Finance sync (T5 sheet)
    status = Column(String(24), nullable=False, default="ACTIVE")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    __table_args__ = (UniqueConstraint("institution_id", "reg_number", name="uq_campus_transport_vehicle_reg"),)


class CampusTransportVehicleDocument(Base):
    __tablename__ = "campus_transport_vehicle_documents"

    id = Column(Integer, primary_key=True)
    vehicle_id = Column(Integer, ForeignKey("campus_transport_vehicles.id"), nullable=False, index=True)
    doc_type = Column(String(20), nullable=False)  # INSURANCE | FITNESS_FC | PERMIT | PUC | ROAD_TAX
    policy_number = Column(String(80), nullable=False, default="")
    premium_cost = Column(MONEY, nullable=True)  # Finance sync: asset & insurance cost (T5 RBAC sheet)
    issued_at = Column(Date, nullable=True)
    expires_at = Column(Date, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (Index("ix_campus_transport_vehicle_docs", "vehicle_id", "doc_type"),)


class CampusTransportStaff(Base):
    __tablename__ = "campus_transport_staff"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    phone = Column(String(20), nullable=False, default="")
    staff_role = Column(String(12), nullable=False, default="DRIVER")  # DRIVER | ATTENDANT
    license_number = Column(String(60), nullable=False, default="")
    license_class = Column(String(20), nullable=False, default="")
    license_expires_at = Column(Date, nullable=True)
    badge_number = Column(String(40), nullable=False, default="")
    police_verified = Column(Boolean, nullable=False, default=False)
    emergency_contact = Column(String(80), nullable=False, default="")
    monthly_salary = Column(MONEY, nullable=True)  # Finance sync: crew payroll (T5 RBAC sheet)
    status = Column(String(16), nullable=False, default="ACTIVE")  # ACTIVE | ON_LEAVE | SUSPENDED
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (Index("ix_campus_transport_staff_role", "institution_id", "staff_role"),)


class CampusTransportFeeZone(Base):
    __tablename__ = "campus_transport_fee_zones"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    name = Column(String(80), nullable=False)
    monthly_fee = Column(MONEY, nullable=False, default=0)
    currency = Column(String(3), nullable=False, default="INR")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (UniqueConstraint("institution_id", "name", name="uq_campus_transport_fee_zone"),)


class CampusTransportTripLog(Base):
    __tablename__ = "campus_transport_trip_logs"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    route_id = Column(Integer, ForeignKey("campus_transport_routes.id"), nullable=False, index=True)
    trip_date = Column(Date, nullable=False, index=True)
    shift = Column(String(10), nullable=False, default="MORNING")  # MORNING | EVENING
    vehicle_id = Column(Integer, ForeignKey("campus_transport_vehicles.id"), nullable=True)
    driver_id = Column(Integer, ForeignKey("campus_transport_staff.id"), nullable=True)
    is_substitute_vehicle = Column(Boolean, nullable=False, default=False)
    is_substitute_driver = Column(Boolean, nullable=False, default=False)
    needs_substitute_vehicle = Column(Boolean, nullable=False, default=False)
    planned_departure = Column(String(5), nullable=False, default="")
    actual_departure = Column(String(5), nullable=False, default="")
    actual_arrival = Column(String(5), nullable=False, default="")
    start_odometer_km = Column(Integer, nullable=True)
    end_odometer_km = Column(Integer, nullable=True)
    riders_boarded_count = Column(Integer, nullable=False, default=0)
    status = Column(String(16), nullable=False, default="SCHEDULED")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (
        UniqueConstraint("route_id", "trip_date", "shift", name="uq_campus_transport_trip"),
    )


class CampusTransportTripIncident(Base):
    __tablename__ = "campus_transport_trip_incidents"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    trip_id = Column(Integer, ForeignKey("campus_transport_trip_logs.id"), nullable=True, index=True)
    route_id = Column(Integer, ForeignKey("campus_transport_routes.id"), nullable=False, index=True)
    vehicle_id = Column(Integer, ForeignKey("campus_transport_vehicles.id"), nullable=True)
    incident_type = Column(String(24), nullable=False, default="TRAFFIC_DELAY")
    severity = Column(String(10), nullable=False, default="LOW")
    description = Column(Text, nullable=False, default="")
    resolved_at = Column(DateTime(timezone=True), nullable=True)
    resolution_notes = Column(Text, nullable=False, default="")
    reported_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class CampusTransportFuelLog(Base):
    __tablename__ = "campus_transport_fuel_logs"

    id = Column(Integer, primary_key=True)
    vehicle_id = Column(Integer, ForeignKey("campus_transport_vehicles.id"), nullable=False, index=True)
    fueled_on = Column(Date, nullable=False)
    odometer_km = Column(Integer, nullable=False)
    liters = Column(Numeric(10, 2), nullable=False)
    rate_per_liter = Column(MONEY, nullable=False)
    total_cost = Column(MONEY, nullable=False)
    receipt_ref = Column(String(80), nullable=False, default="")
    # km/L is derived on read from consecutive odometer readings, not stored.
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class CampusTransportMaintenanceTicket(Base):
    __tablename__ = "campus_transport_maintenance_tickets"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    vehicle_id = Column(Integer, ForeignKey("campus_transport_vehicles.id"), nullable=False, index=True)
    ticket_type = Column(String(24), nullable=False, default="PREVENTIVE_SERVICE")
    title = Column(String(160), nullable=False)
    vendor_name = Column(String(120), nullable=False, default="")
    estimated_cost = Column(MONEY, nullable=True)
    actual_cost = Column(MONEY, nullable=True)
    scheduled_date = Column(Date, nullable=True)
    completed_date = Column(Date, nullable=True)
    status = Column(String(16), nullable=False, default="OPEN")  # OPEN | IN_GARAGE | COMPLETED
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (Index("ix_campus_transport_tickets_vehicle_status", "vehicle_id", "status"),)
