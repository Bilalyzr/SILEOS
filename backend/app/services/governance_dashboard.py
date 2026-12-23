"""GET /superadmin/dashboard. Every number is a real number: 0 when there is nothing, never null or NaN."""
from datetime import date, timedelta

from sqlalchemy import func

from app.core import security
from app.models.campus_finance import PaymentReceipt, StudentInvoice
from app.models.campus_governance import GovAuditLog, GovIntegration, GovOverrideLog, GovUserSession
from app.models.institution import Institution, InstitutionMember
from app.models.user import User
from app.services import governance, institution_service as institution_svc
from app.services.governance_audit import MODULES


def _pct(part, whole) -> float:
    return round(float(part or 0) * 100 / float(whole), 1) if whole else 0.0


def _redis_ok() -> bool:
    try:
        client = security._get_revocation_redis()
        return bool(client and client.ping())
    except Exception:  # noqa: BLE001 - a health reading, never an error
        return False


def _months(today):
    first = today.replace(day=1)
    out = []
    for _ in range(6):
        out.append(first)
        first = (first - timedelta(days=1)).replace(day=1)
    return out[::-1]


def build(db):
    since_day = governance.now() - timedelta(hours=24)
    institutions = db.query(Institution).all()
    seats = sum(institution_svc.usage(db, i)["limits"]["members"] for i in institutions)
    active_members = db.query(InstitutionMember).filter_by(status="active").count()
    seen = {u for (u,) in db.query(GovUserSession.user_id).filter(GovUserSession.last_active_at >= since_day)}
    seen |= {u for (u,) in db.query(User.id).filter(User.last_login >= since_day)}

    collected = float(db.query(func.coalesce(func.sum(StudentInvoice.paid_amount), 0)).filter(StudentInvoice.status != "VOIDED").scalar() or 0)
    billed = float(db.query(func.coalesce(func.sum(StudentInvoice.net_payable - StudentInvoice.concession_amount), 0))
                   .filter(StudentInvoice.status != "VOIDED").scalar() or 0)

    recent = db.query(GovAuditLog).filter(GovAuditLog.created_at >= since_day)
    failed_logins = recent.filter(GovAuditLog.action == "auth.login_failed").count()
    alerts = recent.filter(GovAuditLog.severity.in_(("WARNING", "CRITICAL"))).count()

    integrations = db.query(GovIntegration).filter_by(is_enabled=True).all()
    failed = sum(1 for i in integrations if i.last_test_status == "FAILED")
    redis_ok = _redis_ok()
    # 40 database (it answered the queries above), 30 cache, 30 share of enabled integrations not failing.
    score = 40 + (30 if redis_ok else 0) + round(30 * (len(integrations) - failed) / len(integrations)) if integrations else 40 + (30 if redis_ok else 0) + 30

    month_ago = governance.now() - timedelta(days=30)
    activity = dict(db.query(GovAuditLog.module, func.count(GovAuditLog.id)).filter(GovAuditLog.created_at >= month_ago).group_by(GovAuditLog.module).all())

    quota_totals = {}
    for inst in institutions:
        limits, used = governance.plan(db, inst.id)["limits"], governance.usage(db, inst.id)
        for key, label, used_key, limit_key in (("students", "Students", "activeStudents", "maxStudents"), ("staff", "Staff", "activeStaff", "maxStaff"),
                                                ("storage", "Storage (GB)", "storageUsedGb", "maxStorageGb"), ("sms", "SMS this month", "smsUsedThisMonth", "maxMonthlySms"),
                                                ("api", "API calls this month", "apiCallsThisMonth", "maxApiCalls")):
            row = quota_totals.setdefault(key, {"key": key, "label": label, "used": 0, "limit": 0})
            row["used"] += used[used_key]
            row["limit"] += limits[limit_key]
    quota = [{**r, "pct": _pct(r["used"], r["limit"])} for r in quota_totals.values()]

    months = _months(date.today())
    by_month = {m.strftime("%Y-%m"): 0.0 for m in months}
    for paid_at, amount in db.query(PaymentReceipt.collected_at, PaymentReceipt.total_amount).filter(PaymentReceipt.status == "POSTED", PaymentReceipt.collected_at >= months[0]):
        key = paid_at.strftime("%Y-%m") if paid_at else ""
        if key in by_month:
            by_month[key] += float(amount or 0)

    top_alerts = db.query(GovAuditLog).filter(GovAuditLog.severity.in_(("WARNING", "CRITICAL"))).order_by(GovAuditLog.id.desc()).limit(5).all()
    top_overrides = db.query(GovOverrideLog).order_by(GovOverrideLog.id.desc()).limit(5).all()
    return {
        "kpis": {
            "activeUsers": {"activeUsers24h": len(seen), "seatsUsed": active_members, "seatLimit": seats, "seatPct": _pct(active_members, seats)},
            "collection": {"collected": round(collected, 2), "billed": round(billed, 2), "collectionRatePct": _pct(collected, billed),
                           "institutions": len(institutions)},
            "security": {"alerts24h": alerts, "failedLogins24h": failed_logins},
            "health": {"score": int(score), "databaseOk": True, "cacheOk": redis_ok, "integrationsEnabled": len(integrations), "integrationsFailed": failed},
        },
        "moduleActivity": [{"module": m, "events": int(activity.get(m, 0))} for m in MODULES],
        "planQuota": quota,
        "financialRollup": [{"month": m.strftime("%b %Y"), "collected": round(by_month[m.strftime("%Y-%m")], 2)} for m in months],
        "topOverrides": [governance.override_dict(db, r) for r in top_overrides],
        "topAlerts": [governance.audit_dict(r) for r in top_alerts],
    }
