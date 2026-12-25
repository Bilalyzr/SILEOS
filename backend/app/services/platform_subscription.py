"""The SILEOS platform owner's view of each campus subscription: plan, quotas, paid modules, dashboard and history."""
from datetime import date

from fastapi import HTTPException

from app.models.campus_governance import GovAuditLog, GovFeatureFlag, GovSubscriptionPlan
from app.models.campus_subscription import GovSaasInvoice
from app.models.institution import Institution
from app.schemas.campus_governance import MODULE_KEYS
from app.services import governance, institution_service, provisioning_config, subscription
from app.services.governance_audit import record_audit_event

EVENT_ACTIONS = ("subscription.", "plan.", "feature_flag.", "invoice.", "campus_admin.", "INSTITUTION_CREATED")
TIER_QUOTAS = (("maxMembers", "max_members"), ("maxBatches", "max_batches"), ("maxCourses", "max_courses"), ("maxCampuses", "max_campuses"))


def _row(db, institution_id):
    return db.query(GovSubscriptionPlan).filter_by(institution_id=institution_id).first()


def snapshot(db, institution_id):
    inst = governance.institution(db, institution_id)
    base = governance.plan(db, inst.id)
    row = _row(db, inst.id)
    flags = {f.module_key: f.enabled for f in db.query(GovFeatureFlag).filter_by(institution_id=inst.id)}
    days = (row.renewal_date - date.today()).days if row and row.renewal_date else None
    return {**base, "name": inst.name, "status": row.status if row else "ACTIVE",
            "price": float(row.price) if row and row.price is not None else None,
            "graceEndsOn": row.grace_ends_on.isoformat() if row and row.grace_ends_on else None,
            "daysToRenewal": days, "seats": subscription.seats(db, inst.id),
            "modules": [{"key": key, "enabled": flags.get(key, True)} for key in MODULE_KEYS]}


def tenants(db):
    return [snapshot(db, i) for (i,) in db.query(Institution.id).order_by(Institution.name)]


def save(db, user, institution_id, data):
    inst = governance.institution(db, institution_id)
    before = snapshot(db, inst.id)
    row = _row(db, inst.id)
    if not row:
        row = GovSubscriptionPlan(institution_id=inst.id)
        db.add(row)
    if row.tier != data.tier:
        row.plan_name, row.plan_preset = data.tier.title(), data.tier
    row.tier, row.billing_cycle, row.status = data.tier, data.billingCycle, data.status
    for key, column in TIER_QUOTAS:
        if key in data.limits.model_fields_set:
            setattr(row, column, getattr(data.limits, key))
    row.renewal_date, row.grace_ends_on, row.price = data.renewalDate, data.graceEndsOn, data.price
    row.max_students, row.max_staff = data.limits.maxStudents, data.limits.maxStaff
    row.max_storage_gb, row.max_monthly_sms = data.limits.maxStorageGb, data.limits.maxMonthlySms
    inst.plan = governance.TIER_PLAN[data.tier]  # the tier's member, batch and course limits follow
    db.flush()
    members = institution_service.limits_for(db, inst)["members"]
    # Only a change that makes them disagree is refused, so an older campus can still be edited or suspended.
    moved = members != before["limits"]["maxMembers"]
    if any(q is not None and q > members and (moved or q != before["limits"][key])
           for key, q in (("maxStudents", row.max_students), ("maxStaff", row.max_staff))):
        db.rollback()
        raise HTTPException(422, f"Students and staff cannot exceed the member limit ({members}). Raise Max members first.")
    row.is_customized = provisioning_config.is_customized(row)
    db.flush()
    after = snapshot(db, inst.id)
    keys = ("tier", "status", "billingCycle", "renewalDate", "graceEndsOn", "price", "limits")
    status_changed = before["status"] != after["status"]
    record_audit_event(db, actor=user, module="SETTINGS", action=f"subscription.{'status_changed' if status_changed else 'updated'}",
                       severity="CRITICAL" if data.status == "SUSPENDED" else "WARNING", target_type="subscription", target_id=inst.id,
                       target_label=f"{inst.name}: {before['status']} → {after['status']}" if status_changed else inst.name,
                       before={k: before[k] for k in keys}, after={k: after[k] for k in keys}, institution_id=inst.id)
    db.commit()
    return snapshot(db, inst.id)


def set_module(db, user, institution_id, key, enabled):
    governance.set_flag(db, user, key, enabled, institution_id)
    return snapshot(db, institution_id)


def events(db, institution_id, limit=100):
    governance.institution(db, institution_id)
    from sqlalchemy import or_

    rows = (db.query(GovAuditLog).filter(GovAuditLog.institution_id == institution_id,
                                         or_(*(GovAuditLog.action.like(p + "%") for p in EVENT_ACTIONS)))
            .order_by(GovAuditLog.id.desc()).limit(limit))
    return [governance.audit_dict(r) for r in rows]


def dashboard(db, institution_id=None):
    from app.services import platform_admins, platform_invoices

    if not db.query(Institution.id).first():
        raise HTTPException(404, "No campus is connected yet.")
    inst = governance.institution(db, institution_id)
    snap = snapshot(db, inst.id)
    use = governance.usage(db, inst.id)
    admins = platform_admins.listing(db, inst.id)
    paid = db.query(GovSaasInvoice).filter_by(institution_id=inst.id).filter(GovSaasInvoice.status != "VOID")
    trend = [platform_invoices.as_dict(r) for r in paid.order_by(GovSaasInvoice.period_start.desc()).limit(12)][::-1]
    return {"subscription": snap, "usage": use, "admin": next((a for a in admins if a["primary"]), admins[0] if admins else None),
            "events": events(db, inst.id, 5), "billingTrend": trend}
