"""Hostel: priced mess rebates (flat daily rate + Finance credit) and hostel applications.

Revision ID: 0059
Revises: 0058

Additive only: two tables, four columns on the rebates table. Safe to run twice.
"""

from alembic import op
import sqlalchemy as sa


revision = "0059"
down_revision = "0058"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()
    if "campus_hostel_settings" not in tables:
        op.create_table(
            "campus_hostel_settings",
            sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), primary_key=True),
            sa.Column("mess_rate_per_day", sa.Numeric(13, 2), nullable=True),
        )
    have = {c["name"] for c in inspector.get_columns("campus_hostel_mess_rebates")}
    for name, column in [
        ("amount", sa.Column("amount", sa.Numeric(13, 2), nullable=True)),
        ("credited", sa.Column("credited", sa.Numeric(13, 2), nullable=True)),
        ("credit_status", sa.Column("credit_status", sa.String(16), nullable=False, server_default="none")),
        ("adjustment_id", sa.Column("adjustment_id", sa.Integer(), sa.ForeignKey("tuition_adjustments.id"), nullable=True)),
    ]:
        if name not in have:
            with op.batch_alter_table("campus_hostel_mess_rebates") as batch:
                batch.add_column(column)
    if "campus_hostel_applications" not in tables:
        op.create_table(
            "campus_hostel_applications",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), nullable=False, index=True),
            sa.Column("member_id", sa.Integer(), sa.ForeignKey("institution_members.id"), nullable=False, index=True),
            sa.Column("preferred_block_id", sa.Integer(), sa.ForeignKey("campus_hostel_blocks.id"), nullable=True),
            sa.Column("room_type", sa.String(10), nullable=False, server_default="any"),
            sa.Column("reason", sa.String(300), nullable=False, server_default=""),
            sa.Column("status", sa.String(12), nullable=False, server_default="pending", index=True),
            sa.Column("decided_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("decision_note", sa.String(300), nullable=False, server_default=""),
            sa.Column("allocation_id", sa.Integer(), sa.ForeignKey("campus_hostel_allocations.id"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )


def downgrade():
    bind = op.get_bind()
    tables = sa.inspect(bind).get_table_names()
    if "campus_hostel_applications" in tables:
        op.drop_table("campus_hostel_applications")
    if "campus_hostel_settings" in tables:
        op.drop_table("campus_hostel_settings")
    have = {c["name"] for c in sa.inspect(bind).get_columns("campus_hostel_mess_rebates")}
    for name in ("adjustment_id", "credit_status", "credited", "amount"):
        if name in have:
            with op.batch_alter_table("campus_hostel_mess_rebates") as batch:
                batch.drop_column(name)
