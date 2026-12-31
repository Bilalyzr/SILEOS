"""Append-only report export log."""
from alembic import op

from app.models.document_export_log import DocumentExportLog

revision = "0068"
down_revision = "0067"
branch_labels = None
depends_on = None


def upgrade():
    DocumentExportLog.__table__.create(op.get_bind(), checkfirst=True)


def downgrade():
    DocumentExportLog.__table__.drop(op.get_bind(), checkfirst=True)
