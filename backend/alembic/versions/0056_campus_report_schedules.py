"""Scheduled fee reports mailed to campus members."""
from alembic import op
import sqlalchemy as sa

revision = '0056'
down_revision = '0055'
branch_labels = depends_on = None


def upgrade():
    if sa.inspect(op.get_bind()).has_table('campus_report_schedules'):
        return
    op.create_table('campus_report_schedules',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('institution_id', sa.Integer(), sa.ForeignKey('institutions.id'), nullable=False),
        sa.Column('created_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('report', sa.String(20), nullable=False),
        sa.Column('frequency', sa.String(10), nullable=False),
        sa.Column('fmt', sa.String(5), nullable=False, server_default='xlsx'),
        sa.Column('recipient_ids', sa.String(120), nullable=False, server_default=''),
        sa.Column('active', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('next_run_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('last_run_at', sa.DateTime(timezone=True)),
        sa.Column('last_status', sa.String(10), nullable=False, server_default=''),
        sa.Column('last_note', sa.String(250), nullable=False, server_default=''),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()))
    op.create_index('ix_campus_report_schedules_institution_id', 'campus_report_schedules', ['institution_id'])
    op.create_index('ix_campus_report_schedules_next_run_at', 'campus_report_schedules', ['next_run_at'])


def downgrade():
    op.drop_table('campus_report_schedules')
