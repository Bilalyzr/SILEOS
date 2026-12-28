"""The one gate every /api/v1/parent route goes through.

The parent is the signed-in account, never a request value. A child is reachable only through an ACTIVE guardian link
inside a campus where both are active members. Every miss answers the same 403, so ids cannot be probed.
"""
from dataclasses import dataclass

from fastapi import Depends, HTTPException

from app.core.governance_roles import is_superadmin_role
from app.models.campus_operations import ParentStudent
from app.models.institution import Institution, InstitutionMember
from app.models.user import User
from app.services import subscription
from app.services.auth_service import AuthService
from app.services.campus_guardian import is_linked_in_campus

NOT_LINKED = "You are not linked to this student."


def current_parent(user=Depends(AuthService.get_current_active_user)):
    if user.role != "camp_parent":
        raise HTTPException(403, "Parent access only.")
    return user


def refuse_view_as(user):
    """Who may release a child (consent, pickup people) is the guardian's own word, never someone viewing as them."""
    if getattr(user, "_impersonated_by", None) is not None:
        raise HTTPException(403, "Only the parent can do this. It is switched off in a View as session.")


@dataclass
class Child:
    parent: object
    student: User
    member: InstitutionMember
    institution: Institution
    link: ParentStudent
    suspended: bool
    off: frozenset  # modules this campus has not paid for

    def enabled(self, module: str) -> bool:
        return module not in self.off


def _build(db, parent, link, member) -> Child:
    viewer_id = getattr(parent, "_impersonated_by", None)
    viewer = db.get(User, int(viewer_id)) if viewer_id else None
    locked = subscription.status_of(db, member.institution_id) in subscription.LOCKED_STATUSES
    institution = db.get(Institution, member.institution_id)
    return Child(parent, db.get(User, link.student_user_id), member, institution, link,
                 locked and not (viewer and is_superadmin_role(viewer.role)), frozenset(subscription.disabled_modules(db, member.institution_id)))


def linked_children(db, parent, student_user_id=None) -> list[Child]:
    query = db.query(ParentStudent).filter_by(parent_user_id=parent.id, status="ACTIVE")
    if student_user_id is not None:
        query = query.filter(ParentStudent.student_user_id == student_user_id)
    out = []
    for link in query.order_by(ParentStudent.id):
        members = db.query(InstitutionMember).filter_by(user_id=link.student_user_id, role="student", status="active")
        for member in members.order_by(InstitutionMember.id):
            if is_linked_in_campus(db, parent, link.student_user_id, member.institution_id):
                out.append(_build(db, parent, link, member))
    return out


def child_of(db, parent, student_user_id: int, institution_id: int | None = None, module: str | None = None) -> Child:
    found = [c for c in linked_children(db, parent, student_user_id) if institution_id in (None, c.institution.id)]
    if not found:
        raise HTTPException(403, NOT_LINKED)
    child = next((c for c in found if not c.suspended), found[0])
    if child.suspended:
        raise HTTPException(403, "This campus's SILEOS subscription is suspended. Contact the campus office.")
    if module and not child.enabled(module):
        raise HTTPException(403, f"{module.replace('_', ' ').title()} is not part of this campus's subscription.")
    return child
