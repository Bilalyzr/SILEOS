"""Parent portal: guardian link flags, gate pass consent and parent communication tables.

Revision ID: 0066
Revises: 0065
"""
from alembic import op
import sqlalchemy as sa

from app.models import campus_parent

revision = "0066"
down_revision = "0065"
branch_labels = None
depends_on = None

COLUMNS = {
    "parent_students": [("relation", sa.String(8), "GUARDIAN"), ("is_primary_contact", sa.Boolean(), sa.false()),
                        ("can_approve_gate_pass", sa.Boolean(), sa.false()), ("can_pay_fees", sa.Boolean(), sa.true()), ("status", sa.String(8), "ACTIVE")],
    "campus_hostel_passes": [("guardian_decision", sa.String(10), ""), ("guardian_decision_reason", sa.String(500), "")],
}
TABLES = [campus_parent.ParentPickupPerson, campus_parent.PtmSlot, campus_parent.ParentMessageThread, campus_parent.ParentMessage,
          campus_parent.ParentNoticeAck, campus_parent.ParentNotificationPrefs]


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for table, columns in COLUMNS.items():
        have = {c["name"] for c in inspector.get_columns(table)}
        for name, kind, default in columns:
            if name not in have:
                op.add_column(table, sa.Column(name, kind, nullable=False, server_default=default))
    for model in TABLES:
        model.__table__.create(bind, checkfirst=True)


def downgrade():
    for model in reversed(TABLES):
        model.__table__.drop(op.get_bind(), checkfirst=True)
    for table, columns in COLUMNS.items():
        for name, _, _default in columns:
            op.drop_column(table, name)
