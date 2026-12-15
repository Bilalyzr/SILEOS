"""Rider self-service requests (Phase T5): stop changes and cancellations
raised from the student transport portal, triaged by transport management."""

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text, func

from app.core.database import Base


class CampusTransportRiderRequest(Base):
    __tablename__ = "campus_transport_rider_requests"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    request_type = Column(String(20), nullable=False, default="stop_change")  # stop_change | cancellation
    note = Column(Text, nullable=False, default="")
    status = Column(String(16), nullable=False, default="pending")  # pending | approved | rejected
    resolution_note = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    resolved_at = Column(DateTime(timezone=True), nullable=True)
