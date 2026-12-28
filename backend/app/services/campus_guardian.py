"""Campus guardian links.

A guardian (parent) may act for a student only inside one campus and only
through an approved link. Two account roles are guardians:

* ``camp_parent`` - a Campus-only parent (minted in a campus, held as the
  institution membership ``parent``). Links are ``ParentStudent`` rows that
  managers or the parent itself create inside the campus.
* ``parent`` - the LMS guardian account. Its links are approved
  ``ParentLinkRequest`` rows (student-approved in the LMS portal).

Both must be linked to a student who is an active member of the same campus.
A Campus parent must also hold an active ``parent`` membership in that campus.
"""

from app.models.campus_operations import ParentLinkRequest, ParentStudent
from app.models.institution import InstitutionMember

GUARDIAN_ROLES = ("parent", "camp_parent")


def is_guardian(user) -> bool:
    return bool(user) and user.role in GUARDIAN_ROLES


def is_linked_in_campus(db, guardian, student_user_id, institution_id) -> bool:
    """True when ``guardian`` may act for ``student_user_id`` inside ``institution_id``."""
    if not is_guardian(guardian) or not student_user_id:
        return False
    student = (
        db.query(InstitutionMember)
        .filter_by(
            institution_id=institution_id,
            user_id=student_user_id,
            role="student",
            status="active",
        )
        .first()
    )
    if not student:
        return False
    if guardian.role == "camp_parent":
        parent_member = (
            db.query(InstitutionMember)
            .filter_by(
                institution_id=institution_id,
                user_id=guardian.id,
                role="parent",
                status="active",
            )
            .first()
        )
        if not parent_member:
            return False
    link = db.query(ParentStudent).filter_by(parent_user_id=guardian.id, student_user_id=student_user_id).first()
    if link and link.status != "ACTIVE":
        return False  # a revoked link beats an older approval
    approved_lms = (
        db.query(ParentLinkRequest)
        .filter_by(parent_user_id=guardian.id, student_user_id=student_user_id, status="approved")
        .first()
    )
    return bool(approved_lms) or link is not None
