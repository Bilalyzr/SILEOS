"""GET /superadmin/dashboard?range=24h|7d|30d|fy. Every number is real: 0 when there is nothing, never null or NaN.

The period changes activity, money in and out, failed sign-ins, module events and overrides. Seats, quota, the
collection rate and platform checks describe now.
"""
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func

from app.core import security
from app.models.campus_finance import ExpenseRecord, PaymentReceipt, StudentInvoice
from app.models.campus_governance import (GovAuditLog, GovDailyActivity, GovIntegration, GovOverrideLog, GovSecurityPolicy,
                                          GovUserSession)
from app.models.institution import Institution, InstitutionMember
from app.models.user import User
from app.services import governance, institution_service as institution_svc

RANGES = {"24h": 2, "7d": 7, "30d": 30}  # days shown on the trend; "fy" is months since 1 April
MODULES = ("AUTH", "RBAC", "FINANCE", "EXAMS", "HOSTEL", "TRANSPORT")
QUOTA_WARN = 85


def _pct(part, whole) -> float:
    return round(float(part or 0) * 100 / float(whole), 1) if whole else 0.0


def _redis_ok() -> bool:
    try:
        client = security._get_revocation_redis()
        return bool(client and client.ping())
    except Exception:  # noqa: BLE001 - a health reading, never an error
        return False


def _buckets(period, today):
    """(first day, key function, [(key, label)]) for the trend."""
    if period != "fy":
        days = [today - timedelta(days=n) for n in range(RANGES[period] - 1, -1, -1)]
        return days[0], lambda d: d.isoformat(), [(d.isoformat(), d.strftime("%d %b")) for d in days]
    month = date(today.year if today.month >= 4 else today.year - 1, 4, 1)
    start, months = month, []
    while month <= today:
        months.append((month.strftime("%Y-%m"), month.strftime("%b")))
        month = (month + timedelta(days=32)).replace(day=1)
    return start, lambda d: d.strftime("%Y-%m"), months


def _quota(db, institutions):
    """Only what is measured. Seats are one shared limit; storage and SMS are not metered."""
    seats = sum(institution_svc.usage(db, i)["limits"]["members"] for i in institutions)
    calls_used = calls_limit = 0
    for inst in institutions:
        calls_used += governance.usage(db, inst.id)["apiCallsThisMonth"]
        calls_limit += governance.plan(db, inst.id)["limits"]["maxApiCalls"]
    members = db.query(InstitutionMember).filter_by(status="active")
    used, students = members.count(), members.filter(InstitutionMember.role == "student").count()
    quota = [{"key": "seats", "label": "Seats", "used": used, "limit": seats, "pct": _pct(used, seats)},
             {"key": "api", "label": "API calls this month", "used": calls_used, "limit": calls_limit, "pct": _pct(calls_used, calls_limit)}]
    slices = [{"label": "Students", "value": students}, {"label": "Other members", "value": used - students},
              {"label": "Free seats", "value": max(seats - used, 0)}]
    return used, seats, quota, slices


def build(db, period="30d"):
    now, today = governance.now(), datetime.now(timezone.utc).date()
    start, key_of, buckets = _buckets(period, today)
    since = now - timedelta(hours=24) if period == "24h" else datetime.combine(start, datetime.min.time(), timezone.utc)
    institutions = db.query(Institution).all()
    used, seats, quota, slices = _quota(db, institutions)

    seen = {u for (u,) in db.query(GovUserSession.user_id).filter(GovUserSession.last_active_at >= since)}
    seen |= {u for (u,) in db.query(User.id).filter(User.last_login >= since)}

    invoices = db.query(StudentInvoice).filter(StudentInvoice.status != "VOIDED")
    collected_ever = float(invoices.with_entities(func.coalesce(func.sum(StudentInvoice.paid_amount), 0)).scalar() or 0)
    billed_ever = float(invoices.with_entities(func.coalesce(func.sum(StudentInvoice.net_payable - StudentInvoice.concession_amount), 0)).scalar() or 0)

    revenue, expense = {k: 0.0 for k, _ in buckets}, {k: 0.0 for k, _ in buckets}
    collected = spent = 0.0
    for paid_at, amount in db.query(PaymentReceipt.collected_at, PaymentReceipt.total_amount).filter(
            PaymentReceipt.status == "POSTED", PaymentReceipt.collected_at >= datetime.combine(start, datetime.min.time(), timezone.utc)):
        at = paid_at.replace(tzinfo=paid_at.tzinfo or timezone.utc)
        bucket = key_of(at.astimezone(timezone.utc).date())  # the keys are days, not timestamps
        if bucket in revenue:
            revenue[bucket] += float(amount or 0)
        if at >= since:
            collected += float(amount or 0)
    for day, amount in db.query(ExpenseRecord.expense_date, ExpenseRecord.amount).filter(
            ExpenseRecord.approval_status == "PAID", ExpenseRecord.expense_date >= start, ExpenseRecord.expense_date <= today):
        expense[key_of(day)] = expense.get(key_of(day), 0.0) + float(amount or 0)
        if day >= since.date():
            spent += float(amount or 0)

    active = {k: set() for k, _ in buckets}
    for day, user_id in db.query(GovDailyActivity.day, GovDailyActivity.user_id).filter(GovDailyActivity.day >= start):
        if key_of(day) in active:
            active[key_of(day)].add(user_id)

    logs = db.query(GovAuditLog).filter(GovAuditLog.created_at >= since)
    failed_logins = logs.filter(GovAuditLog.action == "auth.login_failed").count()
    by_module = dict(logs.with_entities(GovAuditLog.module, func.count(GovAuditLog.id)).group_by(GovAuditLog.module).all())

    integrations = db.query(GovIntegration).filter_by(is_enabled=True).all()
    failing = [i for i in integrations if i.last_test_status == "FAILED"]
    cache_ok = _redis_ok()
    # 40 database (it answered the queries above), 30 cache, 30 share of enabled integrations not failing.
    score = 40 + (30 if cache_ok else 0) + (round(30 * (len(integrations) - len(failing)) / len(integrations)) if integrations else 30)

    overrides = db.query(GovOverrideLog).filter(GovOverrideLog.executed_at >= since).order_by(GovOverrideLog.id.desc()).limit(50).all()
    alerts = _alerts(db, failing, quota, cache_ok, overrides)
    open_items = [a for a in alerts if a["severity"] == "CRITICAL"]

    events = (db.query(GovAuditLog).filter((GovAuditLog.severity == "CRITICAL") | (GovAuditLog.module == "RBAC"))
              .order_by(GovAuditLog.id.desc()).limit(5))
    return {
        "range": period,
        "kpis": {
            "users": {"active": used, "seats": seats, "seatPct": _pct(used, seats), "seenInPeriod": len(seen)},
            "collection": {"collected": round(collected, 2), "expense": round(spent, 2), "net": round(collected - spent, 2),
                           "collectionRatePct": _pct(collected_ever, billed_ever)},
            "security": {"healthPct": int(score), "failedLogins": failed_logins, "cacheOk": cache_ok},
            "queue": {"critical": len(open_items), "integrations": len(failing),
                      "quota": sum(1 for q in quota if q["pct"] > QUOTA_WARN),
                      "failedOverrides": sum(1 for o in overrides if o.status == "FAILED")},
        },
        "trend": [{"label": label, "revenue": round(revenue[k], 2), "expense": round(expense.get(k, 0.0), 2), "activeUsers": len(active[k])}
                  for k, label in buckets],
        "capacity": {"seatPct": _pct(used, seats), "slices": slices, "quota": quota},
        "moduleActivity": [{"module": m, "events": int(by_module.get(m, 0))} for m in MODULES],
        "events": [governance.audit_dict(r) for r in events],
        "alerts": alerts[:5],
    }


def _alerts(db, failing, quota, cache_ok, overrides):
    """Critical first, so the five shown are the ones that matter."""
    out = []

    def add(severity, title, detail, link):
        out.append({"id": len(out) + 1, "severity": severity, "title": title, "detail": detail, "link": link})

    if not cache_ok:
        add("CRITICAL", "Cache is unreachable", "Sign-out and session revocation may not apply.", "/administration/trust-integrations?tab=security")
    for item in failing:
        add("CRITICAL", f"{item.provider_name} connection failed", item.last_test_error or "", "/administration/trust-integrations?tab=integrations")
    for q in quota:
        if q["pct"] > QUOTA_WARN:
            add("CRITICAL", f"{q['label']} at {q['pct']}% of plan", f"{q['used']} of {q['limit']}", "/administration/plan-usage")
    for o in overrides:
        if o.status == "FAILED":
            add("CRITICAL", f"Override refused: {o.override_type.replace('_', ' ').lower()}", o.reason[:120], "/administration/overrides")
    policy = db.get(GovSecurityPolicy, 1)
    if policy and policy.maintenance_enabled:
        add("WARNING", "Maintenance mode is on", "Only the Super Admin can use Campus OS.", "/administration/trust-integrations?tab=maintenance")
    for o in overrides:
        if o.status != "FAILED":
            add("INFO", f"Override run: {o.override_type.replace('_', ' ').lower()}", o.reason[:120], "/administration/overrides")
    return out
