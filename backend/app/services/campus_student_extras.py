"""Student re-evaluation requests and the student profile record (self-scoped for
students; verified fields written by campus staff)."""
from typing import Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.campus_exams import CampusExam, CampusExamPaper
from app.models.campus_student import ExamReevalRequest, StudentProfileRecord
from app.models.institution import InstitutionMember
from app.models.user import User
from app.services import institution_service as institution_svc

STAFF = ("owner", "admin", "teacher")
MANAGERS = ("owner", "admin")
PROFILE_SELF_FIELDS = ("phone", "address", "emergency_contact", "notify_email", "notify_sms", "notify_push")
PROFILE_STAFF_FIELDS = PROFILE_SELF_FIELDS + (
    "date_of_birth", "blood_group", "medical_notes", "guardian_name",
    "guardian_relation", "guardian_phone", "guardian_verified",
)


def _reeval_dict(r: ExamReevalRequest) -> Dict:
    return {
        "id": r.id,
        "exam_id": r.exam_id,
        "subject": r.subject,
        "reason": r.reason,
        "status": r.status,
        "fee_amount": float(r.fee_amount) if r.fee_amount is not None else None,
        "staff_note": r.staff_note,
        "student_member_id": r.student_member_id,
        "created_at": r.created_at.isoformat() if r.created_at else None,
        "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
    }


def create_reeval(db: Session, institution_id: int, user, data: Dict) -> Dict:
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    exam = db.query(CampusExam).filter_by(id=data["exam_id"], institution_id=institution.id).first()
    if not exam or exam.status != "published":
        raise HTTPException(404, "Published exam not found.")
    has_paper = db.query(CampusExamPaper).filter_by(exam_id=exam.id, subject=data["subject"]).first()
    if not has_paper:
        raise HTTPException(422, "That subject is not part of this exam.")
    duplicate = db.query(ExamReevalRequest).filter(
        ExamReevalRequest.institution_id == institution.id,
        ExamReevalRequest.student_member_id == member.id,
        ExamReevalRequest.exam_id == exam.id,
        ExamReevalRequest.subject == data["subject"],
        ExamReevalRequest.status.in_(("PENDING", "APPROVED")),
    ).first()
    if duplicate:
        raise HTTPException(409, "A re-evaluation request for this subject is already open.")
    row = ExamReevalRequest(
        institution_id=institution.id, student_member_id=member.id, exam_id=exam.id,
        subject=data["subject"], reason=data["reason"].strip(),
    )
    db.add(row)
    institution_svc.save(db)
    return _reeval_dict(row)


def list_my_reevals(db: Session, institution_id: int, user) -> List[Dict]:
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    rows = (
        db.query(ExamReevalRequest)
        .filter_by(institution_id=institution.id, student_member_id=member.id)
        .order_by(ExamReevalRequest.id.desc()).limit(100).all()
    )
    return [_reeval_dict(r) for r in rows]


def list_all_reevals(db: Session, institution_id: int, user, status: Optional[str] = None) -> List[Dict]:
    institution, _ = institution_svc.scope(db, institution_id, user, STAFF + ("finance",))
    q = db.query(ExamReevalRequest).filter_by(institution_id=institution.id)
    if status:
        q = q.filter(ExamReevalRequest.status == status)
    return [_reeval_dict(r) for r in q.order_by(ExamReevalRequest.id.desc()).limit(200).all()]


def review_reeval(db: Session, institution_id: int, user, reeval_id: int, data: Dict) -> Dict:
    from datetime import datetime, timezone
    institution, _ = institution_svc.scope(db, institution_id, user, MANAGERS)
    row = db.query(ExamReevalRequest).filter_by(id=reeval_id, institution_id=institution.id).first()
    if not row:
        raise HTTPException(404, "Request not found.")
    if row.status in ("REJECTED", "COMPLETED"):
        raise HTTPException(409, "This request is already closed.")
    row.status = data["status"]
    if data.get("fee_amount") is not None:
        row.fee_amount = data["fee_amount"]
    row.staff_note = data.get("staff_note")
    row.reviewed_at = datetime.now(timezone.utc)
    row.reviewed_by = user.id
    institution_svc.save(db)
    return _reeval_dict(row)


# --------------------------------------------------------------------------
# Student profile
# --------------------------------------------------------------------------

def _id_qr(payload: str) -> str:
    """The ID QR carries only an opaque campus/member code, never personal details."""
    try:
        from app.services.campus_hostel import _qr_data_uri
        return _qr_data_uri(payload)
    except Exception:  # qrcode is optional at runtime; the card still shows the code
        return ""


def _profile_dict(member: InstitutionMember, user: Optional[User], rec: Optional[StudentProfileRecord]) -> Dict:
    r = rec
    return {
        "member_id": member.id,
        "name": getattr(user, "display_name", None) or getattr(user, "first_name", "") or "",
        "email": getattr(user, "user_email", "") or "",
        "role": member.role,
        "department": getattr(member, "department", "") or "",
        "phone": r.phone if r else "",
        "address": r.address if r else "",
        "date_of_birth": r.date_of_birth.isoformat() if r and r.date_of_birth else None,
        "blood_group": r.blood_group if r else "",
        "medical_notes": r.medical_notes if r else "",
        "guardian_name": r.guardian_name if r else "",
        "guardian_relation": r.guardian_relation if r else "",
        "guardian_phone": r.guardian_phone if r else "",
        "guardian_verified": bool(r.guardian_verified) if r else False,
        "emergency_contact": r.emergency_contact if r else "",
        "notify_email": bool(r.notify_email) if r else True,
        "notify_sms": bool(r.notify_sms) if r else False,
        "notify_push": bool(r.notify_push) if r else True,
        "id_qr_payload": f"campus-os:student:{member.institution_id}:{member.id}",
        "id_qr": _id_qr(f"campus-os:student:{member.institution_id}:{member.id}"),
    }


def _record(db: Session, institution_id: int, member_id: int) -> Optional[StudentProfileRecord]:
    return db.query(StudentProfileRecord).filter_by(
        institution_id=institution_id, student_member_id=member_id
    ).first()


def get_my_profile(db: Session, institution_id: int, user) -> Dict:
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    return _profile_dict(member, user, _record(db, institution.id, member.id))


def _apply(db: Session, institution_id: int, member_id: int, data: Dict, allowed) -> StudentProfileRecord:
    rec = _record(db, institution_id, member_id)
    if not rec:
        rec = StudentProfileRecord(institution_id=institution_id, student_member_id=member_id)
        db.add(rec)
    for key in allowed:
        if key in data and data[key] is not None:
            setattr(rec, key, data[key])
    return rec


def update_my_profile(db: Session, institution_id: int, user, data: Dict) -> Dict:
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    rec = _apply(db, institution.id, member.id, data, PROFILE_SELF_FIELDS)
    institution_svc.save(db)
    return _profile_dict(member, user, rec)


def get_student_profile_for_staff(db: Session, institution_id: int, user, member_id: int) -> Dict:
    institution, _ = institution_svc.scope(db, institution_id, user, STAFF)
    member = db.query(InstitutionMember).filter_by(
        id=member_id, institution_id=institution.id, role="student"
    ).first()
    if not member:
        raise HTTPException(404, "Student not found in this campus.")
    return _profile_dict(member, db.get(User, member.user_id), _record(db, institution.id, member.id))


def update_student_profile_for_staff(db: Session, institution_id: int, user, member_id: int, data: Dict) -> Dict:
    institution, _ = institution_svc.scope(db, institution_id, user, MANAGERS)
    member = db.query(InstitutionMember).filter_by(
        id=member_id, institution_id=institution.id, role="student"
    ).first()
    if not member:
        raise HTTPException(404, "Student not found in this campus.")
    rec = _apply(db, institution.id, member.id, data, PROFILE_STAFF_FIELDS)
    institution_svc.save(db)
    return _profile_dict(member, db.get(User, member.user_id), rec)
