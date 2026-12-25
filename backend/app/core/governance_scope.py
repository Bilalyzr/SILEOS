"""Who is asking, and which campus they may act on, for the campus governance routes.

A campus admin or owner is always pinned to their own campus, whatever the request says. The SILEOS Superadmin may name
any campus (None means "no particular one").
"""
from dataclasses import dataclass
from typing import Optional

from fastapi import Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.governance_roles import is_superadmin_role
from app.models.institution import InstitutionMember
from app.services import subscription
from app.services.auth_service import AuthService

DENIED = "Only the campus admin can open this."
# What a suspended campus may still read: its own subscription.
OPEN_WHEN_SUSPENDED = ("/plan", "/usage", "/seats", "/feature-flags", "/billing-history", "/subscription-invoices", "/campus-profile")


@dataclass
class Campus:
    user: object
    institution_id: Optional[int]
    platform: bool  # True for the SILEOS Superadmin


def campus_scope(request: Request, institution_id: Optional[int] = Query(default=None, alias="institutionId", gt=0),
                 db: Session = Depends(get_db), user=Depends(AuthService.get_current_active_user)) -> Campus:
    if getattr(user, "_impersonated_by", None) is not None:
        raise HTTPException(403, DENIED)
    if is_superadmin_role(user.role):
        return Campus(user, institution_id, True)
    if user.role != "camp_admin":
        raise HTTPException(403, DENIED)
    mine = [i for (i,) in db.query(InstitutionMember.institution_id).filter(
        InstitutionMember.user_id == user.id, InstitutionMember.status == "active",
        InstitutionMember.role.in_(("owner", "admin"))).order_by(InstitutionMember.id)]
    if not mine or (institution_id is not None and institution_id not in mine):
        raise HTTPException(403, DENIED)
    campus = Campus(user, institution_id or mine[0], False)
    reading_plan = request.method == "GET" and (request.url.path.rstrip("/").endswith(OPEN_WHEN_SUSPENDED)
                                               or "/subscription-invoices/" in request.url.path)
    if not reading_plan and subscription.status_of(db, campus.institution_id) in subscription.LOCKED_STATUSES:
        raise HTTPException(403, "This campus's SILEOS subscription is suspended. Contact SILEOS to restore it.")
    return campus
