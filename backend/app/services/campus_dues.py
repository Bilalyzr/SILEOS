"""Hostel and transport fees live in two places: ledger invoices and the tuition fee accounts that
allocations create. A student owes the larger of the two per module (they are the same charge when
Finance has mirrored one into the other, so they are never added together)."""
from datetime import date
from decimal import Decimal

from sqlalchemy import func

from app.models.campus_finance import StudentInvoice
from app.models.campus_hostel import CampusHostelAllocation
from app.models.campus_transport import CampusTransportAssignment
from app.models.tuition import TuitionFeeAssignment
from app.services import tuition_service

ALLOCATIONS = {"HOSTEL": CampusHostelAllocation, "TRANSPORT": CampusTransportAssignment}


def account_due(db, member_id: int, module: str) -> Decimal:
    """Outstanding balance on the fee accounts raised by this student's allocations."""
    model = ALLOCATIONS[module]
    ids = {a for (a,) in db.query(model.fee_assignment_id).filter(model.member_id == member_id) if a}
    total = Decimal(0)
    for assignment in db.query(TuitionFeeAssignment).filter(TuitionFeeAssignment.id.in_(ids)):
        snapshot = tuition_service._snapshot_for(db, assignment, as_of=date.today())
        total += max(tuition_service.money(snapshot["balance"]), Decimal(0))
    return total


def ledger_due(db, institution_id: int, member_id: int, module: str) -> Decimal:
    rows = db.query(StudentInvoice).filter(
        StudentInvoice.institution_id == institution_id, StudentInvoice.student_member_id == member_id,
        StudentInvoice.source_module == module, StudentInvoice.status != "VOIDED")
    return sum((Decimal(str(r.balance_due or 0)) for r in rows), Decimal(0))


def module_due(db, institution_id: int, member_id: int, module: str) -> Decimal:
    """Money Finance has taken on this module's invoices counts against the fee account too, so paying
    a mirrored invoice clears the student even though the account itself was not touched."""
    paid = db.query(func.coalesce(func.sum(StudentInvoice.paid_amount), 0)).filter(
        StudentInvoice.institution_id == institution_id, StudentInvoice.student_member_id == member_id,
        StudentInvoice.source_module == module, StudentInvoice.status != "VOIDED").scalar()
    account = max(account_due(db, member_id, module) - Decimal(str(paid or 0)), Decimal(0))
    return max(ledger_due(db, institution_id, member_id, module), account)
