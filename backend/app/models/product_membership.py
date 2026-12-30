"""Which SILEOS product(s) an account may sign in to (Campus OS, SashaLMS).

A row records or overrides a membership; accounts without one are still resolved from their role
and institution membership (services/product_scope.py), so nobody is locked out by a missing row.
"""
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.sql import func

from app.core.database import Base


class ProductMembership(Base):
    __tablename__ = "product_memberships"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    product = Column(String(16), nullable=False)  # CAMPUS_OS | SASHALMS
    role = Column(String(50), nullable=False)
    institution_id = Column(Integer, ForeignKey("institutions.id", ondelete="SET NULL"), nullable=True)
    status = Column(String(12), nullable=False, default="ACTIVE")  # ACTIVE | INVITED | SUSPENDED
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (UniqueConstraint("user_id", "product", name="uq_product_membership"),)
