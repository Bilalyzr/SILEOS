"""Atomic one-click enrollment of an admitted applicant (Phase A1).

One transaction: check the batch has room, mint the camp_student sign-in, add the member to the campus and
the batch, mark the application enrolled, and issue the admission + first-term invoice. Any failure rolls
the whole thing back, so there is never a student without a seat or a seat without a student.
"""
import re
import secrets
from datetime import date, timedelta

from fastapi import HTTPException
from sqlalchemy import func

from app.core.security import get_password_hash
from app.models.admissions import AdmissionApplication, AdmissionDocument
from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.user import User
from app.schemas.campus_finance import InvoiceCreate
from app.services import campus_admin_structure as structure, campus_finance, institution_service as institution_svc
from app.services.campus_admin_common import admin_scope


def brief_stage(db, app) -> str:
    """The brief's pipeline stage for an application, derived from the Campus admissions stage."""
    stage, offer = app.stage, app.offer_status
    if app.created_student_id or stage == "enrolled":
        return "ENROLLED"
    if stage in ("rejected", "withdrawn"):
        return "REJECTED"
    if stage == "waitlisted":
        return "WAITLISTED"
    if stage in ("offered",) or offer in ("issued", "accepted"):
        return "OFFER_SENT"
    if stage in ("draft",):
        return "INQUIRY"
    if stage in ("decision", "assessment", "interview", "admitted"):
        return "SHORTLISTED"
    pending = db.query(AdmissionDocument).filter(
        AdmissionDocument.application_id == app.id, AdmissionDocument.required.is_(True),
        AdmissionDocument.status.notin_(("verified", "waived")),
    ).count()
    total = db.query(AdmissionDocument).filter_by(application_id=app.id).count()
    return "DOCS_VERIFIED" if total and not pending else "APPLIED"


def application_dict(db, app):
    docs = db.query(AdmissionDocument).filter_by(application_id=app.id).all()
    return {
        "id": app.id, "application_no": app.application_number, "applicant_name": app.full_name, "phone": app.phone, "email": app.email,
        "program_id": app.program_id, "academic_year": app.academic_year,
        "entrance_score": float(app.entrance_score) if app.entrance_score is not None else None,
        "documents": [{"type": d.kind, "status": {"verified": "VERIFIED", "rejected": "REJECTED"}.get(d.status, "PENDING"), "url": None} for d in docs],
        "stage": brief_stage(db, app), "fee_paid": bool(app.fee_paid), "created_student_id": app.created_student_id,
    }


def list_applications(db, institution_id, user, stage=None):
    inst, _ = admin_scope(db, institution_id, user)
    rows = db.query(AdmissionApplication).filter_by(institution_id=inst.id).order_by(AdmissionApplication.id.desc()).limit(300).all()
    out = [application_dict(db, a) for a in rows]
    return [a for a in out if not stage or a["stage"] == stage]


def enroll(db, institution_id, user, application_id, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    try:
        return _enroll(db, inst, user, application_id, data)
    except Exception:
        db.rollback()
        raise


def _enroll(db, inst, user, application_id, data):
    app = db.query(AdmissionApplication).filter_by(id=application_id, institution_id=inst.id).with_for_update().first()
    if not app:
        raise HTTPException(404, "Application not found.")
    if app.created_student_id or app.stage == "enrolled":
        raise HTTPException(409, "This applicant is already enrolled.")
    if not (app.stage == "admitted" or (app.stage == "offered" and app.offer_status == "accepted") or app.offer_status == "accepted"):
        raise HTTPException(409, "Admit the applicant or record an accepted offer first.")
    unverified = db.query(AdmissionDocument).filter(
        AdmissionDocument.application_id == app.id, AdmissionDocument.required.is_(True),
        AdmissionDocument.status.notin_(("verified", "waived")),
    ).count()
    if unverified:
        raise HTTPException(409, "Verify or waive every required document before enrollment.")
    batch = db.query(InstitutionBatch).filter_by(id=data.batch_id, institution_id=inst.id).with_for_update().first()
    if not batch:
        raise HTTPException(404, "Batch not found.")
    if batch.status != "ACTIVE":
        raise HTTPException(409, "This batch is not open for enrollment.")
    seats = structure.strength(db, batch.id)
    if batch.max_capacity and seats >= batch.max_capacity:
        raise HTTPException(409, f"The batch is full ({seats} of {batch.max_capacity} seats).")
    email = app.email.lower()
    if db.query(User).filter(func.lower(User.user_email) == email).first():
        raise HTTPException(409, "An account with this email already exists. Invite it from People instead.")
    institution_svc.capacity(db, inst, "members")

    password = secrets.token_urlsafe(10)
    login = f"{re.sub(r'[^a-z0-9]+', '-', email.split('@')[0]).strip('-')[:40] or 'camp'}-{secrets.token_hex(3)}"
    account = User(
        user_login=login, user_pass=get_password_hash(password), user_nicename=login[:50], user_email=email,
        display_name=app.full_name, role="camp_student", is_active=True, is_verified=True, profile_completed=True,
    )
    db.add(account)
    db.flush()
    member = InstitutionMember(institution_id=inst.id, user_id=account.id, role="student", department=batch.department or "", status="active")
    db.add(member)
    db.flush()
    from app.services.platform_tenant_service import sync_institution_member

    sync_institution_member(db, institution=inst, user_id=account.id, role="student", status="active")
    roll_no = structure.next_roll_no(db, batch)
    db.add(InstitutionBatchMember(batch_id=batch.id, member_id=member.id, roll_no=roll_no))
    db.flush()
    batch.current_strength = seats + 1

    term_fee = data.term_fee if data.term_fee is not None else float(app.tuition_amount or 0)
    lines = []
    if data.admission_fee > 0:
        lines.append({"feeHeadId": 0, "description": "Admission fee", "amount": data.admission_fee})
    if term_fee > 0:
        lines.append({"feeHeadId": 0, "description": f"{data.term_label} tuition", "amount": term_fee})
    invoice = None
    if lines:
        invoice = campus_finance.create_invoice(
            db, inst.id, user,
            InvoiceCreate(
                student_member_id=member.id, academic_year=app.academic_year or inst.academic_year, term_label=data.term_label,
                line_items=lines, due_date=date.today() + timedelta(days=data.due_in_days), source_module="ADMISSIONS",
            ),
            commit=False,
        )
    app.created_student_id, app.stage = member.id, "enrolled"
    app.version = (app.version or 0) + 1
    institution_svc.audit(db, inst.id, user, "admin.application_enrolled", f"{app.application_number} → member #{member.id}, batch {batch.name}")
    institution_svc.save(db)
    return {
        "application": application_dict(db, app), "student_member_id": member.id, "roll_no": roll_no, "user_id": account.id, "email": email,
        "temporary_password": password, "batch": {"id": batch.id, "name": batch.name, "current_strength": batch.current_strength, "max_capacity": batch.max_capacity},
        "invoice": invoice,
    }
