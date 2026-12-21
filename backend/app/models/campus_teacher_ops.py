"""Teacher operations (Phase TC4): interventions, bookable rooms, invigilation, staff profile, leave handover.

Status-like columns are plain strings (not native enums): the dev database has already been bitten by
enum-name collisions between the LMS and Campus models.
"""
from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Index, Integer, JSON, String, Text, UniqueConstraint, func

from app.core.database import Base

ROOM_KINDS = ("LAB", "SMART_CLASSROOM", "SEMINAR_HALL")
BOOKING_STATUSES = ("pending", "approved", "rejected", "cancelled")
INTERVENTION_STATUSES = ("open", "in_progress", "resolved")


class CampusIntervention(Base):
    """A mentor's note on a student: why they were flagged, what was agreed, when to follow up."""
    __tablename__ = "campus_interventions"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    mentor_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    batch_id = Column(Integer, ForeignKey("institution_batches.id"), nullable=True)
    trigger_reason = Column(String(200), nullable=False)
    notes = Column(Text, nullable=False, default="")
    action_plan = Column(Text, nullable=False, default="")
    follow_up_on = Column(Date, nullable=True)
    status = Column(String(20), nullable=False, default="open")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class CampusRoom(Base):
    __tablename__ = "campus_rooms"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    name = Column(String(80), nullable=False)
    kind = Column(String(20), nullable=False)
    capacity = Column(Integer, nullable=False, default=0)
    needs_approval = Column(Boolean, nullable=False, default=False)
    active = Column(Boolean, nullable=False, default=True)
    __table_args__ = (UniqueConstraint("institution_id", "name", name="uq_campus_room_name"),)


class CampusRoomBooking(Base):
    __tablename__ = "campus_room_bookings"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    room_id = Column(Integer, ForeignKey("campus_rooms.id"), nullable=False, index=True)
    member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    starts_at = Column(DateTime(timezone=True), nullable=False)
    ends_at = Column(DateTime(timezone=True), nullable=False)
    purpose = Column(String(200), nullable=False, default="")
    status = Column(String(20), nullable=False, default="pending")
    decided_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    decision_note = Column(String(300), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (Index("ix_campus_booking_room_time", "room_id", "starts_at", "ends_at"),)


class CampusInvigilation(Base):
    __tablename__ = "campus_invigilation"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    paper_id = Column(Integer, ForeignKey("campus_exam_papers.id"), nullable=False, index=True)
    member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    hall = Column(String(80), nullable=False, default="")
    reporting_at = Column(DateTime(timezone=True), nullable=False)
    __table_args__ = (UniqueConstraint("paper_id", "member_id", name="uq_campus_invigilation"),)


class CampusStaffProfile(Base):
    """Staff details the shared `users` / `institution_members` rows do not hold."""
    __tablename__ = "campus_staff_profiles"
    member_id = Column(Integer, ForeignKey("institution_members.id"), primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    employee_id = Column(String(40), nullable=False, default="")
    designation = Column(String(80), nullable=False, default="")
    phone = Column(String(30), nullable=False, default="")
    office_hours = Column(String(200), nullable=False, default="")
    notify_email = Column(Boolean, nullable=False, default=True)
    notify_push = Column(Boolean, nullable=False, default=True)
    notify_digest = Column(Boolean, nullable=False, default=False)
    # Phase A1 (admin people): department, type, role key, workload and lifecycle.
    department_id = Column(Integer, nullable=True)
    staff_type = Column(String(14), nullable=False, default="TEACHING")
    role_key = Column(String(30), nullable=False, default="")
    assigned_course_ids = Column(JSON, nullable=True)
    max_weekly_hours = Column(Integer, nullable=False, default=0)
    status = Column(String(10), nullable=False, default="ACTIVE")


class CampusLeaveHandover(Base):
    """A teacher's proposed substitute for one class, stored until the leave is approved."""
    __tablename__ = "campus_leave_handovers"
    id = Column(Integer, primary_key=True)
    leave_id = Column(Integer, ForeignKey("campus_leave_requests.id"), nullable=False, index=True)
    event_id = Column(Integer, ForeignKey("campus_events.id"), nullable=False)
    proposed_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False)
    __table_args__ = (UniqueConstraint("leave_id", "event_id", name="uq_campus_leave_handover"),)


class CampusLectureLog(Base):
    """What a teacher taught in a session, optionally tied to a syllabus unit (Phase TC6)."""
    __tablename__ = "campus_lecture_logs"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    teacher_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("campus_learning_courses.id"), nullable=False, index=True)
    batch_id = Column(Integer, ForeignKey("institution_batches.id"), nullable=False, index=True)
    day = Column(Date, nullable=False)
    unit_id = Column(Integer, ForeignKey("campus_syllabus_units.id"), nullable=True)
    topic_covered = Column(String(300), nullable=False)
    delivery_mode = Column(String(12), nullable=False, default="LECTURE")
    notes = Column(Text, nullable=False, default="")
    unit_completed = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
