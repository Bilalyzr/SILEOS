"""Campus Superadmin governance: plan, flags, integrations, keys, webhooks, security, sessions, audit, overrides.

Every function here is reached only through routers/governance.py, which admits the Superadmin alone.
"""
import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import func

from app.core import maintenance
from app.core.security import revoke_all_user_sessions
from app.models.campus_finance import PaymentReceipt
from app.models.campus_governance import (GovApiKey, GovAuditLog, GovDailyActivity, GovFeatureFlag, GovInstitutionExtra,
                                          GovIntegration, GovOverrideLog, GovSecurityPolicy, GovSubscriptionPlan,
                                          GovUserSession, GovWebhook)
from app.models.campus_exams import CampusExam, CampusExamPaper
from app.models.institution import Institution, InstitutionMember
from app.models.user import User
from app.schemas.campus_admin import CondonationIn
from app.schemas.campus_governance import MODULE_KEYS
from app.services import ai_provider_vault as vault, institution_service as institution_svc
from app.services.governance_audit import record_audit_event

TIER_PLAN = {"STARTER": "starter", "GROWTH": "campus", "ENTERPRISE": "enterprise"}
PLAN_TIER = {v: k for k, v in TIER_PLAN.items()}
# Display quotas for the meters that have no enforced limit yet (students and staff use the enforced member limit).
QUOTAS = {"STARTER": (5, 1000, 10_000), "GROWTH": (50, 10_000, 100_000), "ENTERPRISE": (500, 100_000, 1_000_000)}


def iso(value):
    return institution_svc.utc(value).isoformat() if value else None


def now():
    return datetime.now(timezone.utc)


def institution(db, institution_id=None) -> Institution:
    query = db.query(Institution)
    inst = query.filter_by(id=institution_id).first() if institution_id else query.order_by(Institution.id).first()
    if not inst:
        raise HTTPException(404, "Institution not found.")
    return inst


def _name(db, user_id):
    user = db.get(User, user_id) if user_id else None
    return user.display_name if user else ""


# ------------------------------------------------------------ plan, usage, flags
def plan(db, institution_id=None):
    inst = institution(db, institution_id)
    row = db.query(GovSubscriptionPlan).filter_by(institution_id=inst.id).first()
    tier = PLAN_TIER.get(inst.plan, "STARTER")
    limits = institution_svc.limits_for(db, inst)
    members = limits["members"]
    storage, sms, calls = QUOTAS[tier]

    def pick(value, default):
        return default if value is None else value

    return {
        "institutionId": inst.id, "planName": row.plan_name if row else tier.title(), "tier": tier,
        "billingCycle": row.billing_cycle if row else "ANNUAL", "status": row.status if row else "ACTIVE",
        "renewalDate": row.renewal_date.isoformat() if row and row.renewal_date else None,
        "limits": {
            "maxStudents": pick(row and row.max_students, members), "maxStaff": pick(row and row.max_staff, members),
            "maxStorageGb": pick(row and row.max_storage_gb, storage), "maxMonthlySms": pick(row and row.max_monthly_sms, sms),
            "maxApiCalls": pick(row and row.max_api_calls, calls),
            "maxMembers": limits["members"], "maxBatches": limits["batches"], "maxCourses": limits["courses"],
            "maxCampuses": row.max_campuses if row else None,
        },
        # What SILEOS set for this campus on top of the tier; None follows the tier.
        "overrides": {key: getattr(row, column, None) for key, column in
                      (("maxMembers", "max_members"), ("maxBatches", "max_batches"), ("maxCourses", "max_courses"), ("maxCampuses", "max_campuses"))},
        "preset": row.plan_preset if row else None, "isCustomized": bool(row and row.is_customized),
        "currency": (row.currency if row else None) or "INR", "startDate": row.start_date.isoformat() if row and row.start_date else None,
    }


def save_plan(db, user, data, institution_id=None):
    inst = institution(db, institution_id)
    before = plan(db, inst.id)
    row = db.query(GovSubscriptionPlan).filter_by(institution_id=inst.id).first()
    if not row:
        row = GovSubscriptionPlan(institution_id=inst.id)
        db.add(row)
    row.plan_name, row.billing_cycle, row.status, row.renewal_date = data.planName, data.billingCycle, data.status, data.renewalDate
    row.tier = data.tier
    row.max_students, row.max_staff = data.limits.maxStudents, data.limits.maxStaff
    row.max_storage_gb, row.max_monthly_sms, row.max_api_calls = data.limits.maxStorageGb, data.limits.maxMonthlySms, data.limits.maxApiCalls
    inst.plan = TIER_PLAN[data.tier]  # the enforced member, batch and course limits follow the tier
    db.flush()
    record_audit_event(db, actor=user, module="SETTINGS", action="plan.updated", severity="WARNING", target_type="plan",
                       target_id=inst.id, target_label=inst.name, before=before, after=plan(db, inst.id), institution_id=inst.id)
    db.commit()
    return plan(db, inst.id)


def _api_calls_this_month(db, institution_id):
    members = db.query(InstitutionMember.user_id).filter_by(institution_id=institution_id)
    total = db.query(func.sum(GovDailyActivity.requests)).filter(
        GovDailyActivity.user_id.in_(members), GovDailyActivity.day >= now().date().replace(day=1)).scalar()
    return int(total or 0)


def usage(db, institution_id=None):
    inst = institution(db, institution_id)
    active = db.query(InstitutionMember).filter_by(institution_id=inst.id, status="active")
    students = active.filter(InstitutionMember.role == "student").count()
    since = now() - timedelta(hours=24)
    ids = db.query(InstitutionMember.user_id).filter_by(institution_id=inst.id)
    seen = {u for (u,) in db.query(GovUserSession.user_id).filter(GovUserSession.user_id.in_(ids), GovUserSession.last_active_at >= since)}
    seen |= {u for (u,) in db.query(User.id).filter(User.id.in_(ids), User.last_login >= since)}
    # Storage, SMS and API calls are not metered yet: they report 0, not an estimate.
    return {"institutionId": inst.id, "activeStudents": students, "activeStaff": active.count() - students, "storageUsedGb": 0,
            "smsUsedThisMonth": 0, "apiCallsThisMonth": _api_calls_this_month(db, inst.id), "activeUsers24h": len(seen)}


def feature_flags(db, institution_id=None):
    inst = institution(db, institution_id)
    rows = {r.module_key: r for r in db.query(GovFeatureFlag).filter_by(institution_id=inst.id)}
    return [{"moduleKey": key, "label": key.replace("_", " ").title(), "enabled": rows[key].enabled if key in rows else True,
             "updatedBy": _name(db, rows[key].updated_by) if key in rows else "", "updatedAt": iso(rows[key].updated_at) if key in rows else None}
            for key in MODULE_KEYS]


def set_flag(db, user, module_key, enabled, institution_id=None):
    if module_key not in MODULE_KEYS:
        raise HTTPException(404, "Unknown module.")
    inst = institution(db, institution_id)
    row = db.query(GovFeatureFlag).filter_by(institution_id=inst.id, module_key=module_key).first()
    before = row.enabled if row else True
    if not row:
        row = GovFeatureFlag(institution_id=inst.id, module_key=module_key)
        db.add(row)
    if module_key == "ONLINE_PAYMENTS" and enabled and db.query(GovFeatureFlag.id).filter_by(
            institution_id=inst.id, module_key="FINANCE", enabled=False).first():
        raise HTTPException(422, "Online Payments needs the Finance module. Switch Finance on first.")
    row.enabled, row.updated_by, row.updated_at = enabled, user.id, now()
    if module_key == "FINANCE" and not enabled:  # online payments cannot run without it
        online = db.query(GovFeatureFlag).filter_by(institution_id=inst.id, module_key="ONLINE_PAYMENTS").first()
        if not online:
            online = GovFeatureFlag(institution_id=inst.id, module_key="ONLINE_PAYMENTS")
            db.add(online)
        online.enabled, online.updated_by, online.updated_at = False, user.id, now()
    record_audit_event(db, actor=user, module="SETTINGS", action="feature_flag.changed", severity="WARNING", target_type="feature_flag",
                       target_id=module_key, target_label=module_key, before={"enabled": before}, after={"enabled": enabled}, institution_id=inst.id)
    db.commit()
    return next(f for f in feature_flags(db, inst.id) if f["moduleKey"] == module_key)


# ------------------------------------------------------------ integrations
def _integration(row):
    return {"id": row.id, "providerType": row.provider_type, "providerName": row.provider_name, "isEnabled": row.is_enabled,
            "publicConfigJson": row.public_config or {}, "maskedSecretPreview": f"••••{row.secret_last4}" if row.secret_encrypted else "",
            "lastTestedAt": iso(row.last_tested_at), "lastTestStatus": row.last_test_status, "lastTestError": row.last_test_error}


def _owned(db, model, row_id, inst, label):
    row = db.query(model).filter_by(id=row_id, institution_id=inst.id).first()
    if not row:
        raise HTTPException(404, f"{label} not found.")
    return row


def integrations(db, institution_id=None):
    inst = institution(db, institution_id)
    return [_integration(r) for r in db.query(GovIntegration).filter_by(institution_id=inst.id).order_by(GovIntegration.id)]


def _destination(provider_type, provider_name, config):
    return provider_type, provider_name, {k: str(v) for k, v in (config or {}).items() if str(v) != ""}


def save_integration(db, user, data, integration_id=None, institution_id=None):
    inst = institution(db, institution_id)
    row = _owned(db, GovIntegration, integration_id, inst, "Integration") if integration_id else GovIntegration(institution_id=inst.id)
    before = _integration(row) if integration_id else None
    if row.secret_encrypted and not data.secret and _destination(row.provider_type, row.provider_name, row.public_config) != _destination(
            data.providerType, data.providerName, data.publicConfigJson):
        # Otherwise "Test Connection" would send the stored secret wherever the new settings point.
        raise HTTPException(422, "Enter the secret again: the provider or its settings changed.")
    row.provider_type, row.provider_name = data.providerType, data.providerName
    row.is_enabled, row.public_config = data.isEnabled, data.publicConfigJson
    if data.secret:
        row.secret_encrypted, row.secret_last4 = vault.encrypt_api_key(data.secret), data.secret.strip()[-4:]
    row.last_test_status, row.last_tested_at, row.last_test_error = "UNTESTED", None, None
    db.add(row)
    db.flush()
    record_audit_event(db, actor=user, module="SETTINGS", action="integration.updated" if integration_id else "integration.created",
                       severity="WARNING", target_type="integration", target_id=row.id, target_label=row.provider_name,
                       before=before, after={**_integration(row), "secretChanged": bool(data.secret)}, institution_id=inst.id)
    db.commit()
    return _integration(row)


def delete_integration(db, user, integration_id, institution_id=None):
    inst = institution(db, institution_id)
    row = _owned(db, GovIntegration, integration_id, inst, "Integration")
    record_audit_event(db, actor=user, module="SETTINGS", action="integration.deleted", severity="WARNING", target_type="integration",
                       target_id=row.id, target_label=row.provider_name, before=_integration(row), institution_id=inst.id)
    db.delete(row)
    db.commit()
    return {"deleted": integration_id}


# ------------------------------------------------------------ API keys, webhooks
def _key(db, row):
    return {"id": row.id, "name": row.name, "prefix": row.prefix, "scopes": row.scopes or [], "createdBy": _name(db, row.created_by),
            "lastUsedAt": iso(row.last_used_at), "expiresAt": iso(row.expires_at), "status": row.status}


def api_keys(db, institution_id=None):
    inst = institution(db, institution_id)
    return [_key(db, r) for r in db.query(GovApiKey).filter_by(institution_id=inst.id).order_by(GovApiKey.id)]


def create_api_key(db, user, data, institution_id=None):
    inst = institution(db, institution_id)
    secret = f"sk_campus_{secrets.token_urlsafe(32)}"
    row = GovApiKey(institution_id=inst.id, name=data.name, prefix=secret[:14], key_hash=hashlib.sha256(secret.encode()).hexdigest(),
                    scopes=data.scopes, created_by=user.id, expires_at=data.expiresAt)
    db.add(row)
    db.flush()
    record_audit_event(db, actor=user, module="SETTINGS", action="api_key.created", severity="WARNING", target_type="api_key",
                       target_id=row.id, target_label=row.name, after={"scopes": data.scopes}, institution_id=inst.id)
    db.commit()
    return {**_key(db, row), "key": secret}  # shown once; only the hash is kept


def revoke_api_key(db, user, key_id, institution_id=None):
    inst = institution(db, institution_id)
    row = _owned(db, GovApiKey, key_id, inst, "API key")
    row.status = "REVOKED"
    record_audit_event(db, actor=user, module="SETTINGS", action="api_key.revoked", severity="WARNING", target_type="api_key",
                       target_id=row.id, target_label=row.name, institution_id=inst.id)
    db.commit()
    return _key(db, row)


def _hook(row):
    return {"id": row.id, "url": row.url, "events": row.events or [], "isActive": row.is_active,
            "lastDeliveryStatus": row.last_delivery_status, "failureCount": row.failure_count}


def webhooks(db, institution_id=None):
    inst = institution(db, institution_id)
    return [_hook(r) for r in db.query(GovWebhook).filter_by(institution_id=inst.id).order_by(GovWebhook.id)]


def save_webhook(db, user, data, webhook_id=None, institution_id=None):
    inst = institution(db, institution_id)
    row = _owned(db, GovWebhook, webhook_id, inst, "Webhook") if webhook_id else GovWebhook(institution_id=inst.id)
    row.url, row.events, row.is_active = data.url, data.events, data.isActive
    db.add(row)
    db.flush()
    record_audit_event(db, actor=user, module="SETTINGS", action="webhook.saved", severity="WARNING", target_type="webhook",
                       target_id=row.id, target_label=row.url.split("?")[0], after={"events": data.events, "isActive": data.isActive}, institution_id=inst.id)
    db.commit()
    return _hook(row)


def delete_webhook(db, user, webhook_id, institution_id=None):
    inst = institution(db, institution_id)
    row = _owned(db, GovWebhook, webhook_id, inst, "Webhook")
    record_audit_event(db, actor=user, module="SETTINGS", action="webhook.deleted", severity="WARNING", target_type="webhook",
                       target_id=row.id, target_label=row.url.split("?")[0], institution_id=inst.id)
    db.delete(row)
    db.commit()
    return {"deleted": webhook_id}


# ------------------------------------------------------------ security, maintenance, sessions
def _policy_row(db):
    row = db.get(GovSecurityPolicy, 1)
    if not row:
        row = GovSecurityPolicy(id=1)
        db.add(row)
        db.flush()
    return row


def security_policy(db):
    row = db.get(GovSecurityPolicy, 1) or GovSecurityPolicy(min_password_length=8, require_special_char=False,
                                                            session_timeout_minutes=480, max_failed_logins=5, maintenance_enabled=False)
    return {"minPasswordLength": row.min_password_length, "requireSpecialChar": row.require_special_char,
            "sessionTimeoutMinutes": row.session_timeout_minutes, "maxFailedLogins": row.max_failed_logins,
            "maintenanceMode": {"enabled": row.maintenance_enabled, "message": row.maintenance_message or "",
                                "estimatedReturnAt": iso(row.estimated_return_at), "updatedBy": _name(db, row.updated_by)}}


def _policy_fields(policy):
    """Key names without "password", which the audit redactor would blank."""
    return {"minimumLength": policy["minPasswordLength"], "specialCharacterRequired": policy["requireSpecialChar"],
            "sessionTimeoutMinutes": policy["sessionTimeoutMinutes"], "failedSignInLimit": policy["maxFailedLogins"]}


def save_security_policy(db, user, data):
    before = security_policy(db)
    row = _policy_row(db)
    row.min_password_length, row.require_special_char = data.minPasswordLength, data.requireSpecialChar
    row.session_timeout_minutes, row.max_failed_logins = data.sessionTimeoutMinutes, data.maxFailedLogins
    row.updated_by, row.updated_at = user.id, now()
    # "policy", not "password...": the redactor would blank the whole summary otherwise.
    record_audit_event(db, actor=user, module="SETTINGS", action="security_policy.updated", severity="WARNING", target_type="policy",
                       target_id=1, target_label="Security policy", before=_policy_fields(before), after=_policy_fields(data.model_dump()))
    db.commit()
    return security_policy(db)


def set_maintenance(db, user, enabled, message, estimated_return_at, reason, commit=True):
    row = _policy_row(db)
    before = row.maintenance_enabled
    row.maintenance_enabled, row.maintenance_message = enabled, message
    row.estimated_return_at, row.updated_by, row.updated_at = estimated_return_at, user.id, now()
    record_audit_event(db, actor=user, module="SYSTEM", action="maintenance.enabled" if enabled else "maintenance.disabled",
                       severity="CRITICAL", target_type="maintenance", target_id=1, target_label="Maintenance mode",
                       before={"enabled": before}, after={"enabled": enabled, "message": message}, reason=reason)
    if commit:
        db.commit()
        maintenance.reset_cache()
    return security_policy(db)


def sessions(db, current_session_id=""):
    since = now() - timedelta(hours=24)
    rows = (db.query(GovUserSession, User).join(User, User.id == GovUserSession.user_id)
            .filter(GovUserSession.last_active_at >= since, GovUserSession.revoked_at.is_(None))
            .order_by(GovUserSession.last_active_at.desc()).limit(500).all())
    return [{"sessionId": s.session_id, "userId": u.id, "userName": u.display_name, "role": u.role, "ipAddress": s.ip_address,
             "userAgent": s.user_agent, "lastActiveAt": iso(s.last_active_at), "isCurrent": s.session_id == current_session_id}
            for s, u in rows]


def revoke_session(db, user, session_id, current_session_id=""):
    """Tokens are revoked per account, so this signs the person out everywhere."""
    row = db.get(GovUserSession, session_id)
    if not row:
        raise HTTPException(404, "Session not found.")
    if row.user_id == user.id:
        raise HTTPException(409, "Use Log out to end your own sessions.")
    revoke_all_user_sessions(row.user_id)
    db.query(GovUserSession).filter_by(user_id=row.user_id, revoked_at=None).update({"revoked_at": now()})
    record_audit_event(db, actor=user, module="AUTH", action="session.revoked", severity="WARNING", target_type="user",
                       target_id=row.user_id, target_label=_name(db, row.user_id))
    db.commit()
    return {"revokedUserId": row.user_id}


# ------------------------------------------------------------ audit log, profile, backups
def audit_logs(db, module=None, severity=None, limit=100, offset=0):
    query = db.query(GovAuditLog)
    if module:
        query = query.filter(GovAuditLog.module == module.upper())
    if severity:
        query = query.filter(GovAuditLog.severity == severity.upper())
    total = query.count()
    rows = query.order_by(GovAuditLog.id.desc()).offset(offset).limit(limit).all()
    return {"total": total, "items": [audit_dict(r) for r in rows]}


def audit_dict(r):
    return {"id": r.id, "actorId": r.actor_id, "actorName": r.actor_name, "actorRole": r.actor_role, "module": r.module,
            "action": r.action, "severity": r.severity, "targetType": r.target_type, "targetId": r.target_id,
            "targetLabel": r.target_label, "beforeSummary": r.before_summary, "afterSummary": r.after_summary,
            "reason": r.reason, "ipAddress": r.ip_address, "createdAt": iso(r.created_at)}


def profile(db, institution_id=None):
    inst = institution(db, institution_id)
    extra = db.get(GovInstitutionExtra, inst.id)
    return {"institutionId": inst.id, "name": inst.name, "code": inst.code or "", "affiliationNo": extra.affiliation_no if extra else "",
            "logoUrl": inst.logo_url or "", "officialSealUrl": extra.official_seal_url if extra else "", "address": inst.address or "",
            "supportEmail": inst.contact_email or "", "supportPhone": inst.contact_phone or "", "campuses": (extra.campuses if extra else []) or []}


def save_profile(db, user, data, institution_id=None):
    inst = institution(db, institution_id)
    before = profile(db, inst.id)
    codes = [c.code.strip().upper() for c in data.campuses]
    if len(codes) != len(set(codes)):
        raise HTTPException(422, "Two campuses have the same code.")
    covered = db.query(GovSubscriptionPlan.max_campuses).filter_by(institution_id=inst.id).scalar()
    current = db.get(GovInstitutionExtra, inst.id)
    # Only adding one is refused, so a lowered limit never blocks ordinary profile edits.
    if covered is not None and len(data.campuses) > max(covered, len((current and current.campuses) or [])):
        raise HTTPException(409, f"Your subscription covers {covered} campus(es) — contact SILEOS to add more.")
    inst.name, inst.code, inst.logo_url, inst.address = data.name.strip(), data.code.strip() or None, data.logoUrl or None, data.address or None
    inst.contact_email, inst.contact_phone = data.supportEmail or None, data.supportPhone or None
    extra = db.get(GovInstitutionExtra, inst.id)
    if not extra:
        extra = GovInstitutionExtra(institution_id=inst.id)
        db.add(extra)
    extra.affiliation_no, extra.official_seal_url = data.affiliationNo, data.officialSealUrl
    next_id = max([c.id or 0 for c in data.campuses], default=0)
    campuses = []
    for c in data.campuses:
        if not c.id:
            next_id += 1
        campuses.append({**c.model_dump(), "id": c.id or next_id})
    extra.campuses = campuses
    db.flush()
    record_audit_event(db, actor=user, module="SETTINGS", action="institution_profile.updated", target_type="institution",
                       target_id=inst.id, target_label=inst.name, before=before, after=profile(db, inst.id), institution_id=inst.id)
    db.commit()
    return profile(db, inst.id)


# ------------------------------------------------------------ high-privilege overrides
def override_dict(db, r):
    return {"id": r.id, "overrideType": r.override_type, "targetId": r.target_id, "reason": r.reason,
            "executedBy": _name(db, r.executed_by), "executedAt": iso(r.executed_at), "status": r.status}


def overrides(db, limit=100, institution_id=None):
    query = db.query(GovOverrideLog)
    if institution_id is not None:
        query = query.filter(GovOverrideLog.institution_id == institution_id)
    return [override_dict(db, r) for r in query.order_by(GovOverrideLog.id.desc()).limit(limit)]


def _target_campus(db, data):
    if data.overrideType == "RECEIPT_REVERSAL":
        row = db.get(PaymentReceipt, data.targetId)
        return row.institution_id if row else None
    if data.overrideType == "EXAM_FORCE_UNLOCK":
        row = (db.query(CampusExam.institution_id).join(CampusExamPaper, CampusExamPaper.exam_id == CampusExam.id)
               .filter(CampusExamPaper.id == data.targetId).first())
        return row[0] if row else None
    row = db.get(InstitutionMember, data.targetId)
    return row.institution_id if row else None


def _run_override(db, user, data):
    """Each override goes through the existing service, so its own rules still apply."""
    from app.services import campus_admin_exams, campus_admin_timetable, campus_finance

    if data.overrideType == "RECEIPT_REVERSAL":
        receipt = db.get(PaymentReceipt, data.targetId)
        if not receipt:
            raise HTTPException(404, "Receipt not found.")
        campus_finance.reverse_receipt(db, receipt.institution_id, user, receipt.id, data.reason)
        return "FINANCE", receipt.institution_id, receipt.receipt_number
    if data.overrideType == "EXAM_FORCE_UNLOCK":
        row = (db.query(CampusExam.institution_id, CampusExam.name).join(CampusExamPaper, CampusExamPaper.exam_id == CampusExam.id)
               .filter(CampusExamPaper.id == data.targetId).first())
        if not row:
            raise HTTPException(404, "Marks sheet not found.")
        campus_admin_exams.unlock_paper(db, row.institution_id, user, data.targetId, data.reason)
        return "EXAMS", row.institution_id, row.name
    if data.overrideType == "CLEARANCE_OVERRIDE":
        member = db.get(InstitutionMember, data.targetId)
        if not member:
            raise HTTPException(404, "Student not found.")
        campus_admin_timetable.grant_condonation(db, member.institution_id, user, CondonationIn(
            student_member_id=member.id, exam_cycle_id=data.examCycleId, reason=data.reason))
        return "EXAMS", member.institution_id, _name(db, member.user_id)
    set_maintenance(db, user, bool(data.enabled), security_policy(db)["maintenanceMode"]["message"], None, data.reason)
    return "SYSTEM", None, "Maintenance mode"


def execute_override(db, user, data, only_campus=None):
    if only_campus is not None:
        if data.overrideType == "MAINTENANCE_TOGGLE":
            raise HTTPException(403, "Maintenance mode belongs to SILEOS.")
        if _target_campus(db, data) != only_campus:
            raise HTTPException(404, "Target not found.")  # another campus's record does not exist for this admin
    try:
        module, institution_id, label = _run_override(db, user, data)
    except HTTPException as exc:
        db.rollback()
        db.add(GovOverrideLog(override_type=data.overrideType, target_id=str(data.targetId), reason=data.reason, executed_by=user.id, status="FAILED", institution_id=only_campus))
        record_audit_event(db, actor=user, module="SYSTEM", action="override.failed", severity="WARNING", target_type=data.overrideType,
                           target_id=data.targetId, target_label=str(exc.detail), reason=data.reason, institution_id=only_campus)
        db.commit()
        raise
    log = GovOverrideLog(override_type=data.overrideType, target_id=str(data.targetId), reason=data.reason, executed_by=user.id, institution_id=institution_id)
    db.add(log)
    record_audit_event(db, actor=user, module=module, action=f"override.{data.overrideType.lower()}", severity="CRITICAL",
                       target_type=data.overrideType, target_id=data.targetId, target_label=label, reason=data.reason, institution_id=institution_id)
    db.commit()
    return override_dict(db, log)
