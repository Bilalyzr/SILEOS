"""
Request/Response schemas for the Student domain (Phase S1).
"""
from datetime import date, datetime
from typing import Optional, List, Literal
from pydantic import BaseModel, Field, field_validator
from decimal import Decimal


# Enums (match backend models)
AttendanceStatus = Literal["PRESENT", "ABSENT", "LATE", "EXCUSED", "ON_DUTY"]
LeaveType = Literal["MEDICAL", "PERSONAL", "ON_DUTY_EVENT"]
LeaveStatus = Literal["PENDING", "APPROVED", "REJECTED"]
TimetableStatus = Literal["REGULAR", "SUBSTITUTE", "CANCELLED"]
AssignmentStatus = Literal["ASSIGNED", "SUBMITTED", "LATE_SUBMITTED", "GRADED"]
SubmissionStatus = Literal["ASSIGNED", "SUBMITTED", "LATE_SUBMITTED", "GRADED"]
LeaveStatus = Literal["PENDING", "APPROVED", "REJECTED"]
ServiceRequestStatus = Literal["SUBMITTED", "IN_REVIEW", "READY", "REJECTED"]
ServiceRequestType = Literal["BONAFIDE", "STUDY_CERT", "CONDUCT_CERT", "TC_REQUEST", "ID_REISSUE", "GRIEVANCE"]
AttendanceStatusEnum = Literal["SAFE", "WARNING", "AT_RISK"]
TimetableStatus = Literal["REGULAR", "SUBSTITUTE", "CANCELLED"]


# Response Models
class TimetableSlotOut(BaseModel):
    id: int
    day_of_week: int  # 0=Mon ... 6=Sun
    period_no: int
    start_time: str  # HH:MM
    end_time: str    # HH:MM
    course_id: int
    course_name: str
    faculty_name: str
    room_no: str
    status: TimetableStatus
    effective_from: Optional[date] = None
    effective_to: Optional[date] = None

    class Config:
        from_attributes = True


class StudentAttendanceSummaryOut(BaseModel):
    id: int
    course_id: int
    course_code: str
    course_name: str
    total_sessions: int
    attended_sessions: int
    od_excused_sessions: int
    percentage: float
    min_required_pct: float
    status: str  # SAFE, WARNING, AT_RISK
    classes_needed_to_recover: int
    last_calculated_at: datetime

    class Config:
        from_attributes = True


class StudentLeaveRequestCreate(BaseModel):
    leave_type: LeaveType
    from_date: date
    to_date: date
    reason: str = ""
    attachment_url: Optional[str] = None


class StudentLeaveRequestCreate(BaseModel):
    leave_type: LeaveType
    from_date: date
    to_date: date
    reason: str = ""
    attachment_url: Optional[str] = None


class StudentLeaveRequestOut(BaseModel):
    id: int
    leave_type: LeaveType
    from_date: date
    to_date: date
    reason: str
    attachment_url: Optional[str] = None
    status: LeaveStatus
    reviewed_by: Optional[int] = None
    review_remark: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class EnrolledCourseOut(BaseModel):
    id: int
    course_id: int
    course_code: str
    title: str
    credits: int
    faculty_name: str
    syllabus_total_units: int
    syllabus_completed_units: int
    syllabus_pct: float
    enrollment_date: date
    status: str

    class Config:
        from_attributes = True


class CourseMaterialOut(BaseModel):
    id: int
    course_id: int
    unit_no: int
    unit_title: str
    title: str
    material_type: str  # PDF, SLIDES, VIDEO, LINK
    file_url: str
    uploaded_at: datetime
    uploaded_by: int

    class Config:
        from_attributes = True


class AssignmentOut(BaseModel):
    id: int
    course_id: int
    title: str
    instructions: Optional[str] = None
    due_at: datetime
    max_marks: int
    allow_late: bool
    created_at: datetime

    class Config:
        from_attributes = True


class AssignmentSubmissionCreate(BaseModel):
    file_url: Optional[str] = None
    student_note: Optional[str] = None


class AssignmentSubmissionOut(BaseModel):
    id: int
    assignment_id: int
    submission_status: SubmissionStatus
    submitted_at: Optional[datetime] = None
    file_url: Optional[str] = None
    student_note: Optional[str] = None
    marks_obtained: Optional[int] = None
    faculty_feedback: Optional[str] = None
    graded_by: Optional[int] = None
    graded_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class StudentExamScheduleOut(BaseModel):
    id: int
    exam_id: int
    exam_name: str
    course_code: str
    course_name: str
    date: date
    start_time: str
    end_time: str
    hall_no: str
    seat_no: str

    class Config:
        from_attributes = True


class HallTicketStatusOut(BaseModel):
    id: int
    exam_cycle_id: int
    attendance_pct: float
    attendance_cleared: bool
    has_condonation: bool
    finance_cleared: bool
    finance_balance_due: float
    is_eligible: bool
    block_reasons: Optional[str] = None
    ticket_number: Optional[str] = None
    qr_payload: Optional[str] = None
    computed_at: datetime

    class Config:
        from_attributes = True


class StudentResultOut(BaseModel):
    id: int
    term_label: str
    sgpa: float
    cgpa: float
    result_status: str  # PASS, ARREAR, WITHHELD
    subjects: List[dict]
    published_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ReevaluationRequestCreate(BaseModel):
    course_id: int
    reason: str
    fee_invoice_id: Optional[int] = None


class ReevaluationRequestOut(BaseModel):
    id: int
    course_id: int
    reason: str
    fee_invoice_id: Optional[int] = None
    status: str
    updated_marks: Optional[int] = None
    requested_at: datetime
    reviewed_at: Optional[datetime] = None
    reviewed_by: Optional[int] = None

    class Config:
        from_attributes = True


class StudentProgressSnapshotOut(BaseModel):
    id: int
    term_history: List[dict]
    subject_mastery: List[dict]
    mentor_feedback: List[dict]
    at_risk_flag: bool
    intervention_plan: Optional[str] = None
    snapshot_at: datetime

    class Config:
        from_attributes = True


class CampusNoticeOut(BaseModel):
    id: int
    title: str
    body: str
    category: str
    priority: str
    target_scope: str
    published_at: datetime
    is_read: bool
    attachment_url: Optional[str] = None

    class Config:
        from_attributes = True


class StudentServiceRequestCreate(BaseModel):
    request_type: ServiceRequestType
    purpose: str = Field(min_length=1, max_length=200)
    details: Optional[str] = None


class StudentServiceRequestOut(BaseModel):
    id: int
    request_type: ServiceRequestType
    purpose: str
    details: Optional[str] = None
    status: ServiceRequestStatus
    document_url: Optional[str] = None
    reviewed_by: Optional[int] = None
    review_remark: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class StudentLibraryBorrowOut(BaseModel):
    id: int
    book_title: str
    isbn: Optional[str] = None
    author: Optional[str] = None
    issued_at: date
    due_at: date
    returned_at: Optional[date] = None
    fine_amount: float
    status: str  # ISSUED, OVERDUE, RETURNED

    class Config:
        from_attributes = True


# Request Models
class TimetableSlotCreate(BaseModel):
    student_member_id: int
    day_of_week: int = Field(ge=0, le=6)  # 0=Mon ... 6=Sun
    period_no: int = Field(gt=0)
    start_time: str  # HH:MM
    end_time: str    # HH:MM
    course_id: int
    course_name: str
    faculty_name: str
    room_no: str = ""
    status: TimetableStatus = "REGULAR"
    effective_from: Optional[date] = None
    effective_to: Optional[date] = None


class AttendanceSummaryRefresh(BaseModel):
    student_member_id: int
    course_id: Optional[int] = None
    force: bool = False


class LeaveRequestUpdate(BaseModel):
    status: LeaveStatus
    review_remark: Optional[str] = None


class AssignmentSubmissionGrade(BaseModel):
    marks_obtained: int = Field(ge=0)
    faculty_feedback: Optional[str] = None
    graded_by: Optional[int] = None


class ReevaluationRequestUpdate(BaseModel):
    status: Literal["IN_REVIEW", "COMPLETED", "REJECTED"]
    updated_marks: Optional[int] = None
    review_remark: Optional[str] = None


class ServiceRequestUpdate(BaseModel):
    status: ServiceRequestStatus
    review_remark: Optional[str] = None
    document_url: Optional[str] = None


class LibraryBorrowReturn(BaseModel):
    """Library-desk staff only. The return date is today and the fine is computed
    on the server from the overdue days and this per-day rate."""
    fine_per_day: Optional[float] = Field(default=0, ge=0, le=1000)


# Query Parameters
class NoticeQueryParams(BaseModel):
    category: Optional[str] = None
    priority: Optional[str] = None
    is_read: Optional[bool] = None
    limit: int = Field(default=50, le=200)
    offset: int = 0


class AssignmentQueryParams(BaseModel):
    course_id: Optional[int] = None
    status: Optional[str] = None
    limit: int = Field(default=50, le=200)
    offset: int = 0

class ExamReevalCreate(BaseModel):
    exam_id: int
    subject: str = Field(min_length=1, max_length=160)
    reason: str = Field(min_length=3, max_length=2000)


class ExamReevalReview(BaseModel):
    status: str = Field(pattern="^(APPROVED|REJECTED|COMPLETED)$")
    fee_amount: Optional[float] = Field(default=None, ge=0)
    staff_note: Optional[str] = Field(default=None, max_length=2000)


class StudentProfileSelfUpdate(BaseModel):
    """What the student may change themselves."""
    phone: Optional[str] = Field(default=None, max_length=30)
    address: Optional[str] = Field(default=None, max_length=1000)
    emergency_contact: Optional[str] = Field(default=None, max_length=120)
    notify_email: Optional[bool] = None
    notify_sms: Optional[bool] = None
    notify_push: Optional[bool] = None


class StudentProfileStaffUpdate(StudentProfileSelfUpdate):
    """Verified master-record fields, written by campus staff."""
    date_of_birth: Optional[date] = None
    blood_group: Optional[str] = Field(default=None, max_length=8)
    medical_notes: Optional[str] = Field(default=None, max_length=2000)
    guardian_name: Optional[str] = Field(default=None, max_length=120)
    guardian_relation: Optional[str] = Field(default=None, max_length=40)
    guardian_phone: Optional[str] = Field(default=None, max_length=30)
    guardian_verified: Optional[bool] = None


class LibraryReservationCreate(BaseModel):
    book_title: str = Field(min_length=2, max_length=200)
    author: Optional[str] = Field(default=None, max_length=120)
    note: Optional[str] = Field(default=None, max_length=500)


class LibraryReservationReview(BaseModel):
    status: str = Field(pattern="^(READY|REJECTED)$")
    staff_note: Optional[str] = Field(default=None, max_length=500)


class LibraryIssue(BaseModel):
    """Library desk issues a book. Passing reservation_id marks that reservation FULFILLED."""
    student_member_id: int
    book_title: str = Field(min_length=2, max_length=200)
    isbn: Optional[str] = Field(default=None, max_length=20)
    author: Optional[str] = Field(default=None, max_length=120)
    due_days: int = Field(default=14, ge=1, le=90)
    reservation_id: Optional[int] = None
