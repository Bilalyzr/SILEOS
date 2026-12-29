"""Hostel Operations dashboard: the numbers behind /hostel/dashboard, in one call.

Scope: owner and admin see every block, a warden the blocks it covers (and blocks with no warden yet).
Everything is read from the live hostel tables, nothing is stored.
"""

from datetime import timedelta

from app.models.campus_hostel import CampusHostelAllocation, CampusHostelBlock, CampusHostelRoom
from app.services import campus_hostel as hostel
from app.services import campus_hostel_complaints as complaints
from app.services import campus_hostel_mess as mess
from app.services import campus_hostel_rollcall as rollcall
from app.services import institution_service as institution_svc
from app.services.campus_transport import _member_name, _today

PERIODS = (1, 7, 30)
PRIORITY_RANK = {"critical": 0, "high": 1, "medium": 2, "low": 3}


def _visible(block, actor):
    return actor.role != "warden" or block["warden_member_id"] in (None, actor.id)


def _bed_counts(block):
    counts = {"occupied": 0, "available": 0, "maintenance": 0, "reserved": 0}
    for room in block["rooms"]:
        if not room["active"]:
            continue
        for bed in room["beds"]:
            counts[bed["status"]] = counts.get(bed["status"], 0) + 1
    return counts


def _attendance(counts):
    """Present (late counts as present) over everyone who was actually answerable: leave and unmarked are left out."""
    present = counts.get("present", 0) + counts.get("late", 0)
    answerable = present + counts.get("absent", 0) + counts.get("sick_bay", 0)
    return present, answerable


def _pct(part, whole):
    return round(100.0 * part / whole, 1) if whole else None


def _sum(counts_list):
    total = {}
    for counts in counts_list:
        for status, n in counts.items():
            total[status] = total.get(status, 0) + n
    return total


def dashboard(db, institution_id, user, days=7):
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.WARDEN_OPS)
    days = days if days in PERIODS else 7
    today = _today(institution)
    blocks = [b for b in hostel.list_blocks(db, institution.id, user) if b["active"] and _visible(b, actor)]
    block_ids = {b["id"] for b in blocks}
    per_block = [{"name": b["name"], **_bed_counts(b)} for b in blocks]
    totals = _sum({k: v for k, v in row.items() if k != "name"} for row in per_block)
    beds = sum(totals.values())
    occupied = totals.get("occupied", 0)

    sessions = [s for s in rollcall.list_sessions(db, institution.id, user, date_from=today - timedelta(days=days - 1), date_to=today) if s["block_id"] in block_ids]
    present, answerable = _attendance(_sum(s["counts"] for s in sessions))
    unexcused = _sum(s["counts"] for s in sessions).get("absent", 0)

    trend_days = 7 if days <= 7 else 30
    trend = []
    for offset in range(trend_days - 1, -1, -1):
        day = today - timedelta(days=offset)
        day_present, day_answerable = _attendance(_sum(s["counts"] for s in sessions_for(db, institution, user, block_ids, day)))
        plates = mess.headcount(db, institution.id, user, day)["meals"]["dinner"]["total"]
        trend.append({"label": day.strftime("%d %b"), "roll_call_pct": _pct(day_present, day_answerable), "dinner_plates": plates})

    out_now = hostel.list_passes(db, institution.id, user, status="checked_out", limit=500)
    overdue = hostel.list_passes(db, institution.id, user, status="overdue", limit=500)
    pending = hostel.list_passes(db, institution.id, user, status="pending", limit=500)
    queue = [{**p, "queue": "overdue"} for p in sorted(overdue, key=lambda p: p["returns_at"])] + [{**p, "queue": "pending"} for p in sorted(pending, key=lambda p: p["leaves_at"])]

    tickets = [c for c in complaints.list_complaints(db, institution.id, user) if c["status"] in complaints.OPEN_STATES]
    urgent = [c for c in tickets if c["priority"] == "critical" or c["sla_breached"]]
    ranked = sorted(tickets, key=lambda c: (not c["sla_breached"], PRIORITY_RANK[c["priority"]], c["sla_due_at"]))

    return {
        "as_of": today.isoformat(),
        "days": days,
        "occupancy": {"occupied": occupied, "beds": beds, "pct": _pct(occupied, beds), "available": totals.get("available", 0), "maintenance": totals.get("maintenance", 0), "reserved": totals.get("reserved", 0)},
        "roll_call": {"present_pct": _pct(present, answerable), "present": present, "answerable": answerable, "unexcused": unexcused, "sessions": len(sessions)},
        "outings": {"out": len(out_now) + len(overdue), "overdue": len(overdue), "pending": len(pending)},
        "maintenance": {"open": len(tickets), "urgent": len(urgent)},
        "blocks": per_block,
        "trend": trend,
        "pass_queue": queue[:5],
        "pass_queue_total": len(queue),
        "tickets": [{k: c[k] for k in ("id", "title", "priority", "status", "sla_breached", "sla_due_at", "block_name", "room_number", "category")} for c in ranked[:5]],
        "tickets_total": len(tickets),
    }


def sessions_for(db, institution, user, block_ids, day):
    return [s for s in rollcall.list_sessions(db, institution.id, user, date_from=day, date_to=day) if s["block_id"] in block_ids]


# ------------------------------------------------------------- student view


def _phone(db, user_id):
    from app.models.user import UserProfile

    row = db.query(UserProfile.phone).filter_by(user_id=user_id).first()
    return (row and row[0]) or ""


def room_details(db, institution, allocation):
    """What a resident sees about their own room: place, warden, curfew, roommates (names only) and fee state."""
    from app.models.institution import InstitutionMember

    room = db.get(CampusHostelRoom, allocation.room_id)
    block = db.get(CampusHostelBlock, room.block_id) if room else None
    warden = db.get(InstitutionMember, block.warden_member_id) if block and block.warden_member_id else None
    warden_user = None
    if warden is not None:
        from app.models.user import User

        warden_user = db.get(User, warden.user_id)
    roommates = [
        _member_name(db, a.member_id)
        for a in db.query(CampusHostelAllocation).filter(CampusHostelAllocation.room_id == allocation.room_id, CampusHostelAllocation.status == "active", CampusHostelAllocation.member_id != allocation.member_id)
    ]
    status, balance = hostel.fee_summary(db, institution, allocation)
    return {
        "block_name": block.name if block else None,
        "floor": room.floor if room else "",
        "room_type": room.room_type if room else "",
        "curfew_time": block.curfew_time if block else None,
        "warden": {"name": _member_name(db, warden.id), "email": warden_user.user_email if warden_user else "",
                   "phone": _phone(db, warden.user_id)} if warden else None,
        "roommates": [n for n in roommates if n],
        "fee_status": status,
        "fee_balance": float(balance),
    }
