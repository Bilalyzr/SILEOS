"""Hostel mess feedback: a resident's 1-5 rating of a meal.

Revision ID: 0058
Revises: 0057

Additive only: one new table.
"""

from alembic import op
import sqlalchemy as sa


revision = "0058"
down_revision = "0057"
branch_labels = None
depends_on = None


def upgrade():
    if "campus_hostel_mess_feedback" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "campus_hostel_mess_feedback",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), nullable=False, index=True),
        sa.Column("member_id", sa.Integer(), sa.ForeignKey("institution_members.id"), nullable=False, index=True),
        sa.Column("meal_date", sa.Date(), nullable=False, index=True),
        sa.Column("meal", sa.String(12), nullable=False),
        sa.Column("rating", sa.Integer(), nullable=False),
        sa.Column("comment", sa.String(300), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint("member_id", "meal_date", "meal", name="uq_campus_hostel_feedback"),
    )


def downgrade():
    op.drop_table("campus_hostel_mess_feedback")
