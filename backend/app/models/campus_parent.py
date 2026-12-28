"""Parent portal records: pickup people, PTM slots, parent message threads, notice acknowledgments and preferences."""
from sqlalchemy import JSON, Boolean, Column, Date, DateTime, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.sql import func

from app.core.database import Base


def _fk(target, **kw):
    return Column(Integer, ForeignKey(target), index=True, **kw)


class ParentPickupPerson(Base):
    """Someone a guardian allows to collect their child. Only the last four characters of the ID are ever stored."""

    __tablename__ = "campus_parent_pickup_persons"
    id = Column(Integer, primary_key=True)
    institution_id = _fk("institutions.id", nullable=False)
    parent_user_id = _fk("users.id", nullable=False)
    student_user_id = _fk("users.id", nullable=False)
    full_name = Column(String(120), nullable=False)
    relation = Column(String(60), nullable=False)
    phone = Column(String(20), nullable=False)
    id_proof_type = Column(String(30), nullable=False)
    id_proof_last4 = Column(String(4), nullable=False)
    photo_url = Column(String(500), nullable=True)
    status = Column(String(10), nullable=False, default="ACTIVE")
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class PtmSlot(Base):
    __tablename__ = "campus_ptm_slots"
    id = Column(Integer, primary_key=True)
    institution_id = _fk("institutions.id", nullable=False)
    teacher_user_id = _fk("users.id", nullable=False)
    teacher_name = Column(String(120), nullable=False)
    course_or_role = Column(String(120), nullable=False, default="")
    day = Column(Date, nullable=False)
    start_time = Column(String(5), nullable=False)  # HH:MM, campus time
    end_time = Column(String(5), nullable=False)
    mode = Column(String(10), nullable=False, default="IN_PERSON")
    room_or_link = Column(String(500), nullable=False, default="")
    status = Column(String(10), nullable=False, default="AVAILABLE")
    booked_by_parent_id = _fk("users.id", nullable=True)
    student_user_id = _fk("users.id", nullable=True)
    agenda = Column(String(500), nullable=False, default="")
    summary_notes = Column(Text, nullable=False, default="")
    __table_args__ = (UniqueConstraint("institution_id", "teacher_user_id", "day", "start_time", name="uq_campus_ptm_slot"),)


class ParentMessageThread(Base):
    __tablename__ = "campus_parent_threads"
    id = Column(Integer, primary_key=True)
    institution_id = _fk("institutions.id", nullable=False)
    parent_user_id = _fk("users.id", nullable=False)
    student_user_id = _fk("users.id", nullable=False)
    recipient_user_id = _fk("users.id", nullable=False)
    recipient_role = Column(String(10), nullable=False)  # TEACHER | HOSTEL | TRANSPORT | ADMIN
    subject = Column(String(160), nullable=False)
    status = Column(String(10), nullable=False, default="OPEN")
    last_message_at = Column(DateTime(timezone=True), nullable=False)


class ParentMessage(Base):
    __tablename__ = "campus_parent_messages"
    id = Column(Integer, primary_key=True)
    thread_id = _fk("campus_parent_threads.id", nullable=False)
    sender_user_id = _fk("users.id", nullable=False)
    sender_role = Column(String(10), nullable=False)
    body = Column(Text, nullable=False)
    is_read = Column(Boolean, nullable=False, default=False)  # read by the other side
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class ParentNoticeAck(Base):
    __tablename__ = "campus_parent_notice_acks"
    id = Column(Integer, primary_key=True)
    notice_id = _fk("campus_notices.id", nullable=False)
    parent_user_id = _fk("users.id", nullable=False)
    acknowledged_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (UniqueConstraint("notice_id", "parent_user_id", name="uq_campus_parent_notice_ack"),)


class ParentNotificationPrefs(Base):
    __tablename__ = "campus_parent_prefs"
    id = Column(Integer, primary_key=True)
    parent_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, unique=True)
    prefs = Column(JSON, nullable=False, default=dict)
