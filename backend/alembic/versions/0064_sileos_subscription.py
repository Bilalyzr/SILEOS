"""SILEOS subscription control: plan columns, override campus, SaaS invoices, per-campus role limits.

Revision ID: 0064
Revises: 0063

Safe to run twice.
"""

from alembic import op


revision = "0064"
down_revision = "0063"
branch_labels = None
depends_on = None

COLUMNS = (("gov_subscription_plans", "tier VARCHAR(12)"), ("gov_subscription_plans", "price NUMERIC(13,2)"),
           ("gov_subscription_plans", "grace_ends_on DATE"), ("gov_subscription_plans", "primary_admin_id INTEGER"),
           ("gov_override_logs", "institution_id INTEGER"))


def upgrade():
    from app.core.database import Base
    import app.models  # noqa: F401

    Base.metadata.create_all(bind=op.get_bind(), tables=[Base.metadata.tables[t] for t in ("gov_saas_invoices", "gov_campus_role_permissions")])
    if op.get_bind().dialect.name == "postgresql":
        for table, column in COLUMNS:
            op.execute(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {column}")


def downgrade():
    op.drop_table("gov_saas_invoices")
    op.drop_table("gov_campus_role_permissions")
