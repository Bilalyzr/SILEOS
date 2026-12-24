"""A hostel complaint raised by the Superadmin has no staff member behind it.

Revision ID: 0063
Revises: 0062

Safe to run twice.
"""

from alembic import op


revision = "0063"
down_revision = "0062"
branch_labels = None
depends_on = None


def upgrade():
    if op.get_bind().dialect.name == "postgresql":
        op.execute("ALTER TABLE campus_hostel_complaints ALTER COLUMN raised_by_member_id DROP NOT NULL")


def downgrade():
    pass  # rows with no member may exist
