"""Detail for one approvals item (Phase A4): who asked, the figures, what approving would affect, and any conflict."""
from fastapi import HTTPException

from app.models.campus_finance import ConcessionRequest, ExpenseRecord, RefundRequest
from app.models.campus_staff import CampusLeaveRequest, CampusLeaveType
from app.models.campus_student import StudentServiceRequest
from app.models.campus_teacher_ops import CampusRoom, CampusRoomBooking
from app.services import campus_admin_approvals as approvals, campus_admin_hr, campus_teacher_rooms, institution_service as institution_svc
from app.services.campus_admin_common import admin_scope


def _fact(label, value):
    return {"label": label, "value": "" if value is None else str(value)}


def _find(db, inst, kind, item_id):
    for item in approvals.collect(db, inst):
        if item["kind"] == kind and item["id"] == item_id:
            return item
    raise HTTPException(404, "This item is no longer pending.")


def detail(db, institution_id, user, kind, item_id):
    inst, _ = admin_scope(db, institution_id, user)
    if kind not in approvals.KINDS:
        raise HTTPException(422, "Unknown approval kind.")
    item = _find(db, inst, kind, item_id)
    facts, notes, impact, conflict = [], "", "", None
    if kind == "concession":
        r = db.get(ConcessionRequest, item_id)
        facts = [_fact("Type", r.request_type.title()), _fact("Amount", f"{float(r.amount):,.2f}")]
        notes, impact = r.reason, "Approving reduces what this student owes."
    elif kind == "refund":
        r = db.get(RefundRequest, item_id)
        facts = [_fact("Refund for", r.refund_type.replace("_", " ").title()), _fact("Amount", f"{float(r.amount):,.2f}"), _fact("Payout", r.payout_mode.replace("_", " ").title())]
        impact = "Approving queues the payout for Finance."
    elif kind == "expense":
        r = db.get(ExpenseRecord, item_id)
        facts = [_fact("Voucher", r.voucher_no), _fact("Category", r.category.title()), _fact("Amount", f"{float(r.amount):,.2f}"), _fact("Spent on", r.expense_date)]
        notes = r.description
        limit = approvals.expense_limit(db, inst)
        impact = f"Over the {limit:,.0f} approval limit." if item["high_value"] else "Below the high-value limit."
    elif kind == "leave":
        r = db.get(CampusLeaveRequest, item_id)
        ltype = db.get(CampusLeaveType, r.type_id)
        queue = next((q for q in campus_admin_hr.leave_queue(db, inst.id, user, "pending") if q["id"] == item_id), None)
        slots = queue["affected_slots"] if queue else []
        facts = [_fact("Leave type", ltype.name if ltype else ""), _fact("From", r.starts_on), _fact("To", r.ends_on), _fact("Days", r.days)]
        notes = r.note
        impact = f"{len(slots)} timetable slot(s) fall in these dates; approving hands them to the nominated substitute." if slots else "No timetable slot falls in these dates."
    elif kind == "certificate":
        r = db.get(StudentServiceRequest, item_id)
        facts = [_fact("Certificate", r.request_type.value.replace("_", " ").title()), _fact("Purpose", r.purpose)]
        notes, impact = r.details or "", "Approving marks it Ready for the student to download."
    else:
        r = db.get(CampusRoomBooking, item_id)
        room = db.get(CampusRoom, r.room_id)
        starts, ends = institution_svc.utc(r.starts_at), institution_svc.utc(r.ends_at)
        facts = [_fact("Room", room.name if room else ""), _fact("From", starts.strftime("%d %b %Y %H:%M")), _fact("To", ends.strftime("%d %b %Y %H:%M"))]
        notes = r.purpose
        clash = campus_teacher_rooms.conflicts(db, r.room_id, r.starts_at, r.ends_at, exclude_id=r.id)
        impact = "Approving confirms the room for the requester."
        if clash:
            conflict = f"{len(clash)} other booking(s) already hold this room at this time. Approving will be refused."
    return {"item": item, "facts": facts, "notes": notes or "", "impact": impact, "conflict": conflict}
