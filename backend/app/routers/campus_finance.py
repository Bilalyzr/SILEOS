"""Campus OS Finance ledger endpoints (Phase F1).

Audiences (ENDPOINT_AUDIENCE in services/campus_permissions.py):
    FIN_OPS      owner / admin / finance — operational CRUD.
    FIN_APPROVE  owner / admin — approvals (finance drafts, management
                 approves scholarships/waivers/refunds/high-value expenses).
    FIN_PLATFORM camp_superadmin only — receipt reversal / invoice void.
    FIN_CLEAR    owner / admin / finance / warden / manager — the read-only
                 cross-module clearance badge (camp_teacher stays 403).
    ANY_MEMBER   the student's own invoices / receipts / dues.
"""

from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.campus_finance import (
    AdHocInvoiceCreate,
    BulkBillingGenerate,
    BulkBillingPreview,
    ConcessionRequestCreate,
    CounterCloseCreate,
    ExpenseCreate,
    ExpenseReview,
    FeeHeadCreate,
    FeeStructureCreate,
    FollowUpCreate,
    InvoiceCreate,
    PaymentCreate,
    PettyCashUpsert,
    RefundRequestCreate,
    ReminderCreate,
    ReportDateRange,
    ScholarshipSchemeCreate,
    SyncLogCreate,
    VendorCreate,
    VendorUpdate,
)
from app.services import campus_finance as engine
from app.services.auth_service import AuthService

router = APIRouter()
Current = Depends(AuthService.get_current_active_user)


# ------------------------------------------------------------- fee config
@router.get("/{institution_id}/finance/heads")
def heads(institution_id: int, db: Session = Depends(get_db), user=Current):
    from app.models.campus_finance import FeeHead

    institution, _ = engine._ops(db, institution_id, user)
    rows = db.query(FeeHead).filter_by(institution_id=institution.id).order_by(FeeHead.code).all()
    return [
        {
            "id": h.id, "code": h.code, "name": h.name, "category": h.category,
            "is_refundable": h.is_refundable, "is_recurring": h.is_recurring,
        }
        for h in rows
    ]


@router.post("/{institution_id}/finance/heads", status_code=201)
def head_create(institution_id: int, data: FeeHeadCreate, db: Session = Depends(get_db), user=Current):
    institution, _ = engine._ops(db, institution_id, user)
    from app.models.campus_finance import FeeHead

    if db.query(FeeHead).filter_by(institution_id=institution.id, code=data.code).first():
        from fastapi import HTTPException

        raise HTTPException(409, "A fee head with this code already exists.")
    head = FeeHead(
        institution_id=institution.id, code=data.code, name=data.name,
        category=data.category, is_refundable=data.is_refundable,
        is_recurring=data.is_recurring,
    )
    db.add(head)
    institution_svc_save(db)
    return {"id": head.id, "code": head.code}


@router.post("/{institution_id}/finance/structures", status_code=201)
def structure_create(institution_id: int, data: FeeStructureCreate, db: Session = Depends(get_db), user=Current):
    institution, _ = engine._ops(db, institution_id, user)
    from app.models.campus_finance import FeeStructure

    row = FeeStructure(
        institution_id=institution.id,
        academic_year=data.academic_year,
        program_or_grade=data.program_or_grade,
        batch_id=data.batch_id,
        items=__import__("json").dumps(data.items),
        installments=__import__("json").dumps(data.installments),
        late_fee_grace_days=data.late_fee_grace_days,
        late_fee_type=data.late_fee_type,
        late_fee_amount=data.late_fee_amount,
        late_fee_max_cap=data.late_fee_max_cap,
    )
    db.add(row)
    institution_svc_save(db)
    return {"id": row.id}


# ---------------------------------------------------------------- invoices
@router.get("/{institution_id}/finance/invoices")
def invoices(
    institution_id: int,
    status: str | None = Query(default=None),
    student_member_id: int | None = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    user=Current,
):
    return engine.list_invoices(db, institution_id, user, status, student_member_id)


@router.post("/{institution_id}/finance/invoices", status_code=201)
def invoice_create(institution_id: int, data: InvoiceCreate, db: Session = Depends(get_db), user=Current):
    return engine.create_invoice(db, institution_id, user, data)


@router.post("/{institution_id}/finance/invoices/{invoice_id}/void")
def invoice_void(institution_id: int, invoice_id: int, db: Session = Depends(get_db), user=Current):
    return engine.void_invoice(db, institution_id, user, invoice_id)


# ---------------------------------------------------------------- payments
@router.post("/{institution_id}/finance/payments", status_code=201)
def payment_record(institution_id: int, data: PaymentCreate, db: Session = Depends(get_db), user=Current):
    return engine.record_payment(db, institution_id, user, data)


@router.post("/{institution_id}/finance/payments/{receipt_id}/clear")
def payment_clear(institution_id: int, receipt_id: int, db: Session = Depends(get_db), user=Current):
    return engine.clear_cheque(db, institution_id, user, receipt_id)


@router.post("/{institution_id}/finance/payments/{receipt_id}/bounce")
def payment_bounce(
    institution_id: int,
    receipt_id: int,
    bounce_fee: float = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    user=Current,
):
    return engine.bounce_cheque(db, institution_id, user, receipt_id, Decimal(str(bounce_fee)) if bounce_fee else None)


@router.post("/{institution_id}/finance/payments/{receipt_id}/reverse")
def payment_reverse(institution_id: int, receipt_id: int, remarks: str = Query(default=""), db: Session = Depends(get_db), user=Current):
    return engine.reverse_receipt(db, institution_id, user, receipt_id, remarks)


# -------------------------------------------------- concessions & refunds
@router.post("/{institution_id}/finance/concessions", status_code=201)
def concession_create(institution_id: int, data: ConcessionRequestCreate, db: Session = Depends(get_db), user=Current):
    institution, _ = engine._ops(db, institution_id, user)
    from app.models.campus_finance import ConcessionRequest

    request = ConcessionRequest(
        institution_id=institution.id,
        student_member_id=data.student_member_id,
        scheme_id=data.scheme_id,
        invoice_id=data.invoice_id,
        request_type=data.request_type,
        amount=data.amount,
        reason=data.reason,
        requested_by=user.id,
    )
    db.add(request)
    institution_svc_save(db)
    return {"id": request.id, "status": request.status}


@router.post("/{institution_id}/finance/concessions/{request_id}/approve")
def concession_approve(institution_id: int, request_id: int, db: Session = Depends(get_db), user=Current):
    return engine.approve_concession(db, institution_id, user, request_id)


@router.post("/{institution_id}/finance/concessions/{request_id}/reject")
def concession_reject(institution_id: int, request_id: int, db: Session = Depends(get_db), user=Current):
    return engine.reject_concession(db, institution_id, user, request_id)


@router.post("/{institution_id}/finance/refunds", status_code=201)
def refund_create(institution_id: int, data: RefundRequestCreate, db: Session = Depends(get_db), user=Current):
    institution, _ = engine._ops(db, institution_id, user)
    from app.models.campus_finance import RefundRequest

    request = RefundRequest(
        institution_id=institution.id,
        student_member_id=data.student_member_id,
        refund_type=data.refund_type,
        amount=data.amount,
        payout_mode=data.payout_mode,
        bank_ref=data.bank_ref,
        requested_by=user.id,
    )
    db.add(request)
    institution_svc_save(db)
    return {"id": request.id, "status": request.status}


@router.post("/{institution_id}/finance/refunds/{request_id}/approve")
def refund_approve(institution_id: int, request_id: int, db: Session = Depends(get_db), user=Current):
    return engine.approve_refund(db, institution_id, user, request_id)


@router.post("/{institution_id}/finance/refunds/{request_id}/pay")
def refund_pay(institution_id: int, request_id: int, db: Session = Depends(get_db), user=Current):
    return engine.pay_refund(db, institution_id, user, request_id)


# ----------------------------------------------------------------- vendors
@router.post("/{institution_id}/finance/vendors", status_code=201)
def vendor_create(institution_id: int, data: VendorCreate, db: Session = Depends(get_db), user=Current):
    institution, _ = engine._ops(db, institution_id, user)
    from app.models.campus_finance import FinanceVendor

    vendor = FinanceVendor(
        institution_id=institution.id, name=data.name, category=data.category,
        gst_or_tax_id=data.gst_or_tax_id, contact_phone=data.contact_phone,
        bank_details=data.bank_details, status=data.status,
    )
    db.add(vendor)
    institution_svc_save(db)
    return {"id": vendor.id, "name": vendor.name}


# ---------------------------------------------------------------- expenses
@router.post("/{institution_id}/finance/expenses", status_code=201)
def expense_create(institution_id: int, data: ExpenseCreate, db: Session = Depends(get_db), user=Current):
    institution, _ = engine._ops(db, institution_id, user)
    from app.models.campus_finance import ExpenseRecord

    row = ExpenseRecord(
        institution_id=institution.id,
        voucher_no=engine.next_number(db, institution.id, "VCH", ExpenseRecord, ExpenseRecord.voucher_no),
        expense_date=data.expense_date,
        category=data.category,
        vendor_id=data.vendor_id,
        description=data.description,
        amount=data.amount,
        payment_mode=data.payment_mode,
        source_module=data.source_module,
        created_by=user.id,
    )
    db.add(row)
    institution_svc_save(db)
    return {"id": row.id, "voucher_no": row.voucher_no, "approval_status": row.approval_status}


@router.post("/{institution_id}/finance/expenses/{expense_id}/review")
def expense_review(institution_id: int, expense_id: int, data: dict, db: Session = Depends(get_db), user=Current):
    """Approve / reject / mark paid. Approvals belong to owner+admin."""
    institution, _ = engine._approver(db, institution_id, user)
    from app.models.campus_finance import ExpenseRecord

    status = data.get("status", "APPROVED")
    if status not in ("APPROVED", "REJECTED", "PAID"):
        from fastapi import HTTPException

        raise HTTPException(422, "status must be APPROVED, REJECTED or PAID")
    row = db.query(ExpenseRecord).filter_by(id=expense_id, institution_id=institution.id).first()
    if not row:
        raise HTTPException(404, "Expense not found.")
    row.approval_status = status
    row.approved_by = user.id
    institution_svc_save(db)
    return {"id": row.id, "approval_status": row.approval_status}


# --------------------------------------------------- counter + overdue
@router.post("/{institution_id}/finance/counter-close", status_code=201)
def counter_close(institution_id: int, data: CounterCloseCreate, db: Session = Depends(get_db), user=Current):
    institution, _ = engine._ops(db, institution_id, user)
    from app.models.campus_finance import CounterClosingBatch, PaymentReceipt

    day_totals: dict[str, float] = {}
    receipts = db.query(PaymentReceipt).filter_by(institution_id=institution.id, status="POSTED").all()
    for receipt in receipts:
        if receipt.collected_at is None or receipt.collected_at.date() != data.closing_date:
            continue
        if receipt.collected_by != user.id:
            continue
        day_totals[receipt.payment_mode] = round(
            day_totals.get(receipt.payment_mode, 0) + float(receipt.total_amount), 2
        )
    cash = day_totals.get("CASH", 0)
    variance = round(data.physical_cash_counted - cash, 2)
    row = CounterClosingBatch(
        institution_id=institution.id,
        closing_date=data.closing_date,
        cashier_id=user.id,
        system_totals=__import__("json").dumps(day_totals),
        physical_cash_counted=data.physical_cash_counted,
        variance=variance,
        notes=data.notes,
    )
    db.add(row)
    institution_svc_save(db)
    return {"id": row.id, "system_totals": day_totals, "variance": variance}


@router.post("/{institution_id}/finance/overdue-sweep")
def overdue_sweep(institution_id: int, db: Session = Depends(get_db), user=Current):
    return engine.sweep_overdue(db, institution_id, user)


# ------------------------------------------------ clearance + self-view
@router.get("/{institution_id}/finance/clearance/{student_member_id}")
def student_clearance(institution_id: int, student_member_id: int, db: Session = Depends(get_db), user=Current):
    """Cross-module clearance badge (hostel checkout / transport passes /
    exam hall tickets). FIN_CLEAR — teacher stays 403 (spec F1)."""
    engine.fin_clearance_scope(db, institution_id, user)
    return engine.get_student_clearance(db, institution_id, student_member_id)


@router.get("/{institution_id}/finance/my")
def my_finance(institution_id: int, db: Session = Depends(get_db), user=Current):
    return engine.my_finance(db, institution_id, user)


# ------------------------------------------- Phase F2 collection operations

@router.get("/{institution_id}/finance/students")
def finance_students(institution_id: int, q: str = Query(default="", min_length=0), db: Session = Depends(get_db), user=Current):
    """Fee-desk student search by name / email / phone / admission number."""
    return engine.search_students(db, institution_id, user, q)


@router.get("/{institution_id}/finance/receipts")
def finance_receipts(
    institution_id: int,
    status: str | None = Query(default=None),
    payment_mode: str | None = Query(default=None),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    db: Session = Depends(get_db),
    user=Current,
):
    return engine.list_receipts(db, institution_id, user, status, payment_mode, date_from, date_to)


@router.post("/{institution_id}/finance/invoices/{invoice_id}/remind")
def invoice_remind(
    institution_id: int,
    invoice_id: int,
    channel: str = Query(default="EMAIL"),
    db: Session = Depends(get_db),
    user=Current,
):
    if channel not in ("EMAIL", "LOG"):
        from fastapi import HTTPException

        raise HTTPException(422, "channel must be EMAIL or LOG")
    return engine.remind_invoice(db, institution_id, user, invoice_id, channel)


@router.post("/{institution_id}/finance/reminders")
def reminders_bulk(institution_id: int, data: ReminderCreate, db: Session = Depends(get_db), user=Current):
    return engine.remind_bulk(db, institution_id, user, data.invoice_ids, data.channel)


@router.post("/{institution_id}/finance/invoices/{invoice_id}/follow-ups", status_code=201)
def follow_up_create(institution_id: int, invoice_id: int, data: FollowUpCreate, db: Session = Depends(get_db), user=Current):
    return engine.add_follow_up(db, institution_id, user, invoice_id, data)


@router.get("/{institution_id}/finance/invoices/{invoice_id}/follow-ups")
def follow_up_list(institution_id: int, invoice_id: int, db: Session = Depends(get_db), user=Current):
    return engine.list_follow_ups(db, institution_id, user, invoice_id)


@router.get("/{institution_id}/finance/dues")
def finance_dues(institution_id: int, db: Session = Depends(get_db), user=Current):
    """Defaulters roll-up for the Pending Dues page."""
    return engine.dues_report(db, institution_id, user)


@router.get("/{institution_id}/finance/counter-batches")
def counter_batches(institution_id: int, db: Session = Depends(get_db), user=Current):
    """Past counter-closing logs for the logged-in cashier."""
    return engine.list_counter_batches(db, institution_id, user)


# ------------------------------------------- Phase F3: invoices, scholarships, refunds


@router.get("/{institution_id}/finance/invoices/{invoice_id}")
def invoice_detail(institution_id: int, invoice_id: int, db: Session = Depends(get_db), user=Current):
    """Full invoice detail for DetailDrawer (Tab 1)."""
    return engine.invoice_detail(db, institution_id, user, invoice_id)


@router.get("/{institution_id}/finance/invoices")
def invoices_paginated(
    institution_id: int,
    academic_year: str | None = Query(default=None),
    term_label: str | None = Query(default=None),
    source_module: str | None = Query(default=None),
    status: str | None = Query(default=None),
    batch_id: int | None = Query(default=None),
    limit: int = Query(default=200, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    user=Current,
):
    """Filterable invoices list (Tab 1)."""
    return engine.list_invoices_paginated(db, institution_id, user, academic_year, term_label, source_module, status, batch_id, limit, offset)


@router.post("/{institution_id}/finance/bulk-billing/preview")
def bulk_billing_preview(institution_id: int, data: BulkBillingPreview, db: Session = Depends(get_db), user=Current):
    """Preview step for bulk term billing (Tab 2)."""
    return engine.bulk_term_billing_preview(
        db, institution_id, user, data.academic_year, data.fee_structure_id, data.term_label, data.installment_label, data.due_date,
    )


@router.post("/{institution_id}/finance/bulk-billing/generate", status_code=201)
def bulk_billing_generate(institution_id: int, data: BulkBillingGenerate, db: Session = Depends(get_db), user=Current):
    """Generate invoices for all eligible students (Tab 2)."""
    return engine.bulk_term_billing_generate(
        db, institution_id, user, data.academic_year, data.fee_structure_id, data.term_label, data.installment_label, data.due_date,
    )


@router.post("/{institution_id}/finance/invoices/adhoc", status_code=201)
def adhoc_invoice_create(institution_id: int, data: AdHocInvoiceCreate, db: Session = Depends(get_db), user=Current):
    """Create a single ad-hoc invoice (Tab 3)."""
    return engine.create_adhoc_invoice(db, institution_id, user, data)


@router.post("/{institution_id}/finance/sync-logs", status_code=201)
def sync_log_create(institution_id: int, data: SyncLogCreate, db: Session = Depends(get_db), user=Current):
    """Log a cross-module sync attempt (Tab 3 feed)."""
    return engine.sync_log_create(db, institution_id, user, data.source_module, data.source_ref, data.student_member_id, data.payload)


@router.post("/{institution_id}/finance/sync-logs/{sync_log_id}/generated")
def sync_log_generated(institution_id: int, sync_log_id: int, invoice_id: int = Query(default=0), error: str = Query(default=""), db: Session = Depends(get_db), user=Current):
    """Mark sync log as GENERATED or FAILED."""
    return engine.sync_log_generated(db, institution_id, user, sync_log_id, invoice_id if invoice_id else None, error)


@router.get("/{institution_id}/finance/sync-logs")
def sync_log_list(
    institution_id: int,
    source_module: str | None = Query(default=None),
    status: str | None = Query(default=None),
    limit: int = Query(default=200, le=500),
    db: Session = Depends(get_db),
    user=Current,
):
    """Sync queue feed (Tab 3)."""
    return engine.sync_log_list(db, institution_id, user, source_module, status, limit)


@router.post("/{institution_id}/finance/scholarships", status_code=201)
def scholarship_scheme_create(institution_id: int, data: ScholarshipSchemeCreate, db: Session = Depends(get_db), user=Current):
    """Create a scholarship/concession scheme (Tab 1)."""
    return engine.scholarship_scheme_create(db, institution_id, user, data)


@router.get("/{institution_id}/finance/scholarships")
def scholarship_scheme_list(institution_id: int, db: Session = Depends(get_db), user=Current):
    return engine.scholarship_scheme_list(db, institution_id, user)


@router.get("/{institution_id}/finance/concessions")
def concessions_list(
    institution_id: int,
    status: str | None = Query(default=None),
    request_type: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user=Current,
):
    """Pending & approved concessions (Tab 2)."""
    return engine.concession_list(db, institution_id, user, status, request_type)


@router.get("/{institution_id}/finance/refunds")
def refunds_list(
    institution_id: int,
    status: str | None = Query(default=None),
    refund_type: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user=Current,
):
    """Refunds & security deposit settlements (Tab 3)."""
    return engine.refund_list(db, institution_id, user, status, refund_type)


# ------------------------------------------- Phase F4: expenses, vendors, reports


@router.post("/{institution_id}/finance/vendors", status_code=201)
def vendor_create(institution_id: int, data: VendorCreate, db: Session = Depends(get_db), user=Current):
    return engine.create_vendor(db, institution_id, user, data)


@router.get("/{institution_id}/finance/vendors")
def vendor_list(institution_id: int, status: str | None = Query(default=None), db: Session = Depends(get_db), user=Current):
    return engine.list_vendors(db, institution_id, user, status)


@router.post("/{institution_id}/finance/vendors/{vendor_id}", status_code=200)
def vendor_update(institution_id: int, vendor_id: int, data: VendorUpdate, db: Session = Depends(get_db), user=Current):
    return engine.update_vendor(db, institution_id, user, vendor_id, data)


@router.post("/{institution_id}/finance/expenses", status_code=201)
def expense_create(institution_id: int, data: ExpenseCreate, db: Session = Depends(get_db), user=Current):
    return engine.create_expense(db, institution_id, user, data)


@router.get("/{institution_id}/finance/expenses")
def expense_list(
    institution_id: int,
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    category: str | None = Query(default=None),
    vendor_id: int | None = Query(default=None),
    approval_status: str | None = Query(default=None),
    source_module: str | None = Query(default=None),
    limit: int = Query(default=300, le=500),
    db: Session = Depends(get_db),
    user=Current,
):
    return engine.list_expenses(db, institution_id, user, date_from, date_to, category, vendor_id, approval_status, source_module, limit)


@router.post("/{institution_id}/finance/expenses/{expense_id}/review")
def expense_review(institution_id: int, expense_id: int, data: ExpenseReview, db: Session = Depends(get_db), user=Current):
    if data.status == "APPROVED":
        return engine.approve_expense(db, institution_id, user, expense_id)
    elif data.status == "PAID":
        return engine.pay_expense(db, institution_id, user, expense_id, {"bank_ref": data.bank_ref})
    elif data.status == "REJECTED":
        return engine.reject_expense(db, institution_id, user, expense_id)
    else:
        from fastapi import HTTPException
        raise HTTPException(422, "Invalid status transition.")


@router.post("/{institution_id}/finance/petty-cash", status_code=201)
def petty_cash_upsert(institution_id: int, data: PettyCashUpsert, db: Session = Depends(get_db), user=Current):
    return engine.upsert_petty_cash(db, institution_id, user, data)


@router.get("/{institution_id}/finance/petty-cash")
def petty_cash_list(
    institution_id: int,
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    db: Session = Depends(get_db),
    user=Current,
):
    return engine.get_petty_cash(db, institution_id, user, date_from, date_to)


@router.get("/{institution_id}/finance/cost-feed")
def cost_feed(
    institution_id: int,
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    db: Session = Depends(get_db),
    user=Current,
):
    """Cross-module cost feed: Transport fuel/maint + Hostel mess/maint."""
    return engine.cross_module_cost_feed(db, institution_id, user, date_from, date_to)


@router.post("/{institution_id}/finance/reports/collection-register")
def collection_register(institution_id: int, data: ReportDateRange, db: Session = Depends(get_db), user=Current):
    return engine.daily_collection_register(db, institution_id, user, data.date_from, data.date_to)


@router.post("/{institution_id}/finance/reports/fee-head-summary")
def fee_head_summary(institution_id: int, data: ReportDateRange, db: Session = Depends(get_db), user=Current):
    return engine.fee_head_summary(db, institution_id, user, data.date_from, data.date_to)


@router.post("/{institution_id}/finance/reports/income-expense")
def income_expense(institution_id: int, data: ReportDateRange, db: Session = Depends(get_db), user=Current):
    return engine.income_expense_statement(db, institution_id, user, data.date_from, data.date_to)


@router.get("/{institution_id}/finance/reports/audit-log")
def audit_log(
    institution_id: int,
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    action_filter: str | None = Query(default=None),
    limit: int = Query(default=500, le=1000),
    db: Session = Depends(get_db),
    user=Current,
):
    return engine.financial_audit_log(db, institution_id, user, date_from, date_to, action_filter, limit)


def institution_svc_save(db: Session) -> None:
    from app.services import institution_service as institution_svc

    institution_svc.save(db)

