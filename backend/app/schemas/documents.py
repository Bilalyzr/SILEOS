from typing import Literal

from pydantic import BaseModel, Field


class IssueMetaRequest(BaseModel):
    """What is being exported. Name, role and report ID are never accepted here."""
    docCode: Literal["FIN", "EXM", "ATT", "HST", "TRN", "ADM", "CRT", "SYL", "REP"]
    format: Literal["PDF", "DOCX"]
    documentTitle: str = Field(min_length=2, max_length=200)
    sourceEntityType: str | None = Field(default=None, max_length=40)
    sourceEntityId: str | None = Field(default=None, max_length=64)
