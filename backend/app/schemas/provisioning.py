"""Shapes for the institution creation wizard. Mirrored in frontend components/institutions/create/types.ts."""
import re
from datetime import date
from decimal import Decimal
from typing import Any, Literal, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

InstitutionType = Literal["SCHOOL", "COLLEGE", "UNIVERSITY", "COACHING", "MULTI_CAMPUS"]
PlanPreset = Literal["TRIAL", "STARTER", "GROWTH", "ENTERPRISE", "CUSTOM"]
FieldType = Literal["TEXT", "NUMBER", "SELECT", "DATE", "BOOLEAN"]
Weekday = Literal["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
SLUG = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


def _web(value: str, uploads: bool = False) -> str:
    if value and not value.startswith(("https://", "http://") + (("/uploads/",) if uploads else ())):
        raise ValueError("Enter a full http(s) address.")
    return value


class AddressIn(_Strict):
    line1: str = Field(default="", max_length=120)
    city: str = Field(default="", max_length=60)
    state: str = Field(default="", max_length=60)
    country: str = Field(default="", max_length=60)
    postalCode: str = Field(default="", max_length=16)


class QuotasIn(_Strict):
    maxStudents: Optional[int] = Field(default=None, ge=1, le=1_000_000)
    maxStaff: Optional[int] = Field(default=None, ge=1, le=100_000)
    maxMembers: Optional[int] = Field(default=None, ge=1, le=1_000_000)
    maxBatches: Optional[int] = Field(default=None, ge=1, le=100_000)
    maxCourses: Optional[int] = Field(default=None, ge=1, le=100_000)
    maxStorageGb: Optional[int] = Field(default=None, ge=1, le=100_000)
    maxMonthlySms: Optional[int] = Field(default=None, ge=1, le=10_000_000)
    maxCampuses: Optional[int] = Field(default=None, ge=1, le=1_000)


class TermsIn(_Strict):
    status: Optional[Literal["ACTIVE", "TRIAL"]] = None
    billingCycle: Literal["MONTHLY", "ANNUAL", "LIFETIME"] = "ANNUAL"
    startDate: Optional[date] = None
    renewalDate: Optional[date] = None
    priceAmount: Optional[Decimal] = Field(default=None, ge=0, le=100_000_000)
    currency: Literal["INR"] = "INR"  # every billing screen is in rupees
    notes: str = Field(default="", max_length=500)


class OwnerIn(_Strict):
    name: str = Field(default="", max_length=100)
    email: Optional[EmailStr] = None
    phone: str = Field(default="", max_length=20)
    existingUserId: Optional[int] = Field(default=None, gt=0)
    sendInviteEmail: bool = True
    tempPassword: Optional[str] = Field(default=None, min_length=8, max_length=72)


class SeedIn(_Strict):
    seedDefaultRoles: bool = True  # campus roles are built in; accepted so the request stays stable
    seedFeeHeads: bool = False
    seedSampleTerm: bool = False
    sendWelcomeEmail: bool = False


class ProvisionIn(_Strict):
    name: str = Field(min_length=2, max_length=160)
    code: str = Field(default="", max_length=24)
    slug: Optional[str] = Field(default=None, min_length=3, max_length=70)
    type: InstitutionType = "SCHOOL"
    about: str = Field(default="", max_length=1000)
    logoUrl: str = Field(default="", max_length=500)
    accentColor: str = Field(default="", pattern=r"^(#[0-9A-Fa-f]{6})?$")
    contactEmail: Optional[EmailStr] = None
    contactPhone: str = Field(default="", max_length=30)
    website: str = Field(default="", max_length=200)
    address: AddressIn = Field(default_factory=AddressIn)
    academicYear: Optional[str] = Field(default=None, min_length=4, max_length=32)
    academicYearStart: Optional[date] = None
    academicYearEnd: Optional[date] = None
    timezone: str = "Asia/Kolkata"
    currency: str = Field(default="INR", pattern=r"^[A-Z]{3}$")
    dateFormat: Literal["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"] = "DD/MM/YYYY"
    workingDays: list[Weekday] = Field(default_factory=lambda: ["MON", "TUE", "WED", "THU", "FRI", "SAT"], min_length=1)
    termStructure: Literal["ANNUAL", "SEMESTER", "TRIMESTER"] = "ANNUAL"
    minAttendancePct: float = Field(default=75, ge=0, le=100)
    gradingScalePreset: Literal["PERCENTAGE", "CGPA_10", "LETTER"] = "PERCENTAGE"
    affiliationCode: str = Field(default="", max_length=80)
    customAttributes: dict[str, Any] = Field(default_factory=dict)
    planPreset: PlanPreset = "STARTER"
    quotas: QuotasIn = Field(default_factory=QuotasIn)
    subscription: TermsIn = Field(default_factory=TermsIn)
    enabledModules: dict[str, bool] = Field(default_factory=dict)  # omitted modules follow the plan preset
    ownerMode: Literal["INVITE_NEW", "LINK_EXISTING", "ASSIGN_SELF"] = "INVITE_NEW"
    owner: OwnerIn = Field(default_factory=OwnerIn)
    seedOptions: SeedIn = Field(default_factory=SeedIn)

    @field_validator("timezone")
    @classmethod
    def zone(cls, value):
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError):
            raise ValueError("Choose a valid IANA timezone") from None
        return value

    @field_validator("slug")
    @classmethod
    def slug_shape(cls, value):
        if value is not None and not SLUG.match(value):
            raise ValueError("Use lowercase letters, numbers and single hyphens.")
        return value

    @field_validator("website")
    @classmethod
    def web(cls, value):
        return _web(value)

    @field_validator("logoUrl")
    @classmethod
    def logo(cls, value):
        return _web(value, uploads=True)


class CustomFieldIn(_Strict):
    key: str = Field(pattern=r"^[a-z][a-z0-9_]{1,39}$")
    label: str = Field(min_length=2, max_length=80)
    type: FieldType
    options: list[str] = Field(default_factory=list, max_length=30)
    required: bool = False
    defaultValue: Optional[str] = Field(default=None, max_length=500)
    appliesToTypes: list[InstitutionType] = Field(default_factory=list)


class CustomFieldPatch(_Strict):
    label: Optional[str] = Field(default=None, min_length=2, max_length=80)
    options: Optional[list[str]] = Field(default=None, max_length=30)
    required: Optional[bool] = None
    defaultValue: Optional[str] = Field(default=None, max_length=500)
    appliesToTypes: Optional[list[InstitutionType]] = None
    position: Optional[int] = Field(default=None, ge=0, le=1000)
    archived: Optional[bool] = None


class AttributesIn(_Strict):
    customAttributes: dict[str, Any]
