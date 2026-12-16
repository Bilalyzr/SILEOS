"""Request schemas for the Campus transport fleet domain (Phase T1)."""

from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, Field

VehicleType = Literal["BUS", "MINI_BUS", "VAN", "CAR"]
FuelType = Literal["DIESEL", "PETROL", "CNG", "EV"]
VehicleStatus = Literal["ACTIVE", "UNDER_MAINTENANCE", "IDLE", "RETIRED"]
DocType = Literal["INSURANCE", "FITNESS_FC", "PERMIT", "PUC", "ROAD_TAX"]
StaffRole = Literal["DRIVER", "ATTENDANT"]
StaffStatus = Literal["ACTIVE", "ON_LEAVE", "SUSPENDED"]
TripShift = Literal["MORNING", "EVENING"]
TripStatus = Literal["SCHEDULED", "IN_TRANSIT", "COMPLETED", "DELAYED", "CANCELLED"]
IncidentType = Literal["BREAKDOWN", "TRAFFIC_DELAY", "ACCIDENT", "BEHAVIOR", "ROUTE_DEVIATION"]
Severity = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
TicketType = Literal["PREVENTIVE_SERVICE", "BREAKDOWN_REPAIR", "TYRE_BATTERY", "INSPECTION"]
TicketStatus = Literal["OPEN", "IN_GARAGE", "COMPLETED"]


class VehicleCreate(BaseModel):
    reg_number: str = Field(min_length=1, max_length=40)
    vehicle_code: str = Field(default="", max_length=40)
    vehicle_type: VehicleType = "BUS"
    make_model: str = Field(default="", max_length=120)
    seating_capacity: int = Field(default=40, ge=1, le=200)
    fuel_type: FuelType = "DIESEL"
    gps_device_id: str = Field(default="", max_length=60)
    current_odometer_km: int = Field(default=0, ge=0)
    asset_cost: Optional[float] = Field(default=None, ge=0)
    status: VehicleStatus = "ACTIVE"


class VehicleUpdate(BaseModel):
    reg_number: Optional[str] = Field(default=None, min_length=1, max_length=40)
    vehicle_code: Optional[str] = Field(default=None, max_length=40)
    vehicle_type: Optional[VehicleType] = None
    make_model: Optional[str] = Field(default=None, max_length=120)
    seating_capacity: Optional[int] = Field(default=None, ge=1, le=200)
    fuel_type: Optional[FuelType] = None
    gps_device_id: Optional[str] = Field(default=None, max_length=60)
    current_odometer_km: Optional[int] = Field(default=None, ge=0)
    asset_cost: Optional[float] = Field(default=None, ge=0)
    status: Optional[VehicleStatus] = None


class VehicleDocumentCreate(BaseModel):
    doc_type: DocType
    policy_number: str = Field(default="", max_length=80)
    issued_at: Optional[date] = None
    expires_at: date
    premium_cost: Optional[float] = Field(default=None, ge=0)


class StaffCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str = Field(default="", max_length=20)
    staff_role: StaffRole = "DRIVER"
    license_number: str = Field(default="", max_length=60)
    license_class: str = Field(default="", max_length=20)
    license_expires_at: Optional[date] = None
    badge_number: str = Field(default="", max_length=40)
    police_verified: bool = False
    emergency_contact: str = Field(default="", max_length=80)
    monthly_salary: Optional[float] = Field(default=None, ge=0)
    status: StaffStatus = "ACTIVE"


class StaffUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=20)
    staff_role: Optional[StaffRole] = None
    license_number: Optional[str] = Field(default=None, max_length=60)
    license_class: Optional[str] = Field(default=None, max_length=20)
    license_expires_at: Optional[date] = None
    badge_number: Optional[str] = Field(default=None, max_length=40)
    police_verified: Optional[bool] = None
    emergency_contact: Optional[str] = Field(default=None, max_length=80)
    monthly_salary: Optional[float] = Field(default=None, ge=0)
    status: Optional[StaffStatus] = None


class AllocationTransfer(BaseModel):
    route_id: int = Field(gt=0)
    stop_id: int = Field(gt=0)
    shift: Optional[TripShift] = None


class TripCreate(BaseModel):
    route_id: int = Field(gt=0)
    trip_date: date
    shift: TripShift = "MORNING"
    vehicle_id: Optional[int] = Field(default=None, gt=0)
    driver_id: Optional[int] = Field(default=None, gt=0)
    planned_departure: str = Field(default="", max_length=5)
    start_odometer_km: Optional[int] = Field(default=None, ge=0)


class TripUpdate(BaseModel):
    actual_departure: Optional[str] = Field(default=None, max_length=5)
    actual_arrival: Optional[str] = Field(default=None, max_length=5)
    start_odometer_km: Optional[int] = Field(default=None, ge=0)
    end_odometer_km: Optional[int] = Field(default=None, ge=0)
    riders_boarded_count: Optional[int] = Field(default=None, ge=0)
    status: Optional[TripStatus] = None
    vehicle_id: Optional[int] = Field(default=None, gt=0)
    driver_id: Optional[int] = Field(default=None, gt=0)


class IncidentCreate(BaseModel):
    trip_id: Optional[int] = Field(default=None, gt=0)
    route_id: int = Field(gt=0)
    vehicle_id: Optional[int] = Field(default=None, gt=0)
    incident_type: IncidentType = "TRAFFIC_DELAY"
    severity: Severity = "LOW"
    description: str = Field(default="", max_length=2000)


class FuelCreate(BaseModel):
    fueled_on: date
    odometer_km: int = Field(ge=0)
    liters: float = Field(gt=0)
    rate_per_liter: float = Field(ge=0)
    total_cost: float = Field(ge=0)
    receipt_ref: str = Field(default="", max_length=80)


class TicketCreate(BaseModel):
    vehicle_id: int = Field(gt=0)
    ticket_type: TicketType = "PREVENTIVE_SERVICE"
    title: str = Field(min_length=1, max_length=160)
    vendor_name: str = Field(default="", max_length=120)
    estimated_cost: Optional[float] = Field(default=None, ge=0)
    actual_cost: Optional[float] = Field(default=None, ge=0)
    scheduled_date: Optional[date] = None
    status: TicketStatus = "OPEN"


class TicketUpdate(BaseModel):
    ticket_type: Optional[TicketType] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=160)
    vendor_name: Optional[str] = Field(default=None, max_length=120)
    estimated_cost: Optional[float] = Field(default=None, ge=0)
    actual_cost: Optional[float] = Field(default=None, ge=0)
    scheduled_date: Optional[date] = None
    completed_date: Optional[date] = None
    status: Optional[TicketStatus] = None


class FeeZoneCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    monthly_fee: float = Field(ge=0)
    currency: str = Field(default="INR", min_length=3, max_length=3, pattern=r"^[A-Za-z]{3}$")


class FeeZoneUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    monthly_fee: Optional[float] = Field(default=None, ge=0)


class TripGenerate(BaseModel):
    trip_date: date
    shift: Literal["MORNING", "EVENING"] = "MORNING"


class RiderRequestCreate(BaseModel):
    request_type: Literal["stop_change", "cancellation"] = "stop_change"
    note: str = Field(default="", max_length=1000)
