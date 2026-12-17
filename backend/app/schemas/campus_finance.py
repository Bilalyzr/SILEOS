"""Request schemas for the Campus OS finance ledger engine (Phase F1)."""

from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, Field

PaymentMode = Literal["CASH", "UPI", "CARD", "BANK_TRANSFER", "CHEQUE_DD", "ONLINE_GATEWAY"]
SourceModule = Literal["ACADEMICS", "ADMISSIONS", "HOSTEL", "TRANSPORT", "MANUAL"]
ExpenseCategory = Literal[
    "UTILITIES", "MAINTENANCE", "LAB_SUPPLIES", "EVENTS",
    "TRANSPORT_FLEET", "HOSTEL_MESS", "PAYROLL_STIPEND", "OTHER",
]


class FeeHeadCreate(BaseModel):
    code: str = Field(min_length=1, max_length=40)
    name: str = Field(min_length=1, max_length=120)
    category: str = Field(default="OTHER", max_length=20)
    is_refundable: bool = False
    is_recurring: bool = False


class FeeStructureCreate(BaseModel):
    academic_year: str = Field(min_length=1, max_length=32)
    program_or_grade: str = Field(default="", max_length=120)
    batch_id: Optional[int] = Field(default=None, gt=0)
    items: list[dict] = Field(default_factory=list)
    installments: list[dict] = Field(default_factory=list)
    late_fee_grace_days: int = Field(default=0, ge=0, le=365)
    late_fee_type: Literal["FLAT", "DAILY"] = "FLAT"
    late_fee_amount: float = Field(default=0, ge=0)
    late_fee_max_cap: Optional[float] = Field(default=None, ge=0)


class InvoiceCreate(BaseModel):
    student_member_id: int = Field(gt=0)
    academic_year: str = Field(min_length=1, max_length=32)
    term_label: str = Field(default="", max_length=80)
    line_items: list[dict] = Field(min_length=1)
    due_date: date
    source_module: SourceModule = "MANUAL"


class InvoiceAllocation(BaseModel):
    invoiceId: int = Field(gt=0)
    amount: float = Field(gt=0)


class ChequeMeta(BaseModel):
    chequeNo: str = Field(default="", max_length=40)
    bankName: str = Field(default="", max_length=80)
    chequeDate: Optional[date] = None


class PaymentCreate(BaseModel):
    student_member_id: int = Field(gt=0)
    invoice_allocations: list[InvoiceAllocation] = Field(min_length=1)
    payment_mode: PaymentMode = "CASH"
    transaction_ref: str = Field(default="", max_length=80)
    cheque_meta: Optional[ChequeMeta] = None


class ScholarshipSchemeCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    scheme_type: Literal["PERCENTAGE", "FLAT"] = "FLAT"
    value: float = Field(ge=0)
    applicable_fee_heads: list[int] = Field(default_factory=list)
    max_beneficiaries: Optional[int] = Field(default=None, ge=1)


class ConcessionRequestCreate(BaseModel):
    student_member_id: int = Field(gt=0)
    scheme_id: Optional[int] = Field(default=None, gt=0)
    invoice_id: Optional[int] = Field(default=None, gt=0)
    request_type: Literal["SCHOLARSHIP", "WAIVER", "LATE_FEE_WAIVER", "MESS_REBATE"] = "SCHOLARSHIP"
    amount: float = Field(gt=0)
    reason: str = Field(default="", max_length=1000)


class RefundRequestCreate(BaseModel):
    student_member_id: int = Field(gt=0)
    refund_type: Literal["SECURITY_DEPOSIT", "EXCESS_PAYMENT", "WITHDRAWAL_REFUND"] = "EXCESS_PAYMENT"
    amount: float = Field(gt=0)
    payout_mode: PaymentMode = "BANK_TRANSFER"
    bank_ref: str = Field(default="", max_length=80)


class VendorCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    category: str = Field(default="", max_length=80)
    gst_or_tax_id: str = Field(default="", max_length=40)
    contact_phone: str = Field(default="", max_length=20)
    bank_details: str = Field(default="", max_length=500)
    status: Literal["ACTIVE", "SUSPENDED"] = "ACTIVE"


class ExpenseCreate(BaseModel):
    expense_date: date
    category: ExpenseCategory = "OTHER"
    vendor_id: Optional[int] = Field(default=None, gt=0)
    description: str = Field(default="", max_length=1000)
    amount: float = Field(gt=0)
    payment_mode: PaymentMode = "BANK_TRANSFER"
    source_module: Literal["MANUAL", "TRANSPORT", "HOSTEL"] = "MANUAL"


class CounterCloseCreate(BaseModel):
    closing_date: date
    physical_cash_counted: float = Field(ge=0)
    notes: str = Field(default="", max_length=1000)


# Phase F2 — collection desk / defaulters

class ReminderCreate(BaseModel):
    invoice_ids: list[int] = Field(min_length=1)
    channel: Literal["EMAIL", "LOG"] = "EMAIL"


class FollowUpCreate(BaseModel):
    follow_up_date: date
    promised_amount: Optional[float] = Field(default=None, ge=0)
    remark: str = Field(min_length=1, max_length=1000)


# Phase F4 — expenses, vendors, reports

class VendorCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    category: str = Field(default="", max_length=80)
    gst_or_tax_id: str = Field(default="", max_length=40)
    contact_phone: str = Field(default="", max_length=20)
    bank_details: str = Field(default="", max_length=500)
    status: Literal["ACTIVE", "SUSPENDED"] = "ACTIVE"


class VendorUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=160)
    category: Optional[str] = Field(default=None, max_length=80)
    gst_or_tax_id: Optional[str] = Field(default=None, max_length=40)
    contact_phone: Optional[str] = Field(default=None, max_length=20)
    bank_details: Optional[str] = Field(default=None, max_length=500)
    status: Optional[Literal["ACTIVE", "SUSPENDED"]] = None


class ExpenseCreate(BaseModel):
    expense_date: date
    category: ExpenseCategory = "OTHER"
    vendor_id: Optional[int] = Field(default=None, gt=0)
    description: str = Field(default="", max_length=1000)
    amount: float = Field(gt=0)
    payment_mode: PaymentMode = "BANK_TRANSFER"
    source_module: Literal["MANUAL", "TRANSPORT", "HOSTEL"] = "MANUAL"


class ExpenseReview(BaseModel):
    status: Literal["APPROVED", "REJECTED", "PAID"]
    bank_ref: str = Field(default="", max_length=80)


class ExpensePay(BaseModel):
    bank_ref: str = Field(default="", max_length=80)


class PettyCashUpsert(BaseModel):
    cashier_id: Optional[int] = None
    date: date
    opening_float: float = Field(default=0, ge=0)
    cash_outflows: float = Field(default=0, ge=0)
    replenishments: float = Field(default=0, ge=0)
    current_balance: float = Field(default=0, ge=0)
    notes: str = Field(default="", max_length=1000)


class ReportDateRange(BaseModel):
    date_from: date
    date_to: date


# Phase F3 — invoices, scholarships, refunds

class BulkBillingPreview(BaseModel):
    academic_year: str = Field(min_length=1, max_length=32)
    fee_structure_id: int = Field(gt=0)
    term_label: str = Field(min_length=1, max_length=80)
    installment_label: Optional[str] = Field(default=None, max_length=80)
    due_date: Optional[date] = None


class BulkBillingGenerate(BulkBillingPreview):
    pass


class AdHocInvoiceCreate(BaseModel):
    student_member_id: int = Field(gt=0)
    academic_year: str = Field(min_length=1, max_length=32)
    term_label: str = Field(default="Ad-hoc", max_length=80)
    line_items: list[dict] = Field(min_length=1)
    due_date: date
    source_module: SourceModule = "MANUAL"


class SyncLogCreate(BaseModel):
    source_module: Literal["ADMISSIONS", "HOSTEL", "TRANSPORT", "EXAMS", "MANUAL"]
    source_ref: str = Field(min_length=1, max_length=80)
    student_member_id: int = Field(gt=0)
    payload: dict = Field(default_factory=dict)


class ScholarshipSchemeCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    scheme_type: Literal["PERCENTAGE", "FLAT"] = "FLAT"
    value: float = Field(ge=0)
    applicable_fee_heads: list[int] = Field(default_factory=list)
    max_beneficiaries: Optional[int] = Field(default=None, ge=1)
