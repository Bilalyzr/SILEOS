"""Admissions desk for the admin (Phase A2): application detail, score, stage actions, seat quotas, handover log.

The stage machine is the admissions module's own (`admissions_service.STAGE_TRANSITIONS`); the desk only
chooses the next legal move for the pipeline words the admin sees, so a desk action can never reach a state
the Admissions pages could not.
"""
from datetime import datetime, timezone

from fastapi import HTTPException

from app.models.admissions import (
    AdmissionApplication, AdmissionDocument, AdmissionIntake, AdmissionProgram, AdmissionStageHistory,
)
from app.models.campus_finance import StudentInvoice
from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.services import admissions_service as admissions, institution_service as institution_svc
from app.services.campus_admin_common import admin_scope, money
from app.services.campus_admin_enroll import application_dict, brief_stage

ORDER = ("INQUIRY", "APPLIED", "DOCS_VERIFIED", "SHORTLISTED", "OFFER_SENT")


def _app(db, inst, application_id, lock=False):
    q = db.query(AdmissionApplication).filter_by(id=application_id, institution_id=inst.id)
    row = (q.with_for_update() if lock else q).first()
    if not row:
        raise HTTPException(404, "Application not found.")
    return row


def _docs(db, app):
    return [
        {"id": d.id, "label": d.label, "kind": d.kind, "required": bool(d.required), "status": d.status, "rejection_reason": d.rejection_reason or ""}
        for d in db.query(AdmissionDocument).filter_by(application_id=app.id).order_by(AdmissionDocument.id)
    ]


def _open_required(db, app) -> int:
    return db.query(AdmissionDocument).filter(
        AdmissionDocument.application_id == app.id, AdmissionDocument.required.is_(True), AdmissionDocument.status.notin_(("verified", "waived")),
    ).count()


def next_move(db, app) -> dict | None:
    """The single forward move the desk offers, or None."""
    stage = brief_stage(db, app)
    if stage == "INQUIRY":
        return {"action": "next", "to": "APPLIED", "label": "Mark as applied"}
    if stage == "APPLIED":
        return {"action": "next", "to": "DOCS_VERIFIED", "label": "Documents verified"}
    if stage == "DOCS_VERIFIED":
        return {"action": "next", "to": "SHORTLISTED", "label": "Shortlist"}
    if stage == "SHORTLISTED" and app.stage != "admitted":
        return {"action": "next", "to": "OFFER_SENT", "label": "Send offer"}
    if stage == "OFFER_SENT" and app.offer_status == "issued":
        return {"action": "accept_offer", "to": "OFFER_SENT", "label": "Record offer accepted"}
    return None


def detail(db, institution_id, user, application_id):
    inst, _ = admin_scope(db, institution_id, user)
    app = _app(db, inst, application_id)
    program = db.get(AdmissionProgram, app.program_id)
    out = application_dict(db, app)
    out.update(
        documents=_docs(db, app), program=program.name if program else "", offer_status=app.offer_status, internal_stage=app.stage,
        tuition_amount=money(app.tuition_amount), version=app.version, next_move=next_move(db, app),
        can_enroll=(app.stage == "admitted" or app.offer_status == "accepted") and not app.created_student_id and app.stage != "enrolled",
        history=[{"from": h.from_stage, "to": h.to_stage, "reason": h.reason} for h in db.query(AdmissionStageHistory).filter_by(application_id=app.id).order_by(AdmissionStageHistory.id.desc()).limit(8)],
    )
    return out


def set_score(db, institution_id, user, application_id, score):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    app = _app(db, inst, application_id, lock=True)
    if app.stage in ("enrolled", "rejected", "withdrawn"):
        raise HTTPException(409, "This application is closed.")
    app.entrance_score = score
    institution_svc.audit(db, inst.id, user, "admin.application_score", f"{app.application_number}: {score}")
    institution_svc.save(db)
    return detail(db, institution_id, user, application_id)


def verify_document(db, institution_id, user, application_id, document_id, status, reason=""):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    app = _app(db, inst, application_id, lock=True)
    doc = db.query(AdmissionDocument).filter_by(id=document_id, application_id=app.id).with_for_update().first()
    if not doc:
        raise HTTPException(404, "Document not found.")
    if status == "rejected" and not reason.strip():
        raise HTTPException(422, "Say why the document is rejected.")
    if doc.status == "pending":  # the desk records what staff checked: a pending item is taken as received first
        doc.status = "submitted"
    if doc.status != status:
        if status not in admissions.DOCUMENT_TRANSITIONS.get(doc.status, set()):
            raise HTTPException(409, f"A document cannot move from {doc.status} to {status}.")
        doc.status = status
    doc.rejection_reason = reason.strip() if status == "rejected" else ""
    institution_svc.audit(db, inst.id, user, "admin.document_checked", f"{app.application_number}: {doc.label} {status}")
    institution_svc.save(db)
    return detail(db, institution_id, user, application_id)


def advance(db, institution_id, user, application_id, action, reason=""):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    app = _app(db, inst, application_id, lock=True)
    reason = reason.strip()
    if app.stage == "enrolled" or app.created_student_id:
        raise HTTPException(409, "This applicant is already enrolled.")
    if action in ("waitlist", "reject"):
        if not reason:
            raise HTTPException(422, "Add a reason.")
        target = "waitlisted" if action == "waitlist" else "rejected"
        _walk(db, app, user, target, reason)
    elif action == "accept_offer":
        if app.stage != "offered" or app.offer_status != "issued":
            raise HTTPException(409, "There is no open offer to accept.")
        admissions._set_stage(db, app, user, "admitted", "Offer accepted")
        app.offer_status, app.offer_responded_at = "accepted", datetime.now(timezone.utc)
    elif action == "next":
        move = next_move(db, app)
        if not move or move["action"] != "next":
            raise HTTPException(409, "There is no next step for this application.")
        _forward(db, app, user, move["to"])
    else:
        raise HTTPException(422, "Unknown action.")
    app.version = (app.version or 0) + 1
    institution_svc.audit(db, inst.id, user, "admin.application_advanced", f"{app.application_number}: {action}")
    institution_svc.save(db)
    return detail(db, institution_id, user, application_id)


def _walk(db, app, user, target, reason):
    """Waitlist or reject from wherever the application is, taking the legal path (submitted goes through screening)."""
    if app.stage == "draft":
        raise HTTPException(409, "Move the application forward before waitlisting or rejecting it.")
    if app.stage == "submitted":
        admissions._set_stage(db, app, user, "screening")
    admissions._set_stage(db, app, user, target, reason)


def _forward(db, app, user, to):
    if to == "APPLIED":
        admissions._set_stage(db, app, user, "submitted")
    elif to == "DOCS_VERIFIED":
        if app.stage == "submitted":
            admissions._set_stage(db, app, user, "documents")
        if _open_required(db, app):
            raise HTTPException(409, "Verify or waive every required document first.")
        if db.query(AdmissionDocument).filter_by(application_id=app.id).count() == 0:
            raise HTTPException(409, "Add the document checklist and verify it first.")
    elif to == "SHORTLISTED":
        if app.entrance_score is None:
            raise HTTPException(409, "Record the entrance or merit score before shortlisting.")
        if app.stage == "submitted":
            admissions._set_stage(db, app, user, "documents")
        admissions._set_stage(db, app, user, "decision")
    elif to == "OFFER_SENT":
        if not app.tuition_amount or float(app.tuition_amount) <= 0:
            raise HTTPException(409, "Set the tuition amount on the offer first.")
        admissions._set_stage(db, app, user, "offered")
        app.offer_status, app.offer_issued_at = "issued", datetime.now(timezone.utc)


def set_offer_fee(db, institution_id, user, application_id, amount):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    app = _app(db, inst, application_id, lock=True)
    if app.stage in ("enrolled", "rejected", "withdrawn"):
        raise HTTPException(409, "This application is closed.")
    app.tuition_amount = amount
    institution_svc.save(db)
    return detail(db, institution_id, user, application_id)


# ------------------------------------------------------------- quotas & log
def seat_quotas(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    out = []
    for program in db.query(AdmissionProgram).filter_by(institution_id=inst.id).order_by(AdmissionProgram.name):
        intakes = db.query(AdmissionIntake).filter(AdmissionIntake.program_id == program.id, AdmissionIntake.status != "archived").all()
        apps = db.query(AdmissionApplication).filter_by(program_id=program.id, institution_id=inst.id).all()
        filled = sum(1 for a in apps if a.stage in ("admitted", "enrolled") or a.created_student_id)
        capacity = sum(i.capacity for i in intakes)
        out.append({
            "program_id": program.id, "program": program.name, "code": program.code, "capacity": capacity, "filled": filled,
            "enrolled": sum(1 for a in apps if a.created_student_id or a.stage == "enrolled"),
            "pending": sum(1 for a in apps if a.stage not in ("admitted", "enrolled", "rejected", "withdrawn")),
            "intakes": [{"id": i.id, "name": i.name, "academic_year": i.academic_year, "capacity": i.capacity, "status": i.status} for i in intakes],
        })
    return out


def handover_log(db, institution_id, user, limit=100):
    inst, _ = admin_scope(db, institution_id, user)
    rows = (
        db.query(AdmissionApplication).filter(AdmissionApplication.institution_id == inst.id, AdmissionApplication.created_student_id.isnot(None))
        .order_by(AdmissionApplication.updated_at.desc()).limit(limit).all()
    )
    out = []
    for app in rows:
        seat = db.query(InstitutionBatchMember).filter_by(member_id=app.created_student_id).order_by(InstitutionBatchMember.id.desc()).first()
        batch = db.get(InstitutionBatch, seat.batch_id) if seat else None
        invoice = (
            db.query(StudentInvoice).filter_by(institution_id=inst.id, student_member_id=app.created_student_id, source_module="ADMISSIONS")
            .order_by(StudentInvoice.id.desc()).first()
        )
        out.append({
            "application_id": app.id, "application_no": app.application_number, "student_member_id": app.created_student_id,
            "name": app.full_name, "email": app.email, "roll_no": seat.roll_no if seat else "", "batch": batch.name if batch else "",
            "invoice_number": invoice.invoice_number if invoice else "", "invoice_status": invoice.status if invoice else "NONE",
            "balance_due": money(invoice.balance_due) if invoice else 0.0,
            "enrolled_at": institution_svc.utc(app.updated_at).isoformat() if app.updated_at else None,
        })
    return out
