"""Institution creation wizard: /api/v1/superadmin/institutions. Superadmin only, by the router guard."""
import html

from fastapi import APIRouter, BackgroundTasks, Depends, Query
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.models.campus_governance import GovInstitutionExtra
from app.routers.governance import require_governance
from app.schemas.campus_governance import MODULE_KEYS
from app.schemas.provisioning import SLUG, AttributesIn, CustomFieldIn, CustomFieldPatch, ProvisionIn
from app.services import custom_fields, governance, provisioning, provisioning_config as config, provisioning_owner as owners
from app.services.governance_audit import record_audit_event

router = APIRouter(dependencies=[Depends(require_governance)])
Actor = Depends(require_governance)
Db = Depends(get_db)


def _mail_configured() -> bool:
    settings = get_settings()
    return bool(settings.SMTP_HOST and settings.SMTP_USER)


async def _send(mail: dict):
    from app.utils.email import EmailService

    name, institution = html.escape(mail["name"]), html.escape(mail["institution"])
    if mail["invite"]:
        await EmailService().send_email(
            mail["to"], f"Set up your {mail['institution']} account",
            f"<p>Hello {name},</p><p>You are the admin of <strong>{institution}</strong> on SashaInfinity Campus.</p>"
            f"<p><a href=\"{html.escape(mail['link'])}\">Set your password</a> (valid for {owners.SETUP_LINK_DAYS} days).</p>",
            f"Set your password for {mail['institution']}: {mail['link']}")
    if mail["welcome"]:
        url = f"{get_settings().FRONTEND_URL}/campus/login"
        await EmailService().send_email(
            mail["to"], f"Welcome to {mail['institution']} on SashaInfinity Campus",
            f"<p>Hello {name},</p><p><strong>{institution}</strong> is ready. <a href=\"{url}\">Sign in</a>.</p>",
            f"{mail['institution']} is ready. Sign in at {url}")


@router.get("/institutions/provisioning-config")
def provisioning_config(db: Session = Db):
    return {"presets": [{"preset": key, "quotas": quotas, "modules": config.preset_modules(key)} for key, quotas in config.PRESETS.items()],
            "modules": list(MODULE_KEYS), "customFields": custom_fields.listing(db), "timezones": list(config.TIMEZONES),
            "currencies": list(config.CURRENCIES), "defaultAcademicYear": config.default_year(), "emailConfigured": _mail_configured()}


@router.get("/institutions/check-slug")
def check_slug(slug: str = Query(min_length=1, max_length=70), db: Session = Db):
    valid = len(slug) >= 3 and bool(SLUG.match(slug))
    return {"slug": slug, "valid": valid, "available": valid and not provisioning.slug_taken(db, slug)}


@router.get("/institutions/owner-candidates")
def owner_candidates(q: str = Query(min_length=2, max_length=100), db: Session = Db):
    return owners.candidates(db, q)


@router.get("/institutions/custom-fields")
def fields(include_archived: bool = Query(default=False, alias="includeArchived"), db: Session = Db):
    return custom_fields.listing(db, include_archived)


@router.post("/institutions/custom-fields", status_code=201)
def add_field(data: CustomFieldIn, db: Session = Db, user=Actor):
    return custom_fields.create(db, user, data)


@router.patch("/institutions/custom-fields/{field_id}")
def edit_field(field_id: int, data: CustomFieldPatch, db: Session = Db, user=Actor):
    return custom_fields.update(db, user, field_id, data)


@router.delete("/institutions/custom-fields/{field_id}")
def archive_field(field_id: int, db: Session = Db, user=Actor):
    return custom_fields.archive(db, user, field_id)


@router.post("/institutions", status_code=201)
def create_institution(data: ProvisionIn, tasks: BackgroundTasks, db: Session = Db, user=Actor):
    response, mail = provisioning.provision(db, user, data)
    wanted = mail["invite"] or mail["welcome"]
    if wanted and _mail_configured():
        tasks.add_task(_send, mail)
    response["ownerAccount"]["emailStatus"] = "not_requested" if not wanted else "queued" if _mail_configured() else "not_configured"
    return response


def _attributes(db, inst):
    extra = db.get(GovInstitutionExtra, inst.id)
    return {"institutionId": inst.id, "type": inst.kind.upper(), "customAttributes": (extra and extra.custom_attributes) or {},
            "definitions": custom_fields.listing(db)}


@router.get("/institutions/{iid}/custom-attributes")
def get_attributes(iid: int, db: Session = Db):
    return _attributes(db, governance.institution(db, iid))


@router.put("/institutions/{iid}/custom-attributes")
def save_attributes(iid: int, data: AttributesIn, db: Session = Db, user=Actor):
    inst = governance.institution(db, iid)
    extra = db.get(GovInstitutionExtra, inst.id)
    if not extra:
        extra = GovInstitutionExtra(institution_id=inst.id, campuses=[])
        db.add(extra)
    before = extra.custom_attributes or {}
    extra.custom_attributes = custom_fields.validate(db, inst.kind.upper(), data.customAttributes, kept=before)
    record_audit_event(db, actor=user, module="SETTINGS", action="subscription.attributes_updated", target_type="institution",
                       target_id=inst.id, target_label=inst.name, before=before, after=extra.custom_attributes, institution_id=inst.id)
    db.commit()
    return _attributes(db, inst)
