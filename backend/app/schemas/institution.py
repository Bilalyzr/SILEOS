"""Validated institution commands; no client-supplied owner, tenant, or plan state."""
from datetime import date
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from pydantic import BaseModel, ConfigDict, Field, EmailStr, field_validator


class Command(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class InstitutionCreate(Command):
    name: str = Field(min_length=2, max_length=160)
    kind: Literal["school", "college", "university", "coaching", "multi_campus"] = "school"
    academic_year: str = Field(min_length=4, max_length=32)
    timezone: str = "Asia/Kolkata"
    description: str = Field(default="", max_length=1000)

    @field_validator("timezone")
    @classmethod
    def valid_timezone(cls, value):
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError):
            raise ValueError("Choose a valid IANA timezone") from None
        return value


class InviteCreate(Command):
    email: EmailStr
    role: Literal["admin", "manager", "teacher", "parent", "student", "finance", "warden", "transport"] = "student"
    department: str = Field(default="", max_length=100)


class CampAccountCreate(Command):
    """Create a Campus-only sign-in (Camp-Admin, Camp-Teacher, Camp-Parent or
    Camp-Student) for this institution. Who may mint which kind is the
    CAMP_ID_HIERARCHY in the institution service."""

    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    role: Literal["admin", "manager", "teacher", "parent", "student", "finance", "warden", "transport"]
    department: str = Field(default="", max_length=100)


class MemberUpdate(Command):
    role: Literal["admin", "manager", "teacher", "parent", "student", "finance", "warden", "transport"]
    department: str = Field(default="", max_length=100)
    status: Literal["active", "suspended"] = "active"


class BatchCreate(Command):
    name: str = Field(min_length=2, max_length=100)
    department: str = Field(default="", max_length=100)
    academic_year: str = Field(min_length=4, max_length=32)


class BatchMembers(Command):
    member_ids: list[int] = Field(min_length=1, max_length=100)


class CourseConnect(Command):
    course_id: int = Field(gt=0)


class AssignmentCreate(Command):
    institution_course_id: int = Field(gt=0)
    due_date: date | None = None


class PlanRequestCreate(Command):
    plan: Literal["campus", "enterprise"]
    note: str = Field(default="", max_length=1000)


class PlanRequestReview(Command):
    status: Literal["reviewed", "declined"]
    note: str = Field(min_length=3, max_length=200)


class ParentChildLink(Command):
    """Link an existing Camp-Student to a Camp-Parent (managers only)."""

    student_member_id: int = Field(gt=0)


class CampStudentOut(BaseModel):
    """A student Camp ID a teacher or parent may see/manage."""

    member_id: int
    user_id: int
    full_name: str
    email: EmailStr
    department: str
    camp_role: str


class PasswordResetOut(BaseModel):
    """Fresh one-time password for a student Camp ID (never stored readable)."""

    user_id: int
    email: EmailStr
    display_name: str
    temporary_password: str
