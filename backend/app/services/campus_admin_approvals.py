"""One approvals inbox for the admin (Phase A1): finance, faculty leave, student certificates, facility bookings.

Each decision is delegated to the module that owns that record, so the same rules (quota overrides, slot
conflicts, maker-checker) apply whether the admin decides here or on the module's own page.
"""
from datetime import datetime, timezone
from types import SimpleNamespace

from fastapi import HTTPException

from app.models.campus_finance import ConcessionRequest, ExpenseRecord, RefundRequest
from app.models.campus_staff import CampusLeaveRequest
from app.models.campus_student import ServiceRequestStatus, StudentServiceRequest
from app.models.campus_teacher_ops import CampusRoom, CampusRoomBooking
from app.models.institution import InstitutionMember
from app.models.user import User
from app.services import campus_finance, campus_staff, campus_teacher_rooms, institution_service as institution_svc
from app.services.campus_admin_common import admin_scope

KINDS = ("concession", "refund", "expense", "leave", "certificate", "facility_booking")


def _name(db, member_id):
    member = db.get(InstitutionMember, member_id) if member_id else None
    user = db.get(User, member.user_id) if member else None
    return user.display_name if user else ""


def _iso(value):
    return institution_svc.utc(value).isoformat() if value else None


def _item(kind, row_id, title, subtitle, requested_at, who="", amount=None, href=""):
    return {
        "key": f"{kind}:{row_id}", "kind": kind, "id": row_id, "title": title, "subtitle": subtitle, "requested_by": who,
        "requested_at": _iso(requested_at), "amount": float(amount) if amount is not None else 0.0, "href": href,
    }


def collect(db, inst) -> list[dict]:
    """Every pending item, oldest first."""
    items = []
    for c in db.query(ConcessionRequest).filter_by(institution_id=inst.id, status="PENDING"):
        items.append(_item("concession", c.id, f"{c.request_type.title()} request", c.reason[:120], c.created_at, _name(db, c.student_member_id), c.amount, "/finance/scholarships"))
    for r in db.query(RefundRequest).filter_by(institution_id=inst.id, status="PENDING"):
        items.append(_item("refund", r.id, f"Refund · {r.refund_type.replace('_', ' ').title()}", _name(db, r.student_member_id), r.created_at, _name(db, r.student_member_id), r.amount, "/finance/scholarships"))
    for e in db.query(ExpenseRecord).filter_by(institution_id=inst.id, approval_status="PENDING"):
        items.append(_item("expense", e.id, f"Expense {e.voucher_no}", (e.description or e.category)[:120], e.created_at, "", e.amount, "/finance/expenses"))
    for lv in db.query(CampusLeaveRequest).filter_by(institution_id=inst.id, status="pending"):
        items.append(_item("leave", lv.id, f"Leave · {lv.days} day(s)", f"{lv.starts_on} to {lv.ends_on}", lv.created_at, _name(db, lv.member_id), None, "/staff/leave"))
    for s in db.query(StudentServiceRequest).filter(
        StudentServiceRequest.institution_id == inst.id, StudentServiceRequest.status.in_((ServiceRequestStatus.SUBMITTED, ServiceRequestStatus.IN_REVIEW)),
    ):
        items.append(_item("certificate", s.id, f"{s.request_type.value.replace('_', ' ').title()}", s.purpose[:120], s.created_at, _name(db, s.student_member_id), None, "/people/students"))
    rooms = {r.id: r.name for r in db.query(CampusRoom).filter_by(institution_id=inst.id)}
    for b in db.query(CampusRoomBooking).filter_by(institution_id=inst.id, status="pending"):
        items.append(_item("facility_booking", b.id, f"Booking · {rooms.get(b.room_id, 'Room')}", (b.purpose or "")[:120], b.created_at, _name(db, b.member_id), None, "/resources/bookings"))
    items.sort(key=lambda i: i["requested_at"] or "")
    return items


def inbox(db, institution_id, user, kind=None):
    inst, _ = admin_scope(db, institution_id, user)
    items = collect(db, inst)
    if kind:
        if kind not in KINDS:
            raise HTTPException(422, "Unknown approval kind.")
        items = [i for i in items if i["kind"] == kind]
    counts = {k: 0 for k in KINDS}
    for i in collect(db, inst) if kind else items:
        counts[i["kind"]] += 1
    return {"total": sum(counts.values()), "counts": counts, "items": items}


def count_pending(db, inst) -> int:
    return len(collect(db, inst))


def decide(db, institution_id, user, kind, item_id, approve: bool, note: str = ""):
    inst, _ = admin_scope(db, institution_id, user)
    if kind not in KINDS:
        raise HTTPException(422, "Unknown approval kind.")
    if kind == "concession":
        out = (campus_finance.approve_concession if approve else campus_finance.reject_concession)(db, inst.id, user, item_id)
    elif kind == "expense":
        out = (campus_finance.approve_expense if approve else campus_finance.reject_expense)(db, inst.id, user, item_id)
    elif kind == "refund":
        out = campus_finance.approve_refund(db, inst.id, user, item_id) if approve else _reject_refund(db, inst, user, item_id)
    elif kind == "leave":
        body = SimpleNamespace(note=note, override=False)
        out = (campus_staff.approve_leave if approve else campus_staff.reject_leave)(db, inst.id, user, item_id, body)
    elif kind == "facility_booking":
        out = campus_teacher_rooms.decide(db, inst.id, user, item_id, approve, note)
    else:
        out = _decide_certificate(db, inst, user, item_id, approve, note)
    return {"kind": kind, "id": item_id, "decision": "approved" if approve else "rejected", "result": out}


def _reject_refund(db, inst, user, refund_id):
    row = db.query(RefundRequest).filter_by(id=refund_id, institution_id=inst.id).first()
    if not row:
        raise HTTPException(404, "Refund request not found.")
    if row.status != "PENDING":
        raise HTTPException(409, "Refund already reviewed.")
    row.status, row.approved_by = "REJECTED", user.id
    institution_svc.audit(db, inst.id, user, "finance.refund_rejected", f"#{row.id}")
    institution_svc.save(db)
    return {"id": row.id, "status": row.status}


def _decide_certificate(db, inst, user, request_id, approve, note):
    row = db.query(StudentServiceRequest).filter_by(id=request_id, institution_id=inst.id).first()
    if not row:
        raise HTTPException(404, "Request not found.")
    if row.status not in (ServiceRequestStatus.SUBMITTED, ServiceRequestStatus.IN_REVIEW):
        raise HTTPException(409, "Only an open request can be decided.")
    if not approve and not note.strip():
        raise HTTPException(422, "Say why the request is rejected.")
    row.status = ServiceRequestStatus.READY if approve else ServiceRequestStatus.REJECTED
    row.reviewed_by, row.review_remark, row.reviewed_at = user.id, note.strip(), datetime.now(timezone.utc)
    institution_svc.audit(db, inst.id, user, "admin.certificate_decided", f"#{row.id} {'ready' if approve else 'rejected'}")
    institution_svc.save(db)
    return {"id": row.id, "status": row.status.value}
