"""Campus OS Finance domain (Phase F1): fee configuration, student invoices on
an immutable ledger, payment receipts with cheque clearance, counter closing,
scholarships/concessions/refunds, vendors and expenses.

Accounting integrity rules encoded here and enforced in
`services/campus_finance.py`:
  - The ledger is append-only. Payments, approved concessions, refunds and
    reversals append FinanceLedgerEntry rows; nothing is ever updated or
    deleted. posted invoices/receipts have no delete endpoints at all.
  - Every posting atomically re-derives StudentInvoice.paidAmount /
    balanceDue / status from its entries.
  - CHEQUE_DD payments start PENDING_CLEARANCE and only credit invoices when
    marked CLEARED; BOUNCED reverses the pending allocation (optionally with a
    bounce-fee debit).
  - OVERDUE is derived: today > dueDate and balanceDue > 0, with late fees
    respecting the structure's graceDays / type / amount / maxCap.
"""

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)

from app.core.database import Base
from app.models.tuition import MONEY


class FeeHead(Base):
    __tablename__ = "finance_fee_heads"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    code = Column(String(40), nullable=False)
    name = Column(String(120), nullable=False)
    category = Column(String(20), nullable=False, default="OTHER")
    is_refundable = Column(Boolean, nullable=False, default=False)
    is_recurring = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (UniqueConstraint("institution_id", "code", name="uq_finance_fee_head_code"),)


class FeeStructure(Base):
    __tablename__ = "finance_fee_structures"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    academic_year = Column(String(32), nullable=False)
    program_or_grade = Column(String(120), nullable=False, default="")
    batch_id = Column(Integer, nullable=True)
    items = Column(Text, nullable=False, default="[]")       # JSON [{feeHeadId, amount, frequency}]
    installments = Column(Text, nullable=False, default="[]")  # JSON [{label, dueDate, amount}]
    late_fee_grace_days = Column(Integer, nullable=False, default=0)
    late_fee_type = Column(String(10), nullable=False, default="FLAT")  # FLAT | DAILY
    late_fee_amount = Column(MONEY, nullable=False, default=0)
    late_fee_max_cap = Column(MONEY, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class StudentInvoice(Base):
    __tablename__ = "finance_student_invoices"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    invoice_number = Column(String(40), nullable=False)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    academic_year = Column(String(32), nullable=False)
    term_label = Column(String(80), nullable=False, default="")
    line_items = Column(Text, nullable=False, default="[]")  # JSON [{feeHeadId, description, amount}]
    gross_amount = Column(MONEY, nullable=False, default=0)
    concession_amount = Column(MONEY, nullable=False, default=0)
    late_fee_amount = Column(MONEY, nullable=False, default=0)
    net_payable = Column(MONEY, nullable=False, default=0)
    paid_amount = Column(MONEY, nullable=False, default=0)
    balance_due = Column(MONEY, nullable=False, default=0)
    due_date = Column(Date, nullable=False)
    status = Column(String(20), nullable=False, default="DRAFT")
    source_module = Column(String(20), nullable=False, default="MANUAL")
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (
        UniqueConstraint("institution_id", "invoice_number", name="uq_finance_invoice_number"),
        Index("ix_finance_invoices_student_status", "student_member_id", "status"),
    )


class FinanceLedgerEntry(Base):
    """Append-only student ledger. Never updated, never deleted (F1 spec)."""

    __tablename__ = "finance_ledger_entries"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    invoice_id = Column(Integer, ForeignKey("finance_student_invoices.id"), nullable=True, index=True)
    entry_type = Column(String(10), nullable=False)   # DEBIT | CREDIT
    category = Column(String(20), nullable=False)     # INVOICE|PAYMENT|CONCESSION|MESS_REBATE|LATE_FEE|REFUND|REVERSAL|BOUNCE_FEE
    amount = Column(MONEY, nullable=False)
    running_balance = Column(MONEY, nullable=False, default=0)
    reference_no = Column(String(60), nullable=False, default="")
    remarks = Column(Text, nullable=False, default="")
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)


class PaymentReceipt(Base):
    __tablename__ = "finance_payment_receipts"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    receipt_number = Column(String(40), nullable=False)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    invoice_allocations = Column(Text, nullable=False, default="[]")  # JSON [{invoiceId, amount}]
    total_amount = Column(MONEY, nullable=False, default=0)
    payment_mode = Column(String(20), nullable=False, default="CASH")
    transaction_ref = Column(String(80), nullable=False, default="")
    cheque_no = Column(String(40), nullable=False, default="")
    cheque_bank = Column(String(80), nullable=False, default="")
    cheque_date = Column(Date, nullable=True)
    collected_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    collected_at = Column(DateTime(timezone=True), server_default=func.now())
    status = Column(String(20), nullable=False, default="POSTED")  # POSTED|PENDING_CLEARANCE|REVERSED
    __table_args__ = (UniqueConstraint("institution_id", "receipt_number", name="uq_finance_receipt_number"),)


class CounterClosingBatch(Base):
    __tablename__ = "finance_counter_closings"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    closing_date = Column(Date, nullable=False)
    cashier_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    system_totals = Column(Text, nullable=False, default="{}")  # JSON {CASH: x, UPI: y, ...}
    physical_cash_counted = Column(MONEY, nullable=False, default=0)
    variance = Column(MONEY, nullable=False, default=0)
    notes = Column(Text, nullable=False, default="")
    closed_at = Column(DateTime(timezone=True), server_default=func.now())


class ScholarshipScheme(Base):
    __tablename__ = "finance_scholarship_schemes"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    scheme_type = Column(String(12), nullable=False, default="PERCENTAGE")  # PERCENTAGE | FLAT
    value = Column(MONEY, nullable=False, default=0)
    applicable_fee_heads = Column(Text, nullable=False, default="[]")  # JSON [feeHeadId]
    max_beneficiaries = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class ConcessionRequest(Base):
    __tablename__ = "finance_concession_requests"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    scheme_id = Column(Integer, ForeignKey("finance_scholarship_schemes.id"), nullable=True)
    invoice_id = Column(Integer, ForeignKey("finance_student_invoices.id"), nullable=True)
    request_type = Column(String(20), nullable=False, default="SCHOLARSHIP")
    amount = Column(MONEY, nullable=False, default=0)
    reason = Column(Text, nullable=False, default="")
    status = Column(String(16), nullable=False, default="PENDING")
    requested_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class RefundRequest(Base):
    __tablename__ = "finance_refund_requests"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    refund_type = Column(String(24), nullable=False, default="EXCESS_PAYMENT")
    amount = Column(MONEY, nullable=False, default=0)
    payout_mode = Column(String(20), nullable=False, default="BANK_TRANSFER")
    bank_ref = Column(String(80), nullable=False, default="")
    status = Column(String(16), nullable=False, default="PENDING")  # PENDING|APPROVED|PAID|REJECTED
    requested_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    approved_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class FinanceReminder(Base):
    """Fee-reminder dispatch log (Phase F2). Append-only history; one manual
    reminder per invoice per day (deduped in the service)."""

    __tablename__ = "finance_reminders"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    invoice_id = Column(Integer, ForeignKey("finance_student_invoices.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    kind = Column(String(16), nullable=False, default="MANUAL")   # MANUAL | OVERDUE
    channel = Column(String(16), nullable=False, default="EMAIL") # EMAIL | LOG
    status = Column(String(16), nullable=False, default="SENT")   # SENT | FAILED | SKIPPED
    error = Column(Text, nullable=False, default="")
    attempts = Column(Integer, nullable=False, default=0)
    sent_at = Column(DateTime(timezone=True), server_default=func.now())
    sent_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (
        Index("ix_finance_reminder_invoice_day", "invoice_id", "sent_at"),
    )


class FinanceFollowUp(Base):
    """Promise-to-pay / due-extension follow-up record (Phase F2). Records
    follow-up date + remark WITHOUT mutating the invoice or its due history."""

    __tablename__ = "finance_follow_ups"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    invoice_id = Column(Integer, ForeignKey("finance_student_invoices.id"), nullable=False, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    follow_up_date = Column(Date, nullable=False)
    promised_amount = Column(MONEY, nullable=True)
    remark = Column(Text, nullable=False, default="")
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class FinanceVendor(Base):
    __tablename__ = "finance_vendors"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    name = Column(String(160), nullable=False)
    category = Column(String(80), nullable=False, default="")
    gst_or_tax_id = Column(String(40), nullable=False, default="")
    contact_phone = Column(String(20), nullable=False, default="")
    bank_details = Column(Text, nullable=False, default="")
    status = Column(String(16), nullable=False, default="ACTIVE")
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class ExpenseRecord(Base):
    __tablename__ = "finance_expenses"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    voucher_no = Column(String(40), nullable=False)
    expense_date = Column(Date, nullable=False)
    category = Column(String(24), nullable=False, default="OTHER")
    vendor_id = Column(Integer, ForeignKey("finance_vendors.id"), nullable=True)
    description = Column(Text, nullable=False, default="")
    amount = Column(MONEY, nullable=False, default=0)
    payment_mode = Column(String(20), nullable=False, default="BANK_TRANSFER")
    source_module = Column(String(20), nullable=False, default="MANUAL")
    approval_status = Column(String(16), nullable=False, default="PENDING")
    approved_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    approved_at = Column(DateTime(timezone=True), nullable=True)
    paid_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    paid_at = Column(DateTime(timezone=True), nullable=True)
    bank_ref = Column(String(80), nullable=False, default="")
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class PettyCashBook(Base):
    """Petty cash float tracking per cashier (Phase F4)."""

    __tablename__ = "finance_petty_cash"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    cashier_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    date = Column(Date, nullable=False)
    opening_float = Column(MONEY, nullable=False, default=0)
    cash_outflows = Column(MONEY, nullable=False, default=0)
    replenishments = Column(MONEY, nullable=False, default=0)
    current_balance = Column(MONEY, nullable=False, default=0)
    notes = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (
        UniqueConstraint("institution_id", "cashier_id", "date", name="uq_finance_petty_cash_cashier_date"),
    )


class FinanceSyncLog(Base):
    """Cross-module invoice sync log (Phase F3). Tracks auto-generated invoices
    from Admissions, Hostel, Transport and other modules."""

    __tablename__ = "finance_sync_logs"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    source_module = Column(String(20), nullable=False)  # ADMISSIONS|HOSTEL|TRANSPORT|EXAMS|MANUAL
    source_ref = Column(String(80), nullable=False)  # e.g., admission_id, allocation_id, zone_id
    invoice_id = Column(Integer, ForeignKey("finance_student_invoices.id"), nullable=True, index=True)
    student_member_id = Column(Integer, ForeignKey("institution_members.id"), nullable=False, index=True)
    status = Column(String(16), nullable=False, default="PENDING")  # PENDING|GENERATED|FAILED|SKIPPED_DUPLICATE
    error = Column(Text, nullable=False, default="")
    payload = Column(Text, nullable=False, default="{}")  # JSON snapshot of source data
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    generated_at = Column(DateTime(timezone=True), nullable=True)
    __table_args__ = (
        Index("ix_finance_sync_module_ref", "source_module", "source_ref"),
        Index("ix_finance_sync_student_status", "student_member_id", "status"),
    )
