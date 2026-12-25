"""What SILEOS set up for a campus, read by its admin."""
from app.models.campus_admin import CampusAcademicYear, CampusGradingRule
from app.models.campus_governance import GovInstitutionExtra
from app.services import custom_fields, governance


def read(db, institution_id):
    inst = governance.institution(db, institution_id)
    extra = db.get(GovInstitutionExtra, inst.id)
    profile = (extra and extra.profile) or {}
    values = (extra and extra.custom_attributes) or {}
    labels = {f["key"]: f["label"] for f in custom_fields.listing(db, include_archived=True)}
    year = db.query(CampusAcademicYear).filter_by(institution_id=inst.id, is_active=True).order_by(CampusAcademicYear.id.desc()).first()
    bands = db.query(CampusGradingRule).filter_by(institution_id=inst.id).order_by(CampusGradingRule.min_pct.desc())
    return {
        "name": inst.name, "logoUrl": inst.logo_url or "", "type": inst.kind.upper(), "accentColor": profile.get("accentColor", ""),
        "academicYear": year.label if year else inst.academic_year, "timezone": inst.timezone,
        "minAttendancePct": float(year.min_attendance_pct) if year else None,
        "currency": profile.get("currency", "INR"), "dateFormat": profile.get("dateFormat", ""),
        "workingDays": profile.get("workingDays", []), "termStructure": profile.get("termStructure", ""),
        "gradingScale": [{"grade": b.grade, "minPct": float(b.min_pct), "maxPct": float(b.max_pct)} for b in bands],
        "customAttributes": [{"key": k, "label": labels.get(k, k), "value": v} for k, v in values.items()],
    }
