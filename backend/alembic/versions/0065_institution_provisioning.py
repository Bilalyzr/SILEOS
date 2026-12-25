"""Institution provisioning: per-campus quotas, onboarding fields and their values.

Revision ID: 0065
Revises: 0064
"""
from alembic import op
import sqlalchemy as sa

revision = "0065"
down_revision = "0064"
branch_labels = None
depends_on = None

PLAN = [("max_members", sa.Integer()), ("max_batches", sa.Integer()), ("max_courses", sa.Integer()), ("max_campuses", sa.Integer()),
        ("plan_preset", sa.String(12)), ("is_customized", sa.Boolean()), ("currency", sa.String(3)), ("start_date", sa.Date()), ("notes", sa.String(500))]
EXTRA = [("profile", sa.JSON()), ("custom_attributes", sa.JSON())]


def upgrade():
    inspector = sa.inspect(op.get_bind())
    for table, columns in (("gov_subscription_plans", PLAN), ("gov_institution_extras", EXTRA)):
        have = {c["name"] for c in inspector.get_columns(table)}
        for name, kind in columns:
            if name not in have:
                op.add_column(table, sa.Column(name, kind, nullable=True))
    if not inspector.has_table("gov_custom_fields"):
        op.create_table(
            "gov_custom_fields", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("key", sa.String(40), nullable=False, unique=True),
            sa.Column("label", sa.String(80), nullable=False), sa.Column("field_type", sa.String(8), nullable=False),
            sa.Column("options", sa.JSON(), nullable=False), sa.Column("required", sa.Boolean(), nullable=False),
            sa.Column("default_value", sa.String(500), nullable=True), sa.Column("applies_to", sa.JSON(), nullable=False),
            sa.Column("position", sa.Integer(), nullable=False), sa.Column("archived", sa.Boolean(), nullable=False))


def downgrade():
    op.drop_table("gov_custom_fields")
    for table, columns in (("gov_subscription_plans", PLAN), ("gov_institution_extras", EXTRA)):
        for name, _ in columns:
            op.drop_column(table, name)
