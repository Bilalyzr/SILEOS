"""Assignable work items for the role-aware campus Today view."""

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.sql import func

from app.core.database import Base


class CampusActionItem(Base):
    __tablename__ = "campus_action_items"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    kind = Column(String(30), nullable=False, default="task")
    title = Column(String(180), nullable=False)
    detail = Column(Text, nullable=False, default="")
    priority = Column(String(16), nullable=False, default="normal", index=True)
    status = Column(String(20), nullable=False, default="open", index=True)
    assigned_member_id = Column(Integer, ForeignKey("institution_members.id"), index=True)
    due_at = Column(DateTime(timezone=True), index=True)
    action_url = Column(String(500), nullable=False, default="")
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    completed_at = Column(DateTime(timezone=True))
    snoozed_until = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    updated_at = Column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )



class CampusSavedView(Base):
    """A named set of filters for one campus page. `query` is the page's own query string
    (for example `status=approved&q=raj`), so opening a view is opening that page with it."""

    __tablename__ = "campus_saved_views"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    page = Column(String(40), nullable=False)
    name = Column(String(60), nullable=False)
    query = Column(String(400), nullable=False, default="")
    shared = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    __table_args__ = (
        UniqueConstraint("institution_id", "user_id", "page", "name", name="uq_campus_saved_view"),
    )


class CampusReportSchedule(Base):
    """A fee report mailed on a timer to named campus members. `recipient_ids` are member ids,
    stored comma-separated, and are checked again every time the report is sent."""

    __tablename__ = "campus_report_schedules"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    report = Column(String(20), nullable=False)
    frequency = Column(String(10), nullable=False)
    fmt = Column(String(5), nullable=False, default="xlsx")
    recipient_ids = Column(String(120), nullable=False, default="")
    active = Column(Boolean, nullable=False, default=True)
    next_run_at = Column(DateTime(timezone=True), nullable=False, index=True)
    last_run_at = Column(DateTime(timezone=True))
    last_status = Column(String(10), nullable=False, default="")
    last_note = Column(String(250), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
