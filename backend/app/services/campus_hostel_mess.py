"""Hostel mess: weekly menu, resident meal plans, guest meals, rebate requests and the daily headcount.

Headcount rule: residents on an active meal plan, minus residents who are away on a gate pass,
plus guest meals. For today "away" means stored status checked_out (overdue students are still
away). For another day it means an approved or checked-out pass that covers that whole local day.
A resident with no meal plan is not counted: the mess feeds only students who have a plan.
"""

from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func

from app.models.campus_hostel import (
    CampusHostelSettings,
    CampusHostelAllocation,
    CampusHostelBlock,
    CampusHostelGuestMeal,
    CampusHostelMealPlan,
    CampusHostelMessFeedback,
    CampusHostelMessMenu,
    CampusHostelMessRebate,
    CampusHostelPass,
    CampusHostelRoom,
    DIET_TYPES,
    MEALS,
)
from app.services import campus_hostel as hostel
from app.services import institution_service as institution_svc
from app.services import tuition_service
from app.services.campus_transport import _learner_member, _member_name, _today, _zone


def _reader(db, institution_id, user):
    return hostel._reader(db, institution_id, user)


def _is_staff(member):
    return member is not None and member.role in institution_svc.HOSTEL_STAFF + ("finance",)


# ---------------------------------------------------------------- menu


def menu_dict(row, day):
    return {
        "day_of_week": day,
        "breakfast": row.breakfast if row else "",
        "lunch": row.lunch if row else "",
        "snacks": row.snacks if row else "",
        "dinner": row.dinner if row else "",
    }


def get_menu(db, institution_id, user):
    institution, _member = _reader(db, institution_id, user)
    rows = {r.day_of_week: r for r in db.query(CampusHostelMessMenu).filter_by(institution_id=institution.id)}
    return [menu_dict(rows.get(day), day) for day in range(7)]


def put_menu(db, institution_id, user, data):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    seen = set()
    for item in data.days:
        if item.day_of_week in seen:
            raise HTTPException(422, "Each day may appear once.")
        seen.add(item.day_of_week)
        row = db.query(CampusHostelMessMenu).filter_by(institution_id=institution.id, day_of_week=item.day_of_week).first()
        if row is None:
            row = CampusHostelMessMenu(institution_id=institution.id, day_of_week=item.day_of_week)
            db.add(row)
        row.breakfast, row.lunch, row.snacks, row.dinner = (x.strip() for x in (item.breakfast, item.lunch, item.snacks, item.dinner))
    institution_svc.audit(db, institution.id, user, "hostel.mess_menu_saved", f"{len(data.days)} day(s)")
    institution_svc.save(db)
    return get_menu(db, institution_id, user)


# ---------------------------------------------------------- meal plans


def plan_dict(db, row):
    return {
        "member_id": row.member_id,
        "student_name": _member_name(db, row.member_id),
        "diet_type": row.diet_type,
        "note": row.note,
        "active": bool(row.active),
    }


def set_plan(db, institution_id, user, member_id, data):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    member, _account = tuition_service._student(db, institution.id, member_id)
    if not db.query(CampusHostelAllocation).filter_by(member_id=member.id, status="active").first():
        raise HTTPException(409, "Only hostel residents have a mess plan.")
    row = db.query(CampusHostelMealPlan).filter_by(member_id=member.id).first()
    if row is None:
        row = CampusHostelMealPlan(institution_id=institution.id, member_id=member.id)
        db.add(row)
    row.diet_type, row.note, row.active = data.diet_type, data.note.strip(), data.active
    institution_svc.audit(db, institution.id, user, "hostel.meal_plan_set", f"member {member.id} {row.diet_type}")
    institution_svc.save(db)
    return plan_dict(db, row)


def list_plans(db, institution_id, user):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF)
    rows = db.query(CampusHostelMealPlan).filter_by(institution_id=institution.id).order_by(CampusHostelMealPlan.id).all()
    return [plan_dict(db, r) for r in rows]


def my_mess(db, institution_id, user, student_user_id=None):
    """A resident (or their linked guardian) sees their own plan and rebates, and the menu."""
    institution, member = _reader(db, institution_id, user)
    learner = member if member is not None and member.role == "student" else _learner_member(db, institution, user, student_user_id)
    plan = db.query(CampusHostelMealPlan).filter_by(member_id=learner.id).first()
    rebates = db.query(CampusHostelMessRebate).filter_by(member_id=learner.id).order_by(CampusHostelMessRebate.id.desc()).limit(20).all()
    return {
        "plan": plan_dict(db, plan) if plan else None,
        "rebates": [rebate_dict(db, r) for r in rebates],
        "menu": get_menu(db, institution_id, user),
    }


# ---------------------------------------------------------------- guests


def log_guest_meal(db, institution_id, user, data):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    if data.block_id and not db.query(CampusHostelBlock).filter_by(id=data.block_id, institution_id=institution.id).first():
        raise HTTPException(404, "Hostel block not found.")
    row = CampusHostelGuestMeal(
        institution_id=institution.id,
        block_id=data.block_id,
        meal_date=data.meal_date or _today(institution),
        meal=data.meal,
        guests=data.guests,
        host_member_id=data.host_member_id,
        note=data.note.strip(),
        recorded_by=user.id,
    )
    db.add(row)
    institution_svc.save(db)
    db.refresh(row)
    return guest_dict(row)


def guest_dict(row):
    return {"id": row.id, "block_id": row.block_id, "meal_date": row.meal_date.isoformat(), "meal": row.meal, "guests": row.guests, "host_member_id": row.host_member_id, "note": row.note}


def list_guest_meals(db, institution_id, user, day=None):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF)
    rows = db.query(CampusHostelGuestMeal).filter_by(institution_id=institution.id, meal_date=day or _today(institution)).order_by(CampusHostelGuestMeal.id).all()
    return [guest_dict(r) for r in rows]


# ------------------------------------------------------------- headcount


def _planned_away(db, institution, member_ids, day):
    """Residents whose approved or checked-out pass covers the whole local day."""
    if not member_ids:
        return set()
    from app.services.campus_staff import _range_bounds

    start, end = _range_bounds(day, day, _zone(institution))
    rows = (
        db.query(CampusHostelPass.member_id)
        .filter(
            CampusHostelPass.institution_id == institution.id,
            CampusHostelPass.member_id.in_(list(member_ids)),
            CampusHostelPass.status.in_(("approved", "checked_out")),
            CampusHostelPass.leaves_at <= start,
            CampusHostelPass.returns_at >= end,
        )
        .all()
    )
    return {r[0] for r in rows}


def headcount(db, institution_id, user, day=None, block_id=None):
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF)
    today = _today(institution)
    day = day or today
    query = (
        db.query(CampusHostelAllocation.member_id)
        .join(CampusHostelRoom, CampusHostelRoom.id == CampusHostelAllocation.room_id)
        .join(CampusHostelBlock, CampusHostelBlock.id == CampusHostelRoom.block_id)
        .filter(CampusHostelAllocation.institution_id == institution.id, CampusHostelAllocation.status == "active")
    )
    if block_id:
        query = query.filter(CampusHostelBlock.id == block_id)
    if actor.role == "warden":
        query = query.filter(CampusHostelBlock.warden_member_id == actor.id)
    resident_ids = {r[0] for r in query.all()}
    plans = {p.member_id: p for p in db.query(CampusHostelMealPlan).filter(CampusHostelMealPlan.member_id.in_(list(resident_ids) or [0]), CampusHostelMealPlan.active.is_(True))}
    away = hostel.out_member_ids(db, institution.id, resident_ids) if day == today else _planned_away(db, institution, resident_ids, day)
    eating = [plans[m].diet_type for m in plans if m not in away]
    diets = {d: eating.count(d) for d in DIET_TYPES}
    guest_query = db.query(CampusHostelGuestMeal.meal, func.coalesce(func.sum(CampusHostelGuestMeal.guests), 0)).filter_by(institution_id=institution.id, meal_date=day)
    if block_id:
        guest_query = guest_query.filter(CampusHostelGuestMeal.block_id == block_id)
    elif actor.role == "warden":
        mine = [b.id for b in db.query(CampusHostelBlock.id).filter_by(institution_id=institution.id, warden_member_id=actor.id)]
        guest_query = guest_query.filter(CampusHostelGuestMeal.block_id.in_(mine or [0]))
    guests = {meal: int(total) for meal, total in guest_query.group_by(CampusHostelGuestMeal.meal)}
    meals = {}
    for meal in MEALS:
        residents = len(eating)
        meals[meal] = {**diets, "residents": residents, "guests": guests.get(meal, 0), "total": residents + guests.get(meal, 0)}
    return {
        "day": day.isoformat(),
        "basis": "checked_out" if day == today else "planned_passes",
        "residents": len(resident_ids),
        "on_plan": len(plans),
        "away": len([m for m in plans if m in away]),
        "no_plan": len(resident_ids) - len(plans),
        "meals": meals,
    }


# ---------------------------------------------------------------- rebates


def rebate_dict(db, row):
    return {
        "id": row.id,
        "member_id": row.member_id,
        "student_name": _member_name(db, row.member_id),
        "from_date": row.from_date.isoformat(),
        "to_date": row.to_date.isoformat(),
        "reason": row.reason,
        "status": row.status,
        "decided_by": row.decided_by,
        "decided_at": institution_svc.utc(row.decided_at).isoformat() if row.decided_at else None,
        "decision_note": row.decision_note,
        "amount": tuition_service.number(row.amount) if row.amount is not None else None,
        "credited": tuition_service.number(row.credited) if row.credited is not None else None,
        "credit_status": row.credit_status or "none",
    }


def get_rate(db, institution_id, user):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS)
    row = db.get(CampusHostelSettings, institution.id)
    return {"mess_rate_per_day": tuition_service.number(row.mess_rate_per_day) if row and row.mess_rate_per_day is not None else None}


def set_rate(db, institution_id, user, rate):
    """Owner or admin sets the flat mess rate per day that a rebate is priced at."""
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.MANAGERS, lock=True)
    row = db.get(CampusHostelSettings, institution.id)
    if row is None:
        row = CampusHostelSettings(institution_id=institution.id)
        db.add(row)
    row.mess_rate_per_day = tuition_service.money(rate)
    institution_svc.audit(db, institution.id, user, "hostel.mess_rate_set", f"{rate} per day")
    institution_svc.save(db)
    return get_rate(db, institution_id, user)


def create_rebate(db, institution_id, user, data):
    institution, member = institution_svc.scope(db, institution_id, user, lock=True)
    if member.role != "student":
        raise HTTPException(403, "Only hostel residents request mess rebates.")
    if not db.query(CampusHostelAllocation).filter_by(member_id=member.id, status="active").first():
        raise HTTPException(409, "You are not allocated to a hostel room.")
    clash = (
        db.query(CampusHostelMessRebate)
        .filter(CampusHostelMessRebate.member_id == member.id, CampusHostelMessRebate.status.in_(("pending", "approved")), CampusHostelMessRebate.from_date <= data.to_date, CampusHostelMessRebate.to_date >= data.from_date)
        .first()
    )
    if clash:
        raise HTTPException(409, "You already have a rebate request for those dates.")
    row = CampusHostelMessRebate(institution_id=institution.id, member_id=member.id, from_date=data.from_date, to_date=data.to_date, reason=data.reason.strip())
    db.add(row)
    institution_svc.save(db)
    db.refresh(row)
    return rebate_dict(db, row)


def list_rebates(db, institution_id, user, status=None, student_user_id=None):
    """Staff and Finance see every request (Finance read-only, to apply the credit); a resident sees their own."""
    institution, member = _reader(db, institution_id, user)
    query = db.query(CampusHostelMessRebate).filter_by(institution_id=institution.id)
    if not _is_staff(member):
        learner = member if member is not None and member.role == "student" else _learner_member(db, institution, user, student_user_id)
        query = query.filter(CampusHostelMessRebate.member_id == learner.id)
    elif member.role == "warden":
        mine = (
            db.query(CampusHostelAllocation.member_id)
            .join(CampusHostelRoom, CampusHostelRoom.id == CampusHostelAllocation.room_id)
            .join(CampusHostelBlock, CampusHostelBlock.id == CampusHostelRoom.block_id)
            .filter(CampusHostelBlock.warden_member_id == member.id)
        )
        query = query.filter(CampusHostelMessRebate.member_id.in_(mine))
    if status:
        query = query.filter(CampusHostelMessRebate.status == status)
    return [rebate_dict(db, r) for r in query.order_by(CampusHostelMessRebate.id.desc()).limit(200).all()]


def _price_and_credit(db, institution, user, row):
    """Price the rebate at days x the flat mess rate and credit it to the resident's hostel fee.

    No rate set: the approval is refused, so an approved rebate is never silently unpriced. The credit is
    capped at what is still owed. A resident with no hostel fee account, or nothing due, is approved with
    the amount recorded and credit_status saying why nothing was credited."""
    rate = db.get(CampusHostelSettings, institution.id)
    if rate is None or rate.mess_rate_per_day is None or rate.mess_rate_per_day <= 0:
        raise HTTPException(409, "Set the mess rate per day before approving rebates.")
    days = (row.to_date - row.from_date).days + 1
    row.amount = tuition_service.money(rate.mess_rate_per_day) * days
    allocation = db.query(CampusHostelAllocation).filter_by(member_id=row.member_id, status="active").first()
    assignment = db.get(tuition_service.TuitionFeeAssignment, allocation.fee_assignment_id) if allocation and allocation.fee_assignment_id else None
    if assignment is None:
        row.credited, row.credit_status = tuition_service.money(0), "no_account"
        return
    balance = tuition_service.money(tuition_service._snapshot_for(db, assignment)["balance"])
    credit = min(row.amount, balance) if balance > 0 else tuition_service.money(0)
    if credit <= 0:
        row.credited, row.credit_status = tuition_service.money(0), "nothing_due"
        return
    posted = tuition_service.post_policy_adjustment(db, institution, assignment.id, user, "discount", credit, f"Mess rebate {row.from_date} to {row.to_date} (#{row.id})", f"hostel-rebate-{row.id}")
    row.adjustment_id = posted.get("adjustment_id") or (posted.get("adjustment") or {}).get("id")
    row.credited, row.credit_status = credit, "posted"


def decide_rebate(db, institution_id, user, rebate_id, approve, note=""):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    row = db.query(CampusHostelMessRebate).filter_by(id=rebate_id, institution_id=institution.id).with_for_update().first()
    if not row:
        raise HTTPException(404, "Rebate request not found.")
    if row.status != "pending":
        raise HTTPException(409, "Only pending requests can be decided.")
    if not approve and not note.strip():
        raise HTTPException(422, "A rejection needs a reason.")
    if approve:
        _price_and_credit(db, institution, user, row)
    row.status = "approved" if approve else "rejected"
    row.decided_by, row.decided_at, row.decision_note = user.id, datetime.now(timezone.utc), note.strip()
    institution_svc.audit(db, institution.id, user, f"hostel.rebate_{row.status}", f"#{row.id}")
    institution_svc.save(db)
    return rebate_dict(db, row)


# ------------------------------------------------------------- bulk plans


def bulk_plans(db, institution_id, user, data):
    """Set one diet for many residents in a single transaction. All are checked first; any bad id refuses the lot."""
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS, lock=True)
    ids = list(dict.fromkeys(data.member_ids))
    residents = {a.member_id for a in db.query(CampusHostelAllocation).filter(CampusHostelAllocation.institution_id == institution.id, CampusHostelAllocation.member_id.in_(ids), CampusHostelAllocation.status == "active")}
    missing = [m for m in ids if m not in residents]
    if missing:
        raise HTTPException(409, f"{len(missing)} of the chosen students are not hostel residents. Nothing was changed.")
    existing = {p.member_id: p for p in db.query(CampusHostelMealPlan).filter(CampusHostelMealPlan.member_id.in_(ids))}
    for member_id in ids:
        row = existing.get(member_id)
        if row is None:
            row = CampusHostelMealPlan(institution_id=institution.id, member_id=member_id, note="")
            db.add(row)
        row.diet_type, row.active = data.diet_type, data.active
        if data.note is not None:
            row.note = data.note.strip()
    db.flush()
    institution_svc.audit(db, institution.id, user, "hostel.meal_plans_bulk_set", f"{len(ids)} resident(s) {data.diet_type}")
    institution_svc.save(db)
    return [plan_dict(db, p) for p in db.query(CampusHostelMealPlan).filter(CampusHostelMealPlan.member_id.in_(ids)).order_by(CampusHostelMealPlan.id)]


# ---------------------------------------------------------------- feedback


def feedback_dict(db, row):
    return {"id": row.id, "member_id": row.member_id, "student_name": _member_name(db, row.member_id), "meal_date": row.meal_date.isoformat(), "meal": row.meal, "rating": row.rating, "comment": row.comment}


def give_feedback(db, institution_id, user, data):
    institution, member = institution_svc.scope(db, institution_id, user, lock=True)
    if member.role != "student":
        raise HTTPException(403, "Only hostel residents rate meals.")
    if not db.query(CampusHostelAllocation).filter_by(member_id=member.id, status="active").first():
        raise HTTPException(409, "You are not allocated to a hostel room.")
    today = _today(institution)
    day = data.meal_date or today
    if day > today or (today - day).days > 7:
        raise HTTPException(422, "You can rate meals from the last 7 days.")
    row = db.query(CampusHostelMessFeedback).filter_by(member_id=member.id, meal_date=day, meal=data.meal).first()
    if row is None:
        row = CampusHostelMessFeedback(institution_id=institution.id, member_id=member.id, meal_date=day, meal=data.meal, rating=data.rating)
        db.add(row)
    row.rating, row.comment = data.rating, data.comment.strip()
    institution_svc.save(db)
    db.refresh(row)
    return feedback_dict(db, row)


def list_feedback(db, institution_id, user, date_from=None, date_to=None):
    """Ratings for staff. A warden sees only residents of its own blocks."""
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.HOSTEL_STAFF)
    query = db.query(CampusHostelMessFeedback).filter_by(institution_id=institution.id)
    if date_from:
        query = query.filter(CampusHostelMessFeedback.meal_date >= date_from)
    if date_to:
        query = query.filter(CampusHostelMessFeedback.meal_date <= date_to)
    if actor.role == "warden":
        mine = (
            db.query(CampusHostelAllocation.member_id)
            .join(CampusHostelRoom, CampusHostelRoom.id == CampusHostelAllocation.room_id)
            .join(CampusHostelBlock, CampusHostelBlock.id == CampusHostelRoom.block_id)
            .filter(CampusHostelBlock.warden_member_id == actor.id)
        )
        query = query.filter(CampusHostelMessFeedback.member_id.in_(mine))
    rows = query.order_by(CampusHostelMessFeedback.meal_date.desc(), CampusHostelMessFeedback.id.desc()).limit(500).all()
    return [feedback_dict(db, r) for r in rows]
