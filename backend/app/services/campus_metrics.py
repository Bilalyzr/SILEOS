"""Dashboards for the finance, warden and transport roles.

One function per role returns widgets in a common shape, so the page draws them
without knowing which role it is:

  tiles   [{key, label, value, detail, tone}]            one number each
  bars    [{key, title, unit, items:[{label, value, max, mine}]}]
  tables  [{key, title, columns, rows, href, empty}]

  trends  [{key, title, unit, points:[{label, value}]}]   a series over time
  funnels [{key, title, steps:[{label, value}]}]          a pipeline, stage by stage
  A tile may also carry `progress` (0 to 100), drawn as a gauge or progress bar.

Every figure comes from the same service functions the role's own pages use, so
the dashboard cannot disagree with them. Each member gets the dashboard for their
role: owner and admin the campus one, teacher, student, parent, finance, warden and
transport their own. Owner and admin may preview a service dashboard with ?role=;
nobody may open another role's. `days` sets the period for rates and trends.
"""
from contextvars import ContextVar
from datetime import datetime, time, timedelta, timezone
from decimal import Decimal
from statistics import median

from fastapi import HTTPException
from sqlalchemy import func

from app.models.campus_operations import CampusAssessment, CampusAttendance, CampusScore, ParentStudent
from app.models.campus_staff import CampusLeaveRequest
from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.user import User
from app.models.campus_transport import CampusTransportAssignment, CampusTransportLog
from app.models.tuition import TuitionPayment
from app.models.tuition_reminders import TuitionReminder
from app.services import institution_service as svc
from app.services import tuition_service

ALLOWED_DAYS = (7, 30, 90, 365)
MAX_RANGE_DAYS = 366
# A custom range (start, end) for the dashboard being built. Every figure reads its period from
# `period_start`, so setting this one value moves them all together. Set and cleared by `dashboard`.
_WINDOW: ContextVar = ContextVar("campus_dashboard_window", default=None)


def _span(days):
    """How the period reads in a title: "last 30 days", or the dates of a custom range."""
    window = _WINDOW.get()
    if window:
        return f"{window[0].strftime('%d %b')} to {window[1].strftime('%d %b')}"
    return f"last {days} days"
ATTENDED = ("present", "late")  # late counts as present, as on the report cards


def _money(currency, value):
    return f"{currency} {value:,.0f}"


def _tile(key, label, value, detail="", tone="neutral", href=None):
    """`href` is a page of the campus (and its filters), relative to the campus address."""
    tile = {"key": key, "label": label, "value": value, "detail": detail, "tone": tone}
    if href:
        tile["href"] = href
    return tile


def _alert(key, text, href, tone="amber"):
    """One thing that needs doing. Tones: amber (soon) or red (now). The text says what and how many."""
    return {"key": key, "tone": tone, "text": text, "href": href}


def _plural(count, one, many=None):
    return f"{count} {one if count == 1 else (many or one + 's')}"


def _pct(part, whole):
    return round(100 * part / whole) if whole else 0


def dashboard(db, institution_id, user, role=None, days=30, student_user_id=None, compare=False, start=None, end=None):
    if (start is None) != (end is None):
        raise HTTPException(422, "Give both a start and an end date, or neither.")
    if start is None and _WINDOW.get() is None and days not in ALLOWED_DAYS:
        raise HTTPException(422, "Choose a period of 7, 30, 90 or 365 days.")
    institution, actor = svc.scope(db, institution_id, user)
    if start is not None:
        today = tuition_service.local_today(institution)
        if end < start:
            raise HTTPException(422, "The end date is before the start date.")
        if end > today:
            raise HTTPException(422, "The end date cannot be in the future.")
        if (end - start).days + 1 > MAX_RANGE_DAYS:
            raise HTTPException(422, f"Choose a range of at most {MAX_RANGE_DAYS} days.")
        days = (end - start).days + 1
        token = _WINDOW.set((start, end))
        try:
            return dashboard(db, institution_id, user, role, days, student_user_id, compare, None, None) | {"custom": True, "start": start.isoformat(), "end": end.isoformat()}
        finally:
            _WINDOW.reset(token)
    own = actor.role
    if role and own not in svc.OPERATIONS and role != own and not (own == "manager" and role == "transport"):
        raise HTTPException(403, "You can open your own dashboard only.")
    if own in svc.SERVICE_ROLES:
        kind = own
    elif own in svc.OPERATIONS:
        kind = role or "manager"
    elif own == "manager":
        # The Transport Manager sees the transport dashboard only.
        kind = "transport"
    elif own in ("teacher", "student", "parent"):
        kind = own
    else:
        raise HTTPException(403, "There is no dashboard for your role.")
    if student_user_id and kind not in ("parent", "student"):
        raise HTTPException(422, "Only a student or guardian dashboard takes a student.")
    build = {
        "finance": _finance, "warden": _warden, "transport": _transport,
        "manager": _manager, "teacher": _teacher, "student": _learner, "parent": _guardian,
    }[kind]
    body = build(db, institution, actor, user, days=days, student_user_id=student_user_id, compare=compare)
    body.setdefault("alerts", [])
    return {"role": kind, "preview": kind in svc.SERVICE_ROLES and own in svc.OPERATIONS, "days": days, "compare": compare, **body}


# ------------------------------------------------------------- shared KPIs
# One function per figure, so a dashboard and a report can use the same number.


def period_start(institution, days):
    window = _WINDOW.get()
    if window:
        return window
    today = tuition_service.local_today(institution)
    return today - timedelta(days=days - 1), today


def attendance_rate(db, institution_id, start, end, batch_ids=None, member_id=None):
    """Attended (present or late) over marked (present, late, absent); excused is left out."""
    query = (
        db.query(CampusAttendance.status, CampusAttendance.batch_id)
        .join(InstitutionBatch, InstitutionBatch.id == CampusAttendance.batch_id)
        .filter(InstitutionBatch.institution_id == institution_id, CampusAttendance.day >= start, CampusAttendance.day <= end)
    )
    if batch_ids is not None:
        query = query.filter(CampusAttendance.batch_id.in_(batch_ids or [0]))
    if member_id is not None:
        query = query.filter(CampusAttendance.member_id == member_id)
    by_batch = {}
    for status, batch_id in query:
        status = (status or "").lower()  # tolerate rows written in upper case
        if status == "excused":
            continue
        row = by_batch.setdefault(batch_id, [0, 0])
        row[1] += 1
        row[0] += status in ATTENDED
    attended = sum(v[0] for v in by_batch.values())
    marked = sum(v[1] for v in by_batch.values())
    return {"attended": attended, "marked": marked, "rate": _pct(attended, marked) if marked else None, "by_batch": by_batch}


def _batch_names(db, institution_id, batch_ids=None):
    query = db.query(InstitutionBatch.id, InstitutionBatch.name).filter_by(institution_id=institution_id)
    if batch_ids is not None:
        query = query.filter(InstitutionBatch.id.in_(batch_ids or [0]))
    return dict(query.order_by(InstitutionBatch.name).all())


def marks_completion(db, institution_id, batch_ids=None):
    """Assessments whose every active learner has a score, over all assessments."""
    names = _batch_names(db, institution_id, batch_ids)
    if not names:
        return {"complete": 0, "total": 0, "rate": None}
    learners = dict(
        db.query(InstitutionBatchMember.batch_id, func.count(InstitutionBatchMember.id))
        .join(InstitutionMember, InstitutionMember.id == InstitutionBatchMember.member_id)
        .filter(InstitutionBatchMember.batch_id.in_(list(names)), InstitutionMember.role == "student", InstitutionMember.status == "active")
        .group_by(InstitutionBatchMember.batch_id)
        .all()
    )
    assessments = db.query(CampusAssessment.id, CampusAssessment.batch_id).filter(CampusAssessment.batch_id.in_(list(names))).all()
    scored = dict(
        db.query(CampusScore.assessment_id, func.count(CampusScore.id))
        .filter(CampusScore.assessment_id.in_([a for a, _ in assessments] or [0]))
        .group_by(CampusScore.assessment_id)
        .all()
    )
    complete = sum(1 for a, b in assessments if scored.get(a, 0) >= learners.get(b, 0))
    return {"complete": complete, "total": len(assessments), "rate": _pct(complete, len(assessments)) if assessments else None}


def marks_average(db, institution_id, member_id, batch_ids):
    """One learner's average mark: each scored assessment as a percentage of its maximum, then the mean."""
    if not batch_ids:
        return {"average": None, "count": 0}
    rows = (
        db.query(CampusScore.score, CampusAssessment.max_score)
        .join(CampusAssessment, CampusAssessment.id == CampusScore.assessment_id)
        .filter(CampusScore.member_id == member_id, CampusAssessment.batch_id.in_(list(batch_ids)), CampusAssessment.max_score > 0)
        .all()
    )
    if not rows:
        return {"average": None, "count": 0}
    return {"average": round(sum(100 * score / top for score, top in rows) / len(rows)), "count": len(rows)}


def unmarked_today(db, institution, batch_ids):
    """Batches that are normally marked (on at least 3 of the last 7 days) but not yet today."""
    today = tuition_service.local_today(institution)
    if not batch_ids:
        return []
    week = today - timedelta(days=7)
    days_marked = {}
    for batch_id, day in db.query(CampusAttendance.batch_id, CampusAttendance.day).filter(
        CampusAttendance.batch_id.in_(list(batch_ids)), CampusAttendance.day >= week, CampusAttendance.day <= today
    ).distinct():
        days_marked.setdefault(batch_id, set()).add(day)
    return [b for b, days in days_marked.items() if today not in days and len(days) >= 3]


def pending_leave(db, institution_id, member_id=None):
    query = db.query(func.count(CampusLeaveRequest.id)).filter_by(institution_id=institution_id, status="pending")
    if member_id is not None:
        query = query.filter_by(member_id=member_id)
    return query.scalar() or 0


def plan_usage(db, institution):
    limits = svc.LIMITS.get(institution.plan, svc.LIMITS["starter"])
    members = db.query(func.count(InstitutionMember.id)).filter_by(institution_id=institution.id, status="active").scalar() or 0
    return {"members": members, "limit": limits["members"], "plan": institution.plan, "rate": _pct(members, limits["members"])}


def collection_trend(db, institution, days, previous=False):
    """Posted payments per day (a month or less) or per week, oldest first.
    `previous` gives the same shape for the period just before, for drawing the two together."""
    zone = tuition_service._zone(institution)
    start, end = previous_window(institution, days) if previous else period_start(institution, days)
    lower = datetime.combine(start, datetime.min.time(), tzinfo=zone)
    upper = datetime.combine(end + timedelta(days=1), datetime.min.time(), tzinfo=zone)
    step = 1 if days <= 31 else 7
    buckets = {}
    for paid_at, amount in db.query(TuitionPayment.paid_at, TuitionPayment.amount).filter(
        TuitionPayment.institution_id == institution.id,
        TuitionPayment.status == "posted",
        TuitionPayment.paid_at >= lower,
        TuitionPayment.paid_at < upper,
    ).limit(20000):
        index = (paid_at.astimezone(zone).date() - start).days // step
        buckets[index] = buckets.get(index, Decimal("0")) + amount
    points = []
    for index in range(((end - start).days) // step + 1):
        label = (start + timedelta(days=index * step)).strftime("%d %b")
        points.append({"label": label, "value": float(buckets.get(index, 0))})
    return points


def previous_window(institution, days):
    """The `days` days that came just before the current period."""
    start, _ = period_start(institution, days)
    return start - timedelta(days=days), start - timedelta(days=1)


def _compare_trend(db, institution, trend, days):
    """Adds the previous period's values, aligned point for point, so the chart can draw both."""
    before = collection_trend(db, institution, days, previous=True)
    trend["previous"] = [p["value"] for p in before]
    trend["previous_total"] = round(sum(trend["previous"]), 2)
    trend["total"] = round(sum(p["value"] for p in trend["points"]), 2)


def _delta_points(now_rate, before_rate, days):
    """Change in a percentage between two periods, for a tile. None when either has no data."""
    if now_rate is None or before_rate is None:
        return None
    diff = now_rate - before_rate
    sign = "+" if diff > 0 else ""
    return {"value": diff, "text": f"{sign}{diff} points vs the previous {days} days", "good": (diff > 0) if diff else None}


def _teacher_batches(db, institution_id, user):
    """Campus has no teacher-to-batch link (only students join batches), so a
    teacher's batches are the ones they have marked attendance or set work for."""
    ids = {b for b, in db.query(CampusAttendance.batch_id).filter(CampusAttendance.recorded_by == user.id).distinct()}
    ids |= {b for b, in db.query(CampusAssessment.batch_id).filter(CampusAssessment.created_by == user.id).distinct()}
    return [b for b, in db.query(InstitutionBatch.id).filter(InstitutionBatch.institution_id == institution_id, InstitutionBatch.id.in_(ids or {0}))]


def _batches_of(db, institution_id, member_id):
    return [b for b, in db.query(InstitutionBatchMember.batch_id).join(InstitutionBatch, InstitutionBatch.id == InstitutionBatchMember.batch_id).filter(
        InstitutionBatchMember.member_id == member_id, InstitutionBatch.institution_id == institution_id)]


def _rate_text(info):
    return f"{info['rate']}%" if info["rate"] is not None else "—"


def _rate_detail(info, days):
    return f"{info['attended']} of {info['marked']} marks, {_span(days)}" if info["marked"] else f"Nothing marked, {_span(days)}"


# ----------------------------------------------------------------- manager


def _manager(db, institution, actor, user, days, student_user_id=None, compare=False):
    from app.services import admissions_service

    start, end = period_start(institution, days)
    owner = actor.role == "owner"
    fees = None
    try:
        fees = tuition_service.summary(db, institution.id, user)
    except HTTPException as error:
        if error.status_code != 409:
            raise
    currency = (fees or {}).get("currency") or "INR"
    totals = (fees or {}).get("totals") or {}
    accounts = (fees or {}).get("accounts") or {}
    attendance = attendance_rate(db, institution.id, start, end)
    before = None
    if compare:
        before_start, before_end = previous_window(institution, days)
        before = attendance_rate(db, institution.id, before_start, before_end)
    marks = marks_completion(db, institution.id)
    leave = pending_leave(db, institution.id)
    admissions = admissions_service.admissions_summary(db, institution.id, user)
    counts = admissions["counts"]
    roles = dict(
        db.query(InstitutionMember.role, func.count(InstitutionMember.id))
        .filter_by(institution_id=institution.id, status="active").group_by(InstitutionMember.role).all()
    )
    members = sum(roles.values())
    zone = tuition_service._zone(institution)
    midnight = datetime.combine(end, datetime.min.time(), tzinfo=zone)
    signed_in = (
        db.query(func.count(User.id))
        .join(InstitutionMember, InstitutionMember.user_id == User.id)
        .filter(InstitutionMember.institution_id == institution.id, InstitutionMember.status == "active", User.last_login >= midnight)
        .scalar() or 0
    )
    assessed = totals.get("assessed", 0)
    rate = _pct(totals.get("paid", 0), assessed) if fees else None
    tiles = [
        _tile("members", "Active members", str(members), f"{roles.get('student', 0)} students · {roles.get('teacher', 0)} teachers", href="people"),
        _tile("signed_in", "Signed in today", str(signed_in), "Members who opened the campus today"),
        {**_tile("collection_rate", "Fee collection", f"{rate}%" if fees else "—",
                 f"{_money(currency, totals.get('paid', 0))} of {_money(currency, assessed)}" if fees else "No fee data", href="finance"),
         "progress": rate},
        _tile("outstanding", "Outstanding fees", _money(currency, totals.get("outstanding", 0)) if fees else "—",
              f"{accounts.get('overdue', 0)} accounts overdue", "amber" if accounts.get("overdue") else "green", href="finance"),
        _tile("attendance", "Attendance", _rate_text(attendance), _rate_detail(attendance, days),
              "amber" if attendance["rate"] is not None and attendance["rate"] < 85 else "neutral", href="academics"),
        {**_tile("marks", "Marks complete", _rate_text(marks), f"{marks['complete']} of {marks['total']} assessments" if marks["total"] else "No assessments yet"),
         "progress": marks["rate"]},
        _tile("pending_leave", "Leave waiting", str(leave), "Staff requests to decide", "amber" if leave else "green", href="staff?tab=approvals&lstatus=pending"),
        _tile("admissions", "Admissions converted", f"{_pct(counts['enrolled'], counts['total'])}%" if counts["total"] else "—",
              f"{counts['enrolled']} enrolled of {counts['total']} applications", href="admissions"),
    ]
    if owner:
        usage = plan_usage(db, institution)
        tiles.append({**_tile("plan_usage", "Plan usage", f"{usage['members']} / {usage['limit']}",
                              f"{usage['plan'].title()} plan members", "amber" if usage["rate"] >= 90 else "neutral"),
                      "progress": usage["rate"]})
    names = _batch_names(db, institution.id)
    low = sorted(attendance["by_batch"].items(), key=lambda item: item[1][0] / item[1][1])[:8]
    bars = [
        {"key": "aging", "title": "Outstanding fees by age", "unit": currency,
         "items": [{"label": label, "value": ((fees or {}).get("aging") or {}).get(key, 0), "max": None, "mine": False}
                   for key, label in (("current", "Not yet due"), ("days_1_30", "1–30 days"), ("days_31_60", "31–60 days"), ("days_61_90", "61–90 days"), ("days_91_plus", "91+ days"))]},
        {"key": "attendance_by_batch", "title": "Attendance by batch (lowest first)", "unit": "%",
         "items": [{"label": names.get(b, f"Batch {b}"), "value": _pct(v[0], v[1]), "max": 100, "mine": False} for b, v in low]},
    ]
    stages = {row["stage"]: row["count"] for row in admissions["stage_counts"]}
    funnels = [{"key": "admissions", "title": "Admissions pipeline", "steps": [
        {"label": "Applications", "value": counts["total"]},
        {"label": "In progress", "value": counts["active"]},
        {"label": "Offered", "value": counts["offered"]},
        {"label": "Admitted", "value": counts["admitted"]},
        {"label": "Enrolled", "value": counts["enrolled"]},
    ]}]
    del stages
    trends = [{"key": "collection", "title": f"Fees collected, {_span(days)}", "unit": currency, "points": collection_trend(db, institution, days)}]
    if compare:
        _compare_trend(db, institution, trends[0], days)
        for tile in tiles:
            if tile["key"] == "attendance":
                tile["delta"] = _delta_points(attendance["rate"], before["rate"], days)
    # Only what the tiles do not already say: how old the oldest dues are, who has waited, which classes are low.
    alerts = []
    old_dues = ((fees or {}).get("aging") or {}).get("days_61_90", 0) + ((fees or {}).get("aging") or {}).get("days_91_plus", 0)
    if old_dues:
        alerts.append(_alert("old_dues", f"{_money(currency, old_dues)} has been overdue for more than 60 days", "finance?age=over_60", "red"))
    waited = (
        db.query(func.count(CampusLeaveRequest.id))
        .filter(CampusLeaveRequest.institution_id == institution.id, CampusLeaveRequest.status == "pending",
                CampusLeaveRequest.created_at <= datetime.now(timezone.utc) - timedelta(days=3))
        .scalar() or 0
    )
    if waited:
        alerts.append(_alert("old_leave", f"{_plural(waited, 'leave request')} waiting more than 3 days", "staff?tab=approvals&lstatus=pending"))
    low_batches = [b for b, v in attendance["by_batch"].items() if v[1] >= 3 and _pct(v[0], v[1]) < 75]
    if low_batches:
        alerts.append(_alert("low_batches", f"{_plural(len(low_batches), 'batch', 'batches')} under 75% attendance", "academics"))
    return {"as_of": end.isoformat(), "tiles": tiles, "bars": bars, "trends": trends, "funnels": funnels, "tables": [], "alerts": alerts}


# ----------------------------------------------------------------- teacher


def _teacher(db, institution, actor, user, days, student_user_id=None, compare=False):
    from app.services import campus_staff

    start, end = period_start(institution, days)
    batch_ids = _teacher_batches(db, institution.id, user)
    names = _batch_names(db, institution.id, batch_ids)
    attendance = attendance_rate(db, institution.id, start, end, batch_ids=batch_ids)
    marks = marks_completion(db, institution.id, batch_ids)
    balances = campus_staff.balances(db, institution.id, user)["balances"]
    remaining = sum(b["remaining"] for b in balances)
    # Students under 75% over at least three marks, in the teacher's own batches.
    per_student = {}
    if batch_ids:
        for member_id, batch_id, status in db.query(CampusAttendance.member_id, CampusAttendance.batch_id, CampusAttendance.status).filter(
            CampusAttendance.batch_id.in_(batch_ids), CampusAttendance.day >= start, CampusAttendance.day <= end):
            if status == "excused":
                continue
            row = per_student.setdefault((member_id, batch_id), [0, 0])
            row[1] += 1
            row[0] += status in ATTENDED
    follow = [(k, v) for k, v in per_student.items() if v[1] >= 3 and _pct(v[0], v[1]) < 75]
    follow.sort(key=lambda item: _pct(item[1][0], item[1][1]))
    rows = []
    for (member_id, batch_id), (attended, marked) in follow[:8]:
        who = db.query(User.display_name).join(InstitutionMember, InstitutionMember.user_id == User.id).filter(InstitutionMember.id == member_id).scalar()
        rows.append([who or "Student", names.get(batch_id, ""), f"{_pct(attended, marked)}%", str(marked)])
    tiles = [
        _tile("batches", "My batches", str(len(batch_ids)), ", ".join(names.values())[:80] or "Batches appear once you mark attendance or set an assessment"),
        _tile("attendance", "Attendance in my batches", _rate_text(attendance), _rate_detail(attendance, days)),
        {**_tile("marks", "Marks complete", _rate_text(marks), f"{marks['complete']} of {marks['total']} assessments" if marks["total"] else "No assessments yet"), "progress": marks["rate"]},
        _tile("leave", "My leave left", f"{remaining} days", f"{pending_leave(db, institution.id, actor.id)} request waiting"),
        _tile("follow_up", "Need follow-up", str(len(follow)), "Under 75% attendance", "amber" if follow else "green"),
    ]
    bars = [{"key": "attendance_by_batch", "title": "Attendance by batch", "unit": "%",
             "items": [{"label": names.get(b, f"Batch {b}"), "value": _pct(v[0], v[1]), "max": 100, "mine": True} for b, v in attendance["by_batch"].items()]}]
    tables = [{"key": "follow_up", "title": "Students needing follow-up", "columns": ["Student", "Batch", "Attendance", "Days marked"],
               "rows": rows, "href": "reports", "empty": "Everyone in your batches is attending."}]
    alerts = []
    waiting = unmarked_today(db, institution, batch_ids)
    if waiting:
        alerts.append(_alert("attendance_today", f"Attendance not marked today for {', '.join(names.get(b, f'Batch {b}') for b in waiting[:3])}" + (f" and {len(waiting) - 3} more" if len(waiting) > 3 else ""), "academics"))
    return {"as_of": end.isoformat(), "tiles": tiles, "bars": bars, "trends": [], "funnels": [], "tables": tables, "alerts": alerts}


# ------------------------------------------------- student and guardian


def _learner_view(db, institution, user, learner, days, student_user_id, compare=False):
    """One student's own numbers: fees, attendance, exams, bus, room and passes."""
    from app.services import campus_exams, campus_hostel, campus_transport

    start, end = period_start(institution, days)
    tiles, tables = [], []
    try:
        accounts = tuition_service.self_accounts(db, institution.id, user, student_user_id)["assignments"]
    except HTTPException:
        accounts = []
    if accounts:
        currency = accounts[0]["currency"]
        balance = sum(a["balance"] for a in accounts)
        paid = sum(a["paid_total"] for a in accounts)
        owed = paid + balance
        upcoming = sorted((i["due_on"], i["balance"]) for a in accounts for i in a["installments"] if i["balance"] > 0)
        tiles.append(_tile("fees_due", "Fees due", _money(currency, balance), f"Next due {upcoming[0][0].strftime('%d %b %Y')}" if upcoming else "Nothing outstanding",
                           "amber" if balance else "green", href="finance"))
        tiles.append({**_tile("fees_paid", "Fees paid", f"{_pct(paid, owed)}%" if owed else "—", f"{_money(currency, paid)} of {_money(currency, owed)}"), "progress": _pct(paid, owed) if owed else None})
    else:
        tiles.append(_tile("fees_due", "Fees due", "—", "No fee account yet"))
    batch_ids = _batches_of(db, institution.id, learner.id)
    attendance = attendance_rate(db, institution.id, start, end, batch_ids=batch_ids, member_id=learner.id)
    tiles.append(_tile("attendance", "Attendance", _rate_text(attendance), _rate_detail(attendance, days),
                       "amber" if attendance["rate"] is not None and attendance["rate"] < 75 else "neutral"))
    average = marks_average(db, institution.id, learner.id, batch_ids)
    tiles.append({**_tile("average_mark", "Average mark", f"{average['average']}%" if average["count"] else "—",
                          f"Across {_plural(average['count'], 'assessment')}" if average["count"] else "No marks recorded yet"),
                  "progress": average["average"]})
    exams = []
    try:
        exams = campus_exams.list_exams(db, institution.id, user, student_user_id=student_user_id)
    except HTTPException:
        pass
    now = datetime.now(timezone.utc).isoformat()
    papers = sorted(
        [(p.get("starts_at") or "", e["name"], p["subject"]) for e in exams for p in e["papers"] if (p.get("starts_at") or "") >= now]
    )
    published = sum(1 for e in exams if e["status"] == "published")
    tiles.append(_tile("exams", "Exams ahead", str(len(papers)), f"{published} with results published", href="exams"))
    rows = [[subject, name, when[:10]] for when, name, subject in papers[:6]]
    tables.append({"key": "exams", "title": "Upcoming exam papers", "columns": ["Subject", "Exam", "Date"], "rows": rows, "href": "exams", "empty": "No exam papers are scheduled."})
    try:
        bus = campus_transport.me(db, institution.id, user, student_user_id)
    except HTTPException:
        bus = {"assigned": False}
    if bus.get("assigned"):
        today_log = bus.get("today")
        state = "Boarded" if today_log and today_log["boarded"] else "Not boarded yet" if today_log else "Not recorded today"
        tiles.append(_tile("bus", "My bus", bus["route"]["name"], f"{(bus['stop'] or {}).get('name', '')} · {state}"))
    else:
        tiles.append(_tile("bus", "My bus", "—", "Not assigned to a route"))
    try:
        room = campus_hostel.me(db, institution.id, user, student_user_id)
    except HTTPException:
        room = {"resident": False, "passes": []}
    if room.get("resident"):
        latest = room["passes"][0]["status"].title() if room["passes"] else "No passes"
        tiles.append(_tile("room", "My room", str(room["allocation"].get("room_number") or room["allocation"].get("room") or "Allocated"), f"Latest pass: {latest}"))
    else:
        tiles.append(_tile("room", "My room", "—", "Not a hostel resident"))
    alerts = []
    if accounts:
        soon = [(due, left) for due, left in upcoming if due <= end + timedelta(days=7)]
        if soon:
            due, left = soon[0]
            alerts.append(_alert("fee_soon", f"{_money(currency, sum(l for _, l in soon))} falls due by {due.strftime('%d %b')}", "finance"))
    tomorrow = (end + timedelta(days=2)).isoformat()
    close = [(w, n, s) for w, n, s in papers if w[:10] <= tomorrow]
    if close:
        when, name, subject = close[0]
        alerts.append(_alert("exam_soon", f"{subject} ({name}) is on {when[:10]}", "exams", "red"))
    return tiles, tables, end, alerts


def _learner(db, institution, actor, user, days, student_user_id=None, compare=False):
    if student_user_id and student_user_id != user.id:
        raise HTTPException(404, "Student account not found.")
    tiles, tables, end, alerts = _learner_view(db, institution, user, actor, days, None, compare)
    return {"as_of": end.isoformat(), "tiles": tiles, "bars": [], "trends": [], "funnels": [], "tables": tables, "alerts": alerts}


def _guardian(db, institution, actor, user, days, student_user_id=None, compare=False):
    from app.services.campus_guardian import is_linked_in_campus

    linked = []
    for (child_user_id,) in db.query(ParentStudent.student_user_id).filter_by(parent_user_id=user.id):
        if is_linked_in_campus(db, user, child_user_id, institution.id):
            name = db.query(User.display_name).filter_by(id=child_user_id).scalar()
            linked.append({"user_id": child_user_id, "name": name or "Student"})
    linked.sort(key=lambda child: child["name"])
    start, end = period_start(institution, days)
    if not linked:
        return {"as_of": end.isoformat(), "children": [], "child": None, "tiles": [], "bars": [], "trends": [], "funnels": [], "tables": [],
                "empty": "No student is linked to your account yet. Ask the campus office to link your child."}
    chosen = student_user_id or linked[0]["user_id"]
    if chosen not in {child["user_id"] for child in linked}:
        raise HTTPException(404, "Approved student account not found.")
    learner = db.query(InstitutionMember).filter_by(institution_id=institution.id, user_id=chosen, role="student", status="active").first()
    if not learner:
        raise HTTPException(404, "Active student account not found in this institution.")
    tiles, tables, end, alerts = _learner_view(db, institution, user, learner, days, chosen, compare)
    return {"as_of": end.isoformat(), "children": linked, "child": chosen, "tiles": tiles, "bars": [], "trends": [], "funnels": [], "tables": tables, "alerts": alerts}


# ----------------------------------------------------------------- finance


def _finance(db, institution, actor, user, days=30, student_user_id=None, compare=False):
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
    first, last = period_start(institution, days)
    zone = tuition_service._zone(institution)
    since = datetime.combine(first, time.min, tzinfo=zone)
    until = datetime.combine(last + timedelta(days=1), time.min, tzinfo=zone)
    reminders = {}
    for status, in db.query(TuitionReminder.status).filter(
        TuitionReminder.institution_id == institution.id, TuitionReminder.created_at >= since, TuitionReminder.created_at < until
    ):
        reminders[status] = reminders.get(status, 0) + 1
    mix = {}
    for method, amount in db.query(TuitionPayment.method, TuitionPayment.amount).filter(
        TuitionPayment.institution_id == institution.id,
        TuitionPayment.status == "posted",
        TuitionPayment.paid_at >= since,
        TuitionPayment.paid_at < until,
    ):
        mix[method] = mix.get(method, Decimal("0")) + amount
    cash_count, cash_total = collection.pending_cash(db, institution.id)

    from app.models.campus_finance import ConcessionRequest, ExpenseRecord, RefundRequest

    collected = sum((float(a) for a in mix.values()), 0.0)
    spent = sum(
        float(a)
        for a, in db.query(ExpenseRecord.amount).filter(
            ExpenseRecord.institution_id == institution.id,
            ExpenseRecord.approval_status == "PAID",
            ExpenseRecord.paid_at >= since,
            ExpenseRecord.paid_at < until,
        )
    )
    pending_concessions = db.query(ConcessionRequest).filter_by(institution_id=institution.id, status="PENDING").count()
    pending_refunds = db.query(RefundRequest).filter_by(institution_id=institution.id, status="PENDING").count()
    pending_expenses = db.query(ExpenseRecord).filter_by(institution_id=institution.id, approval_status="PENDING").count()
    pending_total = pending_concessions + pending_refunds + pending_expenses

    assessed = totals.get("assessed", 0) or 0
    overdue = totals.get("overdue", 0) or 0
    tiles = [
        _tile("collected", f"Collected, {_span(days)}", _money(currency, collected),
              f"{_money(currency, totals.get('paid', 0) or 0)} collected to date", "green" if collected else "neutral"),
        _tile("net_surplus", f"Net surplus, {_span(days)}", _money(currency, collected - spent),
              f"{_money(currency, spent)} paid out in expenses", "red" if collected - spent < 0 else "neutral"),
        _tile("pending_approvals", "Pending approvals", str(pending_total),
              f"{pending_concessions} concessions · {pending_refunds} refunds · {pending_expenses} expenses",
              "amber" if pending_total else "green", href="finance"),
        _tile(
            "collection_rate", "Collection rate",
            f"{_pct(totals.get('paid', 0) or 0, assessed) if assessed else 0}%",
            f"{_money(currency, totals.get('paid', 0) or 0)} of {_money(currency, assessed)}" if summary else "No fee data yet",
            "green" if summary and totals.get("paid", 0) >= assessed else "neutral",
        ),
        _tile("outstanding", "Outstanding", _money(currency, totals.get("outstanding", 0) or 0),
              f"{accounts.get('with_balance', 0)} accounts with a balance", href="finance"),
        _tile("overdue", "Overdue", _money(currency, overdue),
              f"{accounts.get('overdue', 0)} accounts overdue", "amber" if overdue else "green", href="finance"),
        _tile("receipts_today", "Received today", _money(currency, sum((a for a, in todays), Decimal("0"))),
              f"{len(todays)} payment{'s' if len(todays) != 1 else ''}"),
        _tile("cash_to_verify", "Cash to verify", str(cash_count), f"{cash_total:,.2f} not yet counted",
              "amber" if cash_count else "green", href="finance"),
        _tile("discounts", "Discounts and waivers", _money(currency, (totals.get("discounts", 0) or 0) + (totals.get("waivers", 0) or 0)),
              "Given up so far"),
        _tile("reminders", f"Reminders, {_span(days)}", f"{reminders.get('sent', 0)} sent",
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
            "key": "payment_mix", "title": f"Payments by method, {_span(days)}", "unit": currency,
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
    waiting = []
    for c in db.query(ConcessionRequest).filter_by(institution_id=institution.id, status="PENDING").order_by(ConcessionRequest.id.desc()).limit(5):
        waiting.append(["Concession", f"{currency} {float(c.amount):,.0f}", "Pending"])
    for r in db.query(RefundRequest).filter_by(institution_id=institution.id, status="PENDING").order_by(RefundRequest.id.desc()).limit(5):
        waiting.append(["Refund", f"{currency} {float(r.amount):,.0f}", "Pending"])
    for e in db.query(ExpenseRecord).filter_by(institution_id=institution.id, approval_status="PENDING").order_by(ExpenseRecord.id.desc()).limit(5):
        waiting.append([f"Expense {e.voucher_no}", f"{currency} {float(e.amount):,.0f}", "Pending"])
    tables = [
        {"key": "top_overdue", "title": "Largest overdue balances", "columns": ["Student", "Plan", "Overdue", "Oldest due"],
         "rows": rows, "href": "finance", "empty": "No overdue balances."},
        {"key": "pending_approvals", "title": "Pending approvals", "columns": ["Request", "Amount", "Status"],
         "rows": waiting[:5], "href": "finance", "empty": "Nothing is waiting for approval."},
    ]
    trends = [{"key": "collection", "title": f"Fees collected, {_span(days)}", "unit": currency, "points": collection_trend(db, institution, days)}]
    if compare:
        _compare_trend(db, institution, trends[0], days)
    alerts = []
    old_dues = aging.get("days_61_90", 0) + aging.get("days_91_plus", 0)
    if old_dues:
        alerts.append(_alert("old_dues", f"{_money(currency, old_dues)} has been overdue for more than 60 days", "finance?age=over_60", "red"))
    if reminders.get("failed"):
        alerts.append(_alert("failed_reminders", f"{_plural(reminders['failed'], 'fee reminder')} failed to send, {_span(days)}", "finance"))
    return {"as_of": today.isoformat(), "tiles": tiles, "bars": bars, "trends": trends, "funnels": [], "tables": tables, "alerts": alerts}


# ------------------------------------------------------------------ warden


def _warden(db, institution, actor, user, days=30, student_user_id=None, compare=False):
    from app.services import campus_hostel, campus_hostel_rollcall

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
    now = datetime.now(timezone.utc)
    # "Out" is an approved pass that has begun and has not been marked returned, as in the Out-passes list.
    out_now = [
        p for p in campus_hostel.list_passes(db, institution.id, user, status="approved", limit=500)
        if datetime.fromisoformat(p["leaves_at"]) <= now and not p["returned_at"]
    ]
    # Students who went through the gate (checked out) are out too, whether or not they are overdue yet.
    gate_out = campus_hostel.list_passes(db, institution.id, user, status="checked_out", limit=500) + campus_hostel.list_passes(db, institution.id, user, status="overdue", limit=500)
    out_now += gate_out
    late = [p for p in out_now if datetime.fromisoformat(p["returns_at"]) < now]
    unexcused = campus_hostel_rollcall.unexcused_absences(db, institution, actor, today)
    tiles = [
        _tile("occupancy", "Occupancy", f"{_pct(used, beds)}%", f"{used} of {beds} beds in use"),
        _tile("pending_passes", "Passes waiting", str(len(pending)), "Awaiting a decision", "amber" if pending else "green", href="hostel?tab=passes&status=pending"),
        _tile("turnaround", "Pass turnaround", f"{median(hours):.1f} h" if hours else "—",
              f"Median of {len(hours)} decided passes, last 90 days" if hours else "No decided passes yet"),
        _tile("visitors_today", "Visitors today", str(len(visitors)), "Logged in the visitor register"),
        _tile("residents", "Residents", str(used), f"In {len(blocks)} block{'s' if len(blocks) != 1 else ''}"),
        _tile("out_now", "Out now", str(len(out_now)), "Approved passes, not yet back", href="hostel?tab=passes&status=approved"),
        _tile("overdue_returns", "Overdue returns", str(len(late)), "Past the time they should be back", "red" if late else "green", href="hostel?tab=passes&status=approved"),
        _tile("unexcused_absences", "Absent today", str(unexcused), "Marked absent with no leave, locked roll calls", "red" if unexcused else "green", href="hostel"),
    ]
    bars = [{
        "key": "occupancy_by_block", "title": "Beds in use by block", "unit": "beds",
        "items": [{"label": b["name"], "value": b["occupied"], "max": b["capacity"], "mine": b["warden_member_id"] == actor.id} for b in blocks],
    }]
    rows = [[p["student_name"], p["leaves_at"][:16].replace("T", " "), p["returns_at"][:16].replace("T", " "), p["reason"]] for p in pending[:5]]
    tables = [{"key": "pending_passes", "title": "Passes waiting for a decision", "columns": ["Student", "Leaves (UTC)", "Returns (UTC)", "Reason"],
               "rows": rows, "href": "hostel", "empty": "No passes are waiting."}]
    alerts = []
    if late:
        alerts.append(_alert("late_returns", f"{_plural(len(late), 'student')} not back after the time on their pass", "hostel?tab=passes&status=approved", "red"))
    if unexcused:
        alerts.append(_alert("absent_unexcused", f"{_plural(unexcused, 'resident')} marked absent without leave in today's roll call", "hostel", "red"))
    return {"as_of": today.isoformat(), "tiles": tiles, "bars": bars, "trends": [], "funnels": [], "tables": tables, "alerts": alerts}


# --------------------------------------------------------------- transport


def _transport(db, institution, actor, user, days=30, student_user_id=None, compare=False):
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
    full = [r for r in routes if r["capacity"] and r["occupied"] >= r["capacity"]]
    no_driver = [r for r in routes if not (r["driver_name"] or "").strip()]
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
              "amber" if not_boarded else "green", href="transport"),
        _tile("full_routes", "Full routes", str(len(full)), "No seat left to assign", href="transport?seats=full"),
        _tile("no_driver", "Routes without a driver", str(len(no_driver)), "Add a driver name to the route", "amber" if no_driver else "green", href="transport"),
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
    alerts = []
    if no_driver:
        alerts.append(_alert("no_driver", f"{_plural(len(no_driver), 'route')} with no driver named", "transport"))
    return {"as_of": today.isoformat(), "tiles": tiles, "bars": bars, "trends": [], "funnels": [], "tables": tables, "alerts": alerts}


# ------------------------------------------------------------ attendance report


def attendance_csv(db, institution_id, user, start, end, batch_id=None):
    """One row per student and batch, then a total row that equals the dashboard KPI.

    Owner and admin see every batch; a teacher sees the batches they mark or set work for.
    """
    from fastapi import HTTPException

    from app.services import campus_csv

    institution, actor = svc.scope(db, institution_id, user, svc.STAFF)
    if end < start:
        raise HTTPException(422, "The end date is before the start date.")
    if (end - start).days > 366:
        raise HTTPException(422, "Choose a range of at most 366 days.")
    allowed = None if actor.role in svc.OPERATIONS else _teacher_batches(db, institution_id, user)
    if batch_id is not None:
        if allowed is not None and batch_id not in allowed:
            raise HTTPException(404, "Batch not found.")
        allowed = [batch_id]
    names = _batch_names(db, institution_id, allowed)
    if batch_id is not None and batch_id not in names:
        raise HTTPException(404, "Batch not found.")
    counts = {}
    query = (
        db.query(CampusAttendance.batch_id, CampusAttendance.member_id, CampusAttendance.status, func.count(CampusAttendance.id))
        .filter(CampusAttendance.batch_id.in_(list(names) or [0]), CampusAttendance.day >= start, CampusAttendance.day <= end)
        .group_by(CampusAttendance.batch_id, CampusAttendance.member_id, CampusAttendance.status)
    )
    for b, m, status, n in query:
        counts.setdefault((b, m), {})[status] = n
    people = {
        mid: name
        for mid, name in db.query(InstitutionMember.id, User.display_name)
        .join(User, User.id == InstitutionMember.user_id)
        .filter(InstitutionMember.id.in_({m for _, m in counts} or {0}))
    }
    out = []
    for (b, m), c in sorted(counts.items(), key=lambda kv: (names.get(kv[0][0], ""), people.get(kv[0][1], ""))):
        attended = sum(c.get(s, 0) for s in ATTENDED)
        marked = attended + c.get("absent", 0)
        out.append(
            [
                campus_csv.cell(names.get(b, "")),
                campus_csv.cell(people.get(m, "Student")),
                c.get("present", 0),
                c.get("late", 0),
                c.get("absent", 0),
                c.get("excused", 0),
                marked,
                f"{_pct(attended, marked)}" if marked else "",
            ]
        )
    total = attendance_rate(db, institution_id, start, end, batch_ids=allowed)
    out.append(["All batches", "", "", "", "", "", total["marked"], f"{total['rate']}" if total["rate"] is not None else ""])
    header = ["Batch", "Student", "Present", "Late", "Absent", "Excused", "Marked", "Attendance %"]
    name = f"attendance-{start.isoformat()}-to-{end.isoformat()}.csv"
    return name, campus_csv.build(header, out)
