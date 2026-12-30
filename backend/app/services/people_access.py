"""People & Access for the Superadmin (Phase SA2): accounts, roles, status, forced sign-out, invitations, role limits."""
import json
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app.core.governance_roles import is_superadmin_role, normalize_role
from app.core.security import revoke_all_user_sessions
from app.models.campus_governance import GovAuditLog, GovFeatureFlag, GovRolePermission, GovUserSession
from app.models.campus_subscription import GovCampusRolePermission
from app.models.institution import Institution, InstitutionInvite, InstitutionMember
from app.models.user import User
from app.schemas.institution import CampAccountCreate, InviteCreate
from app.services import campus_invites
from app.services import governance, institution_service as institution_svc, subscription
from app.services.governance_audit import record_audit_event

# canonical role key -> (account role, membership role)
ROLES = {
    "superadmin": ("camp_superadmin", None), "admin": ("camp_admin", "admin"), "camp_teacher": ("camp_teacher", "teacher"),
    "camp_student": ("camp_student", "student"), "finance": ("camp_finance", "finance"), "hostel": ("camp_warden", "warden"),
    "manager": ("camp_manager", "manager"),
}
_KEY_BY_ACCOUNT = {"camp_admin": "admin", "camp_teacher": "camp_teacher", "camp_student": "camp_student", "camp_finance": "finance",
                   "camp_warden": "hostel", "camp_manager": "manager", "camp_transport": "manager"}
# Parents are Campus accounts but not one of the seven roles; only "sign out everyone" includes them.
ACCOUNT_ROLES = tuple(_KEY_BY_ACCOUNT) + ("camp_superadmin",)


def role_key(account_role) -> str | None:
    if is_superadmin_role(account_role):
        return "superadmin"
    return _KEY_BY_ACCOUNT.get(normalize_role(account_role))


def _account(db, user_id) -> User:
    user = db.get(User, user_id)
    if not user or role_key(user.role) is None:
        raise HTTPException(404, "Campus account not found.")
    return user


def accounts(db):
    users = db.query(User).filter(User.role.in_(ACCOUNT_ROLES)).order_by(User.display_name).limit(5000).all()
    ids = [u.id for u in users] or [0]
    names = {i.id: i.name for i in db.query(Institution)}
    memberships = {}
    for m in db.query(InstitutionMember).filter(InstitutionMember.user_id.in_(ids)).order_by(InstitutionMember.id):
        memberships.setdefault(m.user_id, []).append(
            {"institutionId": m.institution_id, "institution": names.get(m.institution_id, ""), "memberId": m.id,
             "memberRole": m.role, "department": m.department or "", "status": m.status})
    return [_row(u, memberships.get(u.id, [])) for u in users]


def _row(user, memberships):
    off = not user.is_active or (bool(memberships) and all(m["status"] != "active" for m in memberships))
    return {"userId": user.id, "name": user.display_name or "", "email": user.user_email, "role": role_key(user.role),
            "accountRole": user.role, "status": "suspended" if off else "active",
            "lastLoginAt": governance.iso(user.last_login), "memberships": memberships}


def account(db, user_id):
    _account(db, user_id)
    return next(a for a in accounts(db) if a["userId"] == user_id)


def _sign_out(db, user_id):
    revoke_all_user_sessions(user_id)
    db.query(GovUserSession).filter_by(user_id=user_id, revoked_at=None).update({"revoked_at": datetime.now(timezone.utc)})


def _other_active_superadmins(db, user_id) -> int:
    rows = db.query(User).filter(User.id != user_id, User.role.ilike("%super%"), User.is_active.is_(True)).all()
    return sum(1 for r in rows if is_superadmin_role(r.role))


def _not_self(db, actor, target, verb):
    if target.id != actor.id:
        return
    if is_superadmin_role(target.role) and not _other_active_superadmins(db, target.id):
        raise HTTPException(409, "This is the last active Superadmin account. Add another before changing it.")
    raise HTTPException(409, f"You cannot {verb} your own account.")


def change_role(db, actor, user_id, data):
    target = _account(db, user_id)
    _not_self(db, actor, target, "change the role of")
    before = role_key(target.role)
    if before == data.role:
        raise HTTPException(409, "This account already has that role.")
    account_role, member_role = ROLES[data.role]
    members = db.query(InstitutionMember).filter_by(user_id=target.id).all()
    if member_role and not members:
        if not data.institutionId:
            raise HTTPException(422, "Choose the campus this account belongs to.")
        governance.institution(db, data.institutionId)
        institution_svc.capacity(db, db.get(Institution, data.institutionId), "members")
        if member_role == "admin":
            institution_svc.assert_admin_delegate_cap(db, data.institutionId)
        members = [InstitutionMember(institution_id=data.institutionId, user_id=target.id, role=member_role, status="active", department="")]
        db.add(members[0])
    for member in members:
        if member.role == "owner" and member_role != "admin":
            raise HTTPException(409, "This account owns a campus. A campus owner's role cannot be changed here.")
        if member_role and member.role != "owner":
            if member_role == "admin" and member.role != "admin":
                institution_svc.assert_admin_delegate_cap(db, member.institution_id, exclude_member_id=member.id)
            member.role = member_role
    target.role = account_role
    db.flush()  # the last-Superadmin guard speaks here
    from app.services.platform_tenant_service import sync_institution_member

    for member in members:
        sync_institution_member(db, institution=db.get(Institution, member.institution_id), user_id=target.id, role=member.role, status=member.status)
    _sign_out(db, target.id)  # the new privileges apply from the next sign-in
    record_audit_event(db, actor=actor, module="RBAC", action="role.changed", severity="CRITICAL" if "superadmin" in (before, data.role) else "WARNING",
                       target_type="user", target_id=target.id, target_label=target.user_email, before={"role": before}, after={"role": data.role},
                       institution_id=members[0].institution_id if members else None)
    db.commit()
    return account(db, target.id)


def _suspended_by_last_action(db, user_id):
    """Membership ids the latest account suspension switched off, or None when there is no such record."""
    row = (db.query(GovAuditLog).filter_by(action="account.suspended", target_type="user", target_id=str(user_id))
           .order_by(GovAuditLog.id.desc()).first())
    return set(json.loads(row.after_summary).get("memberships", [])) if row and row.after_summary else None


def set_status(db, actor, user_id, status):
    target = _account(db, user_id)
    _not_self(db, actor, target, "suspend")
    active = status == "active"
    before = "active" if target.is_active else "suspended"
    target.is_active = active
    db.flush()
    memberships = db.query(InstitutionMember).filter_by(user_id=target.id).all()
    if active:
        # Bring back only what suspending turned off; a membership suspended on its own stays off.
        # An account that is still active was never suspended here (campus-level suspension): restore them all.
        ids = None if before == "active" else _suspended_by_last_action(db, target.id)
        changed = [m for m in memberships if m.status != "active" and (ids is None or m.id in ids)]
    else:
        changed = [m for m in memberships if m.status == "active"]
    from app.services.platform_tenant_service import sync_institution_member

    for member in changed:
        inst = db.get(Institution, member.institution_id)
        if active:
            institution_svc.capacity(db, inst, "members")
            if member.role == "admin":
                institution_svc.assert_admin_delegate_cap(db, inst.id, exclude_member_id=member.id)
        member.status = status
        db.flush()
        if member.role != "parent":
            sync_institution_member(db, institution=inst, user_id=target.id, role=member.role, status=status)
    if not active:
        _sign_out(db, target.id)
    record_audit_event(db, actor=actor, module="RBAC", action="account.restored" if active else "account.suspended", severity="WARNING",
                       target_type="user", target_id=target.id, target_label=target.user_email, before={"status": before},
                       after={"status": status, "memberships": [m.id for m in changed]})
    db.commit()
    return account(db, target.id)


def force_logout(db, actor, user_id):
    target = _account(db, user_id)
    if target.id == actor.id:
        raise HTTPException(409, "Use Log out to end your own sessions.")
    _sign_out(db, target.id)
    record_audit_event(db, actor=actor, module="AUTH", action="session.revoked", severity="WARNING", target_type="user",
                       target_id=target.id, target_label=target.user_email)
    db.commit()
    return {"revokedUserId": target.id}


def force_logout_all(db, actor):
    """Every Campus account that is not a Superadmin."""
    ids = [u.id for u in db.query(User).filter(User.role.ilike("camp%")) if not is_superadmin_role(u.role)]
    for user_id in ids:
        _sign_out(db, user_id)
    record_audit_event(db, actor=actor, module="AUTH", action="session.revoked_all", severity="CRITICAL", target_type="campus",
                       target_label="All non-Superadmin accounts", after={"accounts": len(ids)})
    db.commit()
    return {"accounts": len(ids)}


def audit(db, limit=200):
    query = db.query(GovAuditLog).filter((GovAuditLog.module == "RBAC") | GovAuditLog.action.in_(("session.revoked", "session.revoked_all")))
    return [governance.audit_dict(r) for r in query.order_by(GovAuditLog.id.desc()).limit(limit)]


# ------------------------------------------------------------ provisioning and invitations
def institutions(db):
    return [{"id": i.id, "name": i.name} for i in db.query(Institution).order_by(Institution.name)]


def provision(db, actor, data):
    if data.mode == "INVITE":
        institution_svc.invite(db, data.institutionId, actor, InviteCreate(email=data.email, role=data.role, department=data.department))
        return {"mode": "INVITE", "email": str(data.email).lower(), "temporaryPassword": None}
    made = institution_svc.create_camp_account(db, data.institutionId, actor, CampAccountCreate(
        full_name=data.fullName, email=data.email, role=data.role, department=data.department))
    return {"mode": "ACCOUNT", "email": made["email"], "temporaryPassword": made["temporary_password"]}


def invitations(db):
    names = {i.id: i.name for i in db.query(Institution)}
    now = datetime.now(timezone.utc)
    return [{"id": r.id, "institutionId": r.institution_id, "institution": names.get(r.institution_id, ""), "email": r.email, "role": r.role,
             "department": r.department or "", "expiresAt": governance.iso(r.expires_at), "expired": institution_svc.utc(r.expires_at) <= now}
            for r in db.query(InstitutionInvite).filter_by(status="pending").order_by(InstitutionInvite.id.desc())]


def _pending(db, invite_id) -> InstitutionInvite:
    row = db.get(InstitutionInvite, invite_id)
    if not row:
        raise HTTPException(404, "Invitation not found.")
    if row.status != "pending":
        raise HTTPException(409, "This invitation is no longer pending.")
    return row


def resend_invitation(db, actor, invite_id):
    """Restarts the 7 days and emails the activation link again."""
    row = _pending(db, invite_id)
    row.expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    institution_svc.audit(db, row.institution_id, actor, "invitation.resent", row.email)
    campus_invites.queue_email(db, row)
    db.commit()
    return {"id": row.id, "expiresAt": governance.iso(row.expires_at)}


def revoke_invitation(db, actor, invite_id):
    row = _pending(db, invite_id)
    row.status = "revoked"
    institution_svc.audit(db, row.institution_id, actor, "invitation.revoked", row.email)
    db.commit()
    return {"id": row.id, "status": "revoked"}


# ------------------------------------------------------------ role permission limits
def role_permissions(db):
    rows = {r.role_key: r for r in db.query(GovRolePermission)}
    return {key: (rows[key].revoked if key in rows else []) for key in ROLES}


def save_role_permissions(db, actor, key, revoked):
    if key not in ROLES:
        raise HTTPException(404, "Unknown role.")
    if key == "superadmin":
        raise HTTPException(409, "The Superadmin's permissions are protected and cannot be changed.")
    row = db.get(GovRolePermission, key)
    before = list(row.revoked) if row else []
    if not row:
        row = GovRolePermission(role_key=key)
        db.add(row)
    row.revoked, row.updated_by, row.updated_at = revoked, actor.id, datetime.now(timezone.utc)
    record_audit_event(db, actor=actor, module="RBAC", action="permissions.updated", severity="WARNING", target_type="role", target_id=key,
                       target_label=key, before={"off": before}, after={"off": revoked})
    db.commit()
    return {"role": key, "revoked": revoked}


def disabled_modules(db, user):
    """Modules switched off for the campus this account belongs to. The Superadmin is never limited."""
    if is_superadmin_role(user.role):
        return []
    member = db.query(InstitutionMember).filter_by(user_id=user.id, status="active").order_by(InstitutionMember.id).first()
    if not member:
        return []
    rows = db.query(GovFeatureFlag).filter_by(institution_id=member.institution_id, enabled=False)
    return sorted(r.module_key for r in rows)


def my_permissions(db, user):
    key = role_key(user.role)
    row = db.get(GovRolePermission, key) if key and key != "superadmin" else None
    revoked = set(row.revoked) if row else set()
    member = None if key == "superadmin" else db.query(InstitutionMember).filter_by(user_id=user.id, status="active").order_by(InstitutionMember.id).first()
    if key and member:
        own = db.query(GovCampusRolePermission).filter_by(institution_id=member.institution_id, role_key=key).first()
        revoked |= set(own.revoked or []) if own else set()
    status = subscription.status_of(db, member.institution_id) if member else "ACTIVE"
    return {"role": key, "revoked": sorted(revoked), "disabledModules": disabled_modules(db, user), "subscriptionStatus": status}
