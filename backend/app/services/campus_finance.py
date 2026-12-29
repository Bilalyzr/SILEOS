"""Campus OS Finance ledger engine (Phase F1).

All posting helpers share one invariant: **the ledger is append-only**. Any
money movement appends a FinanceLedgerEntry and re-derives the invoice's
paid_amount / balance_due / status in the same transaction. Nothing updates
or deletes ledger rows; reversals append REVERSAL credits instead.
"""

import json
from datetime import date, timedelta
from decimal import Decimal
from typing import Any, Optional

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.campus_finance import (
    ConcessionRequest,
    ExpenseRecord,
    FinanceLedgerEntry,
    FinanceVendor,
    FeeHead,
    FeeStructure,
    PaymentReceipt,
    RefundRequest,
    ScholarshipScheme,
    StudentInvoice,
)
from app.models.institution import InstitutionMember
from app.services import institution_service as institution_svc

INVOICE_STATUSES = ("DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE", "VOIDED")
PAYMENT_MODES = ("CASH", "UPI", "CARD", "BANK_TRANSFER", "CHEQUE_DD", "ONLINE_GATEWAY")


def _money(value: Any) -> Decimal:
    return Decimal(str(value if value is not None else 0))


def _json_loads(text: str, fallback: Any) -> Any:
    try:
        return json.loads(text) if text else fallback
    except Exception:
        return fallback


def _ops(db: Session, institution_id: int, user):
    """Finance operations: owner / admin / finance."""
    return institution_svc.scope(db, institution_id, user, institution_svc.FEE_OPS)


def _approver(db: Session, institution_id: int, user):
    """Approvals (scholarships / waivers / refunds / expenses): owner + admin
    only — finance drafts, management approves (spec F1 RBAC)."""
    return institution_svc.scope(db, institution_id, user, ("owner", "admin"))


def next_number(db: Session, institution_id: int, prefix: str, model, column) -> str:
    year = date.today().year
    count = (
        db.query(model)
        .filter_by(institution_id=institution_id)
        .count()
        + 1
    )
    return f"{prefix}-{year}-{count:05d}"


# ----------------------------------------------------------------- ledger


def _append_entry(
    db: Session,
    institution_id: int,
    student_member_id: int,
    invoice_id: Optional[int],
    entry_type: str,
    category: str,
    amount: Decimal,
    reference_no: str,
    remarks: str,
    user_id: int,
) -> FinanceLedgerEntry:
    """Append one immutable ledger row with the student's new running balance
    (DEBIT increases what they owe, CREDIT reduces it)."""
    last = (
        db.query(FinanceLedgerEntry)
        .filter_by(institution_id=institution_id, student_member_id=student_member_id)
        .order_by(FinanceLedgerEntry.id.desc())
        .first()
    )
    running = _money(last.running_balance) if last else Decimal(0)
    delta = amount if entry_type == "DEBIT" else -amount
    entry = FinanceLedgerEntry(
        institution_id=institution_id,
        student_member_id=student_member_id,
        invoice_id=invoice_id,
        entry_type=entry_type,
        category=category,
        amount=amount,
        running_balance=running + delta,
        reference_no=reference_no,
        remarks=remarks,
        created_by=user_id,
    )
    db.add(entry)
    db.flush()
    return entry


def _rederive_invoice(db: Session, invoice: StudentInvoice) -> None:
    """Recompute paid/balance/status from the invoice's ledger credits — the
    single source of truth (spec F1: atomic invoice + ledger update)."""
    credits = (
        db.query(FinanceLedgerEntry)
        .filter(
            FinanceLedgerEntry.invoice_id == invoice.id,
            FinanceLedgerEntry.entry_type == "CREDIT",
            FinanceLedgerEntry.category.in_(("PAYMENT", "CONCESSION", "MESS_REBATE", "REFUND_APPLIED")),
        )
        .all()
    )
    paid = sum((_money(c.amount) for c in credits if c.category == "PAYMENT"), Decimal(0))
    concession = sum(
        (_money(c.amount) for c in credits if c.category in ("CONCESSION", "MESS_REBATE", "REFUND_APPLIED")),
        Decimal(0),
    )
    invoice.paid_amount = paid
    invoice.concession_amount = concession
    invoice.balance_due = max(Decimal(0), _money(invoice.net_payable) - paid - concession)
    if invoice.status == "VOIDED":
        return
    if invoice.balance_due <= 0:
        invoice.status = "PAID"
    elif paid > 0:
        invoice.status = "PARTIALLY_PAID"
    elif invoice.status == "DRAFT":
        invoice.status = "DRAFT"


def _student_exists(db: Session, institution_id: int, student_member_id: int) -> None:
    member = (
        db.query(InstitutionMember)
        .filter_by(institution_id=institution_id, id=student_member_id, status="active")
        .first()
    )
    if not member:
        raise HTTPException(404, "Student not found on this campus.")


# ---------------------------------------------------------------- invoices


def create_invoice(db: Session, institution_id: int, user, data, commit: bool = True) -> dict:
    institution, _ = _ops(db, institution_id, user)
    _student_exists(db, institution.id, data.student_member_id)
    items = data.line_items or []
    gross = sum(_money(i.get("amount", 0)) for i in items)
    if gross <= 0:
        raise HTTPException(422, "An invoice needs at least one priced line item.")
    invoice = StudentInvoice(
        institution_id=institution.id,
        invoice_number=next_number(db, institution.id, "INV", StudentInvoice, StudentInvoice.invoice_number),
        student_member_id=data.student_member_id,
        academic_year=data.academic_year,
        term_label=data.term_label or "",
        line_items=json.dumps(items),
        gross_amount=gross,
        net_payable=gross,
        balance_due=gross,
        due_date=data.due_date,
        status="ISSUED",
        source_module=data.source_module or "MANUAL",
        created_by=user.id,
    )
    db.add(invoice)
    db.flush()
    _append_entry(
        db, institution.id, invoice.student_member_id, invoice.id,
        "DEBIT", "INVOICE", gross, invoice.invoice_number,
        f"{data.term_label or 'Invoice'} issued", user.id,
    )
    institution_svc.audit(db, institution.id, user, "finance.invoice_issued", invoice.invoice_number)
    if commit:
        institution_svc.save(db)
    else:  # the caller (atomic enrollment) commits once, after everything else succeeded
        db.flush()
    return invoice_dict(invoice)


def invoice_dict(invoice: StudentInvoice) -> dict:
    return {
        "id": invoice.id,
        "invoice_number": invoice.invoice_number,
        "student_member_id": invoice.student_member_id,
        "academic_year": invoice.academic_year,
        "term_label": invoice.term_label,
        "line_items": _json_loads(invoice.line_items, []),
        "gross_amount": float(invoice.gross_amount),
        "concession_amount": float(invoice.concession_amount),
        "late_fee_amount": float(invoice.late_fee_amount),
        "net_payable": float(invoice.net_payable),
        "paid_amount": float(invoice.paid_amount),
        "balance_due": float(invoice.balance_due),
        "due_date": invoice.due_date.isoformat(),
        "status": invoice.status,
        "source_module": invoice.source_module,
    }


def list_invoices(db: Session, institution_id: int, user, status: str | None = None, student_member_id: int | None = None) -> list[dict]:
    institution, _ = _ops(db, institution_id, user)
    query = db.query(StudentInvoice).filter_by(institution_id=institution.id)
    if status:
        query = query.filter_by(status=status)
    if student_member_id:
        query = query.filter_by(student_member_id=student_member_id)
    return [invoice_dict(i) for i in query.order_by(StudentInvoice.id.desc()).limit(300).all()]


def void_invoice(db: Session, institution_id: int, user, invoice_id: int) -> dict:
    """Campus admin hard stop: a voided invoice stops accepting money. The
    ledger rows remain (append-only); a REVERSAL credit zeroes the balance."""
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.MANAGERS)
    invoice = db.query(StudentInvoice).filter_by(id=invoice_id, institution_id=institution.id).first()
    if not invoice:
        raise HTTPException(404, "Invoice not found.")
    if invoice.status == "VOIDED":
        raise HTTPException(409, "Invoice already voided.")
    _append_entry(
        db, institution.id, invoice.student_member_id, invoice.id,
        "CREDIT", "REVERSAL", _money(invoice.balance_due), invoice.invoice_number,
        "Invoice voided by superadmin", user.id,
    )
    invoice.status = "VOIDED"
    invoice.balance_due = 0
    institution_svc.audit(db, institution.id, user, "finance.invoice_voided", invoice.invoice_number)
    institution_svc.save(db)
    return invoice_dict(invoice)


# ---------------------------------------------------------------- payments


def receipt_dict(receipt: PaymentReceipt) -> dict:
    return {
        "id": receipt.id,
        "receipt_number": receipt.receipt_number,
        "student_member_id": receipt.student_member_id,
        "invoice_allocations": _json_loads(receipt.invoice_allocations, []),
        "total_amount": float(receipt.total_amount),
        "payment_mode": receipt.payment_mode,
        "transaction_ref": receipt.transaction_ref,
        "cheque": {
            "cheque_no": receipt.cheque_no,
            "bank": receipt.cheque_bank,
            "date": receipt.cheque_date.isoformat() if receipt.cheque_date else None,
        }
        if receipt.payment_mode == "CHEQUE_DD"
        else None,
        "status": receipt.status,
        "collected_at": receipt.collected_at.isoformat() if receipt.collected_at else None,
    }


def record_payment(db: Session, institution_id: int, user, data) -> dict:
    """Post a payment against one or more invoices (oldest due first within the
    given allocations). CHEQUE_DD lands as PENDING_CLEARANCE and does NOT
    credit the ledger until cleared (spec F1)."""
    institution, _ = _ops(db, institution_id, user)
    _student_exists(db, institution.id, data.student_member_id)
    allocations = [a.model_dump() if hasattr(a, "model_dump") else dict(a) for a in (data.invoice_allocations or [])]
    total = sum(_money(a.get("amount", 0)) for a in allocations)
    if total <= 0:
        raise HTTPException(422, "A payment needs at least one allocation with an amount.")
    others = db.query(StudentInvoice.invoice_number).filter(
        StudentInvoice.institution_id == institution.id, StudentInvoice.id.in_([a.get("invoiceId") for a in allocations]),
        StudentInvoice.student_member_id != data.student_member_id).all()
    if others:
        raise HTTPException(422, f"Invoice {others[0][0]} belongs to another student.")
    is_cheque = data.payment_mode == "CHEQUE_DD"
    receipt = PaymentReceipt(
        institution_id=institution.id,
        receipt_number=next_number(db, institution.id, "RCP", PaymentReceipt, PaymentReceipt.receipt_number),
        student_member_id=data.student_member_id,
        invoice_allocations=json.dumps(allocations),
        total_amount=total,
        payment_mode=data.payment_mode,
        transaction_ref=data.transaction_ref or "",
        cheque_no=(data.cheque_meta.model_dump() if data.cheque_meta else {}).get("chequeNo", "") if is_cheque else "",
        cheque_bank=(data.cheque_meta.model_dump() if data.cheque_meta else {}).get("bankName", "") if is_cheque else "",
        cheque_date=(data.cheque_meta.model_dump() if data.cheque_meta else {}).get("chequeDate") if is_cheque else None,
        collected_by=user.id,
        status="PENDING_CLEARANCE" if is_cheque else "POSTED",
    )
    db.add(receipt)
    db.flush()

    if not is_cheque:
        _credit_allocations(db, institution.id, receipt, allocations, user.id)
    institution_svc.audit(
        db, institution.id, user, "finance.payment_recorded",
        f"{receipt.receipt_number} ₹{total} {data.payment_mode}",
    )
    institution_svc.save(db)
    return receipt_dict(receipt)


def _credit_allocations(db: Session, institution_id: int, receipt: PaymentReceipt, allocations: list, user_id: int) -> None:
    for allocation in allocations:
        invoice = db.query(StudentInvoice).filter_by(
            id=allocation.get("invoiceId"), institution_id=institution_id
        ).first()
        if not invoice:
            raise HTTPException(404, f"Invoice {allocation.get('invoiceId')} not found.")
        if invoice.status in ("VOIDED", "PAID"):
            raise HTTPException(409, f"Invoice {invoice.invoice_number} is {invoice.status}.")
        amount = min(_money(allocation.get("amount", 0)), _money(invoice.balance_due))
        if amount <= 0:
            continue
        _append_entry(
            db, institution_id, invoice.student_member_id, invoice.id,
            "CREDIT", "PAYMENT", amount, receipt.receipt_number,
            f"Payment via {receipt.payment_mode}", user_id,
        )
        _rederive_invoice(db, invoice)


def clear_cheque(db: Session, institution_id: int, user, receipt_id: int) -> dict:
    """CHEQUE_DD cleared → the pending receipt credits the invoices now."""
    institution, _ = _ops(db, institution_id, user)
    receipt = db.query(PaymentReceipt).filter_by(id=receipt_id, institution_id=institution.id).first()
    if not receipt:
        raise HTTPException(404, "Receipt not found.")
    if receipt.status != "PENDING_CLEARANCE":
        raise HTTPException(409, "Only PENDING_CLEARANCE receipts can be cleared.")
    _credit_allocations(db, institution.id, receipt, _json_loads(receipt.invoice_allocations, []), user.id)
    receipt.status = "POSTED"
    institution_svc.audit(db, institution.id, user, "finance.cheque_cleared", receipt.receipt_number)
    institution_svc.save(db)
    return receipt_dict(receipt)


def bounce_cheque(db: Session, institution_id: int, user, receipt_id: int, bounce_fee: Decimal | None = None) -> dict:
    """CHEQUE_DD bounced → the pending receipt is REVERSED (nothing was ever
    credited) and an optional bounce-fee DEBIT lands on the student."""
    institution, _ = _ops(db, institution_id, user)
    receipt = db.query(PaymentReceipt).filter_by(id=receipt_id, institution_id=institution.id).first()
    if not receipt:
        raise HTTPException(404, "Receipt not found.")
    if receipt.status != "PENDING_CLEARANCE":
        raise HTTPException(409, "Only PENDING_CLEARANCE receipts can bounce.")
    receipt.status = "REVERSED"
    if bounce_fee and bounce_fee > 0:
        _append_entry(
            db, institution.id, receipt.student_member_id, None,
            "DEBIT", "BOUNCE_FEE", bounce_fee, receipt.receipt_number,
            "Cheque bounce fee", user.id,
        )
    institution_svc.audit(db, institution.id, user, "finance.cheque_bounced", receipt.receipt_number)
    institution_svc.save(db)
    return receipt_dict(receipt)


def reverse_receipt(db: Session, institution_id: int, user, receipt_id: int, remarks: str) -> dict:
    """Immutable reversal, by the campus admin or owner (finance staff cannot): append REVERSAL debits
    for the posted allocations instead of touching the original rows. A reason is mandatory."""
    institution, member = institution_svc.scope(db, institution_id, user, institution_svc.MANAGERS)
    if not (remarks or "").strip():
        raise HTTPException(422, "A reversal reason is mandatory.")
    receipt = db.query(PaymentReceipt).filter_by(id=receipt_id, institution_id=institution.id).first()
    if not receipt:
        raise HTTPException(404, "Receipt not found.")
    if receipt.status != "POSTED":
        raise HTTPException(409, "Only POSTED receipts can be reversed.")
    _credit_allocations_reversal(db, institution.id, receipt, _json_loads(receipt.invoice_allocations, []), user.id, remarks)
    receipt.status = "REVERSED"
    institution_svc.audit(db, institution.id, user, "finance.receipt_reversed", receipt.receipt_number)
    institution_svc.save(db)
    return receipt_dict(receipt)


def _credit_allocations_reversal(db: Session, institution_id: int, receipt: PaymentReceipt, allocations: list, user_id: int, remarks: str) -> None:
    for allocation in allocations:
        invoice = db.query(StudentInvoice).filter_by(
            id=allocation.get("invoiceId"), institution_id=institution_id
        ).first()
        if not invoice:
            continue
        amount = min(_money(allocation.get("amount", 0)), _money(invoice.paid_amount))
        if amount <= 0:
            continue
        _append_entry(
            db, institution_id, invoice.student_member_id, invoice.id,
            "DEBIT", "REVERSAL", amount, receipt.receipt_number,
            remarks or "Receipt reversed", user_id,
        )
        invoice.paid_amount = max(Decimal(0), _money(invoice.paid_amount) - amount)
        invoice.balance_due = max(Decimal(0), _money(invoice.net_payable) - invoice.concession_amount - invoice.paid_amount)
        if invoice.status == "PAID" and invoice.balance_due > 0:
            invoice.status = "PARTIALLY_PAID" if invoice.paid_amount > 0 else "OVERDUE"


# ------------------------------------------------- concessions & refunds


def approve_concession(db: Session, institution_id: int, user, request_id: int) -> dict:
    """Approval credits the invoice via a CONCESSION ledger entry (spec F1)."""
    institution, _ = _approver(db, institution_id, user)
    request = db.query(ConcessionRequest).filter_by(id=request_id, institution_id=institution.id).first()
    if not request:
        raise HTTPException(404, "Concession request not found.")
    if request.status != "PENDING":
        raise HTTPException(409, "Request already reviewed.")
    open_invoices = db.query(StudentInvoice).filter(
        StudentInvoice.institution_id == institution.id, StudentInvoice.student_member_id == request.student_member_id,
        StudentInvoice.status.notin_(("VOIDED", "PAID")), StudentInvoice.balance_due > 0)
    if request.invoice_id:
        open_invoices = db.query(StudentInvoice).filter_by(
            id=request.invoice_id, institution_id=institution.id, student_member_id=request.student_member_id)
    invoices = open_invoices.order_by(StudentInvoice.due_date, StudentInvoice.id).all()
    # With nothing open there is nothing to reduce: the approval is recorded on its own.
    request.status = "APPROVED"
    request.reviewed_by = user.id
    left = _money(request.amount)
    for invoice in invoices:
        amount = min(left, _money(invoice.balance_due))
        if amount <= 0:
            continue
        left -= amount
        _append_entry(
            db, institution.id, invoice.student_member_id, invoice.id,
            "CREDIT", "CONCESSION", amount, f"CONC-{request.id}",
            request.request_type, user.id,
        )
        _rederive_invoice(db, invoice)
    institution_svc.audit(db, institution.id, user, "finance.concession_approved", f"#{request.id}")
    institution_svc.save(db)
    return {"id": request.id, "status": request.status}


def reject_concession(db: Session, institution_id: int, user, request_id: int) -> dict:
    institution, _ = _approver(db, institution_id, user)
    request = db.query(ConcessionRequest).filter_by(id=request_id, institution_id=institution.id).first()
    if not request:
        raise HTTPException(404, "Concession request not found.")
    if request.status != "PENDING":
        raise HTTPException(409, "Request already reviewed.")
    request.status = "REJECTED"
    request.reviewed_by = user.id
    institution_svc.save(db)
    return {"id": request.id, "status": request.status}


def approve_refund(db: Session, institution_id: int, user, request_id: int) -> dict:
    institution, _ = _approver(db, institution_id, user)
    request = db.query(RefundRequest).filter_by(id=request_id, institution_id=institution.id).first()
    if not request:
        raise HTTPException(404, "Refund request not found.")
    if request.status != "PENDING":
        raise HTTPException(409, "Refund already reviewed.")
    request.status = "APPROVED"
    request.approved_by = user.id
    institution_svc.save(db)
    return {"id": request.id, "status": request.status}


def pay_refund(db: Session, institution_id: int, user, request_id: int) -> dict:
    """Payout posts a REFUND credit against the student's ledger (reduces what
    they owe; overpayments go negative = credit balance)."""
    institution, _ = _ops(db, institution_id, user)
    request = db.query(RefundRequest).filter_by(id=request_id, institution_id=institution.id).first()
    if not request or request.status != "APPROVED":
        raise HTTPException(409, "Refund must be APPROVED before payout.")
    _append_entry(
        db, institution.id, request.student_member_id, None,
        "CREDIT", "REFUND", _money(request.amount), f"REF-{request.id}",
        request.refund_type, user.id,
    )
    request.status = "PAID"
    institution_svc.audit(db, institution.id, user, "finance.refund_paid", f"#{request.id}")
    institution_svc.save(db)
    return {"id": request.id, "status": request.status}


# --------------------------------------------------- overdue + clearance


def sweep_overdue(db: Session, institution_id: int, user) -> dict:
    """Mark OVERDUE (today > dueDate and balance > 0) and post LATE_FEE debits
    per the structure's graceDays / type / maxCap. Idempotent per day."""
    institution, _ = _ops(db, institution_id, user)
    today = date.today()
    invoices = (
        db.query(StudentInvoice)
        .filter(
            StudentInvoice.institution_id == institution.id,
            StudentInvoice.status.in_(("ISSUED", "PARTIALLY_PAID")),
            StudentInvoice.due_date < today,
        )
        .all()
    )
    marked, late_fees = 0, 0
    for invoice in invoices:
        invoice.status = "OVERDUE"
        marked += 1
        structure = (
            db.query(FeeStructure)
            .filter_by(institution_id=institution.id, academic_year=invoice.academic_year)
            .first()
        )
        if structure is None or _money(structure.late_fee_amount) <= 0:
            continue
        already = (
            db.query(FinanceLedgerEntry)
            .filter(
                FinanceLedgerEntry.invoice_id == invoice.id,
                FinanceLedgerEntry.category == "LATE_FEE",
                FinanceLedgerEntry.created_at >= today - timedelta(days=1),
            )
            .count()
        )
        if already:
            continue
        days_late = (today - invoice.due_date).days - structure.late_fee_grace_days
        if days_late <= 0:
            continue
        fee = _money(structure.late_fee_amount)
        if structure.late_fee_type == "DAILY":
            fee = min(fee * days_late, _money(structure.late_fee_max_cap) if structure.late_fee_max_cap else fee * days_late)
        elif structure.late_fee_max_cap:
            fee = min(fee, _money(structure.late_fee_max_cap))
        if fee <= 0:
            continue
        invoice.late_fee_amount = _money(invoice.late_fee_amount) + fee
        invoice.net_payable = _money(invoice.net_payable) + fee
        invoice.balance_due = _money(invoice.balance_due) + fee
        _append_entry(
            db, institution.id, invoice.student_member_id, invoice.id,
            "DEBIT", "LATE_FEE", fee, invoice.invoice_number,
            f"{days_late} day(s) late", user.id,
        )
        late_fees += 1
    institution_svc.save(db)
    return {"marked_overdue": marked, "late_fees_posted": late_fees}


def get_student_clearance(db: Session, institution_id: int, student_member_id: int) -> dict:
    """Read-only clearance badge for Hostel checkout, Transport passes and Exam
    hall tickets (spec F1 cross-module read API)."""
    invoices = (
        db.query(StudentInvoice)
        .filter_by(institution_id=institution_id, student_member_id=student_member_id)
        .all()
    )
    total_due = sum((_money(i.balance_due) for i in invoices if i.status != "VOIDED"), Decimal(0))
    from app.services import campus_dues

    due = {m: campus_dues.module_due(db, institution_id, student_member_id, m) for m in ("HOSTEL", "TRANSPORT")}
    total_due += sum(due[m] - campus_dues.ledger_due(db, institution_id, student_member_id, m) for m in due)
    hostel_due, transport_due = due["HOSTEL"], due["TRANSPORT"]
    exam_invoices = [i for i in invoices if i.line_items and '"EXAM"' in (i.line_items or "")]
    exam_cleared = all(_money(i.balance_due) <= 0 for i in exam_invoices) if exam_invoices else True
    hostel_cleared = hostel_due <= 0
    return {
        "total_due": float(total_due),
        "hostel_due": float(hostel_due),
        "transport_due": float(transport_due),
        "exam_fee_cleared": exam_cleared,
        "hostel_cleared": hostel_cleared,
    }


# ------------------------------------------------------- student self-view


def my_finance(db: Session, institution_id: int, user) -> dict:
    """camp_student self-only view: own invoices, receipts and dues."""
    institution, member = institution_svc.scope(db, institution_id, user)
    invoices = (
        db.query(StudentInvoice)
        .filter_by(institution_id=institution.id, student_member_id=member.id)
        .order_by(StudentInvoice.id.desc())
        .limit(100)
        .all()
    )
    from app.models.campus_finance import PaymentReceipt as Receipt

    receipts = (
        db.query(Receipt)
        .filter_by(institution_id=institution.id, student_member_id=member.id)
        .order_by(Receipt.id.desc())
        .limit(50)
        .all()
    )
    # Own scholarships/concessions and refund status only (filtered on the
    # caller's member id, never on a client-supplied one). Internal staff ids
    # (requested_by / reviewed_by) are not exposed to the student.
    concessions = (
        db.query(ConcessionRequest)
        .filter_by(institution_id=institution.id, student_member_id=member.id)
        .order_by(ConcessionRequest.id.desc())
        .limit(100)
        .all()
    )
    refunds = (
        db.query(RefundRequest)
        .filter_by(institution_id=institution.id, student_member_id=member.id)
        .order_by(RefundRequest.id.desc())
        .limit(100)
        .all()
    )
    return {
        "invoices": [invoice_dict(i) for i in invoices],
        "receipts": [receipt_dict(r) for r in receipts],
        "clearance": get_student_clearance(db, institution.id, member.id),
        "concessions": [
            {
                "id": c.id, "invoice_id": c.invoice_id, "request_type": c.request_type,
                "amount": float(c.amount), "reason": c.reason, "status": c.status,
                "created_at": c.created_at.isoformat() if c.created_at else None,
            }
            for c in concessions
        ],
        "refunds": [
            {
                "id": r.id, "refund_type": r.refund_type, "amount": float(r.amount),
                "payout_mode": r.payout_mode, "status": r.status,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in refunds
        ],
    }


def fin_clearance_scope(db: Session, institution_id: int, user):
    """FIN_CLEAR gate: management + finance + warden + manager may read
    clearance badges; camp_teacher stays 403 (spec F1)."""
    return institution_svc.scope(db, institution_id, user, institution_svc.FIN_CLEAR)


# --------------------------------------------------- Phase F2 collection ops


def search_students(db: Session, institution_id: int, user, q: str) -> list[dict]:
    """Fee-desk student search (FEE_OPS) by name, email, phone or admission
    number. Roll numbers do not exist in the schema; admission number covers it."""
    institution, _ = _ops(db, institution_id, user)
    from sqlalchemy import or_

    from app.models.admissions import CampusLearnerProfile
    from app.models.user import User, UserProfile

    needle = f"%{(q or '').strip()}%"
    rows = (
        db.query(InstitutionMember, User, CampusLearnerProfile, UserProfile)
        .join(User, User.id == InstitutionMember.user_id)
        .outerjoin(UserProfile, UserProfile.user_id == User.id)
        .outerjoin(
            CampusLearnerProfile,
            (CampusLearnerProfile.member_id == InstitutionMember.id)
            & (CampusLearnerProfile.institution_id == institution.id),
        )
        .filter(
            InstitutionMember.institution_id == institution.id,
            InstitutionMember.role == "student",
            InstitutionMember.status == "active",
            or_(
                User.display_name.ilike(needle),
                User.user_email.ilike(needle),
                UserProfile.phone.ilike(needle),
                CampusLearnerProfile.admission_number.ilike(needle),
            ),
        )
        .order_by(User.display_name)
        .limit(25)
        .all()
    )
    return [
        {
            "member_id": m.id,
            "user_id": u.id,
            "full_name": u.display_name,
            "email": u.user_email,
            "phone": (p2.phone if p2 else "") or "",
            "admission_number": (p.admission_number if p else "") or "",
            "department": m.department or "",
        }
        for m, u, p, p2 in rows
    ]


def list_receipts(
    db: Session,
    institution_id: int,
    user,
    status: str | None = None,
    payment_mode: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
) -> list[dict]:
    """Filterable receipts register (Tab 2 of the collection desk)."""
    institution, _ = _ops(db, institution_id, user)
    from app.models.user import User

    query = (
        db.query(PaymentReceipt, User.display_name)
        .join(User, User.id == PaymentReceipt.collected_by)
        .filter(PaymentReceipt.institution_id == institution.id)
    )
    if status:
        query = query.filter(PaymentReceipt.status == status)
    if payment_mode:
        query = query.filter(PaymentReceipt.payment_mode == payment_mode)
    if date_from:
        query = query.filter(PaymentReceipt.collected_at >= date_from)
    if date_to:
        query = query.filter(PaymentReceipt.collected_at < date_to + timedelta(days=1))
    rows = query.order_by(PaymentReceipt.id.desc()).limit(300).all()
    return [
        {
            **receipt_dict(receipt),
            "collected_at": receipt.collected_at.isoformat() if receipt.collected_at else None,
            "collected_by": receipt.collected_by,
            "collected_by_name": cashier_name or "",
        }
        for receipt, cashier_name in rows
    ]


def _reminder_email(db: Session, institution, invoice: StudentInvoice, student_user) -> tuple[bool, str]:
    """Best-effort email delivery; a missing SMTP config degrades to LOG-only."""
    try:
        from app.services import campus_mail
        from app.services.email_service import EmailService

        if not (student_user and student_user.user_email and campus_mail.mail_configured()):
            return False, "Email not configured or student has no email."
        text = (
            f"Dear {student_user.display_name}, invoice {invoice.invoice_number} "
            f"of Rs. {invoice.balance_due} is pending (due {invoice.due_date.isoformat()}). "
            f"Please clear the dues at the earliest. - {institution.name}"
        )
        subject = f"Fee reminder {invoice.invoice_number} - {institution.name}"
        ok = bool(EmailService._send_smtp_email(student_user.user_email, subject, text, text))
        return ok, "" if ok else "SMTP delivery failed."
    except Exception as exc:  # noqa: BLE001 — reminder logging must never 500
        return False, str(exc)[:200]


def remind_invoice(db: Session, institution_id: int, user, invoice_id: int, channel: str = "EMAIL") -> dict:
    """Log one fee reminder for an invoice (deduped per invoice per day) and
    attempt email delivery (F2 spec: notice/email adapter)."""
    from app.models.campus_finance import FinanceReminder

    institution, _ = _ops(db, institution_id, user)
    invoice = db.query(StudentInvoice).filter_by(id=invoice_id, institution_id=institution.id).first()
    if not invoice:
        raise HTTPException(404, "Invoice not found.")
    today = date.today()
    already = (
        db.query(FinanceReminder)
        .filter(FinanceReminder.invoice_id == invoice.id, FinanceReminder.sent_at >= today)
        .count()
    )
    if already:
        return {"id": None, "status": "SKIPPED", "detail": "A reminder was already sent for this invoice today."}
    from app.models.user import User

    student_user = (
        db.query(User)
        .join(InstitutionMember, InstitutionMember.user_id == User.id)
        .filter(InstitutionMember.id == invoice.student_member_id)
        .first()
    )
    error = ""
    if channel == "EMAIL":
        ok, error = _reminder_email(db, institution, invoice, student_user)
        status = "SENT" if ok else "FAILED"
    else:
        status = "SENT"  # LOG channel: dispatch-log only
    reminder = FinanceReminder(
        institution_id=institution.id,
        invoice_id=invoice.id,
        student_member_id=invoice.student_member_id,
        kind="OVERDUE" if invoice.status == "OVERDUE" else "MANUAL",
        channel=channel,
        status=status,
        error=error,
        attempts=1 if status != "SKIPPED" else 0,
        sent_by=user.id,
    )
    db.add(reminder)
    institution_svc.audit(db, institution.id, user, "finance.reminder_sent", invoice.invoice_number)
    institution_svc.save(db)
    return {"id": reminder.id, "status": reminder.status, "detail": error}


def remind_bulk(db: Session, institution_id: int, user, invoice_ids: list[int], channel: str = "EMAIL") -> dict:
    results = [remind_invoice(db, institution_id, user, invoice_id, channel) for invoice_id in invoice_ids]
    sent = sum(1 for r in results if r["status"] == "SENT")
    skipped = sum(1 for r in results if r["status"] == "SKIPPED")
    failed = sum(1 for r in results if r["status"] == "FAILED")
    return {"sent": sent, "skipped": skipped, "failed": failed}


def add_follow_up(db: Session, institution_id: int, user, invoice_id: int, data) -> dict:
    """Promise-to-pay / follow-up record. Never mutates the invoice or its due
    history (F2 spec)."""
    from app.models.campus_finance import FinanceFollowUp

    institution, _ = _ops(db, institution_id, user)
    invoice = db.query(StudentInvoice).filter_by(id=invoice_id, institution_id=institution.id).first()
    if not invoice:
        raise HTTPException(404, "Invoice not found.")
    if not (data.remark or "").strip():
        raise HTTPException(422, "A follow-up remark is mandatory.")
    row = FinanceFollowUp(
        institution_id=institution.id,
        invoice_id=invoice.id,
        student_member_id=invoice.student_member_id,
        follow_up_date=data.follow_up_date,
        promised_amount=_money(data.promised_amount) if data.promised_amount else None,
        remark=data.remark,
        created_by=user.id,
    )
    db.add(row)
    institution_svc.audit(db, institution.id, user, "finance.follow_up_added", invoice.invoice_number)
    institution_svc.save(db)
    return follow_up_dict(row)


def follow_up_dict(row) -> dict:
    return {
        "id": row.id,
        "invoice_id": row.invoice_id,
        "student_member_id": row.student_member_id,
        "follow_up_date": row.follow_up_date.isoformat(),
        "promised_amount": float(row.promised_amount) if row.promised_amount is not None else None,
        "remark": row.remark,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


def list_follow_ups(db: Session, institution_id: int, user, invoice_id: int) -> list[dict]:
    from app.models.campus_finance import FinanceFollowUp

    institution, _ = _ops(db, institution_id, user)
    rows = (
        db.query(FinanceFollowUp)
        .filter_by(institution_id=institution.id, invoice_id=invoice_id)
        .order_by(FinanceFollowUp.id.desc())
        .all()
    )
    return [follow_up_dict(r) for r in rows]


def dues_report(db: Session, institution_id: int, user) -> list[dict]:
    """Per-student defaulters roll-up for /finance/dues: total overdue, oldest
    due age, last reminder sent, follow-up count."""
    from app.models.campus_finance import FinanceFollowUp, FinanceReminder
    from app.models.user import User

    institution, _ = _ops(db, institution_id, user)
    today = date.today()
    rows = (
        db.query(StudentInvoice, InstitutionMember, User)
        .join(InstitutionMember, InstitutionMember.id == StudentInvoice.student_member_id)
        .join(User, User.id == InstitutionMember.user_id)
        .filter(
            StudentInvoice.institution_id == institution.id,
            StudentInvoice.status != "VOIDED",
            StudentInvoice.balance_due > 0,
        )
        .order_by(StudentInvoice.due_date)
        .all()
    )
    students: dict[int, dict] = {}
    for invoice, member, student_user in rows:
        entry = students.setdefault(
            member.id,
            {
                "student_member_id": member.id,
                "student_name": student_user.display_name,
                "department": member.department or "",
                "total_overdue": Decimal(0),
                "hostel_due": Decimal(0),
                "transport_due": Decimal(0),
                "has_exam_fee": False,
                "oldest_due_age_days": 0,
                "invoice_count": 0,
                "last_reminder_at": None,
                "follow_up_count": 0,
            },
        )
        entry["total_overdue"] += _money(invoice.balance_due)
        if invoice.source_module == "HOSTEL":
            entry["hostel_due"] += _money(invoice.balance_due)
        if invoice.source_module == "TRANSPORT":
            entry["transport_due"] += _money(invoice.balance_due)
        if invoice.line_items and '"EXAM"' in (invoice.line_items or ""):
            entry["has_exam_fee"] = True
        entry["invoice_count"] += 1
        age = (today - invoice.due_date).days
        entry["oldest_due_age_days"] = max(entry["oldest_due_age_days"], age)
    for member_id in students:
        last_reminder = (
            db.query(FinanceReminder)
            .filter_by(institution_id=institution.id, student_member_id=member_id)
            .order_by(FinanceReminder.id.desc())
            .first()
        )
        if last_reminder and last_reminder.sent_at:
            students[member_id]["last_reminder_at"] = last_reminder.sent_at.isoformat()
        students[member_id]["follow_up_count"] = (
            db.query(FinanceFollowUp)
            .filter_by(institution_id=institution.id, student_member_id=member_id)
            .count()
        )
    out = list(students.values())
    for entry in out:
        entry["total_overdue"] = float(entry["total_overdue"])
        entry["hostel_due"] = float(entry["hostel_due"])
        entry["transport_due"] = float(entry["transport_due"])
        entry["hostel_hold"] = entry["hostel_due"] > 0
        entry["exam_hold"] = bool(entry.pop("has_exam_fee"))
    return out


def list_counter_batches(db: Session, institution_id: int, user, limit: int = 30) -> list[dict]:
    """Past counter-closing logs for the logged-in cashier."""
    institution, _ = _ops(db, institution_id, user)
    from app.models.campus_finance import CounterClosingBatch

    rows = (
        db.query(CounterClosingBatch)
        .filter_by(institution_id=institution.id, cashier_id=user.id)
        .order_by(CounterClosingBatch.id.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": r.id,
            "closing_date": r.closing_date.isoformat(),
            "system_totals": _json_loads(r.system_totals, {}),
            "physical_cash_counted": float(r.physical_cash_counted),
            "variance": float(r.variance),
            "notes": r.notes,
            "closed_at": r.closed_at.isoformat() if r.closed_at else None,
        }
        for r in rows
    ]


# --------------------------------------------------- Phase F4: expenses, vendors, reports


def vendor_dict(vendor: FinanceVendor) -> dict:
    return {
        "id": vendor.id,
        "name": vendor.name,
        "category": vendor.category,
        "gst_or_tax_id": vendor.gst_or_tax_id,
        "contact_phone": vendor.contact_phone,
        "bank_details": vendor.bank_details,
        "status": vendor.status,
        "created_at": vendor.created_at.isoformat() if vendor.created_at else None,
    }


def expense_dict(expense: ExpenseRecord) -> dict:
    return {
        "id": expense.id,
        "voucher_no": expense.voucher_no,
        "expense_date": expense.expense_date.isoformat() if expense.expense_date else None,
        "category": expense.category,
        "vendor_id": expense.vendor_id,
        "description": expense.description,
        "amount": float(expense.amount),
        "payment_mode": expense.payment_mode,
        "source_module": expense.source_module,
        "approval_status": expense.approval_status,
        "approved_by": expense.approved_by,
        "approved_at": expense.approved_at.isoformat() if expense.approved_at else None,
        "paid_by": expense.paid_by,
        "paid_at": expense.paid_at.isoformat() if expense.paid_at else None,
        "bank_ref": expense.bank_ref,
        "created_by": expense.created_by,
        "created_at": expense.created_at.isoformat() if expense.created_at else None,
    }


def list_vendors(db: Session, institution_id: int, user, status: str | None = None) -> list[dict]:
    institution, _ = _ops(db, institution_id, user)
    query = db.query(FinanceVendor).filter_by(institution_id=institution.id)
    if status:
        query = query.filter(FinanceVendor.status == status)
    return [vendor_dict(v) for v in query.order_by(FinanceVendor.id.desc()).limit(200).all()]


def create_vendor(db: Session, institution_id: int, user, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    vendor = FinanceVendor(
        institution_id=institution.id,
        name=data.name,
        category=data.category,
        gst_or_tax_id=data.gst_or_tax_id,
        contact_phone=data.contact_phone,
        bank_details=data.bank_details,
        status=data.status,
    )
    db.add(vendor)
    institution_svc.audit(db, institution.id, user, "finance.vendor_created", vendor.name)
    institution_svc.save(db)
    return vendor_dict(vendor)


def update_vendor(db: Session, institution_id: int, user, vendor_id: int, data) -> dict:
    institution, _ = _ops(db, institution_id, user)
    vendor = db.query(FinanceVendor).filter_by(id=vendor_id, institution_id=institution.id).first()
    if not vendor:
        raise HTTPException(404, "Vendor not found.")
    for field in ("name", "category", "gst_or_tax_id", "contact_phone", "bank_details", "status"):
        if getattr(data, field, None) is not None:
            setattr(vendor, field, getattr(data, field))
    institution_svc.save(db)
    return vendor_dict(vendor)


def list_expenses(
    db: Session,
    institution_id: int,
    user,
    date_from: date | None = None,
    date_to: date | None = None,
    category: str | None = None,
    vendor_id: int | None = None,
    approval_status: str | None = None,
    source_module: str | None = None,
    limit: int = 300,
) -> list[dict]:
    institution, _ = _ops(db, institution_id, user)
    query = db.query(ExpenseRecord).filter_by(institution_id=institution.id)
    if date_from:
        query = query.filter(ExpenseRecord.expense_date >= date_from)
    if date_to:
        query = query.filter(ExpenseRecord.expense_date <= date_to)
    if category:
        query = query.filter(ExpenseRecord.category == category)
    if vendor_id:
        query = query.filter(ExpenseRecord.vendor_id == vendor_id)
    if approval_status:
        query = query.filter(ExpenseRecord.approval_status == approval_status)
    if source_module:
        query = query.filter(ExpenseRecord.source_module == source_module)
    rows = query.order_by(ExpenseRecord.id.desc()).limit(limit).all()
    return [expense_dict(r) for r in rows]


def create_expense(db: Session, institution_id: int, user, data) -> dict:
    """Record an expense. If amount exceeds approval threshold, status goes to PENDING."""
    institution, _ = _ops(db, institution_id, user)
    voucher = next_number(db, institution.id, "VCH", ExpenseRecord, ExpenseRecord.voucher_no)
    expense = ExpenseRecord(
        institution_id=institution.id,
        voucher_no=voucher,
        expense_date=data.expense_date,
        category=data.category,
        vendor_id=data.vendor_id,
        description=data.description,
        amount=_money(data.amount),
        payment_mode=data.payment_mode,
        source_module=data.source_module,
        approval_status="PENDING" if _money(data.amount) > 10000 else "APPROVED",  # threshold ₹10k
        created_by=user.id,
    )
    db.add(expense)
    institution_svc.audit(db, institution.id, user, "finance.expense_created", f"{voucher} ₹{data.amount}")
    institution_svc.save(db)
    return expense_dict(expense)


def approve_expense(db: Session, institution_id: int, user, expense_id: int) -> dict:
    """Admin/superadmin approves an expense."""
    institution, _ = _approver(db, institution_id, user)
    expense = db.query(ExpenseRecord).filter_by(id=expense_id, institution_id=institution.id).first()
    if not expense:
        raise HTTPException(404, "Expense not found.")
    if expense.approval_status != "PENDING":
        raise HTTPException(409, "Expense already reviewed.")
    expense.approval_status = "APPROVED"
    expense.approved_by = user.id
    expense.approved_at = func.now()
    institution_svc.audit(db, institution.id, user, "finance.expense_approved", expense.voucher_no)
    institution_svc.save(db)
    return expense_dict(expense)


def pay_expense(db: Session, institution_id: int, user, expense_id: int, data) -> dict:
    """Mark expense as PAID with bank ref."""
    institution, _ = _ops(db, institution_id, user)
    expense = db.query(ExpenseRecord).filter_by(id=expense_id, institution_id=institution.id).first()
    if not expense:
        raise HTTPException(404, "Expense not found.")
    if expense.approval_status != "APPROVED":
        raise HTTPException(409, "Expense must be APPROVED before payment.")
    expense.approval_status = "PAID"
    expense.paid_by = user.id
    expense.paid_at = func.now()
    expense.bank_ref = data.get("bank_ref", "")
    institution_svc.audit(db, institution.id, user, "finance.expense_paid", expense.voucher_no)
    institution_svc.save(db)
    return expense_dict(expense)


def reject_expense(db: Session, institution_id: int, user, expense_id: int) -> dict:
    institution, _ = _approver(db, institution_id, user)
    expense = db.query(ExpenseRecord).filter_by(id=expense_id, institution_id=institution.id).first()
    if not expense:
        raise HTTPException(404, "Expense not found.")
    if expense.approval_status != "PENDING":
        raise HTTPException(409, "Expense already reviewed.")
    expense.approval_status = "REJECTED"
    expense.approved_by = user.id
    expense.approved_at = func.now()
    institution_svc.save(db)
    return expense_dict(expense)


def get_petty_cash(db: Session, institution_id: int, user, date_from: date | None = None, date_to: date | None = None) -> list[dict]:
    institution, _ = _ops(db, institution_id, user)
    from app.models.campus_finance import PettyCashBook
    query = db.query(PettyCashBook).filter_by(institution_id=institution.id)
    if date_from:
        query = query.filter(PettyCashBook.date >= date_from)
    if date_to:
        query = query.filter(PettyCashBook.date <= date_to)
    rows = query.order_by(PettyCashBook.date.desc()).limit(60).all()
    return [
        {
            "id": r.id,
            "cashier_id": r.cashier_id,
            "date": r.date.isoformat(),
            "opening_float": float(r.opening_float),
            "cash_outflows": float(r.cash_outflows),
            "replenishments": float(r.replenishments),
            "current_balance": float(r.current_balance),
            "notes": r.notes,
        }
        for r in rows
    ]


def upsert_petty_cash(db: Session, institution_id: int, user, data) -> dict:
    """Open/close petty cash for a cashier on a date."""
    institution, _ = _ops(db, institution_id, user)
    from app.models.campus_finance import PettyCashBook
    cashier_id = data.cashier_id or user.id
    target_date = data.date
    row = (
        db.query(PettyCashBook)
        .filter_by(institution_id=institution.id, cashier_id=cashier_id, date=target_date)
        .first()
    )
    if row:
        row.cash_outflows = _money(data.cash_outflows) if data.cash_outflows else row.cash_outflows
        row.replenishments = _money(data.replenishments) if data.replenishments else row.replenishments
        row.current_balance = _money(data.current_balance) if data.current_balance else row.current_balance
        row.notes = data.notes or row.notes
    else:
        row = PettyCashBook(
            institution_id=institution.id,
            cashier_id=cashier_id,
            date=target_date,
            opening_float=_money(data.opening_float),
            cash_outflows=_money(data.cash_outflows),
            replenishments=_money(data.replenishments),
            current_balance=_money(data.current_balance),
            notes=data.notes,
        )
        db.add(row)
    institution_svc.save(db)
    return {
        "id": row.id,
        "cashier_id": row.cashier_id,
        "date": row.date.isoformat(),
        "opening_float": float(row.opening_float),
        "cash_outflows": float(row.cash_outflows),
        "replenishments": float(row.replenishments),
        "current_balance": float(row.current_balance),
        "notes": row.notes,
    }


def cross_module_cost_feed(db: Session, institution_id: int, user, date_from: date | None = None, date_to: date | None = None) -> dict:
    """Read-only synced summary of Transport + Hostel maintenance/mess costs."""
    institution, _ = _ops(db, institution_id, user)
    # Transport: fuel + maintenance
    transport_fuel = Decimal(0)
    transport_maint = Decimal(0)
    try:
        from app.models.campus_transport_fleet import FuelLog, MaintenanceTicket
        fuel_q = db.query(FuelLog).filter_by(institution_id=institution.id)
        if date_from:
            fuel_q = fuel_q.filter(FuelLog.fueled_on >= date_from)
        if date_to:
            fuel_q = fuel_q.filter(FuelLog.fueled_on <= date_to)
        transport_fuel = sum(_money(f.total_cost) for f in fuel_q.all())

        maint_q = db.query(MaintenanceTicket).filter_by(institution_id=institution.id)
        if date_from:
            maint_q = maint_q.filter(MaintenanceTicket.created_at >= date_from)
        if date_to:
            maint_q = maint_q.filter(MaintenanceTicket.created_at <= date_to)
        transport_maint = sum(_money(m.cost) for m in maint_q.all() if m.cost)
    except Exception:
        pass
    # Hostel: mess + maintenance expenses (from finance_expenses with source_module)
    hostel_expenses = db.query(ExpenseRecord).filter_by(institution_id=institution.id, source_module="HOSTEL")
    if date_from:
        hostel_expenses = hostel_expenses.filter(ExpenseRecord.expense_date >= date_from)
    if date_to:
        hostel_expenses = hostel_expenses.filter(ExpenseRecord.expense_date <= date_to)
    hostel_total = sum(_money(e.amount) for e in hostel_expenses.all())
    return {
        "transport": {"fuel": float(transport_fuel), "maintenance": float(transport_maint), "total": float(transport_fuel + transport_maint)},
        "hostel": {"total": float(hostel_total)},
        "grand_total": float(transport_fuel + transport_maint + hostel_total),
    }


def daily_collection_register(db: Session, institution_id: int, user, date_from: date, date_to: date) -> list[dict]:
    """Daily Cash Book / Collection Register for Tab 2 of reports."""
    institution, _ = _ops(db, institution_id, user)
    receipts = (
        db.query(PaymentReceipt)
        .filter(
            PaymentReceipt.institution_id == institution.id,
            PaymentReceipt.status == "POSTED",
            PaymentReceipt.collected_at >= date_from,
            PaymentReceipt.collected_at < date_to + timedelta(days=1),
        )
        .order_by(PaymentReceipt.collected_at)
        .all()
    )
    out = []
    for r in receipts:
        allocs = _json_loads(r.invoice_allocations, [])
        for a in allocs:
            inv = db.query(StudentInvoice).filter_by(id=a.get("invoiceId"), institution_id=institution.id).first()
            fee_head = "UNKNOWN"
            if inv and inv.line_items:
                items = _json_loads(inv.line_items, [])
                if items:
                    fee_head = items[0].get("description", "Fee")
            out.append({
                "date": r.collected_at.date().isoformat() if r.collected_at else "",
                "receipt_number": r.receipt_number,
                "student_member_id": r.student_member_id,
                "fee_head": fee_head,
                "mode": r.payment_mode,
                "amount": float(a.get("amount", 0)),
            })
    return out


def fee_head_summary(db: Session, institution_id: int, user, date_from: date, date_to: date) -> list[dict]:
    """Fee Head-wise Collection vs. Pending Summary."""
    institution, _ = _ops(db, institution_id, user)
    # Collect posted receipts in range
    receipts = (
        db.query(PaymentReceipt)
        .filter(
            PaymentReceipt.institution_id == institution.id,
            PaymentReceipt.status == "POSTED",
            PaymentReceipt.collected_at >= date_from,
            PaymentReceipt.collected_at < date_to + timedelta(days=1),
        )
        .all()
    )
    # Collect open invoices
    invoices = db.query(StudentInvoice).filter(
        StudentInvoice.institution_id == institution.id,
        StudentInvoice.status.in_(("ISSUED", "PARTIALLY_PAID", "OVERDUE")),
        StudentInvoice.due_date <= date_to,
    ).all()
    heads: dict[str, dict] = {}
    for r in receipts:
        allocs = _json_loads(r.invoice_allocations, [])
        for a in allocs:
            inv = db.query(StudentInvoice).filter_by(id=a.get("invoiceId"), institution_id=institution.id).first()
            if inv and inv.line_items:
                items = _json_loads(inv.line_items, [])
                for item in items:
                    head = item.get("description", "UNKNOWN")
                    amt = _money(item.get("amount", 0))
                    h = heads.setdefault(head, {"collected": Decimal(0), "pending": Decimal(0)})
                    h["collected"] += amt
    for inv in invoices:
        if inv.line_items:
            items = _json_loads(inv.line_items, [])
            for item in items:
                head = item.get("description", "UNKNOWN")
                amt = _money(item.get("amount", 0))
                h = heads.setdefault(head, {"collected": Decimal(0), "pending": Decimal(0)})
                h["pending"] += amt
    return [
        {"fee_head": k, "collected": float(v["collected"]), "pending": float(v["pending"]), "total": float(v["collected"] + v["pending"])}
        for k, v in heads.items()
    ]


def income_expense_statement(db: Session, institution_id: int, user, date_from: date, date_to: date) -> dict:
    """Income vs. Expense Net Surplus Statement (monthly breakdown)."""
    institution, _ = _ops(db, institution_id, user)
    # Income: posted receipts in range
    receipts = (
        db.query(PaymentReceipt)
        .filter(
            PaymentReceipt.institution_id == institution.id,
            PaymentReceipt.status == "POSTED",
            PaymentReceipt.collected_at >= date_from,
            PaymentReceipt.collected_at < date_to + timedelta(days=1),
        )
        .all()
    )
    income = sum(_money(r.total_amount) for r in receipts)
    # Expenses: paid expenses in range
    expenses = db.query(ExpenseRecord).filter(
        ExpenseRecord.institution_id == institution.id,
        ExpenseRecord.approval_status == "PAID",
        ExpenseRecord.expense_date >= date_from,
        ExpenseRecord.expense_date <= date_to,
    ).all()
    expense_total = sum(_money(e.amount) for e in expenses)
    return {
        "income": float(income),
        "expense": float(expense_total),
        "net_surplus": float(income - expense_total),
    }


def financial_audit_log(db: Session, institution_id: int, user, date_from: date | None = None, date_to: date | None = None, action_filter: str | None = None, limit: int = 500) -> list[dict]:
    """Compliance & Audit Trail: Receipt Reversal, Voided Invoice, Concession Approval, Refund Payout, Counter Variance."""
    institution, _ = _ops(db, institution_id, user)
    from app.models.institution import InstitutionAudit
    query = db.query(InstitutionAudit).filter_by(institution_id=institution.id)
    if date_from:
        query = query.filter(InstitutionAudit.created_at >= date_from)
    if date_to:
        query = query.filter(InstitutionAudit.created_at <= date_to + timedelta(days=1))
    if action_filter:
        query = query.filter(InstitutionAudit.action.ilike(f"%{action_filter}%"))
    rows = query.order_by(InstitutionAudit.id.desc()).limit(limit).all()
    return [
        {
            "id": r.id,
            "actor_id": r.actor_id,
            "action": r.action,
            "detail": r.detail,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


# --------------------------------------------------- Phase F3: invoices, scholarships, refunds


def invoice_detail(db: Session, institution_id: int, user, invoice_id: int) -> dict:
    """Full invoice detail for DetailDrawer: line items, concessions, late fees,
    linked receipts, and ledger mini-timeline."""
    institution, _ = _ops(db, institution_id, user)
    invoice = db.query(StudentInvoice).filter_by(id=invoice_id, institution_id=institution.id).first()
    if not invoice:
        raise HTTPException(404, "Invoice not found.")
    base = invoice_dict(invoice)
    # Concession requests for this invoice
    concessions = (
        db.query(ConcessionRequest)
        .filter_by(institution_id=institution.id, invoice_id=invoice.id)
        .order_by(ConcessionRequest.id.desc())
        .all()
    )
    base["concessions"] = [
        {
            "id": c.id,
            "request_type": c.request_type,
            "amount": float(c.amount),
            "status": c.status,
            "reason": c.reason,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        }
        for c in concessions
    ]
    # Linked receipts
    receipts = (
        db.query(PaymentReceipt)
        .filter(PaymentReceipt.invoice_allocations.like(f"%{invoice.id}%"))
        .order_by(PaymentReceipt.id.desc())
        .all()
    )
    base["receipts"] = [receipt_dict(r) for r in receipts]
    # Ledger timeline for this invoice
    ledger = (
        db.query(FinanceLedgerEntry)
        .filter_by(institution_id=institution.id, invoice_id=invoice.id)
        .order_by(FinanceLedgerEntry.id.desc())
        .all()
    )
    base["ledger"] = [
        {
            "id": e.id,
            "entry_type": e.entry_type,
            "category": e.category,
            "amount": float(e.amount),
            "running_balance": float(e.running_balance),
            "reference_no": e.reference_no,
            "remarks": e.remarks,
            "created_at": e.created_at.isoformat() if e.created_at else None,
        }
        for e in ledger
    ]
    return base


def list_invoices_paginated(
    db: Session,
    institution_id: int,
    user,
    academic_year: str | None = None,
    term_label: str | None = None,
    source_module: str | None = None,
    status: str | None = None,
    batch_id: int | None = None,
    limit: int = 200,
    offset: int = 0,
) -> list[dict]:
    """Filterable invoices list (Tab 1)."""
    institution, _ = _ops(db, institution_id, user)
    query = db.query(StudentInvoice).filter_by(institution_id=institution.id)
    if academic_year:
        query = query.filter(StudentInvoice.academic_year == academic_year)
    if term_label:
        query = query.filter(StudentInvoice.term_label == term_label)
    if source_module:
        query = query.filter(StudentInvoice.source_module == source_module)
    if status:
        query = query.filter(StudentInvoice.status == status)
    if batch_id:
        from app.models.institution import InstitutionMember
        query = query.join(InstitutionMember, InstitutionMember.id == StudentInvoice.student_member_id).filter(
            InstitutionMember.department == str(batch_id)
        )
    rows = query.order_by(StudentInvoice.id.desc()).limit(limit).offset(offset).all()
    return [invoice_dict(i) for i in rows]


def bulk_term_billing_preview(
    db: Session,
    institution_id: int,
    user,
    academic_year: str,
    fee_structure_id: int,
    term_label: str,
    installment_label: str | None = None,
    due_date: date | None = None,
) -> dict:
    """Preview step for bulk term billing: student count, active scholarships,
    duplicate protection, total value."""
    institution, _ = _ops(db, institution_id, user)
    structure = db.query(FeeStructure).filter_by(id=fee_structure_id, institution_id=institution.id).first()
    if not structure:
        raise HTTPException(404, "Fee structure not found.")
    # Students eligible for this structure (by program/batch)
    from app.models.institution import InstitutionMember
    students = (
        db.query(InstitutionMember)
        .filter_by(institution_id=institution.id, role="student", status="active")
        .all()
    )
    if structure.program_or_grade:
        students = [s for s in students if s.department == structure.program_or_grade]
    if structure.batch_id:
        students = [s for s in students if s.department == str(structure.batch_id)]
    # Duplicate protection: already billed for this academic_year + term_label
    existing = (
        db.query(StudentInvoice.student_member_id)
        .filter_by(institution_id=institution.id, academic_year=academic_year, term_label=term_label)
        .all()
    )
    existing_ids = {e[0] for e in existing}
    eligible = [s for s in students if s.id not in existing_ids]
    # Build preview per student
    items = _json_loads(structure.items, [])
    installments = _json_loads(structure.installments, [])
    target_installment = None
    if installment_label:
        target_installment = next((i for i in installments if i.get("label") == installment_label), None)
    elif installments:
        target_installment = installments[0]
    if not target_installment:
        raise HTTPException(422, "No installment selected in the fee structure.")
    amount_per_student = float(target_installment.get("amount", 0))
    if amount_per_student <= 0:
        raise HTTPException(422, "Installment amount must be > 0.")
    # Active scholarships (concession schemes that are active and applicable)
    from app.models.campus_finance import ScholarshipScheme
    active_schemes = db.query(ScholarshipScheme).filter_by(institution_id=institution.id).all()
    # Apply first matching active scheme per student (simplified; real impl would have allocation logic)
    total = 0
    preview = []
    for student in eligible:
        gross = amount_per_student
        concession = 0
        for scheme in active_schemes:
            if scheme.applicable_fee_heads and items:
                head_ids = _json_loads(scheme.applicable_fee_heads, [])
                if any(item.get("feeHeadId") in head_ids for item in items):
                    if scheme.scheme_type == "PERCENTAGE":
                        concession = gross * (float(scheme.value) / 100)
                    else:
                        concession = min(float(scheme.value), gross)
                    break
        net = gross - concession
        total += net
        # Fetch display name via User join
        from app.models.user import User
        student_user = db.query(User).filter_by(id=student.user_id).first()
        preview.append({
            "student_member_id": student.id,
            "student_name": student_user.display_name if student_user else "Unknown",
            "gross": gross,
            "concession": round(concession, 2),
            "net": round(net, 2),
        })
    return {
        "structure_id": structure.id,
        "structure_name": structure.program_or_grade or "All",
        "term_label": term_label,
        "installment_label": target_installment.get("label", "Installment"),
        "due_date": due_date.isoformat() if due_date else None,
        "eligible_count": len(eligible),
        "skipped_duplicate_count": len(students) - len(eligible),
        "total_billing_value": round(total, 2),
        "preview": preview[:50],  # cap preview rows
    }


def bulk_term_billing_generate(
    db: Session,
    institution_id: int,
    user,
    academic_year: str,
    fee_structure_id: int,
    term_label: str,
    installment_label: str | None = None,
    due_date: date | None = None,
) -> dict:
    """Generate invoices for all eligible students (bulk term billing)."""
    institution, _ = _ops(db, institution_id, user)
    structure = db.query(FeeStructure).filter_by(id=fee_structure_id, institution_id=institution.id).first()
    if not structure:
        raise HTTPException(404, "Fee structure not found.")
    from app.models.institution import InstitutionMember
    from app.models.campus_finance import ScholarshipScheme
    students = (
        db.query(InstitutionMember)
        .filter_by(institution_id=institution.id, role="student", status="active")
        .all()
    )
    if structure.program_or_grade:
        students = [s for s in students if s.department == structure.program_or_grade]
    if structure.batch_id:
        students = [s for s in students if s.department == str(structure.batch_id)]
    existing = (
        db.query(StudentInvoice.student_member_id)
        .filter_by(institution_id=institution.id, academic_year=academic_year, term_label=term_label)
        .all()
    )
    existing_ids = {e[0] for e in existing}
    eligible = [s for s in students if s.id not in existing_ids]
    items = _json_loads(structure.items, [])
    installments = _json_loads(structure.installments, [])
    target_installment = None
    if installment_label:
        target_installment = next((i for i in installments if i.get("label") == installment_label), None)
    elif installments:
        target_installment = installments[0]
    if not target_installment:
        raise HTTPException(422, "No installment selected in the fee structure.")
    amount_per_student = float(target_installment.get("amount", 0))
    if amount_per_student <= 0:
        raise HTTPException(422, "Installment amount must be > 0.")
    active_schemes = db.query(ScholarshipScheme).filter_by(institution_id=institution.id).all()
    created = 0
    for student in eligible:
        gross = amount_per_student
        concession = 0
        for scheme in active_schemes:
            if scheme.applicable_fee_heads and items:
                head_ids = _json_loads(scheme.applicable_fee_heads, [])
                if any(item.get("feeHeadId") in head_ids for item in items):
                    if scheme.scheme_type == "PERCENTAGE":
                        concession = gross * (float(scheme.value) / 100)
                    else:
                        concession = min(float(scheme.value), gross)
                    break
        net = max(gross - concession, 0)
        invoice = StudentInvoice(
            institution_id=institution.id,
            invoice_number=next_number(db, institution.id, "INV", StudentInvoice, StudentInvoice.invoice_number),
            student_member_id=student.id,
            academic_year=academic_year,
            term_label=term_label,
            line_items=json.dumps([{"feeHeadId": item.get("feeHeadId"), "description": item.get("description", ""), "amount": item.get("amount", 0)} for item in items]),
            gross_amount=gross,
            concession_amount=concession,
            net_payable=net,
            balance_due=net,
            due_date=due_date or (date.today() + timedelta(days=30)),
            status="ISSUED",
            source_module="ACADEMICS",
            created_by=user.id,
        )
        db.add(invoice)
        db.flush()
        _append_entry(
            db, institution.id, invoice.student_member_id, invoice.id,
            "DEBIT", "INVOICE", _money(gross), invoice.invoice_number,
            f"{term_label} bulk billing", user.id,
        )
        created += 1
    institution_svc.audit(db, institution.id, user, "finance.bulk_billing", f"{created} invoices for {term_label}")
    institution_svc.save(db)
    return {"created": created, "skipped_duplicates": len(students) - len(eligible)}


def create_adhoc_invoice(
    db: Session,
    institution_id: int,
    user,
    data,
) -> dict:
    """Create a single ad-hoc invoice (fine, exam re-eval, cert fee, custom)."""
    institution, _ = _ops(db, institution_id, user)
    _student_exists(db, institution.id, data.student_member_id)
    items = data.line_items or []
    gross = sum(_money(i.get("amount", 0)) for i in items)
    if gross <= 0:
        raise HTTPException(422, "An invoice needs at least one priced line item.")
    invoice = StudentInvoice(
        institution_id=institution.id,
        invoice_number=next_number(db, institution.id, "INV", StudentInvoice, StudentInvoice.invoice_number),
        student_member_id=data.student_member_id,
        academic_year=data.academic_year,
        term_label=data.term_label or "Ad-hoc",
        line_items=json.dumps(items),
        gross_amount=gross,
        net_payable=gross,
        balance_due=gross,
        due_date=data.due_date,
        status="ISSUED",
        source_module=data.source_module or "MANUAL",
        created_by=user.id,
    )
    db.add(invoice)
    db.flush()
    _append_entry(
        db, institution.id, invoice.student_member_id, invoice.id,
        "DEBIT", "INVOICE", gross, invoice.invoice_number,
        f"Ad-hoc: {data.term_label or 'Custom charge'}", user.id,
    )
    institution_svc.audit(db, institution.id, user, "finance.adhoc_invoice", invoice.invoice_number)
    institution_svc.save(db)
    return invoice_dict(invoice)


def sync_log_create(db: Session, institution_id: int, user, source_module: str, source_ref: str, student_member_id: int, payload: dict) -> dict:
    """Log a cross-module sync attempt (Admissions/Hostel/Transport → Finance)."""
    from app.models.campus_finance import FinanceSyncLog
    institution, _ = _ops(db, institution_id, user)
    log = FinanceSyncLog(
        institution_id=institution.id,
        source_module=source_module,
        source_ref=source_ref,
        student_member_id=student_member_id,
        payload=json.dumps(payload),
        status="PENDING",
    )
    db.add(log)
    institution_svc.save(db)
    return {"id": log.id, "status": log.status}


def sync_log_generated(db: Session, institution_id: int, user, sync_log_id: int, invoice_id: int, error: str = "") -> dict:
    """Mark sync log as GENERATED or FAILED."""
    from app.models.campus_finance import FinanceSyncLog
    institution, _ = _ops(db, institution_id, user)
    log = db.query(FinanceSyncLog).filter_by(id=sync_log_id, institution_id=institution.id).first()
    if not log:
        raise HTTPException(404, "Sync log not found.")
    if error:
        log.status = "FAILED"
        log.error = error
    else:
        log.status = "GENERATED"
        log.invoice_id = invoice_id
        log.generated_at = func.now()
    institution_svc.save(db)
    return {"id": log.id, "status": log.status}


def sync_log_list(
    db: Session,
    institution_id: int,
    user,
    source_module: str | None = None,
    status: str | None = None,
    limit: int = 200,
) -> list[dict]:
    """Sync queue feed (Tab 3 of invoices)."""
    from app.models.campus_finance import FinanceSyncLog
    institution, _ = _ops(db, institution_id, user)
    query = db.query(FinanceSyncLog).filter_by(institution_id=institution.id)
    if source_module:
        query = query.filter(FinanceSyncLog.source_module == source_module)
    if status:
        query = query.filter(FinanceSyncLog.status == status)
    rows = query.order_by(FinanceSyncLog.id.desc()).limit(limit).all()
    return [
        {
            "id": r.id,
            "source_module": r.source_module,
            "source_ref": r.source_ref,
            "student_member_id": r.student_member_id,
            "invoice_id": r.invoice_id,
            "status": r.status,
            "error": r.error,
            "payload": _json_loads(r.payload, {}),
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "generated_at": r.generated_at.isoformat() if r.generated_at else None,
        }
        for r in rows
    ]


def scholarship_scheme_create(db: Session, institution_id: int, user, data) -> dict:
    """Create a scholarship/concession scheme."""
    institution, _ = _ops(db, institution_id, user)
    from app.models.campus_finance import ScholarshipScheme
    scheme = ScholarshipScheme(
        institution_id=institution.id,
        name=data.name,
        scheme_type=data.scheme_type,
        value=_money(data.value),
        applicable_fee_heads=json.dumps(data.applicable_fee_heads or []),
        max_beneficiaries=data.max_beneficiaries,
    )
    db.add(scheme)
    institution_svc.save(db)
    return {"id": scheme.id, "name": scheme.name}


def scholarship_scheme_list(db: Session, institution_id: int, user) -> list[dict]:
    institution, _ = _ops(db, institution_id, user)
    from app.models.campus_finance import ScholarshipScheme
    rows = db.query(ScholarshipScheme).filter_by(institution_id=institution.id).order_by(ScholarshipScheme.id.desc()).all()
    return [
        {
            "id": s.id,
            "name": s.name,
            "scheme_type": s.scheme_type,
            "value": float(s.value),
            "applicable_fee_heads": _json_loads(s.applicable_fee_heads, []),
            "max_beneficiaries": s.max_beneficiaries,
            "created_at": s.created_at.isoformat() if s.created_at else None,
        }
        for s in rows
    ]


def concession_list(
    db: Session,
    institution_id: int,
    user,
    status: str | None = None,
    request_type: str | None = None,
) -> list[dict]:
    """Tab 2 of scholarships: pending & approved concessions with maker-checker."""
    institution, _ = _ops(db, institution_id, user)
    query = db.query(ConcessionRequest).filter_by(institution_id=institution.id)
    if status:
        query = query.filter(ConcessionRequest.status == status)
    if request_type:
        query = query.filter(ConcessionRequest.request_type == request_type)
    rows = query.order_by(ConcessionRequest.id.desc()).limit(300).all()
    return [
        {
            "id": c.id,
            "student_member_id": c.student_member_id,
            "invoice_id": c.invoice_id,
            "request_type": c.request_type,
            "amount": float(c.amount),
            "reason": c.reason,
            "status": c.status,
            "requested_by": c.requested_by,
            "reviewed_by": c.reviewed_by,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        }
        for c in rows
    ]


def refund_list(
    db: Session,
    institution_id: int,
    user,
    status: str | None = None,
    refund_type: str | None = None,
) -> list[dict]:
    """Tab 3 of scholarships: refunds & security deposit settlements."""
    institution, _ = _ops(db, institution_id, user)
    query = db.query(RefundRequest).filter_by(institution_id=institution.id)
    if status:
        query = query.filter(RefundRequest.status == status)
    if refund_type:
        query = query.filter(RefundRequest.refund_type == refund_type)
    rows = query.order_by(RefundRequest.id.desc()).limit(300).all()
    return [
        {
            "id": r.id,
            "student_member_id": r.student_member_id,
            "refund_type": r.refund_type,
            "amount": float(r.amount),
            "payout_mode": r.payout_mode,
            "bank_ref": r.bank_ref,
            "status": r.status,
            "requested_by": r.requested_by,
            "approved_by": r.approved_by,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]
