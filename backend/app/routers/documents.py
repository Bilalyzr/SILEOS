"""Issue report metadata to a signed-in account, and verify a report ID publicly."""
import base64

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.document_export_log import DocumentExportLog
from app.models.institution import Institution
from app.models.user import User
from app.schemas.documents import IssueMetaRequest
from app.services import pdf_stamp, product_scope, report_ids
from app.services.auth_service import AuthService

router = APIRouter()
# Accounts that only receive documents may not self-issue certificates or admissions paperwork.
RECIPIENT_ROLES = {"student", "camp_student", "camp_parent"}
RECIPIENT_CODES = {"FIN", "EXM", "ATT", "HST", "TRN", "SYL", "REP"}


def _product(user: User) -> str:
    claimed = getattr(user, "_product", None)
    if claimed:
        return claimed
    return "CAMPUS_OS" if (user.role or "").startswith("camp_") else "SASHALMS"


@router.post("/issue-meta", status_code=201)
def issue_meta(body: IssueMetaRequest, request: Request, db: Session = Depends(get_db),
               user: User = Depends(AuthService.get_current_user)):
    if user.role in RECIPIENT_ROLES and body.docCode not in RECIPIENT_CODES:
        raise HTTPException(403, "Your account cannot issue this kind of document")
    product = _product(user)
    member = report_ids.membership_of(db, user) if product == product_scope.CAMPUS else None
    log = report_ids.issue(
        db, user, product=product, doc_code=body.docCode, fmt=body.format,
        title=body.documentTitle.strip(), origin="CLIENT",
        institution_id=member.institution_id if member else None,
        source_type=body.sourceEntityType, source_id=body.sourceEntityId,
        admin_id=getattr(user, "_impersonated_by", None))
    institution = db.get(Institution, log.institution_id) if log.institution_id else None
    return {
        "reportId": log.report_id, "product": log.product, "documentTitle": log.document_title,
        "institutionName": institution.name if institution else None,
        "generatedBy": {"name": log.generated_by_name, "identifier": log.generated_by_identifier,
                        "role": log.generated_by_role, "rawRole": user.role},
        "generatedAt": log.generated_at.isoformat(),
        "verifyUrl": report_ids.verify_url(log.report_id),
        "qrDataUrl": "data:image/png;base64," + base64.b64encode(pdf_stamp.qr_png(log.report_id)).decode(),
    }


@router.get("/verify/{report_id}")
def verify(report_id: str, db: Session = Depends(get_db)):
    """Public. Returns who issued a report and when, never its contents or contact details."""
    log = db.query(DocumentExportLog).filter_by(report_id=report_id.strip().upper()[:40]).first()
    if log is None:
        return {"valid": False}
    institution = db.get(Institution, log.institution_id) if log.institution_id else None
    return {
        "valid": True, "reportId": log.report_id, "product": log.product,
        "documentTitle": log.document_title, "format": log.format, "origin": log.origin,
        "institutionName": institution.name if institution else None,
        "generatedByName": log.generated_by_name, "generatedByRole": log.generated_by_role,
        "generatedAt": log.generated_at.isoformat(),
    }
