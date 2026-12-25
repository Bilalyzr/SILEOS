"""Request shapes for the SILEOS platform owner. Mirrored in frontend types/subscription.ts."""
from datetime import date
from decimal import Decimal
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, model_validator

from app.schemas.campus_governance import Tier


class QuotaIn(BaseModel):
    maxStudents: Optional[int] = Field(default=None, ge=0, le=1_000_000)
    maxStaff: Optional[int] = Field(default=None, ge=0, le=100_000)
    maxStorageGb: Optional[int] = Field(default=None, ge=0, le=100_000)
    maxMonthlySms: Optional[int] = Field(default=None, ge=0, le=10_000_000)
    # Omitted keeps what is saved; null goes back to the tier's default.
    maxMembers: Optional[int] = Field(default=None, ge=1, le=1_000_000)
    maxBatches: Optional[int] = Field(default=None, ge=1, le=100_000)
    maxCourses: Optional[int] = Field(default=None, ge=1, le=100_000)
    maxCampuses: Optional[int] = Field(default=None, ge=1, le=1_000)


class SubscriptionIn(BaseModel):
    tier: Tier
    billingCycle: Literal["MONTHLY", "ANNUAL", "LIFETIME"]
    status: Literal["ACTIVE", "TRIAL", "GRACE", "SUSPENDED"]
    renewalDate: Optional[date] = None
    graceEndsOn: Optional[date] = None
    price: Optional[Decimal] = Field(default=None, ge=0, le=100_000_000)
    limits: QuotaIn = Field(default_factory=QuotaIn)


class ModuleIn(BaseModel):
    enabled: bool


class AdminIn(BaseModel):
    fullName: str = Field(min_length=2, max_length=100)
    email: EmailStr


class AdminStatusIn(BaseModel):
    status: Literal["active", "suspended"]


class InvoiceIn(BaseModel):
    periodStart: date
    periodEnd: date
    amount: Decimal = Field(gt=0, le=100_000_000)

    @model_validator(mode="after")
    def ordered(self):
        if self.periodEnd < self.periodStart:
            raise ValueError("The billing period ends before it starts.")
        return self
