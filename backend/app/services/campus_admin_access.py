"""Admin "View as": the campus accounts an admin may open a session as, and their own campus's session history.

Sessions are opened by `POST /institutions/platform/impersonate/{user_id}` (30 minutes, cannot be refreshed or
chained, full write like the Superadmin's). This module only lists who can be opened and what happened.
"""
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.user import AdminImpersonationLog, User
from app.services.campus_admin_common import admin_scope

# Admin-tier accounts are never opened (the start endpoint refuses them too).
NEVER = ("camp_superadmin", "camp_admin")
ROLES = ("student", "teacher", "finance", "warden", "manager", "transport")


def accounts(db: Session, institution_id: int, user, role: str = "", q: str = "") -> list[dict]:
    inst, _ = admin_scope(db, institution_id, user)
    query = (
        db.query(InstitutionMember, User)
        .join(User, User.id == InstitutionMember.user_id)
        .filter(InstitutionMember.institution_id == inst.id, InstitutionMember.status == "active", InstitutionMember.role.in_(ROLES), User.is_active.is_(True), User.id != user.id)
        .filter(~User.role.in_(NEVER))
    )
    if role in ROLES:
        query = query.filter(InstitutionMember.role == role)
    term = (q or "").strip()
    if term:
        like = f"%{term}%"
        query = query.filter(or_(User.display_name.ilike(like), User.user_email.ilike(like)))
    rows = query.order_by(InstitutionMember.role, User.display_name).limit(500).all()
    seats = {s.member_id: s for s in db.query(InstitutionBatchMember).filter(InstitutionBatchMember.member_id.in_([m.id for m, _ in rows] or [0]))}
    batches = {b.id: b.name for b in db.query(InstitutionBatch).filter_by(institution_id=inst.id)}
    out = []
    for m, u in rows:
        seat = seats.get(m.id)
        out.append({
            "member_id": m.id, "user_id": u.id, "name": u.display_name or "", "email": u.user_email or "", "role": m.role,
            "detail": (batches.get(seat.batch_id, "") if seat else "") if m.role == "student" else (m.department or ""),
        })
    return out


def sessions(db: Session, institution_id: int, user, limit: int = 50) -> list[dict]:
    """Sessions opened on this campus's accounts (by this admin or the Superadmin)."""
    inst, _ = admin_scope(db, institution_id, user)
    user_ids = [uid for (uid,) in db.query(InstitutionMember.user_id).filter_by(institution_id=inst.id)] or [0]
    rows = (
        db.query(AdminImpersonationLog).filter(AdminImpersonationLog.target_user_id.in_(user_ids))
        .order_by(AdminImpersonationLog.id.desc()).limit(max(1, min(limit, 200))).all()
    )
    people = {u.id: u for u in db.query(User).filter(User.id.in_({r.admin_user_id for r in rows} | {r.target_user_id for r in rows} or {0}))}
    out = []
    for r in rows:
        a, t = people.get(r.admin_user_id), people.get(r.target_user_id)
        out.append({
            "id": r.id, "admin": a.display_name if a else "", "target": t.display_name if t else "", "target_role": t.role if t else "",
            "started_at": r.started_at.isoformat() if r.started_at else None, "ended_at": r.ended_at.isoformat() if r.ended_at else None,
            "open": r.ended_at is None,
        })
    return out
