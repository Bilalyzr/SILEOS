"""Campus hostel: blocks, rooms, allocations, out-passes and visitors."""

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    UniqueConstraint,
    func,
    text,
)

from app.core.database import Base
from app.models.tuition import MONEY


ROOM_TYPES = ("single", "double", "triple", "dormitory")
# Block gender policy. "any" is the coed block; "staff" houses staff, not students.
BLOCK_GENDERS = ("any", "male", "female", "staff")
MEMBER_GENDERS = ("male", "female", "other")
AC_TYPES = ("non_ac", "ac")
BED_STATUSES = ("available", "occupied", "reserved", "maintenance")
ALLOCATION_STATUSES = ("active", "transferred", "vacated", "ended")  # "ended" is the pre-H1 spelling of vacated
# "returned" is the pre-H1 close of an approved pass that never went through the gate.
# "overdue" is never stored: it is derived from checked_out and the return time.
PASS_STATUSES = ("pending", "approved", "rejected", "checked_out", "checked_in", "returned", "overdue")
PASS_KINDS = ("outpass", "leave", "day_outing", "home_leave", "medical", "vacation")
ROLL_SESSIONS = ("morning", "evening", "night_curfew")
ROLL_STATUSES = ("present", "absent", "late", "on_leave", "sick_bay")
DIET_TYPES = ("veg", "non_veg", "special")
MEALS = ("breakfast", "lunch", "snacks", "dinner")
REBATE_STATUSES = ("pending", "approved", "rejected")
COMPLAINT_PRIORITIES = ("low", "medium", "high", "critical")
COMPLAINT_STATUSES = ("open", "assigned", "in_progress", "resolved", "closed")
SLA_HOURS = {"critical": 4, "high": 24, "medium": 72, "low": 168}


class CampusHostelBlock(Base):
    __tablename__ = "campus_hostel_blocks"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    warden_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=True)
    gender = Column(String(10), nullable=False, default="any")
    fee_amount = Column(MONEY, nullable=True)
    currency = Column(String(3), nullable=False, default="INR")
    fee_plan_id = Column(Integer, ForeignKey("tuition_fee_plans.id"), nullable=True)
    curfew_time = Column(String(5), nullable=True)  # "HH:MM", local to the campus
    total_floors = Column(Integer, nullable=True)
    active = Column(Boolean, nullable=False, default=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    __table_args__ = (UniqueConstraint("institution_id", "name", name="uq_campus_hostel_block"),)


class CampusHostelRoom(Base):
    __tablename__ = "campus_hostel_rooms"
    id = Column(Integer, primary_key=True)
    block_id = Column(Integer, ForeignKey("campus_hostel_blocks.id"), nullable=False, index=True)
    number = Column(String(20), nullable=False)
    floor = Column(String(20), nullable=False, default="")
    room_type = Column(String(20), nullable=False, default="double")
    capacity = Column(Integer, nullable=False, default=2)
    ac_type = Column(String(10), nullable=False, default="non_ac", server_default="non_ac")
    fee_plan_id = Column(Integer, ForeignKey("tuition_fee_plans.id"), nullable=True)  # room-level fee tier
    amenities = Column(JSON, nullable=True)
    active = Column(Boolean, nullable=False, default=True)
    __table_args__ = (UniqueConstraint("block_id", "number", name="uq_campus_hostel_room"),)


class CampusHostelAllocation(Base):
    __tablename__ = "campus_hostel_allocations"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    room_id = Column(Integer, ForeignKey("campus_hostel_rooms.id"), nullable=False, index=True)
    member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False)
    fee_assignment_id = Column(Integer, ForeignKey("tuition_fee_assignments.id"), nullable=True)
    bed_id = Column(Integer, ForeignKey("campus_hostel_beds.id", use_alter=True, name="fk_allocation_bed"), nullable=True)
    security_deposit = Column(MONEY, nullable=True)
    handover_items = Column(JSON, nullable=True)
    status = Column(String(20), nullable=False, default="active")
    checked_in_on = Column(Date, nullable=False)
    checked_out_on = Column(Date, nullable=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (
        Index("ix_campus_hostel_allocations_member_status", "member_id", "status"),
        # The database refuses a double booking even if the application is bypassed.
        Index("uq_hostel_active_bed", "bed_id", unique=True,
              sqlite_where=text("status = 'active' AND bed_id IS NOT NULL"),
              postgresql_where=text("status = 'active' AND bed_id IS NOT NULL")),
        Index("uq_hostel_active_member", "member_id", unique=True,
              sqlite_where=text("status = 'active'"), postgresql_where=text("status = 'active'")),
    )


class CampusHostelPass(Base):
    __tablename__ = "campus_hostel_passes"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    kind = Column(String(20), nullable=False, default="outpass")
    reason = Column(String(500), nullable=False, default="")
    leaves_at = Column(DateTime(timezone=True), nullable=False)
    returns_at = Column(DateTime(timezone=True), nullable=False)
    status = Column(String(20), nullable=False, default="pending", index=True)
    decided_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    decided_at = Column(DateTime(timezone=True), nullable=True)
    decision_note = Column(String(500), nullable=False, default="")
    returned_at = Column(DateTime(timezone=True), nullable=True)
    destination = Column(String(200), nullable=False, default="", server_default="")
    guardian_verified = Column(Boolean, nullable=False, default=False, server_default="false")
    guardian_verified_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    guardian_verified_at = Column(DateTime(timezone=True), nullable=True)
    guardian_decision = Column(String(10), nullable=False, default="", server_default="")  # "" | VERIFIED | DECLINED, set by the guardian
    guardian_decision_reason = Column(String(500), nullable=False, default="", server_default="")
    actual_out_at = Column(DateTime(timezone=True), nullable=True)
    actual_in_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class CampusHostelVisitor(Base):
    __tablename__ = "campus_hostel_visitors"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    visitor_name = Column(String(120), nullable=False)
    relation = Column(String(60), nullable=False, default="")
    phone = Column(String(20), nullable=False, default="")
    id_proof_type = Column(String(30), nullable=False, default="", server_default="")
    checked_in_at = Column(DateTime(timezone=True), nullable=False, index=True)
    checked_out_at = Column(DateTime(timezone=True), nullable=True)
    recorded_by = Column(Integer, ForeignKey("users.id"), nullable=False)


class CampusHostelComplaint(Base):
    __tablename__ = "campus_hostel_complaints"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    category = Column(String(40), nullable=False)
    title = Column(String(160), nullable=False)
    description = Column(String(1000), nullable=False, default="")
    priority = Column(String(10), nullable=False, default="medium")
    room_id = Column(Integer, ForeignKey("campus_hostel_rooms.id"), nullable=True)
    bed_id = Column(Integer, nullable=True)
    raised_by_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=True)  # empty: raised by the Superadmin
    assigned_to_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=True)
    status = Column(String(20), nullable=False, default="open", index=True)
    sla_due_at = Column(DateTime(timezone=True), nullable=False)
    resolved_at = Column(DateTime(timezone=True), nullable=True)
    resolution_note = Column(String(500), nullable=False, default="")
    blocks_bed = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class CampusHostelBed(Base):
    __tablename__ = "campus_hostel_beds"
    id = Column(Integer, primary_key=True)
    room_id = Column(Integer, ForeignKey("campus_hostel_rooms.id"), nullable=False, index=True)
    bed_code = Column(String(20), nullable=False)
    status = Column(String(20), nullable=False, default="available")
    current_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=True)
    maintenance_complaint_id = Column(Integer, ForeignKey("campus_hostel_complaints.id"), nullable=True)
    __table_args__ = (UniqueConstraint("room_id", "bed_code", name="uq_campus_hostel_bed"),)


class CampusHostelClearance(Base):
    """The checkout checklist. Dues are read from Finance when it is saved and again at checkout."""

    __tablename__ = "campus_hostel_clearances"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    allocation_id = Column(Integer, ForeignKey("campus_hostel_allocations.id"), nullable=False, unique=True)
    key_returned = Column(Boolean, nullable=False, default=False)
    room_inspected = Column(Boolean, nullable=False, default=False)
    damage_charges = Column(MONEY, nullable=False, default=0)
    damage_settled = Column(Boolean, nullable=False, default=False)
    finance_dues_cleared = Column(Boolean, nullable=False, default=False)
    dues_balance = Column(MONEY, nullable=False, default=0)
    note = Column(String(500), nullable=False, default="")
    cleared_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    vacated_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class CampusHostelTransfer(Base):
    __tablename__ = "campus_hostel_transfers"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    from_allocation_id = Column(Integer, ForeignKey("campus_hostel_allocations.id"), nullable=False)
    to_allocation_id = Column(Integer, ForeignKey("campus_hostel_allocations.id"), nullable=False)
    from_bed_id = Column(Integer, nullable=True)
    to_bed_id = Column(Integer, nullable=False)
    reason = Column(String(300), nullable=False, default="")
    transferred_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class CampusHostelRollCall(Base):
    __tablename__ = "campus_hostel_roll_calls"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    block_id = Column(Integer, ForeignKey("campus_hostel_blocks.id"), nullable=False, index=True)
    call_date = Column(Date, nullable=False)
    session_type = Column(String(20), nullable=False)
    locked_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    locked_at = Column(DateTime(timezone=True), nullable=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (UniqueConstraint("block_id", "call_date", "session_type", name="uq_campus_hostel_roll_call"),)


class CampusHostelRollCallEntry(Base):
    __tablename__ = "campus_hostel_roll_call_entries"
    id = Column(Integer, primary_key=True)
    roll_call_id = Column(Integer, ForeignKey("campus_hostel_roll_calls.id"), nullable=False, index=True)
    member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False)
    status = Column(String(12), nullable=False)
    remarks = Column(String(300), nullable=False, default="")
    auto = Column(Boolean, nullable=False, default=False)  # set by the gate-pass sync, not by the warden
    __table_args__ = (UniqueConstraint("roll_call_id", "member_id", name="uq_campus_hostel_roll_entry"),)


class CampusHostelMessMenu(Base):
    __tablename__ = "campus_hostel_mess_menus"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    day_of_week = Column(Integer, nullable=False)  # 0 = Monday
    breakfast = Column(String(300), nullable=False, default="")
    lunch = Column(String(300), nullable=False, default="")
    snacks = Column(String(300), nullable=False, default="")
    dinner = Column(String(300), nullable=False, default="")
    __table_args__ = (UniqueConstraint("institution_id", "day_of_week", name="uq_campus_hostel_menu_day"),)


class CampusHostelMealPlan(Base):
    __tablename__ = "campus_hostel_meal_plans"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False)
    diet_type = Column(String(10), nullable=False, default="veg")
    note = Column(String(200), nullable=False, default="")
    active = Column(Boolean, nullable=False, default=True)
    __table_args__ = (UniqueConstraint("member_id", name="uq_campus_hostel_meal_plan"),)


class CampusHostelGuestMeal(Base):
    __tablename__ = "campus_hostel_guest_meals"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    block_id = Column(Integer, ForeignKey("campus_hostel_blocks.id"), nullable=True)
    meal_date = Column(Date, nullable=False, index=True)
    meal = Column(String(12), nullable=False)
    guests = Column(Integer, nullable=False, default=1)
    host_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=True)
    note = Column(String(200), nullable=False, default="")
    recorded_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class CampusHostelMessRebate(Base):
    __tablename__ = "campus_hostel_mess_rebates"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    from_date = Column(Date, nullable=False)
    to_date = Column(Date, nullable=False)
    reason = Column(String(300), nullable=False, default="")
    status = Column(String(12), nullable=False, default="pending", index=True)
    decided_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    decided_at = Column(DateTime(timezone=True), nullable=True)
    decision_note = Column(String(300), nullable=False, default="")
    # Set on approval: days x the flat mess rate, and what was actually credited to the hostel fee.
    amount = Column(MONEY, nullable=True)
    credited = Column(MONEY, nullable=True)
    credit_status = Column(String(16), nullable=False, default="none")  # none | posted | no_account | nothing_due
    adjustment_id = Column(Integer, ForeignKey("tuition_adjustments.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class CampusHostelSettings(Base):
    """Per-campus hostel settings. One row per institution."""

    __tablename__ = "campus_hostel_settings"
    institution_id = Column(Integer, ForeignKey("institutions.id"), primary_key=True)
    mess_rate_per_day = Column(MONEY, nullable=True)


class CampusHostelMessFeedback(Base):
    """A resident's 1-5 rating of one meal. One per resident, day and meal."""

    __tablename__ = "campus_hostel_mess_feedback"
    __table_args__ = (UniqueConstraint("member_id", "meal_date", "meal", name="uq_campus_hostel_feedback"),)
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    meal_date = Column(Date, nullable=False, index=True)
    meal = Column(String(12), nullable=False)
    rating = Column(Integer, nullable=False)
    comment = Column(String(300), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class CampusHostelApplication(Base):
    """A student's request for a hostel bed. Approval allocates the bed in the same transaction."""

    __tablename__ = "campus_hostel_applications"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    preferred_block_id = Column(Integer, ForeignKey("campus_hostel_blocks.id"), nullable=True)
    room_type = Column(String(10), nullable=False, default="any")  # any | single | shared
    reason = Column(String(300), nullable=False, default="")
    status = Column(String(12), nullable=False, default="pending", index=True)  # pending | approved | rejected | withdrawn
    decided_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    decided_at = Column(DateTime(timezone=True), nullable=True)
    decision_note = Column(String(300), nullable=False, default="")
    allocation_id = Column(Integer, ForeignKey("campus_hostel_allocations.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
