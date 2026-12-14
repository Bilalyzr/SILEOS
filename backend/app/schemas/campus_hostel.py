from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Command(BaseModel):
    model_config = ConfigDict(extra="forbid")


RoomType = Literal["single", "double", "triple", "dormitory"]
# "any" is the coed block. Boys = male, girls = female; "staff" blocks house staff, not students.
BlockGender = Literal["any", "male", "female", "staff"]
MemberGender = Literal["male", "female", "other"]
PassKind = Literal["outpass", "leave", "day_outing", "home_leave", "medical", "vacation"]
IdProof = Literal["aadhaar", "passport", "driving_license", "voter_id", "college_id", "other"]
Curfew = Annotated[str, Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]


class RoomIn(Command):
    number: str = Field(min_length=1, max_length=20)
    floor: str = Field(default="", max_length=20)
    room_type: RoomType = "double"
    capacity: int = Field(default=2, ge=1, le=20)
    active: bool = True
    ac_type: Literal["non_ac", "ac"] = "non_ac"
    fee_plan_id: int | None = Field(default=None, gt=0)
    amenities: list[Annotated[str, Field(min_length=1, max_length=40)]] = Field(default_factory=list, max_length=20)


class BlockCreate(Command):
    name: str = Field(min_length=1, max_length=120)
    warden_member_id: int | None = Field(default=None, gt=0)
    gender: BlockGender = "any"
    curfew_time: Curfew | None = None
    total_floors: int | None = Field(default=None, ge=1, le=100)
    fee_amount: Annotated[Decimal, Field(ge=0, max_digits=13, decimal_places=2)] | None = None
    currency: str = Field(default="INR", min_length=3, max_length=3, pattern=r"^[A-Za-z]{3}$")
    rooms: list[RoomIn] = Field(default_factory=list, max_length=500)


class BlockUpdate(Command):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    warden_member_id: int | None = Field(default=None, gt=0)
    gender: BlockGender | None = None
    curfew_time: Curfew | None = None
    total_floors: int | None = Field(default=None, ge=1, le=100)
    active: bool | None = None
    fee_amount: Annotated[Decimal, Field(ge=0, max_digits=13, decimal_places=2)] | None = None


class RoomsPut(Command):
    rooms: list[RoomIn] = Field(max_length=500)


class AllocationCreate(Command):
    member_id: int = Field(gt=0)
    bed_id: int | None = Field(default=None, gt=0)
    gender: MemberGender | None = None  # records the student's gender when it is not on file yet
    security_deposit: Annotated[Decimal, Field(ge=0, max_digits=13, decimal_places=2)] | None = None
    handover_items: list[Annotated[str, Field(max_length=80)]] = Field(default_factory=list, max_length=30)


class TransferCreate(Command):
    room_id: int | None = Field(default=None, gt=0)
    bed_id: int | None = Field(default=None, gt=0)
    reason: str = Field(default="", max_length=300)

    @model_validator(mode="after")
    def target(self):
        if not self.room_id and not self.bed_id:
            raise ValueError("Choose the room or bed to move the student to.")
        return self


class ClearanceSave(Command):
    key_returned: bool = False
    room_inspected: bool = False
    damage_charges: Annotated[Decimal, Field(ge=0, max_digits=13, decimal_places=2)] = Decimal("0")
    damage_settled: bool = False
    note: str = Field(default="", max_length=500)


class GenderSet(Command):
    gender: MemberGender


class PassCreate(Command):
    kind: PassKind = "outpass"
    reason: str = Field(min_length=3, max_length=500)
    destination: str = Field(default="", max_length=200)
    leaves_at: datetime
    returns_at: datetime

    @model_validator(mode="after")
    def valid(self):
        if self.leaves_at.tzinfo is None or self.returns_at.tzinfo is None:
            raise ValueError("Pass times must include a UTC offset.")
        if self.returns_at <= self.leaves_at:
            raise ValueError("The return time must be after the leaving time.")
        if (self.returns_at - self.leaves_at).days > 30:
            raise ValueError("A pass covers at most 30 days.")
        return self


class PassDecision(Command):
    note: str = Field(default="", max_length=500)


class VisitorCreate(Command):
    member_id: int = Field(gt=0)
    visitor_name: str = Field(min_length=1, max_length=120)
    relation: str = Field(default="", max_length=60)
    phone: str = Field(default="", max_length=20)
    id_proof_type: IdProof | None = None


# ------------------------------------------------------------------ roll call

RollSession = Literal["morning", "evening", "night_curfew"]
RollStatus = Literal["present", "absent", "late", "on_leave", "sick_bay"]


class ManualPassCreate(PassCreate):
    """A warden issues a pass on behalf of a resident (emergency, no request from the student)."""

    member_id: int = Field(gt=0)


class RollCallOpen(Command):
    block_id: int = Field(gt=0)
    session_type: RollSession
    call_date: date | None = None  # defaults to today at the campus; never in the future


class RollEntry(Command):
    member_id: int = Field(gt=0)
    status: RollStatus
    remarks: str = Field(default="", max_length=300)


class RollEntriesPut(Command):
    entries: list[RollEntry] = Field(min_length=1, max_length=500)


# --------------------------------------------------------------------- mess

Meal = Literal["breakfast", "lunch", "snacks", "dinner"]
Diet = Literal["veg", "non_veg", "special"]


class MenuDay(Command):
    day_of_week: int = Field(ge=0, le=6)  # 0 = Monday
    breakfast: str = Field(default="", max_length=300)
    lunch: str = Field(default="", max_length=300)
    snacks: str = Field(default="", max_length=300)
    dinner: str = Field(default="", max_length=300)


class MenuPut(Command):
    days: list[MenuDay] = Field(min_length=1, max_length=7)


class MealPlanSet(Command):
    diet_type: Diet = "veg"
    note: str = Field(default="", max_length=200)
    active: bool = True


class GuestMealCreate(Command):
    meal: Meal
    guests: int = Field(default=1, ge=1, le=500)
    meal_date: date | None = None
    block_id: int | None = Field(default=None, gt=0)
    host_member_id: int | None = Field(default=None, gt=0)
    note: str = Field(default="", max_length=200)


class MessRate(Command):
    mess_rate_per_day: Decimal = Field(gt=0, max_digits=10, decimal_places=2)


class RebateCreate(Command):
    from_date: date
    to_date: date
    reason: str = Field(default="", max_length=300)

    @model_validator(mode="after")
    def valid(self):
        if self.to_date < self.from_date:
            raise ValueError("The last day must not be before the first day.")
        if (self.to_date - self.from_date).days > 92:
            raise ValueError("A rebate covers at most 93 days.")
        return self


# --------------------------------------------------------------- complaints

ComplaintCategory = Literal["maintenance", "plumbing", "electrical", "carpentry", "wifi", "housekeeping", "cleanliness", "food", "security", "discipline", "noise", "other"]
Priority = Literal["low", "medium", "high", "critical"]
ComplaintStatus = Literal["in_progress", "resolved", "closed"]


class ComplaintCreate(Command):
    category: ComplaintCategory
    title: str = Field(min_length=3, max_length=160)
    description: str = Field(default="", max_length=1000)
    priority: Priority = "medium"
    room_id: int | None = Field(default=None, gt=0)  # staff only; a resident's complaint is always about their own room
    bed_id: int | None = Field(default=None, gt=0)
    blocks_bed: bool = False  # staff only: take the bed out of service until the ticket is resolved


class BedBlock(Command):
    """Take one bed of the ticket's room out of service for this ticket, or release it."""

    blocks_bed: bool
    bed_id: int | None = Field(default=None, gt=0)  # required when blocking


class PlanBulk(Command):
    member_ids: list[int] = Field(min_length=1, max_length=300)
    diet_type: Diet = "veg"
    note: str | None = Field(default=None, max_length=200)  # None keeps each resident's current note
    active: bool = True


class FeedbackCreate(Command):
    meal: Meal
    rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=300)
    meal_date: date | None = None  # defaults to today; at most 7 days back


class ComplaintAssign(Command):
    member_id: int = Field(gt=0)


class ComplaintTransition(Command):
    status: ComplaintStatus
    note: str = Field(default="", max_length=500)


class ApplicationCreate(Command):
    preferred_block_id: int | None = Field(default=None, gt=0)
    room_type: Literal["any", "single", "shared"] = "any"
    reason: str = Field(min_length=3, max_length=300)


class ApplicationApprove(Command):
    room_id: int = Field(gt=0)
    bed_id: int | None = Field(default=None, gt=0)
    gender: MemberGender | None = None
    note: str = Field(default="", max_length=300)
