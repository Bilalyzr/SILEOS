"""Campus Superadmin governance tables (Phase SA1), the append-only audit guard and the last-Superadmin guard."""
from fastapi import HTTPException
from sqlalchemy import (JSON, Boolean, Column, Date, DateTime, Integer, String, Text, UniqueConstraint, Numeric, event, func, select)
from sqlalchemy.orm import Session

from app.core.database import Base
from app.core.governance_roles import CAMPUS_SUPERADMIN_ROLES, normalize_role
from app.models.user import User

_now = func.now


class GovSubscriptionPlan(Base):
    __tablename__ = "gov_subscription_plans"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, nullable=False, unique=True)
    plan_name = Column(String(80), nullable=False, default="Starter")
    billing_cycle = Column(String(10), nullable=False, default="ANNUAL")
    status = Column(String(10), nullable=False, default="ACTIVE")
    renewal_date = Column(Date, nullable=True)
    max_students = Column(Integer, nullable=True)
    max_staff = Column(Integer, nullable=True)
    max_storage_gb = Column(Integer, nullable=True)
    max_monthly_sms = Column(Integer, nullable=True)
    max_api_calls = Column(Integer, nullable=True)
    tier = Column(String(12), nullable=True)  # set by the platform owner; overrides self-serve billing
    price = Column(Numeric(13, 2), nullable=True)  # recurring value per billing cycle
    grace_ends_on = Column(Date, nullable=True)
    primary_admin_id = Column(Integer, nullable=True)
    # Institution provisioning: per-campus quotas (NULL means the tier's default) and billing terms.
    max_members = Column(Integer, nullable=True)
    max_batches = Column(Integer, nullable=True)
    max_courses = Column(Integer, nullable=True)
    max_campuses = Column(Integer, nullable=True)
    plan_preset = Column(String(12), nullable=True)
    is_customized = Column(Boolean, nullable=True, default=False)
    currency = Column(String(3), nullable=True)
    start_date = Column(Date, nullable=True)
    notes = Column(String(500), nullable=True)


class GovFeatureFlag(Base):
    __tablename__ = "gov_feature_flags"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, nullable=False, index=True)
    module_key = Column(String(24), nullable=False)
    enabled = Column(Boolean, nullable=False, default=True)
    updated_by = Column(Integer, nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=_now())
    __table_args__ = (UniqueConstraint("institution_id", "module_key", name="uq_gov_flag"),)


class GovIntegration(Base):
    __tablename__ = "gov_integrations"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, nullable=False, index=True)
    provider_type = Column(String(20), nullable=False)
    provider_name = Column(String(80), nullable=False)
    is_enabled = Column(Boolean, nullable=False, default=False)
    public_config = Column(JSON, nullable=False, default=dict)
    secret_encrypted = Column(Text, nullable=True)
    secret_last4 = Column(String(4), nullable=True)
    last_tested_at = Column(DateTime(timezone=True), nullable=True)
    last_test_status = Column(String(10), nullable=False, default="UNTESTED")
    last_test_error = Column(String(250), nullable=True)


class GovApiKey(Base):
    __tablename__ = "gov_api_keys"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, nullable=False, index=True)
    name = Column(String(80), nullable=False)
    prefix = Column(String(16), nullable=False)
    key_hash = Column(String(64), nullable=False, unique=True)
    scopes = Column(JSON, nullable=False, default=list)
    created_by = Column(Integer, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=_now())
    last_used_at = Column(DateTime(timezone=True), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    status = Column(String(10), nullable=False, default="ACTIVE")


class GovWebhook(Base):
    __tablename__ = "gov_webhooks"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, nullable=False, index=True)
    url = Column(String(500), nullable=False)
    events = Column(JSON, nullable=False, default=list)
    is_active = Column(Boolean, nullable=False, default=True)
    last_delivery_status = Column(String(20), nullable=False, default="NEVER")
    failure_count = Column(Integer, nullable=False, default=0)


class GovSecurityPolicy(Base):
    """One row (id=1): platform-wide."""
    __tablename__ = "gov_security_policy"
    id = Column(Integer, primary_key=True)
    min_password_length = Column(Integer, nullable=False, default=8)
    require_special_char = Column(Boolean, nullable=False, default=False)
    session_timeout_minutes = Column(Integer, nullable=False, default=480)
    max_failed_logins = Column(Integer, nullable=False, default=5)
    maintenance_enabled = Column(Boolean, nullable=False, default=False)
    maintenance_message = Column(String(300), nullable=False, default="")
    estimated_return_at = Column(DateTime(timezone=True), nullable=True)
    updated_by = Column(Integer, nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=_now())


class GovUserSession(Base):
    __tablename__ = "gov_user_sessions"
    session_id = Column(String(64), primary_key=True)
    user_id = Column(Integer, nullable=False, index=True)
    ip_address = Column(String(64), nullable=False, default="")
    user_agent = Column(String(300), nullable=False, default="")
    last_active_at = Column(DateTime(timezone=True), nullable=False, server_default=_now(), index=True)
    revoked_at = Column(DateTime(timezone=True), nullable=True)


class GovAuditLog(Base):
    """Append only: no update or delete, in the ORM here and by a database trigger on Postgres."""
    __tablename__ = "gov_audit_logs"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, nullable=True, index=True)
    actor_id = Column(Integer, nullable=True, index=True)
    actor_name = Column(String(250), nullable=False, default="")
    actor_role = Column(String(50), nullable=False, default="")
    module = Column(String(12), nullable=False, index=True)
    action = Column(String(80), nullable=False, index=True)
    severity = Column(String(8), nullable=False, default="INFO", index=True)
    target_type = Column(String(40), nullable=False, default="")
    target_id = Column(String(64), nullable=False, default="")
    target_label = Column(String(250), nullable=False, default="")
    before_summary = Column(Text, nullable=True)
    after_summary = Column(Text, nullable=True)
    reason = Column(String(500), nullable=True)
    ip_address = Column(String(64), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=_now(), index=True)


class GovOverrideLog(Base):
    __tablename__ = "gov_override_logs"
    id = Column(Integer, primary_key=True)
    override_type = Column(String(24), nullable=False)
    target_id = Column(String(64), nullable=False, default="")
    reason = Column(String(500), nullable=False)
    executed_by = Column(Integer, nullable=False)
    executed_at = Column(DateTime(timezone=True), nullable=False, server_default=_now())
    status = Column(String(10), nullable=False, default="EXECUTED")
    institution_id = Column(Integer, nullable=True, index=True)


class GovInstitutionExtra(Base):
    """Profile fields the institutions table does not carry."""
    __tablename__ = "gov_institution_extras"
    institution_id = Column(Integer, primary_key=True, autoincrement=False)
    affiliation_no = Column(String(80), nullable=False, default="")
    official_seal_url = Column(String(500), nullable=False, default="")
    campuses = Column(JSON, nullable=False, default=list)
    profile = Column(JSON, nullable=True)  # website, accent colour, address parts and regional settings
    custom_attributes = Column(JSON, nullable=True)


class GovCustomField(Base):
    """An onboarding field the SILEOS Superadmin defined for new institutions."""
    __tablename__ = "gov_custom_fields"
    id = Column(Integer, primary_key=True)
    key = Column(String(40), nullable=False, unique=True)
    label = Column(String(80), nullable=False)
    field_type = Column(String(8), nullable=False)
    options = Column(JSON, nullable=False, default=list)
    required = Column(Boolean, nullable=False, default=False)
    default_value = Column(String(500), nullable=True)
    applies_to = Column(JSON, nullable=False, default=list)  # institution types; empty means all
    position = Column(Integer, nullable=False, default=0)
    archived = Column(Boolean, nullable=False, default=False)


class GovBackupSnapshot(Base):
    __tablename__ = "gov_backup_snapshots"
    id = Column(Integer, primary_key=True)
    type = Column(String(10), nullable=False, default="SCHEDULED")
    size_mb = Column(Integer, nullable=False, default=0)
    status = Column(String(10), nullable=False, default="COMPLETED")
    created_by = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=_now())
    download_token = Column(String(64), nullable=True)


class GovRolePermission(Base):
    """Permissions switched OFF for a role. The defaults live in code; this can only take away."""
    __tablename__ = "gov_role_permissions"
    role_key = Column(String(20), primary_key=True)
    revoked = Column(JSON, nullable=False, default=list)
    updated_by = Column(Integer, nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=_now())


class GovDailyActivity(Base):
    """One row per signed-in account per day: the history behind the logins and API traffic chart."""
    __tablename__ = "gov_daily_activity"
    id = Column(Integer, primary_key=True)
    day = Column(Date, nullable=False, index=True)
    user_id = Column(Integer, nullable=False, index=True)
    requests = Column(Integer, nullable=False, default=0)
    __table_args__ = (UniqueConstraint("day", "user_id", name="uq_gov_daily_activity"),)


class GovPeriodLock(Base):
    """A completed term or academic year that may no longer be edited."""
    __tablename__ = "gov_period_locks"
    id = Column(Integer, primary_key=True)
    kind = Column(String(8), nullable=False)  # term | year
    period_id = Column(Integer, nullable=False)
    institution_id = Column(Integer, nullable=False, index=True)
    locked_by = Column(Integer, nullable=False)
    locked_at = Column(DateTime(timezone=True), server_default=_now())
    __table_args__ = (UniqueConstraint("kind", "period_id", name="uq_gov_period_lock"),)


# ------------------------------------------------------------ append-only audit
def _refuse(*_args):
    raise RuntimeError("The system audit log is append only.")


event.listen(GovAuditLog, "before_update", _refuse)
event.listen(GovAuditLog, "before_delete", _refuse)


@event.listens_for(Session, "do_orm_execute")
def _no_bulk_audit_changes(state):
    if (state.is_update or state.is_delete) and state.bind_mapper is not None and state.bind_mapper.class_ is GovAuditLog:
        _refuse()


# ------------------------------------------------------------ last Superadmin
def _is_super(role, active) -> bool:
    return bool(active) and normalize_role(role) in CAMPUS_SUPERADMIN_ROLES


@event.listens_for(Session, "before_flush")
def _keep_one_superadmin(session, _context, _instances):
    """No ORM change may leave the campus without an active Superadmin (demote, deactivate or delete)."""
    leaving = []
    for obj, deleted in [(o, True) for o in session.deleted] + [(o, False) for o in session.dirty]:
        if not isinstance(obj, User) or obj.id is None:
            continue
        with session.no_autoflush:
            before = session.execute(select(User.role, User.is_active).where(User.id == obj.id)).first()
        if before and _is_super(*before) and (deleted or not _is_super(obj.role, obj.is_active)):
            leaving.append(obj.id)
    if not leaving:
        return
    with session.no_autoflush:
        rows = session.execute(select(User.id, User.role, User.is_active).where(User.id.notin_(leaving), User.role.ilike("%super%"))).all()
    if not any(_is_super(r.role, r.is_active) for r in rows):
        raise HTTPException(409, "This is the last active Superadmin account. Add another before changing it.")


# ------------------------------------------------------------ locked terms and years
_PERIOD_MODELS = {"CampusTerm", "CampusAcademicYear", "CampusExam", "CampusExamPaper", "CampusExamMark", "CampusAttendance"}


def _term_of(session, obj):
    """The term an exam, paper or mark belongs to."""
    from app.models.campus_exams import CampusExam, CampusExamPaper

    name = type(obj).__name__
    if name == "CampusExamMark":
        obj = session.get(CampusExamPaper, obj.paper_id)
        name = "CampusExamPaper"
    if obj is not None and name == "CampusExamPaper":
        obj = session.get(CampusExam, obj.exam_id)
    return obj.term_id if obj is not None else None


@event.listens_for(Session, "before_flush")
def _keep_locked_periods(session, _context, _instances):
    """A locked term or year, and the exams, marks and attendance inside a locked term, cannot be changed."""
    touched = [o for o in list(session.new) + list(session.deleted) + [d for d in session.dirty if session.is_modified(d)]
               if type(o).__name__ in _PERIOD_MODELS]
    if not touched:
        return
    with session.no_autoflush:
        locks = session.execute(select(GovPeriodLock.kind, GovPeriodLock.period_id)).all()
        if not locks:
            return
        years = {p for kind, p in locks if kind == "year"}
        terms = {p for kind, p in locks if kind == "term"}
        for obj in touched:
            name = type(obj).__name__
            if name == "CampusAcademicYear":
                locked = obj.id in years
            elif name == "CampusTerm":
                locked = obj.id in terms
            elif name == "CampusAttendance":
                locked = _attendance_locked(session, obj, terms)
            else:
                locked = _term_of(session, obj) in terms
            if locked:
                raise HTTPException(409, "This academic period is locked. A campus admin must unlock it first.")


def _attendance_locked(session, row, terms):
    from app.models.campus_operations import CampusTerm
    from app.models.institution import InstitutionBatch

    batch = session.get(InstitutionBatch, row.batch_id)
    return bool(batch) and session.execute(select(CampusTerm.id).where(
        CampusTerm.id.in_(terms or {0}), CampusTerm.institution_id == batch.institution_id,
        CampusTerm.starts_on <= row.day, CampusTerm.ends_on >= row.day)).first() is not None
