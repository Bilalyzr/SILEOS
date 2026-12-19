"""Teacher operations: interventions, rooms and bookings, invigilation, staff profiles, leave handover.

Revision ID: 0061
Revises: 0060

Additive only. Safe to run twice. (The dev database is created with create_all + ensure_schema.)
"""

from alembic import op
import sqlalchemy as sa


revision = "0061"
down_revision = "0060"
branch_labels = None
depends_on = None


def _add(inspector, table, name, column):
    if name not in {c["name"] for c in inspector.get_columns(table)}:
        op.add_column(table, column)


def upgrade():
    from app.core.database import Base
    import app.models  # noqa: F401

    bind = op.get_bind()
    Base.metadata.create_all(
        bind=bind,
        tables=[Base.metadata.tables[n] for n in (
            "campus_interventions", "campus_rooms", "campus_room_bookings", "campus_invigilation",
            "campus_staff_profiles", "campus_leave_handovers")],
    )
    insp = sa.inspect(bind)
    _add(insp, "campus_exam_papers", "locked_at", sa.Column("locked_at", sa.DateTime(timezone=True), nullable=True))
    _add(insp, "campus_exam_papers", "locked_by", sa.Column("locked_by", sa.Integer(), nullable=True))
    _add(insp, "campus_announcements", "priority", sa.Column("priority", sa.String(20), nullable=False, server_default="NORMAL"))
    _add(insp, "campus_announcements", "course_id", sa.Column("course_id", sa.Integer(), nullable=True))
    _add(insp, "campus_announcements", "attachment_url", sa.Column("attachment_url", sa.String(500), nullable=True))
    _add(insp, "exam_reeval_requests", "revised_marks", sa.Column("revised_marks", sa.Float(), nullable=True))


def downgrade():
    pass
