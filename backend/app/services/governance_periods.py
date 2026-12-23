"""Phase SA3: activity history, platform invoices, academic period locks and new-year rollover."""
from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import func

from app.models.campus_admin import CampusAcademicYear
from app.models.campus_governance import GovDailyActivity, GovPeriodLock
from app.models.campus_operations import CampusSubscription, CampusTerm
from app.models.institution import InstitutionMember
from app.services import campus_billing as billing, governance
from app.services.governance_audit import record_audit_event


def activity(db, institution_id=None, days=30):
    inst = governance.institution(db, institution_id)
    start = datetime.now(timezone.utc).date() - timedelta(days=days - 1)
    members = db.query(InstitutionMember.user_id).filter_by(institution_id=inst.id)
    rows = (db.query(GovDailyActivity.day, func.count(GovDailyActivity.user_id), func.sum(GovDailyActivity.requests))
            .filter(GovDailyActivity.user_id.in_(members), GovDailyActivity.day >= start).group_by(GovDailyActivity.day).all())
    by_day = {d: (users, int(total or 0)) for d, users, total in rows}
    since = db.query(func.min(GovDailyActivity.day)).scalar()
    return {"since": since.isoformat() if since else None, "days": [
        {"day": d.isoformat(), "activeUsers": by_day.get(d, (0, 0))[0], "apiRequests": by_day.get(d, (0, 0))[1]}
        for d in (start + timedelta(days=i) for i in range(days))]}


def invoices(db, institution_id=None):
    """Platform subscription invoices as the payment gateway reports them."""
    inst = governance.institution(db, institution_id)
    subs = [s for s in db.query(CampusSubscription).filter_by(institution_id=inst.id) if s.gateway_subscription_id]
    if not subs:
        return {"available": True, "items": []}
    out = []
    try:
        client = billing.provider()
        for sub in subs:
            for item in client.invoice.all({"subscription_id": sub.gateway_subscription_id, "count": 100}).get("items", []):
                if item.get("subscription_id") != sub.gateway_subscription_id:
                    continue
                out.append({"invoiceNo": item.get("invoice_number") or item["id"], "periodStart": _day(item.get("billing_start")),
                            "periodEnd": _day(item.get("billing_end")), "amount": (item.get("amount") or 0) / 100,
                            "currency": item.get("currency") or "INR", "status": item.get("status") or "",
                            "url": billing.checkout_url(item.get("short_url"))})
    except Exception:  # noqa: BLE001 - the gateway being unset or down must not break the page
        return {"available": False, "items": []}
    return {"available": True, "items": out}


def _day(stamp):
    return datetime.fromtimestamp(stamp, timezone.utc).date().isoformat() if stamp else None


def periods(db, institution_id=None):
    inst = governance.institution(db, institution_id)
    locked = {(r.kind, r.period_id) for r in db.query(GovPeriodLock).filter_by(institution_id=inst.id)}
    today = date.today()

    def row(kind, item, name, start, end, active=False):
        return {"id": item.id, "name": name, "startDate": start.isoformat(), "endDate": end.isoformat(), "active": active,
                "completed": end < today, "locked": (kind, item.id) in locked}

    years = db.query(CampusAcademicYear).filter_by(institution_id=inst.id).order_by(CampusAcademicYear.start_date.desc())
    terms = db.query(CampusTerm).filter_by(institution_id=inst.id).order_by(CampusTerm.starts_on.desc())
    return {"years": [row("year", y, y.label, y.start_date, y.end_date, y.is_active) for y in years],
            "terms": [row("term", t, t.name, t.starts_on, t.ends_on) for t in terms]}


def set_lock(db, actor, kind, period_id, locked, institution_id=None, commit=True):
    inst = governance.institution(db, institution_id)
    model = {"year": CampusAcademicYear, "term": CampusTerm}.get(kind)
    item = db.query(model).filter_by(id=period_id, institution_id=inst.id).first() if model else None
    if not item:
        raise HTTPException(404, "Academic period not found.")
    name, end = (item.label, item.end_date) if kind == "year" else (item.name, item.ends_on)
    row = db.query(GovPeriodLock).filter_by(kind=kind, period_id=period_id).first()
    if locked:
        if end >= date.today():
            raise HTTPException(409, "Only a completed period can be locked.")
        if not row:
            db.add(GovPeriodLock(kind=kind, period_id=period_id, institution_id=inst.id, locked_by=actor.id))
    elif row:
        db.delete(row)
    record_audit_event(db, actor=actor, module="SETTINGS", action=f"{kind}.locked" if locked else f"{kind}.unlocked", severity="WARNING",
                       target_type=kind, target_id=period_id, target_label=name, institution_id=inst.id)
    if commit:
        db.commit()
    return periods(db, inst.id)


def rollover(db, actor, data, institution_id=None):
    """Creates the new year and makes it the active one. No student, course or fee record is moved or removed."""
    inst = governance.institution(db, institution_id)
    label = data.label.strip()
    if data.confirm.strip() != label:
        raise HTTPException(422, "Type the new year's name exactly to confirm.")
    if data.endDate <= data.startDate:
        raise HTTPException(422, "The year must end after it starts.")
    query = db.query(CampusAcademicYear).filter_by(institution_id=inst.id)
    if query.filter_by(label=label).first():
        raise HTTPException(409, "An academic year with this label already exists.")
    if query.filter(CampusAcademicYear.end_date >= data.startDate, CampusAcademicYear.start_date <= data.endDate).first():
        raise HTTPException(409, "These dates overlap an existing academic year.")
    previous = query.filter_by(is_active=True).first()
    query.update({"is_active": False})
    year = CampusAcademicYear(institution_id=inst.id, label=label, start_date=data.startDate, end_date=data.endDate, is_active=True)
    if previous:
        year.min_attendance_pct, year.approval_expense_limit = previous.min_attendance_pct, previous.approval_expense_limit
    db.add(year)
    db.flush()
    if data.lockPrevious and previous:
        set_lock(db, actor, "year", previous.id, True, inst.id, commit=False)
    record_audit_event(db, actor=actor, module="SETTINGS", action="year.rolled_over", severity="CRITICAL", target_type="year",
                       target_id=year.id, target_label=label, before={"active": previous.label if previous else None},
                       after={"active": label}, institution_id=inst.id)
    db.commit()
    return periods(db, inst.id)
