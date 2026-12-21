"""
Student domain models (Phase S1): Academics, Attendance, Exams, Progress,
Notices, Certificates, Library — strictly self-scoped per student.
"""
from datetime import date, datetime
from enum import Enum as PyEnum
from typing import Optional, List
from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    UniqueConstraint,
    Enum as SQLEnum,
    func,
    Boolean,
    JSON,
)
from sqlalchemy.orm import relationship
from app.core.database import Base
from app.models.tuition import MONEY


class AttendanceStatus(PyEnum):
    PRESENT = "PRESENT"
    ABSENT = "ABSENT"
    LATE = "LATE"
    EXCUSED = "EXCUSED"
    ON_DUTY = "ON_DUTY"


class LeaveType(PyEnum):
    MEDICAL = "MEDICAL"
    PERSONAL = "PERSONAL"
    ON_DUTY_EVENT = "ON_DUTY_EVENT"


class LeaveStatus(PyEnum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class TimetableStatus(PyEnum):
    REGULAR = "REGULAR"
    SUBSTITUTE = "SUBSTITUTE"
    CANCELLED = "CANCELLED"


class AssignmentStatus(PyEnum):
    ASSIGNED = "ASSIGNED"
    SUBMITTED = "SUBMITTED"
    LATE_SUBMITTED = "LATE_SUBMITTED"
    GRADED = "GRADED"


class SubmissionStatus(PyEnum):
    ASSIGNED = "ASSIGNED"
    SUBMITTED = "SUBMITTED"
    LATE_SUBMITTED = "LATE_SUBMITTED"
    GRADED = "GRADED"


class LeaveRequestStatus(PyEnum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class ServiceRequestStatus(PyEnum):
    SUBMITTED = "SUBMITTED"
    IN_REVIEW = "IN_REVIEW"
    READY = "READY"
    REJECTED = "REJECTED"


class ServiceRequestType(PyEnum):
    BONAFIDE = "BONAFIDE"
    STUDY_CERT = "STUDY_CERT"
    CONDUCT_CERT = "CONDUCT_CERT"
    TC_REQUEST = "TC_REQUEST"
    ID_REISSUE = "ID_REISSUE"
    GRIEVANCE = "GRIEVANCE"


class AttendanceStatusEnum(PyEnum):
    SAFE = "SAFE"
    WARNING = "WARNING"
    AT_RISK = "AT_RISK"


class TimetableSlot(Base):
    __tablename__ = "student_timetable_slots"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    
    day_of_week = Column(Integer, nullable=False)  # 0=Mon ... 6=Sun
    period_no = Column(Integer, nullable=False)
    start_time = Column(String(5), nullable=False)  # HH:MM
    end_time = Column(String(5), nullable=False)    # HH:MM
    
    course_id = Column(Integer, ForeignKey("campus_learning_courses.id"), nullable=False, index=True)
    course_name = Column(String(160), nullable=False)
    faculty_name = Column(String(120), nullable=False, default="")
    room_no = Column(String(40), nullable=False, default="")
    
    status = Column(SQLEnum(TimetableStatus), default=TimetableStatus.REGULAR, nullable=False)
    effective_from = Column(Date, nullable=True)
    effective_to = Column(Date, nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    
    __table_args__ = (
        UniqueConstraint("institution_id", "student_member_id", "day_of_week", "period_no", "effective_from", name="uq_timetable_slot"),
        Index("ix_timetable_student_day", "institution_id", "student_member_id", "day_of_week"),
    )


class StudentAttendanceSummary(Base):
    """Pre-computed attendance summary per student per course (materialized view / table)."""
    __tablename__ = "student_attendance_summaries"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("campus_learning_courses.id"), nullable=False, index=True)
    course_code = Column(String(40), nullable=False)
    course_name = Column(String(160), nullable=False)
    
    total_sessions = Column(Integer, nullable=False, default=0)
    attended_sessions = Column(Integer, nullable=False, default=0)
    od_excused_sessions = Column(Integer, nullable=False, default=0)
    
    percentage = Column(Float, nullable=False, default=0.0)
    min_required_pct = Column(Float, nullable=False, default=75.0)
    
    status = Column(SQLEnum(AttendanceStatusEnum), default=AttendanceStatusEnum.SAFE, nullable=False)
    classes_needed_to_recover = Column(Integer, nullable=False, default=0)
    
    last_calculated_at = Column(DateTime(timezone=True), server_default=func.now())
    
    __table_args__ = (
        UniqueConstraint("institution_id", "student_member_id", "course_id", name="uq_attendance_summary"),
        Index("ix_attendance_summary_student", "institution_id", "student_member_id"),
    )


class StudentLeaveRequest(Base):
    __tablename__ = "student_leave_requests"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    
    leave_type = Column(SQLEnum(LeaveType), nullable=False)
    from_date = Column(Date, nullable=False)
    to_date = Column(Date, nullable=False)
    reason = Column(Text, nullable=False, default="")
    attachment_url = Column(String(500), nullable=True)
    
    status = Column(SQLEnum(LeaveRequestStatus), default=LeaveRequestStatus.PENDING, nullable=False)
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    review_remark = Column(Text, nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    
    __table_args__ = (
        Index("ix_leave_request_student_status", "institution_id", "student_member_id", "status"),
        Index("ix_leave_request_dates", "institution_id", "from_date", "to_date"),
    )


class EnrolledCourse(Base):
    __tablename__ = "student_enrolled_courses"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("campus_learning_courses.id"), nullable=False, index=True)
    
    course_code = Column(String(40), nullable=False)
    title = Column(String(160), nullable=False)
    credits = Column(Integer, nullable=False, default=0)
    faculty_name = Column(String(120), nullable=False, default="")
    
    syllabus_total_units = Column(Integer, nullable=False, default=0)
    syllabus_completed_units = Column(Integer, nullable=False, default=0)
    syllabus_pct = Column(Float, nullable=False, default=0.0)
    
    enrollment_date = Column(Date, nullable=False)
    status = Column(String(20), nullable=False, default="ACTIVE")  # ACTIVE, COMPLETED, DROPPED
    
    __table_args__ = (
        UniqueConstraint("institution_id", "student_member_id", "course_id", name="uq_enrolled_course"),
        Index("ix_enrolled_course_student", "institution_id", "student_member_id"),
    )


class CourseMaterial(Base):
    __tablename__ = "course_materials"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("campus_learning_courses.id"), nullable=False, index=True)
    
    unit_no = Column(Integer, nullable=False)
    unit_title = Column(String(160), nullable=False)
    unit_id = Column(Integer, ForeignKey("campus_syllabus_units.id"), nullable=True, index=True)
    title = Column(String(200), nullable=False)
    material_type = Column(String(20), nullable=False)  # PDF, SLIDES, VIDEO, LINK
    file_url = Column(String(500), nullable=False)
    # Drafts stay invisible to students until the teacher publishes them.
    published = Column(Boolean, nullable=False, default=True, server_default="true")
    
    uploaded_at = Column(DateTime(timezone=True), server_default=func.now())
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    __table_args__ = (
        Index("ix_course_material_course", "institution_id", "course_id"),
    )


class CampusAssignment(Base):
    __tablename__ = "campus_assignments"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("campus_learning_courses.id"), nullable=False, index=True)
    batch_id = Column(Integer, ForeignKey("institution_batches.id"), nullable=True, index=True)
    # DRAFT is teacher-only; PUBLISHED is open to students; CLOSED is read-only for everyone.
    status = Column(String(12), nullable=False, default="PUBLISHED", server_default="PUBLISHED")

    title = Column(String(200), nullable=False)
    instructions = Column(Text, nullable=True)
    due_at = Column(DateTime(timezone=True), nullable=False)
    max_marks = Column(Integer, nullable=False, default=0)
    allow_late = Column(Boolean, nullable=False, default=False)
    
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    __table_args__ = (
        Index("ix_campus_assignment_course_due", "course_id", "due_at"),
    )


class CampusAssignmentSubmission(Base):
    __tablename__ = "campus_assignment_submissions"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    assignment_id = Column(Integer, ForeignKey("campus_assignments.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    
    # Stored as text: the Postgres enum name `submissionstatus` is already taken by the LMS assignment
    # model (labels SUBMITTED/GRADED/RETURNED), so a native enum here rejected ASSIGNED and LATE_SUBMITTED.
    submission_status = Column(
        SQLEnum(SubmissionStatus, native_enum=False, length=20, create_constraint=False, name="campus_submission_status"),
        default=SubmissionStatus.ASSIGNED, nullable=False,
    )
    submitted_at = Column(DateTime(timezone=True), nullable=True)
    file_url = Column(String(500), nullable=True)
    student_note = Column(Text, nullable=True)
    
    marks_obtained = Column(Float, nullable=True)
    faculty_feedback = Column(Text, nullable=True)
    # Set when a teacher sends the work back; cleared when the student resubmits.
    needs_revision = Column(Boolean, nullable=False, default=False, server_default="false")
    graded_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    graded_at = Column(DateTime(timezone=True), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    
    __table_args__ = (
        UniqueConstraint("assignment_id", "student_member_id", name="uq_campus_assignment_submission"),
        Index("ix_campus_submission_student", "institution_id", "student_member_id"),
    )


class StudentExamSchedule(Base):
    __tablename__ = "student_exam_schedules"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    
    exam_id = Column(Integer, ForeignKey("campus_exams.id"), nullable=False, index=True)
    exam_name = Column(String(160), nullable=False)
    course_code = Column(String(40), nullable=False)
    course_name = Column(String(160), nullable=False)
    date = Column(Date, nullable=False)
    start_time = Column(String(5), nullable=False)  # HH:MM
    end_time = Column(String(5), nullable=False)    # HH:MM
    hall_no = Column(String(40), nullable=False, default="")
    seat_no = Column(String(20), nullable=False, default="")
    
    __table_args__ = (
        UniqueConstraint("institution_id", "student_member_id", "exam_id", name="uq_student_exam_schedule"),
        Index("ix_exam_schedule_student_date", "institution_id", "student_member_id", "date"),
    )


class ExamCycle(Base):
    __tablename__ = "exam_cycles"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    academic_year = Column(String(32), nullable=False)
    starts_on = Column(Date, nullable=False)
    ends_on = Column(Date, nullable=False)
    status = Column(String(20), nullable=False, default="PLANNED")  # legacy PLANNED/ONGOING/COMPLETED; Phase A1: DRAFT..PUBLISHED
    term_label = Column(String(60), nullable=False, default="")
    academic_year_id = Column(Integer, nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    __table_args__ = (
        UniqueConstraint("institution_id", "name", "academic_year", name="uq_exam_cycle"),
    )


class HallTicketStatus(Base):
    """Dual-gated hall ticket eligibility: attendance + finance clearance."""
    __tablename__ = "hall_ticket_statuses"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    exam_cycle_id = Column(Integer, ForeignKey("exam_cycles.id"), nullable=False, index=True)
    
    attendance_pct = Column(Float, nullable=False, default=0.0)
    attendance_cleared = Column(Integer, nullable=False, default=0)  # 0/1 boolean
    has_condonation = Column(Integer, nullable=False, default=0)
    
    finance_cleared = Column(Integer, nullable=False, default=0)
    finance_balance_due = Column(MONEY, nullable=False, default=0)
    
    is_eligible = Column(Integer, nullable=False, default=0)  # 0/1 boolean
    block_reasons = Column(Text, nullable=True)  # JSON array of reasons
    
    ticket_number = Column(String(40), nullable=True)
    qr_payload = Column(Text, nullable=True)
    
    computed_at = Column(DateTime(timezone=True), server_default=func.now())
    
    __table_args__ = (
        UniqueConstraint("institution_id", "student_member_id", "exam_cycle_id", name="uq_hall_ticket_status"),
        Index("ix_hall_ticket_student", "institution_id", "student_member_id"),
    )


class StudentResult(Base):
    __tablename__ = "student_results"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    
    term_label = Column(String(80), nullable=False)
    sgpa = Column(Float, nullable=False, default=0.0)
    cgpa = Column(Float, nullable=False, default=0.0)
    result_status = Column(String(20), nullable=False, default="PASS")  # PASS, ARREAR, WITHHELD
    
    subjects = Column(Text, nullable=False, default="[]")  # JSON array of subject results
    
    published_at = Column(DateTime(timezone=True), nullable=True)
    
    __table_args__ = (
        UniqueConstraint("institution_id", "student_member_id", "term_label", name="uq_student_result"),
        Index("ix_result_student_term", "institution_id", "student_member_id", "term_label"),
    )


class ReevaluationRequest(Base):
    __tablename__ = "reevaluation_requests"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    result_id = Column(Integer, ForeignKey("student_results.id"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("campus_learning_courses.id"), nullable=False, index=True)
    
    reason = Column(Text, nullable=False)
    fee_invoice_id = Column(Integer, ForeignKey("finance_student_invoices.id"), nullable=True)
    
    status = Column(String(20), nullable=False, default="SUBMITTED")  # SUBMITTED, IN_REVIEW, COMPLETED, REJECTED
    updated_marks = Column(Integer, nullable=True)
    
    requested_at = Column(DateTime(timezone=True), server_default=func.now())
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    __table_args__ = (
        Index("ix_reeval_student_status", "institution_id", "student_member_id", "status"),
    )


class StudentProgressSnapshot(Base):
    __tablename__ = "student_progress_snapshots"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    
    term_history = Column(Text, nullable=False, default="[]")  # JSON array of {termLabel, sgpa, attendancePct}
    subject_mastery = Column(Text, nullable=False, default="[]")  # JSON array
    mentor_feedback = Column(Text, nullable=False, default="[]")  # JSON array
    at_risk_flag = Column(Integer, nullable=False, default=0)
    intervention_plan = Column(Text, nullable=True)
    
    snapshot_at = Column(DateTime(timezone=True), server_default=func.now())
    
    __table_args__ = (
        UniqueConstraint("institution_id", "student_member_id", name="uq_progress_snapshot"),
    )


class CampusNotice(Base):
    __tablename__ = "campus_notices"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    
    title = Column(String(200), nullable=False)
    body = Column(Text, nullable=False)
    category = Column(String(20), nullable=False, default="GENERAL")  # ACADEMIC, EXAM, FINANCE, HOSTEL, TRANSPORT, GENERAL
    priority = Column(String(20), nullable=False, default="NORMAL")  # NORMAL, IMPORTANT, URGENT
    target_scope = Column(String(20), nullable=False, default="ALL")  # ALL, BATCH, PROGRAM, SPECIFIC_STUDENT
    
    published_at = Column(DateTime(timezone=True), server_default=func.now())
    is_read = Column(Integer, nullable=False, default=0)
    attachment_url = Column(String(500), nullable=True)
    # Phase A1: who it is for, who sent it, and when it lapses.
    target_roles = Column(JSON, nullable=True)
    target_batch_ids = Column(JSON, nullable=True)
    published_by = Column(Integer, nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    # Phase A4: pinned first; archived notices leave every feed; mirror_ids are the teacher announcements made from it.
    pinned = Column(Boolean, nullable=False, default=False, server_default="false")
    archived_at = Column(DateTime(timezone=True), nullable=True)
    mirror_ids = Column(JSON, nullable=True)

    __table_args__ = (
        Index("ix_notice_institution_published", "institution_id", "published_at"),
        Index("ix_notice_category", "institution_id", "category"),
    )


class StudentServiceRequest(Base):
    __tablename__ = "student_service_requests"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    
    request_type = Column(SQLEnum(ServiceRequestType), nullable=False)
    purpose = Column(String(200), nullable=False)
    details = Column(Text, nullable=True)
    
    status = Column(SQLEnum(ServiceRequestStatus), default=ServiceRequestStatus.SUBMITTED, nullable=False)
    document_url = Column(String(500), nullable=True)
    
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    review_remark = Column(Text, nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    
    __table_args__ = (
        Index("ix_service_req_student_status", "institution_id", "student_member_id", "status"),
    )


class StudentLibraryBorrow(Base):
    __tablename__ = "student_library_borrows"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    
    book_title = Column(String(200), nullable=False)
    isbn = Column(String(20), nullable=True)
    author = Column(String(120), nullable=True)
    
    issued_at = Column(Date, nullable=False)
    due_at = Column(Date, nullable=False)
    returned_at = Column(Date, nullable=True)
    
    fine_amount = Column(MONEY, nullable=False, default=0)
    status = Column(String(20), nullable=False, default="ISSUED")  # ISSUED, OVERDUE, RETURNED
    
    __table_args__ = (
        Index("ix_library_borrow_student_status", "institution_id", "student_member_id", "status"),
        Index("ix_library_borrow_dates", "institution_id", "issued_at", "due_at"),
    )

class StudentNoticeRead(Base):
    """Per-student read state for a campus notice (one row per student per notice)."""
    __tablename__ = "student_notice_reads"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    notice_id = Column(Integer, ForeignKey("campus_notices.id", ondelete="CASCADE"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    read_at = Column(DateTime(timezone=True), server_default=func.now())

    __table_args__ = (
        UniqueConstraint("notice_id", "student_member_id", name="uq_student_notice_read"),
    )


class ExamReevalRequest(Base):
    """A student's re-evaluation request for one subject of a published exam."""
    __tablename__ = "exam_reeval_requests"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    exam_id = Column(Integer, nullable=False, index=True)
    subject = Column(String(160), nullable=False)
    reason = Column(Text, nullable=False)
    status = Column(String(20), nullable=False, default="PENDING")  # PENDING, APPROVED, REJECTED, COMPLETED
    fee_amount = Column(MONEY, nullable=True)
    staff_note = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    revised_marks = Column(Float, nullable=True)
    original_marks = Column(Float, nullable=True)  # Phase A3: the mark before the teacher's revision
    finalized_at = Column(DateTime(timezone=True), nullable=True)  # Phase A3: applied to the official result

    __table_args__ = (
        Index("ix_exam_reeval_student", "institution_id", "student_member_id", "status"),
    )


class StudentProfileRecord(Base):
    """Master-record extras for a student: guardian, medical and preference data.

    Guardian and medical fields are written by campus staff (verified records);
    the student may only update contact and notification preferences.
    """
    __tablename__ = "student_profile_records"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)

    phone = Column(String(30), nullable=False, default="")
    address = Column(Text, nullable=False, default="")
    date_of_birth = Column(Date, nullable=True)
    blood_group = Column(String(8), nullable=False, default="")
    medical_notes = Column(Text, nullable=False, default="")
    guardian_name = Column(String(120), nullable=False, default="")
    guardian_relation = Column(String(40), nullable=False, default="")
    guardian_phone = Column(String(30), nullable=False, default="")
    guardian_verified = Column(Boolean, nullable=False, default=False)
    emergency_contact = Column(String(120), nullable=False, default="")
    notify_email = Column(Boolean, nullable=False, default=True)
    notify_sms = Column(Boolean, nullable=False, default=False)
    notify_push = Column(Boolean, nullable=False, default=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    __table_args__ = (
        UniqueConstraint("institution_id", "student_member_id", name="uq_student_profile_record"),
    )


class StudentLibraryReservation(Base):
    """A student's request to reserve a book. The library desk marks it READY, or issues the book."""
    __tablename__ = "student_library_reservations"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    book_title = Column(String(200), nullable=False)
    author = Column(String(120), nullable=True)
    note = Column(String(500), nullable=True)
    status = Column(String(20), nullable=False, default="PENDING")  # PENDING, READY, FULFILLED, REJECTED, CANCELLED
    staff_note = Column(String(500), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    handled_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    handled_at = Column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        Index("ix_library_reservation_student", "institution_id", "student_member_id", "status"),
    )


class CampusSyllabusUnit(Base):
    """One ordered unit of a course syllabus, ticked off by the teacher as it is taught."""
    __tablename__ = "campus_syllabus_units"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("campus_learning_courses.id"), nullable=False, index=True)
    unit_no = Column(Integer, nullable=False)
    title = Column(String(160), nullable=False)
    topics = Column(Text, nullable=False, default="")  # newline-separated
    completed_at = Column(DateTime(timezone=True), nullable=True)
    completed_by = Column(Integer, ForeignKey("users.id"), nullable=True)

    __table_args__ = (
        UniqueConstraint("course_id", "unit_no", name="uq_campus_syllabus_unit"),
    )
