"""Request bodies for the Campus admin API (Phase A1)."""
from datetime import date, time
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field


class AcademicYearIn(BaseModel):
    label: str = Field(min_length=1, max_length=32)
    start_date: date
    end_date: date
    is_active: bool = False
    min_attendance_pct: float = Field(default=75, ge=0, le=100)
    approval_expense_limit: float = Field(default=10000, ge=0)


class DepartmentIn(BaseModel):
    code: str = Field(min_length=1, max_length=20)
    name: str = Field(min_length=1, max_length=120)
    head_member_id: Optional[int] = Field(default=None, gt=0)
    status: Literal["ACTIVE", "INACTIVE"] = "ACTIVE"


class BatchAdminIn(BaseModel):
    code: str = Field(default="", max_length=30)
    name: str = Field(min_length=1, max_length=100)
    academic_year: str = Field(min_length=1, max_length=32)
    program_id: Optional[int] = Field(default=None, gt=0)
    department_id: Optional[int] = Field(default=None, gt=0)
    academic_year_id: Optional[int] = Field(default=None, gt=0)
    max_capacity: int = Field(default=0, ge=0)
    mentor_member_id: Optional[int] = Field(default=None, gt=0)
    status: Literal["ACTIVE", "PROMOTED", "ARCHIVED"] = "ACTIVE"


class StaffProfileIn(BaseModel):
    emp_code: str = Field(default="", max_length=40)
    designation: str = Field(default="", max_length=80)
    phone: str = Field(default="", max_length=30)
    department_id: Optional[int] = Field(default=None, gt=0)
    staff_type: Literal["TEACHING", "NON_TEACHING"] = "TEACHING"
    role_key: str = Field(default="", max_length=30)
    assigned_course_ids: list[int] = Field(default_factory=list)
    max_weekly_hours: int = Field(default=0, ge=0, le=80)
    status: Literal["ACTIVE", "ON_LEAVE", "INACTIVE"] = "ACTIVE"


class EnrollIn(BaseModel):
    batch_id: int = Field(gt=0)
    password_hint: str = Field(default="", max_length=0)  # reserved; the one-time password is generated
    term_label: str = Field(default="Term 1", max_length=80)
    admission_fee: float = Field(default=0, ge=0)
    term_fee: Optional[float] = Field(default=None, ge=0)  # defaults to the offer's tuition amount
    due_in_days: int = Field(default=15, ge=0, le=365)


class MasterSlotIn(BaseModel):
    academic_year_id: Optional[int] = Field(default=None, gt=0)
    batch_id: int = Field(gt=0)
    course_id: Optional[int] = Field(default=None, gt=0)
    teacher_member_id: int = Field(gt=0)
    room_no: str = Field(default="", max_length=40)
    day_of_week: int = Field(ge=1, le=7)
    period_no: int = Field(ge=1, le=20)
    start_time: time
    end_time: time
    status: Literal["REGULAR", "CANCELLED"] = "REGULAR"


class CondonationIn(BaseModel):
    student_member_id: int = Field(gt=0)
    exam_cycle_id: int = Field(gt=0)
    current_attendance_pct: float = Field(default=0, ge=0, le=100)  # ignored: the server uses the attendance record
    reason_type: Literal["MEDICAL", "OFFICIAL", "OTHER"] = "OTHER"
    reason: str = Field(min_length=3, max_length=500)


class ExamCycleIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    academic_year: str = Field(min_length=1, max_length=32)
    academic_year_id: Optional[int] = Field(default=None, gt=0)
    term_label: str = Field(default="", max_length=60)
    starts_on: date
    ends_on: date
    status: Literal["DRAFT", "SCHEDULED", "MARKS_COLLECTING", "MODERATION"] = "DRAFT"


class ExamSlotIn(BaseModel):
    exam_cycle_id: int = Field(gt=0)
    course_id: Optional[int] = Field(default=None, gt=0)
    batch_id: int = Field(gt=0)
    exam_date: date
    start_time: time
    end_time: time
    hall_no: str = Field(default="", max_length=40)
    invigilator_member_id: Optional[int] = Field(default=None, gt=0)


class GradingRuleIn(BaseModel):
    grade: str = Field(min_length=1, max_length=4)
    min_pct: float = Field(ge=0, le=100)
    max_pct: float = Field(ge=0, le=100)
    grade_point: float = Field(ge=0, le=10)
    is_pass: bool = True


class GradingScaleIn(BaseModel):
    rules: list[GradingRuleIn] = Field(min_length=1, max_length=20)


class UnlockIn(BaseModel):
    reason: str = Field(min_length=5, max_length=500)


class FacilityIn(BaseModel):
    code: str = Field(min_length=1, max_length=20)
    name: str = Field(min_length=1, max_length=120)
    facility_type: Literal["LAB", "SMART_CLASS", "SEMINAR_HALL", "AUDITORIUM"] = "LAB"
    capacity: int = Field(default=0, ge=0)
    status: Literal["AVAILABLE", "MAINTENANCE"] = "AVAILABLE"


class BookIn(BaseModel):
    isbn: str = Field(default="", max_length=20)
    title: str = Field(min_length=1, max_length=200)
    author: str = Field(default="", max_length=160)
    category: str = Field(default="", max_length=80)
    total_copies: int = Field(default=1, ge=1, le=10000)
    shelf_code: str = Field(default="", max_length=40)


class IssueIn(BaseModel):
    book_id: int = Field(gt=0)
    borrower_member_id: int = Field(gt=0)
    days: int = Field(default=14, ge=1, le=90)


class NoticeIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=8000)
    category: Literal["ACADEMIC", "EXAM", "FINANCE", "HOSTEL", "TRANSPORT", "GENERAL"] = "GENERAL"
    priority: Literal["NORMAL", "IMPORTANT", "URGENT"] = "NORMAL"
    target_roles: list[str] = Field(default_factory=list)
    target_batch_ids: list[int] = Field(default_factory=list)
    expires_at: Optional[str] = None
    attachment_url: Optional[str] = Field(default=None, max_length=500)


class ApprovalDecision(BaseModel):
    note: str = Field(default="", max_length=500)


# ------------------------------------------------------------- Phase A2 desk
class ScoreIn(BaseModel):
    score: float = Field(ge=0, le=1000)


class OfferFeeIn(BaseModel):
    amount: float = Field(gt=0, le=100000000)


class DocCheckIn(BaseModel):
    status: Literal["verified", "rejected", "waived"]
    reason: str = Field(default="", max_length=500)


class AdvanceIn(BaseModel):
    action: Literal["next", "accept_offer", "waitlist", "reject"]
    reason: str = Field(default="", max_length=500)


class StudentProfileIn(BaseModel):
    phone: str = Field(default="", max_length=30)
    guardian_name: str = Field(default="", max_length=120)
    guardian_relation: str = Field(default="", max_length=40)
    guardian_phone: str = Field(default="", max_length=30)
    guardian_verified: bool = False
    blood_group: str = Field(default="", max_length=8)
    medical_notes: str = Field(default="", max_length=2000)
    emergency_contact: str = Field(default="", max_length=120)


class ImportRow(BaseModel):
    full_name: str = Field(default="", max_length=160)
    email: str = Field(default="", max_length=254)
    batch: str = Field(default="", max_length=120)


class ImportIn(BaseModel):
    rows: list[ImportRow] = Field(max_length=500)
    dry_run: bool = True


class RequestMoveIn(BaseModel):
    to: Literal["IN_REVIEW", "READY", "REJECTED"]
    remark: str = Field(default="", max_length=500)


class PromoteIn(BaseModel):
    source_batch_id: int = Field(gt=0)
    target_batch_id: int = Field(gt=0)
    exclude_member_ids: list[int] = Field(default_factory=list, max_length=500)
    dry_run: bool = True


class StaffCreateIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    role: str = Field(max_length=20)
    profile: StaffProfileIn


class AllocationIn(BaseModel):
    batch_ids: list[int] = Field(default_factory=list, max_length=50)
    course_ids: list[int] = Field(default_factory=list, max_length=100)
    max_weekly_hours: Optional[int] = Field(default=None, ge=0, le=80)


# ------------------------------------------------------------- Phase A3 desks
class CourseIn(BaseModel):
    code: str = Field(default="", max_length=30)
    title: str = Field(min_length=2, max_length=160)
    credits: int = Field(default=0, ge=0, le=40)
    department_id: Optional[int] = Field(default=None, gt=0)
    total_units: int = Field(default=0, ge=0, le=100)


class TermIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    starts_on: date
    ends_on: date


class CalendarIn(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    kind: Literal["holiday", "exam", "event"]
    starts_on: date
    ends_on: date
    description: str = Field(default="", max_length=1000)


class PublishTimetableIn(BaseModel):
    starts_on: date
    ends_on: date


class PaperIn(BaseModel):
    exam_cycle_id: int = Field(gt=0)
    course_id: int = Field(gt=0)
    batch_id: int = Field(gt=0)
    exam_date: date
    start_time: time
    end_time: time
    hall: str = Field(min_length=1, max_length=80)
    seating_capacity: int = Field(default=0, ge=0, le=5000)
    max_marks: float = Field(default=100, gt=0, le=1000)
    pass_marks: float = Field(default=40, ge=0, le=1000)


class AssignIn(BaseModel):
    member_id: int = Field(gt=0)
    hall: str = Field(default="", max_length=80)


class FinalizeIn(BaseModel):
    reject: bool = False
    remark: str = Field(default="", max_length=500)
