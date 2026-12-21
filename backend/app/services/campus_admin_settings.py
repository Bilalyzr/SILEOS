"""Campus settings and the admin's own profile (Phase A4).

Settings are for the campus admin and the Superadmin. Plan and usage, trust and integrations and the role matrix
stay Superadmin-only and are not touched here.
"""
import re

from fastapi import HTTPException

from app.models.campus_admin import CampusAcademicYear
from app.models.campus_teacher_ops import CampusStaffProfile
from app.models.institution import Institution
from app.models.user import User
from app.services import campus_admin_structure, institution_service as institution_svc
from app.services.campus_admin_common import admin_scope, is_superadmin, money

PHONE = re.compile(r"^[0-9+()\-\s]{7,20}$")
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _institution(inst):
    return {"id": inst.id, "name": inst.name, "code": inst.code or "", "address": inst.address or "", "contact_phone": inst.contact_phone or "",
            "contact_email": inst.contact_email or "", "logo_url": inst.logo_url or "", "timezone": inst.timezone, "kind": inst.kind}


def _policies(db, inst):
    year = db.query(CampusAcademicYear).filter_by(institution_id=inst.id, is_active=True).first()
    return {"academic_year": campus_admin_structure.year_dict(year) if year else None, "min_attendance_pct": money(year.min_attendance_pct) if year else 75.0,
            "approval_expense_limit": money(year.approval_expense_limit) if year else 10000.0, "editable": year is not None}


def get(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    return {"institution": _institution(inst), "policies": _policies(db, inst)}


def save_institution(db, institution_id, user, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    if data.contact_phone and not PHONE.match(data.contact_phone):
        raise HTTPException(422, "Enter a valid contact phone number.")
    if data.contact_email and not EMAIL.match(data.contact_email):
        raise HTTPException(422, "Enter a valid contact email.")
    if data.logo_url and not data.logo_url.lower().startswith(("https://", "http://", "/")):
        raise HTTPException(422, "The logo must be a web address (https://...).")
    code = data.code.strip().upper()
    if code and db.query(Institution).filter(Institution.code == code, Institution.id != inst.id).first():
        raise HTTPException(409, "Another campus already uses this code.")
    inst.name, inst.code = data.name.strip(), code or None
    inst.address, inst.contact_phone, inst.contact_email, inst.logo_url = data.address.strip(), data.contact_phone.strip(), data.contact_email.strip(), data.logo_url.strip()
    institution_svc.audit(db, inst.id, user, "admin.institution_profile_saved", inst.name[:80])
    institution_svc.save(db)
    return _institution(inst)


def save_policies(db, institution_id, user, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    year = db.query(CampusAcademicYear).filter_by(institution_id=inst.id, is_active=True).first()
    if not year:
        raise HTTPException(409, "Create and activate an academic year first: the attendance threshold and expense limit belong to it.")
    year.min_attendance_pct, year.approval_expense_limit = data.min_attendance_pct, data.approval_expense_limit
    institution_svc.audit(db, inst.id, user, "admin.policies_saved", f"{year.label}: attendance {data.min_attendance_pct}%, expense limit {data.approval_expense_limit}")
    institution_svc.save(db)
    return _policies(db, inst)


# ----------------------------------------------------------------- profile
def _role_label(user, member):
    if is_superadmin(user):
        return "Superadmin"
    return "Campus Owner" if member.role == "owner" else "Campus Admin"


def _staff_row(db, inst, member):
    row = db.get(CampusStaffProfile, member.id)
    if row is None:
        row = CampusStaffProfile(member_id=member.id, institution_id=inst.id, employee_id=f"EMP-{member.id:04d}", designation="Administrator")
        db.add(row)
        db.flush()
    return row


def profile(db, institution_id, user):
    inst, member = admin_scope(db, institution_id, user)
    account = db.get(User, user.id)
    out = {"name": account.display_name, "email": account.user_email, "role": member.role, "role_label": _role_label(user, member), "superadmin": is_superadmin(user),
           "jurisdiction": "All campuses" if is_superadmin(user) else inst.name, "institution": {"id": inst.id, "name": inst.name}, "phone": "", "notifications": None}
    if not is_superadmin(user):
        row = _staff_row(db, inst, member)
        out["phone"], out["notifications"] = row.phone, {"email": row.notify_email, "push": row.notify_push, "digest": row.notify_digest}
        institution_svc.save(db)
    return out


def update_profile(db, institution_id, user, data):
    inst, member = admin_scope(db, institution_id, user)
    account = db.get(User, user.id)
    if data.display_name is not None:
        account.display_name = data.display_name.strip()
    prefs = (data.phone, data.notify_email, data.notify_push, data.notify_digest)
    if any(v is not None for v in prefs):
        if is_superadmin(user):
            raise HTTPException(409, "The platform account has no per-campus contact or notification settings.")
        row = _staff_row(db, inst, member)
        if data.phone is not None:
            phone = data.phone.strip()
            if phone and not PHONE.match(phone):
                raise HTTPException(422, "Enter a valid phone number.")
            row.phone = phone
        for key in ("notify_email", "notify_push", "notify_digest"):
            if getattr(data, key) is not None:
                setattr(row, key, bool(getattr(data, key)))
    institution_svc.save(db)
    return profile(db, institution_id, user)
