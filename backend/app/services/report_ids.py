"""Report IDs and who generated them. Identity always comes from the signed-in account."""
import os
import secrets
from datetime import datetime, timezone

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.brand import PRODUCTS
from app.models.document_export_log import DocumentExportLog
from app.models.institution import InstitutionMember
from app.models.user import User

ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"  # Crockford: no I, L, O, U
ROLE_LABELS = {
    "superadmin": "SILEOS Super Admin", "camp_superadmin": "SILEOS Super Admin",
    "camp_admin": "Campus Admin", "camp_manager": "Campus Manager",
    "camp_finance": "Finance Manager", "camp_warden": "Hostel Warden",
    "camp_transport": "Transport Manager", "camp_teacher": "Faculty",
    "camp_student": "Student", "camp_parent": "Parent / Guardian",
    "admin": "LMS Admin", "instructor": "Instructor", "student": "Learner",
    "company": "Company", "company_manager": "Company Manager", "spoc": "SPOC",
}


def role_label(role: str) -> str:
    return ROLE_LABELS.get(role or "", (role or "user").replace("_", " ").title())


def new_report_id(product: str, doc_code: str, now: datetime) -> str:
    tail = "".join(secrets.choice(ALPHABET) for _ in range(6))
    return f"SIL-{PRODUCTS[product]['code']}-{doc_code}-{now:%Y%m%d}-{tail}"


def verify_url(report_id: str) -> str:
    base = os.getenv("FRONTEND_URL", "https://sileos.sashainfinity.com").rstrip("/")
    return f"{base}/verify/{report_id}"


def membership_of(db: Session, user: User, institution_id: int | None = None):
    query = db.query(InstitutionMember).filter_by(user_id=user.id, status="active")
    if institution_id:
        query = query.filter_by(institution_id=institution_id)
    return query.order_by(InstitutionMember.id).first()


def issue(db: Session, user: User, *, product: str, doc_code: str, fmt: str, title: str,
          origin: str, institution_id: int | None = None,
          source_type: str | None = None, source_id: str | None = None,
          admin_id: int | None = None) -> DocumentExportLog:
    """Write the log row and return it. Retries if a random ID is already taken."""
    now = datetime.now(timezone.utc)
    # Under "View as", the admin is the one producing the document.
    actor = (db.get(User, int(admin_id)) if admin_id else None) or user
    name = actor.display_name or actor.user_email
    if actor is not user:
        name = f"{name} (viewing as {user.display_name or user.user_email})"
    values = dict(
        product=product, doc_code=doc_code, format=fmt, document_title=title[:200],
        origin=origin, institution_id=institution_id, source_entity_type=source_type,
        source_entity_id=source_id, generated_by_user_id=str(actor.id),
        generated_by_name=name[:250],
        generated_by_identifier=actor.user_email[:254],
        generated_by_role=role_label(actor.role), generated_at=now,
    )
    for attempt in range(5):
        row = DocumentExportLog(report_id=new_report_id(product, doc_code, now), **values)
        db.add(row)
        try:
            db.commit()
            return row
        except IntegrityError:
            db.rollback()
            if attempt == 4:
                raise
