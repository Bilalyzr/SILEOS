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


def create_invoice(db: Session, institution_id: int, user, data) -> dict:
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
    institution_svc.save(db)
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
    """Superadmin-only hard stop: a voided invoice stops accepting money. The
    ledger rows remain (append-only); a REVERSAL credit zeroes the balance."""
    if getattr(user, "role", "") not in institution_svc.PLATFORM_ADMIN_ROLES:
        raise HTTPException(403, "Only the Campus superadmin can void invoices.")
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.FEE_OPS)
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
    """Immutable reversal (Phase F2: superadmin OR institution owner/admin —
    the "Finance Head"): append REVERSAL debits for the posted allocations
    instead of touching the original rows. A reason is mandatory."""
    institution, member = institution_svc.scope(db, institution_id, user, institution_svc.FEE_OPS)
    if getattr(user, "role", "") not in institution_svc.PLATFORM_ADMIN_ROLES and member.role not in ("owner", "admin"):
        raise HTTPException(403, "Only the Campus superadmin or the institution Finance Head (owner/admin) can reverse receipts.")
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
    request.status = "APPROVED"
    request.reviewed_by = user.id
    if request.invoice_id:
        invoice = db.get(StudentInvoice, request.invoice_id)
        if invoice is not None:
            amount = min(_money(request.amount), _money(invoice.balance_due))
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
    hostel_due = sum(
        (_money(i.balance_due) for i in invoices if i.source_module == "HOSTEL" and i.status != "VOIDED"),
        Decimal(0),
    )
    transport_due = sum(
        (_money(i.balance_due) for i in invoices if i.source_module == "TRANSPORT" and i.status != "VOIDED"),
        Decimal(0),
    )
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
    return {
        "invoices": [invoice_dict(i) for i in invoices],
        "receipts": [receipt_dict(r) for r in receipts],
        "clearance": get_student_clearance(db, institution.id, member.id),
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
