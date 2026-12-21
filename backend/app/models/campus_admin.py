"""Campus admin domain (Phase A1): academic structure, master timetable, exam controller
rules, facilities and library.

Status-like columns are plain strings (not native enums), as elsewhere in Campus. "Teacher" and
"student" ids are `institution_members.id`, the same key every other Campus table uses.
Entities the Campus already had (admission applications, batches, staff profiles, exam cycles,
notices) are extended in place, see `ensure_schema` in core/database.py.
"""
from sqlalchemy import (
    Boolean, Column, Date, DateTime, ForeignKey, Index, Integer, Numeric, String, Time, UniqueConstraint, func,
)

from app.core.database import Base

MASTER_SLOT_STATUSES = ("REGULAR", "SUBSTITUTE", "CANCELLED")
CONDONATION_STATUSES = ("ACTIVE", "REVOKED")
CYCLE_STATUSES = ("DRAFT", "SCHEDULED", "MARKS_COLLECTING", "MODERATION", "PUBLISHED")
FACILITY_TYPES = ("LAB", "SMART_CLASS", "SEMINAR_HALL", "AUDITORIUM")
FACILITY_STATUSES = ("AVAILABLE", "MAINTENANCE")
STAFF_TYPES = ("TEACHING", "NON_TEACHING")
STAFF_STATUSES = ("ACTIVE", "ON_LEAVE", "INACTIVE")
BATCH_STATUSES = ("ACTIVE", "PROMOTED", "ARCHIVED")
LIBRARY_TXN_STATUSES = ("ISSUED", "OVERDUE", "RETURNED")
PCT = Numeric(5, 2)
MONEY = Numeric(13, 2)


class CampusAcademicYear(Base):
    __tablename__ = "campus_academic_years"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    label = Column(String(32), nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    is_active = Column(Boolean, nullable=False, default=False)
    min_attendance_pct = Column(PCT, nullable=False, default=75)
    approval_expense_limit = Column(MONEY, nullable=False, default=10000)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (UniqueConstraint("institution_id", "label", name="uq_campus_academic_year"),)


class CampusDepartment(Base):
    __tablename__ = "campus_departments"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    code = Column(String(20), nullable=False)
    name = Column(String(120), nullable=False)
    head_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=True)
    status = Column(String(12), nullable=False, default="ACTIVE")
    __table_args__ = (UniqueConstraint("institution_id", "code", name="uq_campus_department_code"),)


class CampusMasterSlot(Base):
    """One weekly period of the master timetable. A teacher or a room is in one place per (day, period)."""
    __tablename__ = "campus_master_timetable"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    academic_year_id = Column(Integer, ForeignKey("campus_academic_years.id"), nullable=True)
    batch_id = Column(Integer, ForeignKey("institution_batches.id"), nullable=False, index=True)
    course_id = Column(Integer, nullable=True)
    teacher_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    room_no = Column(String(40), nullable=False, default="")
    day_of_week = Column(Integer, nullable=False)  # 1 Monday .. 7 Sunday
    period_no = Column(Integer, nullable=False)
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)
    status = Column(String(12), nullable=False, default="REGULAR")
    substitute_teacher_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=True)
    substitute_from = Column(Date, nullable=True)
    substitute_to = Column(Date, nullable=True)
    leave_id = Column(Integer, ForeignKey("campus_leave_requests.id"), nullable=True, index=True)
    __table_args__ = (Index("ix_master_slot_when", "institution_id", "day_of_week", "period_no"),)


class CampusCondonation(Base):
    __tablename__ = "campus_attendance_condonations"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    exam_cycle_id = Column(Integer, ForeignKey("exam_cycles.id"), nullable=False)
    current_attendance_pct = Column(PCT, nullable=False, default=0)
    reason = Column(String(500), nullable=False, default="")
    approved_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    approved_at = Column(DateTime(timezone=True), nullable=True)
    status = Column(String(10), nullable=False, default="ACTIVE")


class CampusGradingRule(Base):
    __tablename__ = "campus_grading_rules"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    grade = Column(String(4), nullable=False)
    min_pct = Column(PCT, nullable=False)
    max_pct = Column(PCT, nullable=False)
    grade_point = Column(Numeric(4, 2), nullable=False)
    is_pass = Column(Boolean, nullable=False, default=True)
    __table_args__ = (UniqueConstraint("institution_id", "grade", name="uq_campus_grading_rule"),)


class CampusExamSlot(Base):
    __tablename__ = "campus_exam_schedule_slots"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    exam_cycle_id = Column(Integer, ForeignKey("exam_cycles.id"), nullable=False, index=True)
    course_id = Column(Integer, nullable=True)
    batch_id = Column(Integer, ForeignKey("institution_batches.id"), nullable=False)
    exam_date = Column(Date, nullable=False)
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)
    hall_no = Column(String(40), nullable=False, default="")
    invigilator_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=True)


class CampusFacility(Base):
    __tablename__ = "campus_facilities"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    code = Column(String(20), nullable=False)
    name = Column(String(120), nullable=False)
    facility_type = Column(String(20), nullable=False, default="LAB")
    capacity = Column(Integer, nullable=False, default=0)
    status = Column(String(14), nullable=False, default="AVAILABLE")
    __table_args__ = (UniqueConstraint("institution_id", "code", name="uq_campus_facility_code"),)


class CampusLibraryBook(Base):
    __tablename__ = "campus_library_books"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    isbn = Column(String(20), nullable=False, default="")
    title = Column(String(200), nullable=False)
    author = Column(String(160), nullable=False, default="")
    category = Column(String(80), nullable=False, default="")
    total_copies = Column(Integer, nullable=False, default=1)
    available_copies = Column(Integer, nullable=False, default=1)
    shelf_code = Column(String(40), nullable=False, default="")


class CampusLibraryTxn(Base):
    __tablename__ = "campus_library_transactions"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    book_id = Column(Integer, ForeignKey("campus_library_books.id"), nullable=False, index=True)
    borrower_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    borrower_role = Column(String(20), nullable=False, default="student")
    issued_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    due_at = Column(DateTime(timezone=True), nullable=False)
    returned_at = Column(DateTime(timezone=True), nullable=True)
    fine_amount = Column(MONEY, nullable=False, default=0)
    status = Column(String(10), nullable=False, default="ISSUED")
    borrow_id = Column(Integer, nullable=True, index=True)  # the StudentLibraryBorrow row the student and teacher views read
    fine_invoice_id = Column(Integer, nullable=True)
