"""Append-only record of every report SILEOS issues an ID for."""
from sqlalchemy import Column, DateTime, Integer, String, event

from app.core.database import Base


class DocumentExportLog(Base):
    __tablename__ = "document_export_logs"

    id = Column(Integer, primary_key=True)
    report_id = Column(String(40), nullable=False, unique=True, index=True)
    product = Column(String(10), nullable=False)
    doc_code = Column(String(3), nullable=False)
    format = Column(String(4), nullable=False)
    document_title = Column(String(200), nullable=False)
    # SERVER: the backend rendered the content. CLIENT: the browser composed it.
    origin = Column(String(6), nullable=False)
    # No foreign keys: the history must survive deleting a user or institution.
    institution_id = Column(Integer, nullable=True, index=True)
    source_entity_type = Column(String(40), nullable=True)
    source_entity_id = Column(String(64), nullable=True)
    generated_by_user_id = Column(String(32), nullable=False, index=True)
    generated_by_name = Column(String(250), nullable=False)
    generated_by_identifier = Column(String(254), nullable=False)
    generated_by_role = Column(String(40), nullable=False)
    generated_at = Column(DateTime(timezone=True), nullable=False)


def _refuse(*_):
    raise ValueError("DocumentExportLog rows are immutable")


event.listen(DocumentExportLog, "before_update", _refuse)
event.listen(DocumentExportLog, "before_delete", _refuse)
