"""Shared guards for the Campus admin API (Phase A1).

`admin` means the campus owner or an admin member (Camp-Admin); `Superadmin` is the Campus platform
account (camp_superadmin), which is not a member of any campus and acts in all of them. Everything
under /admin needs MANAGERS; the platform-only surfaces (plan and usage, trust and integrations,
role matrix, system audit log, Superadmin accounts) need `superadmin_only`.
"""
from fastapi import HTTPException

from app.services import institution_service as institution_svc
from app.services.campus_permissions import MANAGERS

PLATFORM_ADMIN_ROLES = institution_svc.PLATFORM_ADMIN_ROLES


def admin_scope(db, institution_id, user, lock=False):
    """Institution and member for an owner/admin (or the platform Superadmin)."""
    return institution_svc.scope(db, institution_id, user, MANAGERS, lock=lock)


def campus_admin_only(db, institution_id, user):
    """The campus admin of this institution (or the platform Superadmin). An LMS account that owns a campus is not enough."""
    if not is_superadmin(user) and getattr(user, "role", None) != "camp_admin":
        raise HTTPException(403, "Only the campus admin can open this.")
    return admin_scope(db, institution_id, user)


def is_superadmin(user) -> bool:
    return getattr(user, "role", None) in PLATFORM_ADMIN_ROLES


def superadmin_only(user) -> None:
    """403 for everyone but the Campus Superadmin, the owner and admins included."""
    if not is_superadmin(user):
        raise HTTPException(403, "Only the Campus Superadmin can open this.")


def money(value) -> float:
    return round(float(value or 0), 2)
