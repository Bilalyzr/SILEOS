"""Teacher lecture log table (Phase TC6).

Revision ID: 0062
Revises: 0061

Additive only. Safe to run twice.
"""

from alembic import op


revision = "0062"
down_revision = "0061"
branch_labels = None
depends_on = None


def upgrade():
    from app.core.database import Base
    import app.models  # noqa: F401

    Base.metadata.create_all(bind=op.get_bind(), tables=[Base.metadata.tables["campus_lecture_logs"]])


def downgrade():
    op.drop_table("campus_lecture_logs")
