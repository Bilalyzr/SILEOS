"""SILEOS platform billing (Phase SA7): SaaS invoices, and one campus's own role limits."""
from sqlalchemy import JSON, Column, Date, DateTime, Integer, Numeric, String, UniqueConstraint, func

from app.core.database import Base


class GovSaasInvoice(Base):
    __tablename__ = "gov_saas_invoices"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, nullable=False, index=True)
    number = Column(String(32), nullable=False, unique=True)
    period_start = Column(Date, nullable=False)
    period_end = Column(Date, nullable=False)
    amount = Column(Numeric(13, 2), nullable=False)
    currency = Column(String(3), nullable=False, default="INR")
    status = Column(String(8), nullable=False, default="DUE")  # DUE | PAID | VOID
    issued_at = Column(DateTime(timezone=True), server_default=func.now())
    paid_at = Column(DateTime(timezone=True), nullable=True)
    created_by = Column(Integer, nullable=False)


class GovCampusRolePermission(Base):
    """Permissions a campus admin switched off for a role on their own campus. Adds to the platform-wide limits."""
    __tablename__ = "gov_campus_role_permissions"
    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, nullable=False, index=True)
    role_key = Column(String(20), nullable=False)
    revoked = Column(JSON, nullable=False, default=list)
    updated_by = Column(Integer, nullable=True)
    __table_args__ = (UniqueConstraint("institution_id", "role_key", name="uq_gov_campus_role"),)
