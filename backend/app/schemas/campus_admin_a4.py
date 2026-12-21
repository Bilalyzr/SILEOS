"""Phase A4 request bodies: rooms, books, settings, profile."""
from typing import Optional

from pydantic import BaseModel, Field


class RoomIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    kind: str = Field(default="LAB", max_length=20)
    capacity: int = Field(default=0, ge=0, le=5000)
    needs_approval: bool = False
    active: bool = True


class InstitutionProfileIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    code: str = Field(default="", max_length=24)
    address: str = Field(default="", max_length=300)
    contact_phone: str = Field(default="", max_length=30)
    contact_email: str = Field(default="", max_length=160)
    logo_url: str = Field(default="", max_length=500)


class PoliciesIn(BaseModel):
    min_attendance_pct: float = Field(ge=0, le=100)
    approval_expense_limit: float = Field(ge=0)


class AdminProfileIn(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=2, max_length=250)
    phone: Optional[str] = Field(default=None, max_length=30)
    notify_email: Optional[bool] = None
    notify_push: Optional[bool] = None
    notify_digest: Optional[bool] = None
