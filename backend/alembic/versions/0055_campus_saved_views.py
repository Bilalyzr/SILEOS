"""Saved filter views for campus pages."""
from alembic import op
import sqlalchemy as sa

revision = '0055'
down_revision = '0054'
branch_labels = depends_on = None


def upgrade():
    if sa.inspect(op.get_bind()).has_table('campus_saved_views'):
        return
    op.create_table('campus_saved_views',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('institution_id', sa.Integer(), sa.ForeignKey('institutions.id'), nullable=False),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('page', sa.String(40), nullable=False),
        sa.Column('name', sa.String(60), nullable=False),
        sa.Column('query', sa.String(400), nullable=False, server_default=''),
        sa.Column('shared', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint('institution_id', 'user_id', 'page', 'name', name='uq_campus_saved_view'))
    op.create_index('ix_campus_saved_views_institution_id', 'campus_saved_views', ['institution_id'])
    op.create_index('ix_campus_saved_views_user_id', 'campus_saved_views', ['user_id'])


def downgrade():
    op.drop_table('campus_saved_views')
