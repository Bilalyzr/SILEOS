"""3D model library (Phase 2 — type-driven tools, owner 2026-09-04).

`ThreeDModel` is one instructor-uploaded GLB file. `file_path` is PRIVATE
(relative to backend/three_d/, never nginx-served) and streams only through
the authenticated /file endpoint — same doctrine as ebooks. Attachable to
lessons of MP (meiporul) and UP (utporul) courses only; enforced in the
courses.py content resolver.
"""
from sqlalchemy import JSON, Boolean, Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.sql import func

from app.core.database import Base


class ThreeDModel(Base):
    __tablename__ = "three_d_models"

    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    file_path = Column(String(500), nullable=False)   # PRIVATE, relative path
    file_size_bytes = Column(Integer, default=0)
    format = Column(String(10), default="glb")        # glb only in Phase 2
    # Admin-shared library asset: visible in every instructor's picker and
    # attachable cross-owner (content libraries, 2026-09-05).
    tier_files = Column(JSON, nullable=True)   # {"T2": rel_path, "T3": rel_path} built by media_pipeline
    is_library = Column(Boolean, nullable=False, default=False, server_default="0")
    # Pricing (3D model pricing plan, 2026-12-02). Whole rupees, like ebooks and
    # courses. NULL or 0 = free. Only admin library models may carry a price
    # (validated in app.services.three_d_pricing). `campus_price_inr` is the
    # separate institution licence price. `is_for_sale` only controls whether
    # NEW purchases are open: unlisting never makes a paid model free.
    price_inr = Column(Integer, nullable=True)
    discount_price_inr = Column(Integer, nullable=True)
    campus_price_inr = Column(Integer, nullable=True)
    is_for_sale = Column(Boolean, nullable=False, default=False, server_default="0")
    # Public showroom collections (Meiporul AR gallery, 2026-12-02). Models
    # with a `collection` are listed by GET /three-d/gallery: a free model is
    # public showroom content, a paid one is gated by the normal pricing
    # access check. `category`/`description` are the gallery display copy.
    collection = Column(String(40), nullable=True, index=True)
    category = Column(String(60), nullable=True)
    description = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class ThreeDModelGrant(Base):
    """One user's access to one paid 3D model (one-time purchase, no expiry).
    order_id NULL = hand-grant by an admin; set = paid purchase (the money
    trail). A refund deletes the row. Mirrors EbookGrant."""
    __tablename__ = "three_d_model_grants"
    __table_args__ = (
        UniqueConstraint("model_id", "user_id", name="uq_three_d_model_grants_model_user"),
    )

    id = Column(Integer, primary_key=True, index=True)
    model_id = Column(Integer, ForeignKey("three_d_models.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=True)
    source = Column(String(16), nullable=False, default="purchase")  # purchase | admin
    granted_at = Column(DateTime(timezone=True), server_default=func.now())

    def __repr__(self):
        return f"<ThreeDModelGrant(model_id={self.model_id}, user_id={self.user_id}, source={self.source})>"
