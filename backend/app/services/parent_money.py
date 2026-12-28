"""A child's money beyond the open bills: receipts, the ledger, concessions, rebates, refunds and the hostel deposit."""
from app.models.campus_finance import ConcessionRequest, FinanceLedgerEntry, PaymentReceipt, RefundRequest, StudentInvoice
from app.models.campus_hostel import CampusHostelAllocation, CampusHostelMessRebate
from app.models.tuition import TuitionReceipt
from app.models.tuition_collection import TuitionOnlineOrder
from app.services import campus_finance, tuition_collection, tuition_service
from app.services.parent_fees import _money, _own_assignment, accounts

CREDITS = ("CONCESSION", "MESS_REBATE")


def _when(value):
    return value.isoformat()[:10] if value else None


def _receipts(db, child, tuition):
    """Tuition receipts open as official documents; finance-desk receipts carry their own details."""
    rows = []
    for account in tuition:
        for p in account["payments"]:
            if p.get("receipt"):
                rows.append({"kind": "tuition", "id": p["receipt"]["id"], "number": p["receipt"]["receipt_number"], "date": _when(p["paid_at"]),
                             "amount": p["amount"], "mode": p["method"], "status": p["status"], "head": account["plan"]["name"]})
    for r in (db.query(PaymentReceipt).filter_by(institution_id=child.institution.id, student_member_id=child.member.id)
              .order_by(PaymentReceipt.id.desc()).limit(100)):
        d = campus_finance.receipt_dict(r)
        rows.append({"kind": "finance", "id": r.id, "number": d["receipt_number"], "date": _when(r.collected_at), "amount": d["total_amount"],
                     "mode": d["payment_mode"], "status": d["status"], "head": "Campus fees"})
    return sorted(rows, key=lambda r: (r["date"] or "", r["number"]), reverse=True)


def _ledger(db, child, tuition):
    """Oldest first. `amount` is positive when it adds to what is owed and negative when it reduces it."""
    lines = []
    for a in tuition:
        if a["status"] == "cancelled":
            continue
        head = a["plan"]["name"]
        lines.append({"date": _when(a["assigned_on"]), "label": f"{head}: fee charged", "amount": a["gross_amount"]})
        lines += [{"date": _when(x["created_at"]), "label": f"{head}: {x['kind'].replace('_', ' ')}", "amount": -abs(x["amount"])}
                  for x in a["adjustments"] if x["status"] == "posted"]
        lines += [{"date": _when(p["paid_at"]), "label": f"{head}: payment {p['receipt']['receipt_number']}", "amount": -p["amount"]}
                  for p in a["payments"] if p["status"] != "reversed" and p.get("receipt")]
    drafts = {i for i, in db.query(StudentInvoice.id).filter_by(student_member_id=child.member.id, status="DRAFT")}
    for e in (db.query(FinanceLedgerEntry).filter_by(institution_id=child.institution.id, student_member_id=child.member.id)
              .order_by(FinanceLedgerEntry.id).limit(500)):
        if e.invoice_id not in drafts:
            sign = 1 if e.entry_type == "DEBIT" else -1
            lines.append({"date": _when(e.created_at), "label": f"{e.category.replace('_', ' ').title()} {e.reference_no}".strip(),
                          "amount": sign * _money(e.amount)})
    return sorted(lines, key=lambda x: x["date"] or "")


def statement(db, child):
    tuition = accounts(db, child)
    mine = {"institution_id": child.institution.id, "student_member_id": child.member.id}
    concessions = [{"id": c.id, "type": c.request_type, "amount": _money(c.amount), "reason": c.reason, "status": c.status, "date": _when(c.created_at)}
                   for c in db.query(ConcessionRequest).filter_by(**mine).order_by(ConcessionRequest.id.desc()).limit(100)]
    refunds = [{"id": r.id, "type": r.refund_type, "amount": _money(r.amount), "mode": r.payout_mode, "status": r.status, "date": _when(r.created_at)}
               for r in db.query(RefundRequest).filter_by(**mine).order_by(RefundRequest.id.desc()).limit(100)]
    rebates = [{"id": r.id, "from_date": _when(r.from_date), "to_date": _when(r.to_date), "status": r.status,
                "credited": _money(r.credited), "reason": r.reason}
               for r in db.query(CampusHostelMessRebate).filter_by(member_id=child.member.id).order_by(CampusHostelMessRebate.id.desc()).limit(50)]
    room = (db.query(CampusHostelAllocation).filter_by(member_id=child.member.id)
            .filter(CampusHostelAllocation.security_deposit.isnot(None)).order_by(CampusHostelAllocation.id.desc()).first())
    credits = (db.query(FinanceLedgerEntry).filter_by(**mine)
               .filter(FinanceLedgerEntry.category.in_(CREDITS), FinanceLedgerEntry.entry_type == "CREDIT"))
    # Tuition accounts already net their discounts and waivers (posted mess rebates are waivers there).
    relief = sum(a["discounts_total"] + a["waivers_total"] for a in tuition if a["status"] != "cancelled") + sum(_money(e.amount) for e in credits)
    return {"relief": _money(relief), "receipts": _receipts(db, child, tuition), "ledger": _ledger(db, child, tuition),
            "concessions": concessions, "refunds": refunds, "rebates": rebates,
            "deposit": {"amount": _money(room.security_deposit), "held": room.status == "active"} if room else None}


def online_payments(db, child):
    return bool(tuition_collection.online_ready() and not tuition_collection.payments_switched_off(db, child.institution.id, child.parent))


def _own_order(db, child, order_id):
    row = db.get(TuitionOnlineOrder, order_id)
    if row and row.institution_id == child.institution.id:
        _own_assignment(db, child, row.assignment_id)  # 404 unless it is this child's account
        return row
    from fastapi import HTTPException

    raise HTTPException(404, "Online order not found.")


def verify(db, child, order_id, data):
    _own_order(db, child, order_id)
    return tuition_collection.verify_online_order(db, child.institution.id, order_id, child.parent, data)


def reconcile(db, child, order_id):
    _own_order(db, child, order_id)
    return tuition_collection.reconcile_online_order(db, child.institution.id, order_id, child.parent)
