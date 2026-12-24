"""SaaS invoices SILEOS raises for a campus. Marking one paid records it; no money moves here."""
from datetime import datetime, timezone
from html import escape

from fastapi import HTTPException

from app.models.campus_subscription import GovSaasInvoice
from app.services import governance
from app.services.governance_audit import record_audit_event


def as_dict(r):
    return {"id": r.id, "number": r.number, "periodStart": r.period_start.isoformat(), "periodEnd": r.period_end.isoformat(),
            "amount": float(r.amount), "currency": r.currency, "status": r.status, "issuedAt": governance.iso(r.issued_at),
            "paidAt": governance.iso(r.paid_at)}


def listing(db, institution_id):
    governance.institution(db, institution_id)
    rows = db.query(GovSaasInvoice).filter_by(institution_id=institution_id).order_by(GovSaasInvoice.id.desc()).limit(200)
    return [as_dict(r) for r in rows]


def _get(db, institution_id, invoice_id):
    row = db.query(GovSaasInvoice).filter_by(id=invoice_id, institution_id=institution_id).first()
    if not row:
        raise HTTPException(404, "Invoice not found.")
    return row


def create(db, actor, institution_id, data):
    inst = governance.institution(db, institution_id)
    if db.query(GovSaasInvoice.id).filter_by(institution_id=inst.id, period_start=data.periodStart, period_end=data.periodEnd).filter(
            GovSaasInvoice.status != "VOID").first():
        raise HTTPException(409, "This period is already invoiced.")
    serial = db.query(GovSaasInvoice).count() + 1
    row = GovSaasInvoice(institution_id=inst.id, number=f"SIL-{data.periodStart:%Y%m}-{serial:05d}", period_start=data.periodStart,
                         period_end=data.periodEnd, amount=data.amount, created_by=actor.id)
    db.add(row)
    db.flush()
    record_audit_event(db, actor=actor, module="SETTINGS", action="invoice.issued", target_type="invoice", target_id=row.id,
                       target_label=row.number, after={"amount": float(data.amount)}, institution_id=inst.id)
    db.commit()
    return as_dict(row)


def mark_paid(db, actor, institution_id, invoice_id):
    row = _get(db, institution_id, invoice_id)
    if row.status != "DUE":
        raise HTTPException(409, "Only an invoice that is due can be marked paid.")
    row.status, row.paid_at = "PAID", datetime.now(timezone.utc)
    record_audit_event(db, actor=actor, module="SETTINGS", action="invoice.paid", severity="WARNING", target_type="invoice",
                       target_id=row.id, target_label=row.number, institution_id=institution_id)
    db.commit()
    return as_dict(row)


def document(db, institution_id, invoice_id):
    """A printable page. It is not a tax invoice: no GST details are held."""
    inst = governance.institution(db, institution_id)
    r = _get(db, inst.id, invoice_id)
    rows = (("Invoice", r.number), ("Billed to", inst.name), ("Period", f"{r.period_start} to {r.period_end}"),
            ("Amount", f"{r.currency} {r.amount:,.2f}"), ("Status", r.status))
    body = "".join(f"<tr><th align=left>{escape(k)}</th><td>{escape(str(v))}</td></tr>" for k, v in rows)
    return r.number, f"<!doctype html><meta charset=utf-8><title>{escape(r.number)}</title><h1>SILEOS subscription</h1><table cellpadding=6>{body}</table>"
