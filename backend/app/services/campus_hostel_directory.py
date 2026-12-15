"""Hostel directory reads for the staff screens: who can be allocated, who lives where, who left."""

from app.models.campus_hostel import (
    CampusHostelAllocation,
    CampusHostelBed,
    CampusHostelBlock,
    CampusHostelClearance,
    CampusHostelMealPlan,
    CampusHostelRoom,
)
from app.models.campus_operations import ParentLinkRequest
from app.models.institution import InstitutionMember
from app.models.user import User, UserProfile
from app.services import campus_hostel as hostel
from app.services import institution_service as institution_svc
from app.services import tuition_service
from app.services.campus_transport import _member_name


def candidates(db, institution_id, user):
    """Active students with no current hostel bed: the allocation picker. Hostel-scoped, so the
    warden needs no access to the wider student directory."""
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS)
    housed = db.query(CampusHostelAllocation.member_id).filter_by(institution_id=institution.id, status="active")
    rows = (
        db.query(InstitutionMember, User)
        .join(User, User.id == InstitutionMember.user_id)
        .filter(InstitutionMember.institution_id == institution.id, InstitutionMember.role == "student", InstitutionMember.status == "active")
        .filter(InstitutionMember.id.notin_(housed))
        .order_by(User.display_name)
        .all()
    )
    return [{"member_id": m.id, "name": u.display_name, "gender": m.gender} for m, u in rows]


def _guardians(db, user_ids):
    """Approved parent links only: an approved link is the campus's verification of the guardian."""
    if not user_ids:
        return {}
    rows = (
        db.query(ParentLinkRequest.student_user_id, User)
        .join(User, User.id == ParentLinkRequest.parent_user_id)
        .filter(ParentLinkRequest.status == "approved", ParentLinkRequest.student_user_id.in_(list(user_ids)))
        .all()
    )
    phones = {p.user_id: p.phone for p in db.query(UserProfile).filter(UserProfile.user_id.in_([parent.id for _s, parent in rows] or [0]))}
    out = {}
    for student_user_id, parent in rows:
        out.setdefault(student_user_id, []).append({"name": parent.display_name, "email": parent.user_email, "phone": phones.get(parent.id) or "", "verified": True})
    return out


def residents(db, institution_id, user):
    """Everyone with a current bed. A warden sees its own blocks (and blocks with no warden).
    Finance reads the roster read-only for the hostel-fee sync (HOSTEL_BLOCKS)."""
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_BLOCKS)
    rows = (
        db.query(CampusHostelAllocation, CampusHostelRoom, CampusHostelBlock)
        .join(CampusHostelRoom, CampusHostelRoom.id == CampusHostelAllocation.room_id)
        .join(CampusHostelBlock, CampusHostelBlock.id == CampusHostelRoom.block_id)
        .filter(CampusHostelAllocation.institution_id == institution.id, CampusHostelAllocation.status == "active")
        .order_by(CampusHostelBlock.name, CampusHostelRoom.floor, CampusHostelRoom.number, CampusHostelAllocation.id)
        .all()
    )
    if actor.role == "warden":
        rows = [r for r in rows if r[2].warden_member_id in (None, actor.id)]
    member_ids = [a.member_id for a, _r, _b in rows]
    members = {m.id: m for m in db.query(InstitutionMember).filter(InstitutionMember.id.in_(member_ids or [0]))}
    plans = {p.member_id: p for p in db.query(CampusHostelMealPlan).filter(CampusHostelMealPlan.member_id.in_(member_ids or [0]))}
    guardians = _guardians(db, [m.user_id for m in members.values()])
    out = []
    for allocation, room, block in rows:
        member = members[allocation.member_id]
        fee_status, balance = hostel.fee_summary(db, institution, allocation)
        bed = db.get(CampusHostelBed, allocation.bed_id) if allocation.bed_id else None
        plan = plans.get(allocation.member_id)
        out.append(
            {
                "member_id": allocation.member_id,
                "allocation_id": allocation.id,
                "name": _member_name(db, allocation.member_id),
                "gender": member.gender,
                "block_id": block.id,
                "block_name": block.name,
                "floor": room.floor,
                "room_id": room.id,
                "room_number": room.number,
                "bed_id": allocation.bed_id,
                "bed_code": bed.bed_code if bed else None,
                "checked_in_on": allocation.checked_in_on.isoformat(),
                "diet_type": plan.diet_type if plan and plan.active else None,
                "fee_status": fee_status,
                "fee_balance": tuition_service.number(balance),
                "guardians": guardians.get(member.user_id, []),
            }
        )
    return out


def archive(db, institution_id, user):
    """Vacated allocations (and pre-H1 "ended" ones) with their clearance summary, newest first."""
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS)
    rows = (
        db.query(CampusHostelAllocation)
        .filter(CampusHostelAllocation.institution_id == institution.id, CampusHostelAllocation.status.in_(("vacated", "ended")))
        .order_by(CampusHostelAllocation.id.desc())
        .limit(300)
        .all()
    )
    clearances = {c.allocation_id: c for c in db.query(CampusHostelClearance).filter(CampusHostelClearance.allocation_id.in_([r.id for r in rows] or [0]))}
    out = []
    for row in rows:
        clearance = clearances.get(row.id)
        out.append(
            {
                **hostel.allocation_dict(db, row),
                "clearance": None
                if clearance is None
                else {
                    "key_returned": bool(clearance.key_returned),
                    "room_inspected": bool(clearance.room_inspected),
                    "damage_charges": tuition_service.number(clearance.damage_charges),
                    "damage_settled": bool(clearance.damage_settled),
                    "dues_balance": tuition_service.number(clearance.dues_balance),
                    "note": clearance.note,
                    "vacated_at": institution_svc.utc(clearance.vacated_at).isoformat() if clearance.vacated_at else None,
                },
            }
        )
    return out
