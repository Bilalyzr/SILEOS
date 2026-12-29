"""Parent portal requests. The parent is never named in a request: it always comes from the session."""
from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

HHMM = r"^([01]\d|2[0-3]):[0-5]\d$"


class _In(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ConsentIn(_In):
    decision: Literal["VERIFIED", "DECLINED"]
    reason: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def declined_needs_a_reason(self):
        if self.decision == "DECLINED" and not self.reason:
            raise ValueError("Give a reason when declining.")
        return self


class PickupIn(_In):
    full_name: str = Field(min_length=2, max_length=120)
    relation: str = Field(min_length=2, max_length=60)
    phone: str = Field(pattern=r"^\+?[0-9 \-]{7,19}$")
    id_proof_type: Literal["AADHAAR", "DRIVING_LICENCE", "PASSPORT", "VOTER_ID", "OTHER"]
    id_proof_last4: str = Field(pattern=r"^[A-Za-z0-9]{4}$")  # never the whole number
    photo_url: Optional[str] = Field(default=None, max_length=500, pattern=r"^https://")


class PtmBookIn(_In):
    agenda: str = Field(default="", max_length=500)


class PtmSlotIn(_In):
    teacher_user_id: Optional[int] = Field(default=None, gt=0)  # managers may publish for a teacher
    course_or_role: str = Field(default="", max_length=120)
    day: date
    start_time: str = Field(pattern=HHMM)
    end_time: str = Field(pattern=HHMM)
    mode: Literal["IN_PERSON", "ONLINE"] = "IN_PERSON"
    room_or_link: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def sensible(self):
        if self.end_time <= self.start_time:
            raise ValueError("The slot must end after it starts.")
        if self.mode == "ONLINE" and not self.room_or_link.startswith("https://"):
            raise ValueError("An online slot needs an https meeting link.")
        return self


class PtmCloseIn(_In):
    status: Literal["COMPLETED", "CANCELLED"]
    summary_notes: str = Field(default="", max_length=2000)


class ThreadIn(_In):
    recipient_user_id: int = Field(gt=0)
    recipient_role: Literal["TEACHER", "HOSTEL", "TRANSPORT", "ADMIN"]
    subject: str = Field(min_length=3, max_length=160)
    body: str = Field(min_length=1, max_length=2000)


class ReplyIn(_In):
    body: str = Field(min_length=1, max_length=2000)


class Channels(_In):
    in_app: bool = True
    email: bool = True
    sms: bool = False


class PrefsIn(_In):
    absent_alert: bool = True
    low_attendance_alert: bool = True
    fee_due_reminder: bool = True
    gate_pass_request: bool = True
    bus_delay_alert: bool = True
    exam_result_published: bool = True
    channels: Channels = Field(default_factory=Channels)


class CheckoutIn(_In):
    installment_id: Optional[int] = Field(default=None, gt=0)
    amount: Optional[float] = Field(default=None, gt=0)


class RideRequestIn(_In):
    request_type: Literal["stop_change", "cancellation"] = "stop_change"
    note: str = Field(min_length=5, max_length=500)


class ProfileIn(_In):
    full_name: str = Field(min_length=2, max_length=120)
    phone: str = Field(pattern=r"^\+?[0-9 \-]{10,19}$")
    alternate_phone: str = Field(default="", pattern=r"^(\+?[0-9 \-]{7,19})?$")
    address: str = Field(default="", max_length=500)


class LeaveIn(_In):
    leave_type: Literal["MEDICAL", "PERSONAL", "ON_DUTY_EVENT"]  # shown to parents as Medical, Family, Event
    from_date: date
    to_date: date
    reason: str = Field(min_length=5, max_length=500)
    attachment_url: Optional[str] = Field(default=None, max_length=500, pattern=r"^(https://|proof:)")

    @model_validator(mode="after")
    def sensible(self):
        if self.to_date < self.from_date:
            raise ValueError("The end date is before the start date.")
        if (self.to_date - self.from_date).days >= 30:
            raise ValueError("Ask the campus office for leave longer than 30 days.")
        return self


class LinkFlagsIn(_In):
    """What the campus grants a guardian over one child."""
    relation: Literal["FATHER", "MOTHER", "GUARDIAN"] = "GUARDIAN"
    is_primary_contact: bool = False
    can_approve_gate_pass: bool = False
    can_pay_fees: bool = True
