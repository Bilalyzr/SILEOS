"""Creates a whole institution in one transaction: record, plan, modules, academic setup, owner and audit entry."""
import re
import secrets
from datetime import date, timedelta

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError

from app.core.config import get_settings
from app.models.campus_admin import CampusAcademicYear, CampusGradingRule
from app.models.campus_finance import FeeHead
from app.models.campus_governance import GovFeatureFlag, GovInstitutionExtra, GovSubscriptionPlan
from app.models.campus_operations import CampusTerm
from app.models.campus_subscription import GovSaasInvoice
from app.models.institution import Institution, InstitutionMember
from app.schemas.campus_governance import MODULE_KEYS
from app.services import custom_fields, provisioning_config as config, provisioning_owner as owners
from app.services import institution_service as svc
from app.services.governance_audit import record_audit_event


def slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:70] or "campus"


def slug_taken(db, slug: str) -> bool:
    return db.query(Institution.id).filter_by(slug=slug).first() is not None


def _free_slug(db, data):
    if data.slug:
        if slug_taken(db, data.slug):
            raise HTTPException(409, "This web address is already taken.")
        return data.slug
    base = slugify(data.name)
    return base if len(base) >= 3 and not slug_taken(db, base) else f"{base[:60]}-{secrets.token_hex(3)}"


def _quotas(data) -> dict:
    quotas = dict(config.PRESETS[data.planPreset])
    quotas.update(data.quotas.model_dump(exclude_none=True))
    for key, label in (("maxStudents", "Students"), ("maxStaff", "Staff")):
        if quotas[key] > quotas["maxMembers"]:
            raise HTTPException(422, f"{label} cannot exceed the member limit ({quotas['maxMembers']}).")
    return quotas


def _modules(data) -> dict:
    asked = {key.upper().replace("ONLINEPAYMENTS", "ONLINE_PAYMENTS"): on for key, on in data.enabledModules.items()}
    if asked.pop("ACADEMICS", True) is False:
        raise HTTPException(422, "Academics is part of every plan and cannot be switched off.")
    unknown = sorted(set(asked) - set(MODULE_KEYS))
    if unknown:
        raise HTTPException(422, f"Unknown module: {', '.join(unknown)}.")
    modules = config.preset_modules(data.planPreset)
    if not asked.get("ONLINE_PAYMENTS", False) and asked.get("FINANCE") is False:
        modules["ONLINE_PAYMENTS"] = False
    modules.update(asked)
    if modules["ONLINE_PAYMENTS"] and not modules["FINANCE"]:
        raise HTTPException(422, "Online Payments needs the Finance module.")
    return modules


def _period(data):
    terms = data.subscription
    start = terms.startDate or date.today()
    status = terms.status or ("TRIAL" if data.planPreset == "TRIAL" else "ACTIVE")
    renewal = terms.renewalDate
    if terms.billingCycle == "LIFETIME":
        renewal = None
    elif renewal is None:
        renewal = start + timedelta(days=30 if status == "TRIAL" or terms.billingCycle == "MONTHLY" else 365)
    if renewal and renewal < start:
        raise HTTPException(422, "The renewal date is before the start date.")
    return start, renewal, status


def _year(data):
    preset = config.default_year()
    start = data.academicYearStart or date.fromisoformat(preset["startDate"])
    end = data.academicYearEnd or (date.fromisoformat(preset["endDate"]) if not data.academicYearStart else start + timedelta(days=364))
    if end <= start:
        raise HTTPException(422, "The academic year ends before it starts.")
    return data.academicYear or preset["label"], start, end


def _plan_row(db, inst, data, quotas, start, renewal, status):
    tier = data.planPreset if data.planPreset in config.TIERS else (
        "STARTER" if data.planPreset == "TRIAL" else config.covering_tier(quotas))
    inst.plan = config.TIER_PLAN[tier]
    base = svc.LIMITS[inst.plan]
    terms = data.subscription
    values = {config.COLUMNS[key]: value for key, value in quotas.items()}
    for key in base:  # a quota equal to the tier's own stays unset, so a later upgrade raises it
        if values[f"max_{key}"] == base[key]:
            values[f"max_{key}"] = None
    row = GovSubscriptionPlan(institution_id=inst.id, plan_name=data.planPreset.title(), plan_preset=data.planPreset, tier=tier,
                              billing_cycle=terms.billingCycle, status=status, start_date=start, renewal_date=renewal,
                              price=terms.priceAmount, currency=terms.currency, notes=terms.notes or None, **values)
    row.is_customized = config.is_customized(row)
    db.add(row)
    db.flush()
    return row


def _invoice(db, actor, inst, data, start, renewal):
    price = data.subscription.priceAmount
    if not price:
        return None
    serial = db.query(GovSaasInvoice).count() + 1
    row = GovSaasInvoice(institution_id=inst.id, number=f"SIL-{start:%Y%m}-{serial:05d}", period_start=start,
                         period_end=renewal or start + timedelta(days=365), amount=price, currency=data.subscription.currency,
                         created_by=actor.id)
    db.add(row)
    return row


def _academics(db, inst, data, label, start, end, modules):
    db.add(CampusAcademicYear(institution_id=inst.id, label=label, start_date=start, end_date=end, is_active=True,
                              min_attendance_pct=data.minAttendancePct))
    for grade, low, high, point in config.GRADING[data.gradingScalePreset]:
        db.add(CampusGradingRule(institution_id=inst.id, grade=grade, min_pct=low, max_pct=high, grade_point=point, is_pass=point > 0))
    seeded = [f"Academic year {label}", f"{data.gradingScalePreset.replace('_', ' ').title()} grading scale"]
    if data.seedOptions.seedSampleTerm:
        name, first, last = config.terms(data.termStructure, label, start, end)
        db.add(CampusTerm(institution_id=inst.id, name=name, starts_on=first, ends_on=last))
        seeded.append(name)
    if data.seedOptions.seedFeeHeads and modules["FINANCE"]:
        for code, name, category, recurring in config.FEE_HEADS:
            db.add(FeeHead(institution_id=inst.id, code=code, name=name, category=category, is_recurring=recurring))
        seeded.append(f"{len(config.FEE_HEADS)} fee heads")
    return seeded


def _create(db, actor, data):
    slug = _free_slug(db, data)
    quotas, modules = _quotas(data), _modules(data)
    start, renewal, status = _period(data)
    label, year_start, year_end = _year(data)
    existing = owners.check(db, actor, data)
    attributes = custom_fields.validate(db, data.type, data.customAttributes)

    address = data.address
    line = ", ".join(p for p in (address.line1, address.city, address.state, address.country, address.postalCode) if p)
    inst = Institution(name=data.name, slug=slug, kind=data.type.lower(), academic_year=label, timezone=data.timezone,
                       description=data.about, code=data.code or None, address=line[:300] or None,
                       contact_email=data.contactEmail, contact_phone=data.contactPhone or None, logo_url=data.logoUrl or None)
    db.add(inst)
    db.flush()
    from app.services.platform_tenant_service import provision_institution, sync_institution_member

    provision_institution(db, inst, actor)
    row = _plan_row(db, inst, data, quotas, start, renewal, status)
    db.add(GovInstitutionExtra(
        institution_id=inst.id, affiliation_no=data.affiliationCode, campuses=[], custom_attributes=attributes,
        profile={"website": data.website, "accentColor": data.accentColor, "address": address.model_dump(), "currency": data.currency,
                 "dateFormat": data.dateFormat, "workingDays": data.workingDays, "termStructure": data.termStructure,
                 "gradingScalePreset": data.gradingScalePreset}))
    for key, on in modules.items():
        db.add(GovFeatureFlag(institution_id=inst.id, module_key=key, enabled=on, updated_by=actor.id))
    seeded = _academics(db, inst, data, label, year_start, year_end, modules)

    token = password = None
    user = existing
    if data.ownerMode == "INVITE_NEW":
        user, password, token = owners.create_account(db, data)
    db.add(InstitutionMember(institution_id=inst.id, user_id=user.id, role="owner", status="active", department=""))
    db.flush()
    sync_institution_member(db, institution=inst, user_id=user.id, role="owner", status="active")
    if user.role == "camp_admin":
        row.primary_admin_id = user.id
    invoice = _invoice(db, actor, inst, data, start, renewal)
    if invoice:
        seeded.append(f"Invoice {invoice.number}")
    svc.audit(db, inst.id, actor, "institution.created", inst.name)
    record_audit_event(db, actor=actor, module="SETTINGS", action="INSTITUTION_CREATED", severity="WARNING",
                       target_type="institution", target_id=inst.id, target_label=inst.name, institution_id=inst.id,
                       after={"preset": data.planPreset, "tier": row.tier, "quotas": quotas, "ownerMode": data.ownerMode,
                              "modulesOff": sorted(k for k, on in modules.items() if not on)})
    db.flush()
    return inst, user, seeded, password, token


def provision(db, actor, data):
    """All or nothing. Returns the response and what to email once it is saved."""
    try:
        inst, user, seeded, password, token = _create(db, actor, data)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Something with this name, address or email already exists. Refresh and try again.") from None
    except Exception:
        db.rollback()
        raise
    from app.services import platform_subscription

    link = f"{get_settings().FRONTEND_URL}/reset-password?token={token}&next=campus" if token else None
    state = {"INVITE_NEW": "INVITED" if data.owner.sendInviteEmail else "TEMP_PASSWORD",
             "LINK_EXISTING": "LINKED", "ASSIGN_SELF": "SELF"}[data.ownerMode]
    account = {"name": user.display_name or "", "email": user.user_email, "status": state, "inviteUrl": link,
               "temporaryPassword": password}  # shown once; never stored readable or logged
    mail = {"to": user.user_email, "name": user.display_name or "", "institution": inst.name, "link": link,
            "invite": state == "INVITED", "welcome": data.seedOptions.sendWelcomeEmail}
    response = {"institution": {**svc.serialize(inst, "owner"), "code": inst.code},
                "subscription": platform_subscription.snapshot(db, inst.id), "ownerAccount": account, "seededItems": seeded}
    return response, mail
