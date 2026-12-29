"""Leave a guardian applies for on a child's behalf. It joins the same queue the child's own requests do."""
from datetime import timedelta

from fastapi import HTTPException

from app.models.campus_student import LeaveRequestStatus, LeaveType, StudentLeaveRequest
from app.models.institution import InstitutionMember
from app.services import campus_student_proofs as proofs, institution_service as institution_svc
from app.services.parent_academics import local_now
from app.services.parent_guard import refuse_view_as

BACKDATE_DAYS = 30


def leave_dict(r):
    return {"id": r.id, "leave_type": r.leave_type.value, "from_date": r.from_date.isoformat(), "to_date": r.to_date.isoformat(),
            "reason": r.reason, "attachment_url": r.attachment_url if (r.attachment_url or "").startswith("https://") else None,
            "proof_file": r.attachment_url[6:] if (r.attachment_url or "").startswith("proof:") else None,
            "status": r.status.value, "review_remark": r.review_remark or "",
            "created_at": r.created_at.isoformat() if r.created_at else None}


def _mine(db, child):
    return db.query(StudentLeaveRequest).filter_by(institution_id=child.institution.id, student_member_id=child.member.id)


def listing(db, child):
    return [leave_dict(r) for r in _mine(db, child).order_by(StudentLeaveRequest.id.desc()).limit(50)]


def upload(db, child, stream):
    refuse_view_as(child.parent)
    return proofs.store(child.institution.id, child.member.id, stream)


def proof(child, name):
    return proofs.member_file(child.institution.id, child.member.id, name)


def apply(db, child, data):
    attachment = proofs.check_attachment(db, child.institution.id, child.member.id, data.attachment_url)
    if data.from_date < local_now(child).date() - timedelta(days=BACKDATE_DAYS):
        raise HTTPException(422, f"Leave can be applied for up to {BACKDATE_DAYS} days back.")
    db.query(InstitutionMember).filter_by(id=child.member.id).with_for_update().one()  # one application at a time per child
    overlap = _mine(db, child).filter(StudentLeaveRequest.status.in_((LeaveRequestStatus.PENDING, LeaveRequestStatus.APPROVED)),
                                      StudentLeaveRequest.from_date <= data.to_date, StudentLeaveRequest.to_date >= data.from_date).first()
    if overlap:
        raise HTTPException(409, "A leave request already covers some of these dates.")
    name = child.parent.display_name or "parent"
    row = StudentLeaveRequest(institution_id=child.institution.id, student_member_id=child.member.id, leave_type=LeaveType[data.leave_type],
                              from_date=data.from_date, to_date=data.to_date, attachment_url=attachment,
                              reason=f"{data.reason}\n(Submitted by parent: {name})")  # the reviewing teacher sees who asked
    db.add(row)
    db.flush()
    institution_svc.audit(db, child.institution.id, child.parent, "parent.leave_applied", f"#{row.id} for student {child.student.id}")
    institution_svc.save(db)
    db.refresh(row)
    return leave_dict(row)
