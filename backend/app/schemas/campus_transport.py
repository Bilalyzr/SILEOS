from datetime import date
from typing import Literal
from decimal import Decimal
from typing import Annotated
import re

from pydantic import BaseModel, ConfigDict, Field, field_validator


class Command(BaseModel):
    model_config = ConfigDict(extra="forbid")


TIME = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


class StopIn(Command):
    name: str = Field(min_length=1, max_length=120)
    pickup_time: str = Field(default="", max_length=5)
    drop_time: str = Field(default="", max_length=5)
    landmark: str = Field(default="", max_length=200)
    # Phase T1 extensions
    distance_from_campus_km: Annotated[Decimal, Field(ge=0, max_digits=8, decimal_places=2)] | None = None
    fee_zone_id: int | None = Field(default=None, gt=0)
    monthly_fee: Annotated[Decimal, Field(ge=0, max_digits=13, decimal_places=2)] | None = None

    @field_validator("pickup_time", "drop_time")
    @classmethod
    def clock(cls, value):
        value = value.strip()
        if value and not TIME.match(value):
            raise ValueError("Times use the 24-hour HH:MM form.")
        return value


class RouteCreate(Command):
    name: str = Field(min_length=1, max_length=120)
    vehicle_number: str = Field(default="", max_length=40)
    driver_name: str = Field(default="", max_length=120)
    driver_phone: str = Field(default="", max_length=20)
    capacity: int = Field(default=40, ge=1, le=200)
    # Phase T1 extensions
    route_code: str = Field(default="", max_length=40)
    shift: Literal["MORNING", "EVENING", "BOTH"] = "BOTH"
    start_point: str = Field(default="", max_length=160)
    end_point: str = Field(default="", max_length=160)
    total_distance_km: Annotated[Decimal, Field(ge=0, max_digits=8, decimal_places=2)] | None = None
    estimated_minutes: int | None = Field(default=None, ge=0, le=600)
    assigned_vehicle_id: int | None = Field(default=None, gt=0)
    primary_driver_id: int | None = Field(default=None, gt=0)
    attendant_id: int | None = Field(default=None, gt=0)
    route_status: Literal["ACTIVE", "SUSPENDED", "DRAFT"] = "ACTIVE"
    fee_amount: Annotated[Decimal, Field(ge=0, max_digits=13, decimal_places=2)] | None = None
    currency: str = Field(default="INR", min_length=3, max_length=3, pattern=r"^[A-Za-z]{3}$")
    stops: list[StopIn] = Field(default_factory=list, max_length=60)


class RouteUpdate(Command):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    vehicle_number: str | None = Field(default=None, max_length=40)
    driver_name: str | None = Field(default=None, max_length=120)
    driver_phone: str | None = Field(default=None, max_length=20)
    capacity: int | None = Field(default=None, ge=1, le=200)
    active: bool | None = None
    stops: list[StopIn] | None = Field(default=None, max_length=60)
    # Phase T1 extensions
    route_code: str | None = Field(default=None, max_length=40)
    shift: Literal["MORNING", "EVENING", "BOTH"] | None = None
    start_point: str | None = Field(default=None, max_length=160)
    end_point: str | None = Field(default=None, max_length=160)
    total_distance_km: Annotated[Decimal, Field(ge=0, max_digits=8, decimal_places=2)] | None = None
    estimated_minutes: int | None = Field(default=None, ge=0, le=600)
    assigned_vehicle_id: int | None = Field(default=None, gt=0)
    primary_driver_id: int | None = Field(default=None, gt=0)
    attendant_id: int | None = Field(default=None, gt=0)
    route_status: Literal["ACTIVE", "SUSPENDED", "DRAFT"] | None = None


class AssignmentCreate(Command):
    member_id: int = Field(gt=0)
    stop_id: int = Field(gt=0)
    # Phase T3 rider-pass fields
    shift: Literal["MORNING", "EVENING", "BOTH"] | None = None
    valid_to: date | None = None


class BoardingEntry(Command):
    member_id: int = Field(gt=0)
    boarded: bool = False
    dropped: bool = False


class BoardingPut(Command):
    day: date
    entries: list[BoardingEntry] = Field(min_length=1, max_length=300)
