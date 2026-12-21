"""Student master, certificate desk, promotion and alumni archive for the admin (Phase A2)."""
import re
import secrets
from datetime import date, datetime, timedelta, timezone
from io import BytesIO

from fastapi import HTTPException
from sqlalchemy import func

from app.core.security import get_password_hash
from app.models.admissions import AdmissionApplication, AdmissionDocument, AdmissionProgram, CampusLearnerProfile
from app.models.campus_finance import StudentInvoice
from app.models.campus_hostel import CampusHostelAllocation
from app.models.campus_student import ServiceRequestStatus, ServiceRequestType, StudentProfileRecord, StudentResult, StudentServiceRequest
from app.models.campus_transport import CampusTransportAssignment
from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.user import User
from app.services import campus_admin_structure as structure, campus_metrics, institution_service as institution_svc
from app.services.campus_admin_common import admin_scope, money


def _dues(db, inst_id) -> dict[int, float]:
    rows = (
        db.query(StudentInvoice.student_member_id, func.coalesce(func.sum(StudentInvoice.balance_due), 0))
        .filter(StudentInvoice.institution_id == inst_id, StudentInvoice.status != "VOIDED").group_by(StudentInvoice.student_member_id)
    )
    return {m: money(v) for m, v in rows}


def directory(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    students = db.query(InstitutionMember).filter_by(institution_id=inst.id, role="student").order_by(InstitutionMember.id).limit(2000).all()
    users = {u.id: u for u in db.query(User).filter(User.id.in_([s.user_id for s in students] or [0]))}
    seats = {}
    for seat in db.query(InstitutionBatchMember).filter(InstitutionBatchMember.member_id.in_([s.id for s in students] or [0])).order_by(InstitutionBatchMember.id):
        seats[seat.member_id] = seat
    batches = {b.id: b for b in db.query(InstitutionBatch).filter_by(institution_id=inst.id)}
    programs = {p.id: p.name for p in db.query(AdmissionProgram).filter_by(institution_id=inst.id)}
    learners = {l.member_id: l for l in db.query(CampusLearnerProfile).filter_by(institution_id=inst.id)}
    hostel = {m for (m,) in db.query(CampusHostelAllocation.member_id).filter_by(institution_id=inst.id, status="active")}
    transport = {m for (m,) in db.query(CampusTransportAssignment.member_id).filter_by(institution_id=inst.id, status="active")}
    dues = _dues(db, inst.id)
    out = []
    for s in students:
        seat = seats.get(s.id)
        batch = batches.get(seat.batch_id) if seat else None
        learner = learners.get(s.id)
        program_id = (learner.program_id if learner else None) or (batch.program_id if batch else None)
        status = learner.status if learner else ("active" if s.status == "active" else s.status)
        u = users.get(s.user_id)
        out.append({
            "member_id": s.id, "name": u.display_name if u else "", "email": u.user_email if u else "", "roll_no": seat.roll_no if seat else "",
            "batch_id": batch.id if batch else None, "batch": batch.name if batch else "", "program_id": program_id, "program": programs.get(program_id, ""),
            "status": status, "hostel": s.id in hostel, "transport": s.id in transport,
            "finance_clearance": "DUES" if dues.get(s.id, 0) > 0 else "CLEAR", "total_due": dues.get(s.id, 0.0),
        })
    return out


def _student(db, inst, member_id):
    m = db.query(InstitutionMember).filter_by(id=member_id, institution_id=inst.id, role="student").first()
    if not m:
        raise HTTPException(404, "Student not found.")
    return m


def student_detail(db, institution_id, user, member_id):
    inst, _ = admin_scope(db, institution_id, user)
    m = _student(db, inst, member_id)
    row = next((r for r in directory(db, institution_id, user) if r["member_id"] == m.id), {})
    profile = db.query(StudentProfileRecord).filter_by(institution_id=inst.id, student_member_id=m.id).first()
    today = date.today()
    att = campus_metrics.attendance_rate(db, inst.id, today - timedelta(days=90), today, member_id=m.id)
    result = db.query(StudentResult).filter(StudentResult.institution_id == inst.id, StudentResult.student_member_id == m.id, StudentResult.published_at.isnot(None)).order_by(StudentResult.published_at.desc()).first()
    app = db.query(AdmissionApplication).filter_by(institution_id=inst.id, created_student_id=m.id).first()
    docs = [{"label": d.label, "status": d.status} for d in db.query(AdmissionDocument).filter_by(application_id=app.id)] if app else []
    return {
        **row,
        "academic": {"attendance_pct": att["rate"] or 0.0, "latest_term": result.term_label if result else "", "sgpa": float(result.sgpa) if result else 0.0, "cgpa": float(result.cgpa) if result else 0.0, "result_status": result.result_status if result else ""},
        "profile": {
            "phone": profile.phone if profile else "", "guardian_name": profile.guardian_name if profile else "", "guardian_relation": profile.guardian_relation if profile else "",
            "guardian_phone": profile.guardian_phone if profile else "", "guardian_verified": bool(profile.guardian_verified) if profile else False,
            "blood_group": profile.blood_group if profile else "", "medical_notes": profile.medical_notes if profile else "", "emergency_contact": profile.emergency_contact if profile else "",
        },
        "documents": docs,
    }


def update_profile(db, institution_id, user, member_id, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    m = _student(db, inst, member_id)
    row = db.query(StudentProfileRecord).filter_by(institution_id=inst.id, student_member_id=m.id).first()
    if row is None:
        row = StudentProfileRecord(institution_id=inst.id, student_member_id=m.id)
        db.add(row)
    for key, value in data.model_dump().items():
        setattr(row, key, value)
    institution_svc.audit(db, inst.id, user, "admin.student_profile_saved", f"member #{m.id}")
    institution_svc.save(db)
    return student_detail(db, institution_id, user, member_id)


# ---------------------------------------------------------------- bulk import
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def import_students(db, institution_id, user, rows, dry_run):
    """Validate every row first; only a clean file is written, and all of it or none."""
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    batches = {(b.code or "").lower(): b for b in db.query(InstitutionBatch).filter_by(institution_id=inst.id) if b.code}
    batches.update({b.name.lower(): b for b in db.query(InstitutionBatch).filter_by(institution_id=inst.id)})
    seen, report, good = set(), [], []
    load = {}
    for i, r in enumerate(rows, start=2):  # row 1 is the header
        problems = []
        email = (r.email or "").strip().lower()
        if len((r.full_name or "").strip()) < 2:
            problems.append("Name is too short.")
        if not EMAIL.match(email):
            problems.append("Email is not valid.")
        elif email in seen:
            problems.append("Email appears twice in the file.")
        elif db.query(User).filter(func.lower(User.user_email) == email).first():
            problems.append("An account with this email already exists.")
        seen.add(email)
        batch = batches.get((r.batch or "").strip().lower()) if r.batch else None
        if r.batch and not batch:
            problems.append(f"Batch '{r.batch}' does not exist.")
        if batch and batch.max_capacity:
            load[batch.id] = load.get(batch.id, structure.strength(db, batch.id)) + 1
            if load[batch.id] > batch.max_capacity:
                problems.append(f"Batch '{batch.name}' is full.")
        report.append({"row": i, "email": email, "ok": not problems, "problems": problems})
        if not problems:
            good.append((r, email, batch))
    bad = [x for x in report if not x["ok"]]
    result = {"rows": len(rows), "valid": len(good), "invalid": len(bad), "report": report, "created": []}
    if dry_run or bad or not rows:
        if not rows:
            raise HTTPException(422, "The file has no rows.")
        return result
    institution_svc.capacity(db, inst, "members")
    try:
        for r, email, batch in good:
            password = secrets.token_urlsafe(10)
            login = f"{re.sub(r'[^a-z0-9]+', '-', email.split('@')[0]).strip('-')[:40] or 'camp'}-{secrets.token_hex(3)}"
            account = User(user_login=login, user_pass=get_password_hash(password), user_nicename=login[:50], user_email=email, display_name=r.full_name.strip(),
                           role="camp_student", is_active=True, is_verified=True, profile_completed=True)
            db.add(account)
            db.flush()
            member = InstitutionMember(institution_id=inst.id, user_id=account.id, role="student", department="", status="active")
            db.add(member)
            db.flush()
            from app.services.platform_tenant_service import sync_institution_member

            sync_institution_member(db, institution=inst, user_id=account.id, role="student", status="active")
            roll = ""
            if batch:
                roll = structure.next_roll_no(db, batch)
                db.add(InstitutionBatchMember(batch_id=batch.id, member_id=member.id, roll_no=roll))
                db.flush()
                batch.current_strength = structure.strength(db, batch.id)
            result["created"].append({"member_id": member.id, "email": email, "roll_no": roll, "temporary_password": password})
        institution_svc.audit(db, inst.id, user, "admin.students_imported", f"{len(good)} student(s)")
        institution_svc.save(db)
    except Exception:
        db.rollback()
        raise
    return result


# --------------------------------------------------------- certificate desk
TYPES = ("BONAFIDE", "STUDY_CERT", "CONDUCT_CERT", "TC_REQUEST", "ID_REISSUE", "GRIEVANCE")
FLOW = {"SUBMITTED": ("IN_REVIEW", "REJECTED"), "IN_REVIEW": ("READY", "REJECTED"), "READY": (), "REJECTED": ()}


def request_dict(db, r):
    m = db.get(InstitutionMember, r.student_member_id)
    u = db.get(User, m.user_id) if m else None
    return {
        "id": r.id, "student_member_id": r.student_member_id, "student": u.display_name if u else "", "request_type": r.request_type.value, "purpose": r.purpose,
        "details": r.details or "", "status": r.status.value, "remark": r.review_remark or "", "document_url": r.document_url,
        "created_at": institution_svc.utc(r.created_at).isoformat() if r.created_at else None, "next": list(FLOW[r.status.value]),
    }


def list_requests(db, institution_id, user, request_type=None, status=None):
    inst, _ = admin_scope(db, institution_id, user)
    q = db.query(StudentServiceRequest).filter_by(institution_id=inst.id)
    if request_type:
        if request_type not in TYPES:
            raise HTTPException(422, "Unknown request type.")
        q = q.filter(StudentServiceRequest.request_type == ServiceRequestType(request_type))
    if status:
        if status not in FLOW:
            raise HTTPException(422, "Unknown status.")
        q = q.filter(StudentServiceRequest.status == ServiceRequestStatus(status))
    return [request_dict(db, r) for r in q.order_by(StudentServiceRequest.id.desc()).limit(300)]


def move_request(db, institution_id, user, request_id, to, remark=""):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    r = db.query(StudentServiceRequest).filter_by(id=request_id, institution_id=inst.id).with_for_update().first()
    if not r:
        raise HTTPException(404, "Request not found.")
    if to not in FLOW[r.status.value]:
        raise HTTPException(409, f"A request cannot move from {r.status.value} to {to}.")
    if to == "REJECTED" and not remark.strip():
        raise HTTPException(422, "Say why the request is rejected.")
    r.status = ServiceRequestStatus(to)
    r.reviewed_by, r.review_remark, r.reviewed_at = user.id, remark.strip(), datetime.now(timezone.utc)
    if to == "READY" and r.request_type.value != "GRIEVANCE":
        r.document_url = f"/institutions/{inst.id}/admin/service-requests/{r.id}/certificate.pdf"
    institution_svc.audit(db, inst.id, user, "admin.service_request_moved", f"#{r.id} → {to}")
    institution_svc.save(db)
    return request_dict(db, r)


def certificate_pdf(db, institution_id, user, request_id) -> bytes:
    inst, _ = admin_scope(db, institution_id, user)
    r = db.query(StudentServiceRequest).filter_by(id=request_id, institution_id=inst.id).first()
    if not r or r.status != ServiceRequestStatus.READY or r.request_type.value == "GRIEVANCE":
        raise HTTPException(409, "Only a ready certificate can be issued as a PDF.")
    info = request_dict(db, r)
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer

    title = {"BONAFIDE": "Bonafide Certificate", "STUDY_CERT": "Study Certificate", "CONDUCT_CERT": "Conduct Certificate", "TC_REQUEST": "Transfer Certificate", "ID_REISSUE": "ID Card Reissue Slip"}[info["request_type"]]
    styles = getSampleStyleSheet()
    seat = db.query(InstitutionBatchMember).filter_by(member_id=r.student_member_id).order_by(InstitutionBatchMember.id.desc()).first()
    batch = db.get(InstitutionBatch, seat.batch_id) if seat else None
    body = (f"This is to certify that <b>{info['student']}</b>"
            + (f" (Roll No. {seat.roll_no})" if seat and seat.roll_no else "")
            + (f" is a student of <b>{batch.name}</b>, {batch.academic_year}," if batch else " is a student")
            + f" of {inst.name}. Issued for: {info['purpose']}.")
    stream = BytesIO()
    SimpleDocTemplate(stream, pagesize=A4, leftMargin=25 * mm, rightMargin=25 * mm, topMargin=35 * mm, bottomMargin=25 * mm, title=title, author=inst.name).build([
        Paragraph(inst.name, styles["Title"]), Spacer(1, 6 * mm), Paragraph(title, styles["Heading2"]), Spacer(1, 8 * mm),
        Paragraph(body, styles["BodyText"]), Spacer(1, 14 * mm), Paragraph(f"Date of issue: {date.today().isoformat()} &nbsp;&nbsp; Reference: SR-{r.id}", styles["BodyText"]),
        Spacer(1, 22 * mm), Paragraph("Authorised signatory", styles["BodyText"]),
    ])
    return stream.getvalue()


# ---------------------------------------------------- promotion and alumni
def promote(db, institution_id, user, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    if data.source_batch_id == data.target_batch_id:
        raise HTTPException(422, "Choose a different target batch.")
    source = db.query(InstitutionBatch).filter_by(id=data.source_batch_id, institution_id=inst.id).with_for_update().first()
    target = db.query(InstitutionBatch).filter_by(id=data.target_batch_id, institution_id=inst.id).with_for_update().first()
    if not source or not target:
        raise HTTPException(404, "Batch not found.")
    if target.status != "ACTIVE":
        raise HTTPException(409, "The target batch is not open.")
    seats = (
        db.query(InstitutionBatchMember).join(InstitutionMember, InstitutionMember.id == InstitutionBatchMember.member_id)
        .filter(InstitutionBatchMember.batch_id == source.id, InstitutionMember.role == "student", InstitutionMember.status == "active").all()
    )
    in_source = {s.member_id for s in seats}
    stray = [m for m in data.exclude_member_ids if m not in in_source]
    if stray:
        raise HTTPException(422, "An excluded student is not in the source batch.")
    moving = [s for s in seats if s.member_id not in set(data.exclude_member_ids)]
    room = (target.max_capacity - structure.strength(db, target.id)) if target.max_capacity else None
    if room is not None and len(moving) > room:
        raise HTTPException(409, f"The target batch has {max(room, 0)} free seat(s) for {len(moving)} student(s).")
    result = {"moving": len(moving), "detained": len(seats) - len(moving), "source": source.name, "target": target.name, "dry_run": data.dry_run}
    if data.dry_run:
        return result
    for s in moving:
        db.delete(s)
    db.flush()
    for s in moving:
        db.add(InstitutionBatchMember(batch_id=target.id, member_id=s.member_id, roll_no=structure.next_roll_no(db, target)))
        db.flush()
    source.current_strength, target.current_strength = structure.strength(db, source.id), structure.strength(db, target.id)
    if source.current_strength == 0:
        source.status = "PROMOTED"
    institution_svc.audit(db, inst.id, user, "admin.batch_promoted", f"{source.name} → {target.name}: {len(moving)} moved, {result['detained']} detained")
    institution_svc.save(db)
    return result


def alumni(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    out = []
    for l in db.query(CampusLearnerProfile).filter(CampusLearnerProfile.institution_id == inst.id, CampusLearnerProfile.status.in_(("completed", "withdrawn", "transferred"))).order_by(CampusLearnerProfile.id.desc()).limit(500):
        m = db.get(InstitutionMember, l.member_id)
        u = db.get(User, m.user_id) if m else None
        out.append({"member_id": l.member_id, "name": u.display_name if u else "", "admission_number": l.admission_number, "status": l.status,
                    "joined_on": l.joined_on.isoformat(), "completed_on": l.completed_on.isoformat() if l.completed_on else None, "exit_reason": l.exit_reason})
    return out
