"""Product memberships for the Campus OS / SashaLMS sign-in split.

Revision ID: 0067
Revises: 0066
"""
from alembic import op

from app.models.product_membership import ProductMembership

revision = "0067"
down_revision = "0066"
branch_labels = None
depends_on = None


def upgrade():
    ProductMembership.__table__.create(bind=op.get_bind(), checkfirst=True)


def downgrade():
    ProductMembership.__table__.drop(bind=op.get_bind(), checkfirst=True)
