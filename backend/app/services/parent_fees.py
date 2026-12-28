"""Fees for linked children: tuition accounts and campus finance invoices are separate ledgers, so both count."""
from fastapi import HTTPException

from app.models.campus_finance import StudentInvoice
from app.models.institution import InstitutionMember
from app.models.tuition import TuitionFeeAssignment, TuitionReceipt
from app.services import tuition_collection, tuition_service
from app.services.parent_academics import local_now
from app.services.parent_guard import linked_children

HIDDEN = ("DRAFT", "VOIDED")  # not issued yet, or withdrawn


def _money(value):
    return round(float(value or 0), 2)


def accounts(db, child):
    return tuition_service.self_accounts(db, child.institution.id, child.parent, child.student.id)["assignments"]


def invoices(db, child):
    today = local_now(child).date()
    rows = (db.query(StudentInvoice).filter_by(institution_id=child.institution.id, student_member_id=child.member.id)
            .filter(StudentInvoice.status.notin_(HIDDEN)).order_by(StudentInvoice.due_date, StudentInvoice.id))
    return [{"id": r.id, "number": r.invoice_number, "term": r.term_label, "source": r.source_module, "billed": _money(r.net_payable),
             "paid": _money(r.paid_amount), "balance": _money(r.balance_due), "due_on": r.due_date.isoformat(),
             "overdue": _money(r.balance_due) > 0 and r.due_date < today} for r in rows]


def totals(tuition, bills):
    tuition = [a for a in tuition if a["status"] != "cancelled"]  # nothing is owed on a cancelled account
    billed = sum(a["gross_amount"] - a["discounts_total"] - a["waivers_total"] for a in tuition) + sum(i["billed"] for i in bills)
    paid = sum(a["paid_total"] for a in tuition) + sum(i["paid"] for i in bills)
    balance = sum(a["balance"] for a in tuition) + sum(i["balance"] for i in bills)
    overdue = sum(r["balance"] for a in tuition for r in a["installments"] if r["status"] == "overdue") + sum(i["balance"] for i in bills if i["overdue"])
    return {"billed": _money(billed), "paid": _money(paid), "balance": _money(balance), "overdue": _money(overdue)}


def child_fees(db, child):
    tuition, bills = accounts(db, child), invoices(db, child)
    return {"studentId": child.student.id, "institutionId": child.institution.id, "canPayFees": bool(child.link.can_pay_fees),
            "accounts": tuition, "invoices": bills, "totals": totals(tuition, bills)}


def summary(db, parent):
    """Every linked child, per campus, and the sum. A suspended campus or one without Finance is listed but not counted."""
    children = []
    total = {"billed": 0.0, "paid": 0.0, "balance": 0.0, "overdue": 0.0}
    for child in linked_children(db, parent):
        available = not child.suspended and child.enabled("FINANCE")
        mine = totals(accounts(db, child), invoices(db, child)) if available else dict.fromkeys(total, 0)
        total = {k: _money(total[k] + mine[k]) for k in total}
        children.append({"studentId": child.student.id, "name": child.student.display_name, "institutionId": child.institution.id,
                         "institutionName": child.institution.name, "available": available, "canPayFees": bool(child.link.can_pay_fees), **mine})
    return {"currency": "INR", "totals": total, "children": children}


def _own_assignment(db, child, assignment_id):
    row = db.get(TuitionFeeAssignment, assignment_id)
    member = db.get(InstitutionMember, row.student_member_id) if row else None
    if not member or member.id != child.member.id:
        raise HTTPException(404, "Tuition fee account not found.")
    return row


def checkout(db, child, assignment_id, data):
    _own_assignment(db, child, assignment_id)
    return tuition_collection.create_online_order(db, child.institution.id, assignment_id, child.parent, data.installment_id, data.amount)


def receipt(db, child, receipt_id):
    row = db.get(TuitionReceipt, receipt_id)
    if not row or row.institution_id != child.institution.id:
        raise HTTPException(404, "Tuition receipt not found.")
    _own_assignment(db, child, row.assignment_id)
    return tuition_collection.receipt_document(db, child.institution.id, receipt_id, child.parent)
