"""The campus admin accounts SILEOS connects to a subscription: provision, edit, reset, suspend, mark primary."""
import secrets

from fastapi import HTTPException
from sqlalchemy import func

from app.core.security import get_password_hash, revoke_all_user_sessions
from app.models.campus_governance import GovSubscriptionPlan
from app.models.institution import InstitutionMember
from app.models.user import User
from app.schemas.institution import CampAccountCreate
from app.services import governance, institution_service as institution_svc, people_access
from app.services.governance_audit import record_audit_event


def _rows(db, institution_id):
    return (db.query(InstitutionMember, User).join(User, User.id == InstitutionMember.user_id)
            .filter(InstitutionMember.institution_id == institution_id, InstitutionMember.role.in_(("owner", "admin")),
                    User.role == "camp_admin").order_by(InstitutionMember.id).all())


def _primary_id(db, institution_id, rows):
    plan = db.query(GovSubscriptionPlan.primary_admin_id).filter_by(institution_id=institution_id).first()
    if plan and plan[0] and any(u.id == plan[0] for _, u in rows):
        return plan[0]
    return next((u.id for m, u in rows if m.role == "owner"), rows[0][1].id if rows else None)


def listing(db, institution_id):
    governance.institution(db, institution_id)
    rows = _rows(db, institution_id)
    primary = _primary_id(db, institution_id, rows)
    return [{"userId": u.id, "name": u.display_name or "", "email": u.user_email, "memberRole": m.role,
             "status": "active" if u.is_active and m.status == "active" else "suspended",
             "lastActiveAt": governance.iso(u.last_login), "primary": u.id == primary} for m, u in rows]


def _admin(db, institution_id, user_id) -> User:
    found = next((u for _, u in _rows(db, institution_id) if u.id == user_id), None)
    if not found:
        raise HTTPException(404, "That account is not an admin of this campus.")
    return found


def _log(db, actor, institution_id, action, target, **extra):
    record_audit_event(db, actor=actor, module="RBAC", action=f"campus_admin.{action}", severity="WARNING", target_type="user",
                       target_id=target.id, target_label=target.user_email, institution_id=institution_id, **extra)


def _set_primary(db, institution_id, user_id):
    row = db.query(GovSubscriptionPlan).filter_by(institution_id=institution_id).first()
    if not row:
        row = GovSubscriptionPlan(institution_id=institution_id)
        db.add(row)
    row.primary_admin_id = user_id


def provision(db, actor, institution_id, data):
    """A new admin account for the campus, shown its temporary password once."""
    made = institution_svc.create_camp_account(db, institution_id, actor, CampAccountCreate(
        full_name=data.fullName, email=data.email, role="admin", department=""))
    target = db.query(User).filter(func.lower(User.user_email) == str(data.email).lower()).one()
    if len(_rows(db, institution_id)) == 1:
        _set_primary(db, institution_id, target.id)
    _log(db, actor, institution_id, "linked", target)
    db.commit()
    return {"email": made["email"], "temporaryPassword": made["temporary_password"]}


def make_primary(db, actor, institution_id, user_id):
    target = _admin(db, institution_id, user_id)
    _set_primary(db, institution_id, target.id)
    _log(db, actor, institution_id, "made_primary", target)
    db.commit()
    return listing(db, institution_id)


def update(db, actor, institution_id, user_id, data):
    target = _admin(db, institution_id, user_id)
    email = str(data.email).lower()
    if db.query(User.id).filter(func.lower(User.user_email) == email, User.id != target.id).first():
        raise HTTPException(409, "Another account already uses this email.")
    before = {"name": target.display_name, "email": target.user_email}
    target.display_name, target.user_email = data.fullName.strip(), email
    _log(db, actor, institution_id, "updated", target, before=before, after={"name": target.display_name, "email": email})
    db.commit()
    return listing(db, institution_id)


def reset_access(db, actor, institution_id, user_id):
    target = _admin(db, institution_id, user_id)
    password = secrets.token_urlsafe(10)
    target.user_pass = get_password_hash(password)
    revoke_all_user_sessions(target.id)
    _log(db, actor, institution_id, "access_reset", target)
    db.commit()
    return {"email": target.user_email, "temporaryPassword": password}  # shown once, never stored readable or logged


def set_status(db, actor, institution_id, user_id, status):
    target = _admin(db, institution_id, user_id)
    people_access.set_status(db, actor, target.id, status)
    _log(db, actor, institution_id, "restored" if status == "active" else "suspended", target)
    db.commit()
    return listing(db, institution_id)
