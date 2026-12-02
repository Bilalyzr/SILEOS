"""Pricing for admin library 3D models: price fields, per-buyer grants, order links."""
from alembic import op
import sqlalchemy as sa

revision = '0054'
down_revision = '0053'
branch_labels = depends_on = None


def _columns(table):
    insp = sa.inspect(op.get_bind())
    return {c['name'] for c in insp.get_columns(table)} if insp.has_table(table) else set()


def upgrade():
    insp = sa.inspect(op.get_bind())
    existing = _columns('three_d_models')
    if existing:
        for name in ('price_inr', 'discount_price_inr', 'campus_price_inr'):
            if name not in existing:
                op.add_column('three_d_models', sa.Column(name, sa.Integer(), nullable=True))
        if 'is_for_sale' not in existing:
            op.add_column('three_d_models', sa.Column('is_for_sale', sa.Boolean(), nullable=False, server_default=sa.false()))

    if not insp.has_table('three_d_model_grants'):
        op.create_table('three_d_model_grants',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('model_id', sa.Integer(), sa.ForeignKey('three_d_models.id'), nullable=False),
            sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
            sa.Column('order_id', sa.Integer(), sa.ForeignKey('orders.id'), nullable=True),
            sa.Column('source', sa.String(16), nullable=False, server_default='purchase'),
            sa.Column('granted_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.UniqueConstraint('model_id', 'user_id', name='uq_three_d_model_grants_model_user'))
        op.create_index('ix_three_d_model_grants_model_id', 'three_d_model_grants', ['model_id'])
        op.create_index('ix_three_d_model_grants_user_id', 'three_d_model_grants', ['user_id'])

    for table in ('orders', 'order_items'):
        if 'three_d_model_id' not in _columns(table) and _columns(table):
            # SQLite (used by the unit test) cannot add a foreign key to an existing table; Postgres gets the real one.
            fk = [] if op.get_bind().dialect.name == 'sqlite' else [sa.ForeignKey('three_d_models.id')]
            op.add_column(table, sa.Column('three_d_model_id', sa.Integer(), *fk, nullable=True))
            op.create_index(f'ix_{table}_three_d_model_id', table, ['three_d_model_id'])


def downgrade():
    for table in ('order_items', 'orders'):
        if 'three_d_model_id' in _columns(table):
            op.drop_index(f'ix_{table}_three_d_model_id', table_name=table)
            # batch mode on SQLite: a plain DROP COLUMN leaves the table's
            # FOREIGN KEY clause referencing the removed column, which makes
            # every later statement on the table fail. Batch recreates the
            # table without the column; Postgres gets the simple path.
            with op.batch_alter_table(table) as batch_op:
                batch_op.drop_column('three_d_model_id')
    if sa.inspect(op.get_bind()).has_table('three_d_model_grants'):
        op.drop_table('three_d_model_grants')
    existing = _columns('three_d_models')
    for name in ('is_for_sale', 'campus_price_inr', 'discount_price_inr', 'price_inr'):
        if name in existing:
            op.drop_column('three_d_models', name)
