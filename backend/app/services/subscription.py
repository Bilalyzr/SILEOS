"""What a campus's subscription allows right now: status, paid modules and seats.

The SILEOS platform owner writes these; Campus OS only reads them. Nothing is cached, so a change applies to the next request.
"""
from fastapi import HTTPException
from sqlalchemy import event, func, select
from sqlalchemy.orm import Session

from app.models.campus_governance import GovFeatureFlag, GovSubscriptionPlan
from app.models.institution import InstitutionMember

SEAT_WARNING_PCT = 85
SEAT_MESSAGE = "Seat limit reached — contact SILEOS to upgrade."
LOCKED_STATUSES = ("SUSPENDED",)


def kind_of(role) -> str | None:
    """Which quota a membership uses. Guardians use none."""
    if role == "parent":
        return None
    return "students" if role == "student" else "staff"


def status_of(db, institution_id) -> str:
    row = db.query(GovSubscriptionPlan.status).filter_by(institution_id=institution_id).first()
    return row[0] if row else "ACTIVE"


def disabled_modules(db, institution_id) -> list[str]:
    rows = db.query(GovFeatureFlag.module_key).filter_by(institution_id=institution_id, enabled=False)
    return sorted(r[0] for r in rows)


def seats(db, institution_id) -> dict:
    """Used and allowed per quota. A limit of None means only the plan tier's member limit applies."""
    plan = db.query(GovSubscriptionPlan).filter_by(institution_id=institution_id).first()
    rows = (db.query(InstitutionMember.role, func.count(InstitutionMember.id))
            .filter_by(institution_id=institution_id, status="active").group_by(InstitutionMember.role))
    used = {"students": 0, "staff": 0}
    for role, count in rows:
        if kind_of(role):
            used[kind_of(role)] += count
    limits = {"students": plan.max_students if plan else None, "staff": plan.max_staff if plan else None}
    out = {}
    for key in used:
        limit = limits[key]
        pct = None if limit is None else (100 if limit == 0 else round(used[key] * 100 / limit))
        out[key] = {"used": used[key], "limit": limit, "pct": pct, "warning": pct is not None and pct >= SEAT_WARNING_PCT}
    return out


def _was(session, member):
    with session.no_autoflush:
        return session.execute(select(InstitutionMember.role, InstitutionMember.status).where(InstitutionMember.id == member.id)).first()


@event.listens_for(Session, "before_flush")
def _hold_seat_limits(session, _context, _instances):
    """Every way of adding a student or staff member passes here: invites, imports, enrollment, role changes, restores."""
    adding: dict[tuple, int] = {}
    for member in list(session.new) + list(session.dirty):
        if not isinstance(member, InstitutionMember) or (member.status or "active") != "active":
            continue
        kind = kind_of(member.role)
        if not kind:
            continue
        if member.id is not None:
            before = _was(session, member)
            if before and before.status == "active" and kind_of(before.role) == kind:
                continue
        adding[(member.institution_id, kind)] = adding.get((member.institution_id, kind), 0) + 1
    for (institution_id, kind), count in adding.items():
        with session.no_autoflush:
            quota = seats(session, institution_id)[kind]
        if quota["limit"] is not None and quota["used"] + count > quota["limit"]:
            raise HTTPException(409, SEAT_MESSAGE)
