"""Dashboards for the finance, warden and transport roles.

One function per role returns widgets in a common shape, so the page draws them
without knowing which role it is:

  tiles   [{key, label, value, detail, tone}]            one number each
  bars    [{key, title, unit, items:[{label, value, max, mine}]}]
  tables  [{key, title, columns, rows, href, empty}]

Every figure comes from the same service functions the role's own pages use, so
the dashboard cannot disagree with them. Owner and admin may preview a service
dashboard with ?role=; every other role gets 403.
"""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from statistics import median

from fastapi import HTTPException

from app.models.campus_transport import CampusTransportAssignment, CampusTransportLog
from app.models.tuition import TuitionPayment
from app.models.tuition_reminders import TuitionReminder
from app.services import institution_service as svc
from app.services import tuition_service

SERVICE_DASHBOARD_ROLES = svc.MANAGERS + svc.SERVICE_ROLES


def _money(currency, value):
    return f"{currency} {value:,.0f}"


def _tile(key, label, value, detail="", tone="neutral"):
    return {"key": key, "label": label, "value": value, "detail": detail, "tone": tone}


def _pct(part, whole):
    return round(100 * part / whole) if whole else 0


def dashboard(db, institution_id, user, role=None):
    institution, actor = svc.scope(db, institution_id, user, SERVICE_DASHBOARD_ROLES)
    if actor.role in svc.SERVICE_ROLES:
        if role and role != actor.role:
            raise HTTPException(403, "You can open your own dashboard only.")
        role = actor.role
    elif role not in svc.SERVICE_ROLES:
        raise HTTPException(422, "Choose which dashboard to preview: finance, warden or transport.")
    build = {"finance": _finance, "warden": _warden, "transport": _transport}[role]
    body = build(db, institution, actor, user)
    return {"role": role, "preview": actor.role not in svc.SERVICE_ROLES, **body}


# ----------------------------------------------------------------- finance


def _finance(db, institution, actor, user):
    from app.services import tuition_collection as collection

    zone = tuition_service._zone(institution)
    today = tuition_service.local_today(institution)
    summary = None
    try:
        summary = tuition_service.summary(db, institution.id, user)
    except HTTPException as error:
        if error.status_code != 409:  # mixed currencies: fee figures are left out
            raise
    currency = (summary or {}).get("currency") or "INR"
    totals = (summary or {}).get("totals") or {}
    accounts = (summary or {}).get("accounts") or {}

    day_start, day_end = collection._day_window(institution, today)
    todays = (
        db.query(TuitionPayment.amount)
        .filter(
            TuitionPayment.institution_id == institution.id,
            TuitionPayment.status == "posted",
            TuitionPayment.paid_at >= day_start,
            TuitionPayment.paid_at < day_end,
        )
        .all()
    )
    since = datetime.now(timezone.utc) - timedelta(days=30)
    reminders = {}
    for status, in db.query(TuitionReminder.status).filter(
        TuitionReminder.institution_id == institution.id, TuitionReminder.created_at >= since
    ):
        reminders[status] = reminders.get(status, 0) + 1
    mix = {}
    for method, amount in db.query(TuitionPayment.method, TuitionPayment.amount).filter(
        TuitionPayment.institution_id == institution.id,
        TuitionPayment.status == "posted",
        TuitionPayment.paid_at >= since,
    ):
        mix[method] = mix.get(method, Decimal("0")) + amount
    cash_count, cash_total = collection.pending_cash(db, institution.id)

    assessed = totals.get("assessed", 0)
    overdue = totals.get("overdue", 0)
    tiles = [
        _tile(
            "collection_rate", "Collection rate",
            f"{_pct(totals.get('paid', 0), assessed)}%" if summary else "—",
            f"{_money(currency, totals.get('paid', 0))} of {_money(currency, assessed)}" if summary else "No fee data",
            "green" if summary and totals.get("paid", 0) >= assessed else "neutral",
        ),
        _tile("outstanding", "Outstanding", _money(currency, totals.get("outstanding", 0)) if summary else "—",
              f"{accounts.get('with_balance', 0)} accounts with a balance"),
        _tile("overdue", "Overdue", _money(currency, overdue) if summary else "—",
              f"{accounts.get('overdue', 0)} accounts overdue", "amber" if overdue else "green"),
        _tile("receipts_today", "Received today", _money(currency, sum((a for a, in todays), Decimal("0"))),
              f"{len(todays)} payment{'s' if len(todays) != 1 else ''}"),
        _tile("cash_to_verify", "Cash to verify", str(cash_count), f"{cash_total:,.2f} not yet counted",
              "amber" if cash_count else "green"),
        _tile("discounts", "Discounts and waivers", _money(currency, totals.get("discounts", 0) + totals.get("waivers", 0)) if summary else "—",
              "Given up so far"),
        _tile("reminders", "Reminders, last 30 days", f"{reminders.get('sent', 0)} sent",
              f"{reminders.get('failed', 0)} failed · {reminders.get('queued', 0)} queued",
              "amber" if reminders.get("failed") else "neutral"),
    ]
    aging = (summary or {}).get("aging") or {}
    labels = [("current", "Not yet due"), ("days_1_30", "1–30 days"), ("days_31_60", "31–60 days"), ("days_61_90", "61–90 days"), ("days_91_plus", "91+ days")]
    bars = [
        {
            "key": "aging", "title": "Outstanding by age", "unit": currency,
            "items": [{"label": label, "value": aging.get(key, 0), "max": None, "mine": False} for key, label in labels],
        },
        {
            "key": "payment_mix", "title": "Payments by method, last 30 days", "unit": currency,
            "items": [
                {"label": method.replace("_", " ").title(), "value": float(amount), "max": None, "mine": False}
                for method, amount in sorted(mix.items(), key=lambda item: -item[1])
            ],
        },
    ]
    rows = []
    if summary:
        page = tuition_service.aging(db, institution.id, user, today, limit=200)["rows"]
        for row in sorted(page, key=lambda r: -r["overdue"])[:5]:
            if row["overdue"] > 0:
                rows.append([row["student_name"], row["plan_name"], f"{row['currency']} {row['overdue']:,.2f}",
                             row["oldest_due_on"].isoformat() if row["oldest_due_on"] else ""])
    tables = [{"key": "top_overdue", "title": "Largest overdue balances", "columns": ["Student", "Plan", "Overdue", "Oldest due"],
               "rows": rows, "href": "finance", "empty": "No overdue balances."}]
    return {"as_of": today.isoformat(), "tiles": tiles, "bars": bars, "tables": tables}


# ------------------------------------------------------------------ warden


def _warden(db, institution, actor, user):
    from app.services import campus_hostel

    today = tuition_service.local_today(institution)
    blocks = [b for b in campus_hostel.list_blocks(db, institution.id, user) if b["active"]]
    beds = sum(b["capacity"] for b in blocks)
    used = sum(b["occupied"] for b in blocks)
    pending = campus_hostel.list_passes(db, institution.id, user, status="pending", limit=500)
    decided = campus_hostel.list_passes(db, institution.id, user, limit=500)
    cutoff = datetime.now(timezone.utc) - timedelta(days=90)
    hours = []
    for item in decided:
        if item["decided_at"] and item["created_at"]:
            created = datetime.fromisoformat(item["created_at"])
            if created >= cutoff:
                hours.append((datetime.fromisoformat(item["decided_at"]) - created).total_seconds() / 3600)
    visitors = campus_hostel.list_visitors(db, institution.id, user, today, limit=500)
    tiles = [
        _tile("occupancy", "Occupancy", f"{_pct(used, beds)}%", f"{used} of {beds} beds in use"),
        _tile("pending_passes", "Passes waiting", str(len(pending)), "Awaiting a decision", "amber" if pending else "green"),
        _tile("turnaround", "Pass turnaround", f"{median(hours):.1f} h" if hours else "—",
              f"Median of {len(hours)} decided passes, last 90 days" if hours else "No decided passes yet"),
        _tile("visitors_today", "Visitors today", str(len(visitors)), "Logged in the visitor register"),
        _tile("residents", "Residents", str(used), f"In {len(blocks)} block{'s' if len(blocks) != 1 else ''}"),
    ]
    bars = [{
        "key": "occupancy_by_block", "title": "Beds in use by block", "unit": "beds",
        "items": [{"label": b["name"], "value": b["occupied"], "max": b["capacity"], "mine": b["warden_member_id"] == actor.id} for b in blocks],
    }]
    rows = [[p["student_name"], p["leaves_at"][:16].replace("T", " "), p["returns_at"][:16].replace("T", " "), p["reason"]] for p in pending[:5]]
    tables = [{"key": "pending_passes", "title": "Passes waiting for a decision", "columns": ["Student", "Leaves (UTC)", "Returns (UTC)", "Reason"],
               "rows": rows, "href": "hostel", "empty": "No passes are waiting."}]
    return {"as_of": today.isoformat(), "tiles": tiles, "bars": bars, "tables": tables}


# --------------------------------------------------------------- transport


def _transport(db, institution, actor, user):
    from app.services import campus_transport

    today = campus_transport._today(institution)
    routes = [r for r in campus_transport.list_routes(db, institution.id, user) if r["active"]]
    seats = sum(r["capacity"] for r in routes)
    used = sum(r["occupied"] for r in routes)
    route_ids = [r["id"] for r in routes]
    logs = {}
    if route_ids:
        for log in db.query(CampusTransportLog).filter(CampusTransportLog.route_id.in_(route_ids), CampusTransportLog.day == today):
            logs.setdefault(log.route_id, []).append(log)
    assigned = {}
    if route_ids:
        for route_id, member_id in db.query(CampusTransportAssignment.route_id, CampusTransportAssignment.member_id).filter(
            CampusTransportAssignment.route_id.in_(route_ids), CampusTransportAssignment.status == "active"
        ):
            assigned.setdefault(route_id, set()).add(member_id)
    with_students = [r for r in routes if assigned.get(r["id"])]
    recorded = [r for r in with_students if logs.get(r["id"])]
    not_boarded = sum(1 for r in routes for log in logs.get(r["id"], []) if not log.boarded and log.member_id in assigned.get(r["id"], set()))
    unrecorded_students = sum(
        len(assigned.get(r["id"], set()) - {log.member_id for log in logs.get(r["id"], [])}) for r in recorded
    )
    tiles = [
        _tile("routes", "Active routes", str(len(routes)), f"{len(with_students)} with students"),
        _tile("seats", "Seats used", f"{_pct(used, seats)}%", f"{used} of {seats} seats"),
        _tile("boarding_recorded", "Boarding recorded today", f"{len(recorded)} of {len(with_students)}", "Routes with a boarding entry today",
              "green" if len(recorded) == len(with_students) else "amber"),
        _tile("not_boarded", "Not boarded today", str(not_boarded), f"{unrecorded_students} on recorded routes not yet marked",
              "amber" if not_boarded else "green"),
    ]
    bars = [{
        "key": "route_utilisation", "title": "Seats used by route", "unit": "seats",
        "items": [{"label": r["name"], "value": r["occupied"], "max": r["capacity"], "mine": False} for r in routes],
    }]

    def state(route):
        if not assigned.get(route["id"]):
            return "No students"
        return "Recorded" if logs.get(route["id"]) else "Not yet"

    rows = [[r["name"], r["vehicle_number"], f"{r['occupied']} / {r['capacity']}", state(r)] for r in routes]
    tables = [{"key": "routes", "title": "Routes", "columns": ["Route", "Vehicle", "Seats", "Boarding today"],
               "rows": rows, "href": "transport", "empty": "No active routes yet."}]
    return {"as_of": today.isoformat(), "tiles": tiles, "bars": bars, "tables": tables}
