"""People & Access limited to one campus, for its admin. The Superadmin keeps the platform-wide view.

An admin never sees or touches a Superadmin, an account that also belongs to another campus, or (for role and status)
the primary admin SILEOS connected. The per-role limits they set apply to their campus only.
"""
from fastapi import HTTPException

from app.models.campus_governance import GovSubscriptionPlan, GovUserSession
from app.models.campus_subscription import GovCampusRolePermission
from app.models.institution import InstitutionInvite, InstitutionMember
from app.services import governance
from app.services import people_access as pa
from app.services.governance_audit import record_audit_event

PROTECTED_ROLES = ("superadmin", "admin")


def accounts(db, campus):
    rows = pa.accounts(db)
    if campus.platform:
        return rows
    out = []
    for row in rows:
        mine = [m for m in row["memberships"] if m["institutionId"] == campus.institution_id]
        if mine and row["role"] != "superadmin":
            out.append({**row, "memberships": mine})
    return out


def guard(db, campus, user_id, change=True):
    """The target must be an account this campus alone owns."""
    if campus.platform:
        return
    target = pa._account(db, user_id)
    campuses = {i for (i,) in db.query(InstitutionMember.institution_id).filter_by(user_id=target.id)}
    if pa.role_key(target.role) == "superadmin" or campus.institution_id not in campuses:
        raise HTTPException(404, "Campus account not found.")
    if change and campuses != {campus.institution_id}:
        raise HTTPException(409, "This account also belongs to another campus. Contact SILEOS to change it.")
    plan = db.query(GovSubscriptionPlan.primary_admin_id).filter_by(institution_id=campus.institution_id).first()
    if change and plan and plan[0] == target.id and target.id != campus.user.id:
        raise HTTPException(403, "This is the admin account SILEOS connected to your subscription. Contact SILEOS to change it.")


def change_role(db, campus, user_id, data):
    guard(db, campus, user_id)
    if not campus.platform:
        if data.role == "superadmin":
            raise HTTPException(403, "Only SILEOS can create a Superadmin.")
        data.institutionId = campus.institution_id
    out = pa.change_role(db, campus.user, user_id, data)
    return out


def set_status(db, campus, user_id, status):
    guard(db, campus, user_id)
    return pa.set_status(db, campus.user, user_id, status)


def force_logout(db, campus, user_id):
    guard(db, campus, user_id, change=False)
    return pa.force_logout(db, campus.user, user_id)


def provision(db, campus, data):
    if not campus.platform and data.institutionId != campus.institution_id:
        raise HTTPException(403, "You can only add people to your own campus.")
    return pa.provision(db, campus.user, data)


def institutions(db, campus):
    rows = pa.institutions(db)
    return rows if campus.platform else [r for r in rows if r["id"] == campus.institution_id]


def invitations(db, campus):
    rows = pa.invitations(db)
    return rows if campus.platform else [r for r in rows if r["institutionId"] == campus.institution_id]


def _own_invite(db, campus, invite_id):
    if campus.platform:
        return
    row = db.get(InstitutionInvite, invite_id)
    if not row or row.institution_id != campus.institution_id:
        raise HTTPException(404, "Invitation not found.")


def resend_invitation(db, campus, invite_id):
    _own_invite(db, campus, invite_id)
    return pa.resend_invitation(db, campus.user, invite_id)


def revoke_invitation(db, campus, invite_id):
    _own_invite(db, campus, invite_id)
    return pa.revoke_invitation(db, campus.user, invite_id)


def audit(db, campus):
    rows = pa.audit(db)
    if campus.platform:
        return rows
    from app.models.campus_governance import GovAuditLog

    own = {i for (i,) in db.query(GovAuditLog.id).filter(GovAuditLog.institution_id == campus.institution_id)}
    return [r for r in rows if r["id"] in own]


def campus_limits(db, institution_id):
    rows = db.query(GovCampusRolePermission).filter_by(institution_id=institution_id)
    return {r.role_key: list(r.revoked or []) for r in rows}


def role_permissions(db, campus):
    platform = pa.role_permissions(db)
    if campus.platform:
        return platform
    own = campus_limits(db, campus.institution_id)
    return {key: sorted(set(revoked) | set(own.get(key, []))) for key, revoked in platform.items()}


def save_role_permissions(db, campus, key, revoked):
    if campus.platform:
        return pa.save_role_permissions(db, campus.user, key, revoked)
    if key not in pa.ROLES:
        raise HTTPException(404, "Unknown role.")
    if key in PROTECTED_ROLES:
        raise HTTPException(409, "Admin and Superadmin permissions are set by SILEOS.")
    row = db.query(GovCampusRolePermission).filter_by(institution_id=campus.institution_id, role_key=key).first()
    if not row:
        row = GovCampusRolePermission(institution_id=campus.institution_id, role_key=key)
        db.add(row)
    before = list(row.revoked or [])
    row.revoked, row.updated_by = sorted(set(revoked) - set(pa.role_permissions(db)[key])), campus.user.id
    record_audit_event(db, actor=campus.user, module="RBAC", action="permissions.updated", severity="WARNING", target_type="role",
                       target_id=key, target_label=key, before={"off": before}, after={"off": row.revoked}, institution_id=campus.institution_id)
    db.commit()
    return {"role": key, "revoked": role_permissions(db, campus)[key]}


def sessions(db, campus, current_session_id):
    """Who is signed in now: the accounts this campus alone owns, never a Superadmin."""
    rows = governance.sessions(db, current_session_id)
    if campus.platform:
        return rows
    mine, elsewhere = set(), set()
    for user_id, institution_id in db.query(InstitutionMember.user_id, InstitutionMember.institution_id):
        (mine if institution_id == campus.institution_id else elsewhere).add(user_id)
    own = mine - elsewhere
    return [r for r in rows if r["userId"] in own and pa.role_key(r["role"]) != "superadmin"]


def revoke_session(db, campus, session_id, current_session_id):
    if not campus.platform:
        row = db.get(GovUserSession, session_id)
        if not row:
            raise HTTPException(404, "Session not found.")
        guard(db, campus, row.user_id)
    return governance.revoke_session(db, campus.user, session_id, current_session_id)
