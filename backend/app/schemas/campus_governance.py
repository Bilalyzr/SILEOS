"""Request and response shapes for Campus Superadmin governance. Mirrored in frontend types/governance.ts."""
import re
from datetime import date, datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

MODULE_KEYS = ("ADMISSIONS", "HOSTEL", "TRANSPORT", "FINANCE", "EXAMS", "LIBRARY", "ONLINE_PAYMENTS", "NOTICES")
Tier = Literal["STARTER", "GROWTH", "ENTERPRISE"]
ProviderType = Literal["PAYMENT_GATEWAY", "SMTP_EMAIL", "SMS_WHATSAPP", "GPS_TRACKER", "BIOMETRIC", "SSO"]
_SECRETISH = ("password", "secret", "token", "apikey", "api_key", "privatekey", "private_key", "credential")


def _http_url(value: str) -> str:
    if value and not value.startswith(("https://", "http://")):
        raise ValueError("Enter a full http(s) address.")
    return value


class PlanLimitsIn(BaseModel):
    maxStudents: Optional[int] = Field(default=None, ge=0, le=1_000_000)
    maxStaff: Optional[int] = Field(default=None, ge=0, le=100_000)
    maxStorageGb: Optional[int] = Field(default=None, ge=0, le=100_000)
    maxMonthlySms: Optional[int] = Field(default=None, ge=0, le=10_000_000)
    maxApiCalls: Optional[int] = Field(default=None, ge=0, le=1_000_000_000)


class PlanIn(BaseModel):
    planName: str = Field(min_length=2, max_length=80)
    tier: Tier
    billingCycle: Literal["MONTHLY", "ANNUAL", "LIFETIME"]
    status: Literal["ACTIVE", "TRIAL", "PAST_DUE", "GRACE", "SUSPENDED"]
    renewalDate: Optional[date] = None
    limits: PlanLimitsIn = Field(default_factory=PlanLimitsIn)


class FeatureFlagIn(BaseModel):
    enabled: bool


class IntegrationIn(BaseModel):
    providerType: ProviderType
    providerName: str = Field(min_length=2, max_length=80)
    isEnabled: bool = False
    publicConfigJson: dict[str, Any] = Field(default_factory=dict)
    secret: Optional[str] = Field(default=None, min_length=8, max_length=2000)  # write only; omit to keep the saved one

    @field_validator("publicConfigJson")
    @classmethod
    def no_secrets_in_public_config(cls, value):
        def walk(node):
            if isinstance(node, dict):
                for k, v in node.items():
                    if any(s in str(k).lower() for s in _SECRETISH):
                        raise ValueError(f"'{k}' looks like a secret. Send it in the secret field.")
                    walk(v)
            elif isinstance(node, list):
                for v in node:
                    walk(v)
        walk(value)
        return value


class ApiKeyIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    scopes: list[str] = Field(default_factory=list, max_length=30)
    expiresAt: Optional[datetime] = None


class WebhookIn(BaseModel):
    url: str = Field(min_length=8, max_length=500)
    events: list[str] = Field(min_length=1, max_length=30)
    isActive: bool = True
    _url = field_validator("url")(lambda cls, v: _http_url(v))


class MaintenanceIn(BaseModel):
    enabled: bool
    message: str = Field(default="", max_length=300)
    estimatedReturnAt: Optional[datetime] = None
    reason: str = Field(min_length=5, max_length=500)


class SecurityPolicyIn(BaseModel):
    minPasswordLength: int = Field(ge=8, le=64)
    requireSpecialChar: bool
    sessionTimeoutMinutes: int = Field(ge=5, le=10_080)
    maxFailedLogins: int = Field(ge=3, le=20)


class CampusIn(BaseModel):
    id: Optional[int] = None
    code: str = Field(min_length=1, max_length=24)
    name: str = Field(min_length=2, max_length=160)
    city: str = Field(default="", max_length=80)
    status: Literal["ACTIVE", "INACTIVE"] = "ACTIVE"
    head: str = Field(default="", max_length=120)  # principal or administrative head


class InstitutionProfileIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    code: str = Field(default="", max_length=24)
    affiliationNo: str = Field(default="", max_length=80)
    logoUrl: str = Field(default="", max_length=500)
    officialSealUrl: str = Field(default="", max_length=500)
    address: str = Field(default="", max_length=300)
    supportEmail: str = Field(default="", max_length=160)
    supportPhone: str = Field(default="", max_length=30)
    campuses: list[CampusIn] = Field(default_factory=list, max_length=50)
    _urls = field_validator("logoUrl", "officialSealUrl")(lambda cls, v: _http_url(v) if not v.startswith("/") else v)


class OverrideIn(BaseModel):
    overrideType: Literal["RECEIPT_REVERSAL", "EXAM_FORCE_UNLOCK", "CLEARANCE_OVERRIDE", "MAINTENANCE_TOGGLE"]
    targetId: int = Field(ge=0)  # receipt id, marks sheet id, student member id; 0 for maintenance
    reason: str = Field(min_length=15, max_length=500)
    examCycleId: Optional[int] = Field(default=None, gt=0)  # CLEARANCE_OVERRIDE only
    enabled: Optional[bool] = None  # MAINTENANCE_TOGGLE only

    @field_validator("reason")
    @classmethod
    def real_reason(cls, value):
        if len(value.strip()) < 15:
            raise ValueError("Give a reason of at least 15 characters.")
        return value.strip()

    @model_validator(mode="after")
    def needs(self):
        if self.overrideType == "CLEARANCE_OVERRIDE" and not self.examCycleId:
            raise ValueError("examCycleId is required for a clearance override.")
        if self.overrideType == "MAINTENANCE_TOGGLE" and self.enabled is None:
            raise ValueError("enabled is required for a maintenance toggle.")
        return self


RoleKey = Literal["superadmin", "admin", "camp_teacher", "camp_student", "finance", "hostel", "manager"]


class RoleChangeIn(BaseModel):
    role: RoleKey
    institutionId: Optional[int] = Field(default=None, gt=0)  # needed when the account has no campus membership


class AccountStatusIn(BaseModel):
    status: Literal["active", "suspended"]


class RevokedPermissionsIn(BaseModel):
    revoked: list[str] = Field(max_length=600)

    @field_validator("revoked")
    @classmethod
    def keys(cls, value):
        for key in value:
            if not re.fullmatch(r"[a-z_]+\.[a-z_]+\.[a-z_]+", key):
                raise ValueError(f"'{key}' is not a permission key.")
        return sorted(set(value))


class ProvisionIn(BaseModel):
    fullName: str = Field(min_length=2, max_length=100)
    email: EmailStr
    role: Literal["admin", "manager", "teacher", "student", "finance", "warden"]
    institutionId: int = Field(gt=0)
    department: str = Field(default="", max_length=100)
    mode: Literal["ACCOUNT", "INVITE"] = "ACCOUNT"


class RolloverIn(BaseModel):
    label: str = Field(min_length=4, max_length=32)
    startDate: date
    endDate: date
    confirm: str = Field(max_length=32)  # the new label, typed again
    lockPrevious: bool = False
