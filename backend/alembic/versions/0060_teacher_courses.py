"""Teacher courses workspace: syllabus units, material publishing, assignment lifecycle.

Revision ID: 0060
Revises: 0059

Additive only. Safe to run twice.
"""

from alembic import op
import sqlalchemy as sa


revision = "0060"
down_revision = "0059"
branch_labels = None
depends_on = None


def _cols(inspector, table):
    return {c["name"] for c in inspector.get_columns(table)}


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "campus_syllabus_units" not in inspector.get_table_names():
        op.create_table(
            "campus_syllabus_units",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), nullable=False, index=True),
            sa.Column("course_id", sa.Integer(), sa.ForeignKey("campus_learning_courses.id"), nullable=False, index=True),
            sa.Column("unit_no", sa.Integer(), nullable=False),
            sa.Column("title", sa.String(160), nullable=False),
            sa.Column("topics", sa.Text(), nullable=False, server_default=""),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("completed_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
            sa.UniqueConstraint("course_id", "unit_no", name="uq_campus_syllabus_unit"),
        )
    have = _cols(inspector, "course_materials")
    if "unit_id" not in have:
        op.add_column("course_materials", sa.Column("unit_id", sa.Integer(), sa.ForeignKey("campus_syllabus_units.id"), nullable=True))
    if "published" not in have:
        op.add_column("course_materials", sa.Column("published", sa.Boolean(), nullable=False, server_default=sa.true()))
    have = _cols(inspector, "campus_assignments")
    if "batch_id" not in have:
        op.add_column("campus_assignments", sa.Column("batch_id", sa.Integer(), sa.ForeignKey("institution_batches.id"), nullable=True))
    if "status" not in have:
        op.add_column("campus_assignments", sa.Column("status", sa.String(12), nullable=False, server_default="PUBLISHED"))
    have = _cols(inspector, "campus_assignment_submissions")
    if "needs_revision" not in have:
        op.add_column("campus_assignment_submissions", sa.Column("needs_revision", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.alter_column("campus_assignment_submissions", "marks_obtained", type_=sa.Float(), existing_nullable=True)
    # `submissionstatus` is the LMS enum (SUBMITTED/GRADED/RETURNED); the campus table needs plain text.
    op.execute("ALTER TABLE campus_assignment_submissions ALTER COLUMN submission_status TYPE VARCHAR(20) USING submission_status::text")


def downgrade():
    pass
