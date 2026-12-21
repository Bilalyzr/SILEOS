"""Executive dashboard for the admin (Phase A1): numbers straight from the campus tables.

Every figure is a number, 0 when there is no data (never null/NaN), so the page renders cleanly on a new campus.
"""
from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy import func

from app.models.admissions import AdmissionApplication
from app.models.campus_admin import CampusAcademicYear
from app.models.campus_operations import CampusAttendance
from app.models.campus_transport import CampusTransportAssignment, CampusTransportRoute
from app.models.campus_transport_fleet import CampusTransportVehicle, CampusTransportVehicleDocument
from app.models.institution import InstitutionBatch, InstitutionMember
from app.services import campus_admin_approvals, campus_admin_dashboard_extra as extra, campus_admin_enroll, campus_hostel_dashboard, campus_metrics, tuition_service
from app.services.campus_admin_common import admin_scope

STAFF_ROLES = ("admin", "owner", "teacher", "finance", "warden", "manager", "transport")


def _num(value, digits=2) -> float:
    try:
        out = round(float(value or 0), digits)
    except (TypeError, ValueError):
        return 0.0
    return out if out == out and abs(out) != float("inf") else 0.0  # NaN/inf → 0


def _pct(part, whole) -> float:
    return _num(part / whole * 100, 1) if whole else 0.0


def attendance_series(db, inst, days):
    """Campus attendance % per day over the period (days with no marks are 0)."""
    end = tuition_service.local_today(inst)
    start = end - timedelta(days=days - 1)
    batch_ids = [b for b, in db.query(InstitutionBatch.id).filter_by(institution_id=inst.id)]
    by_day = {}
    if batch_ids:
        for day, status in db.query(CampusAttendance.day, CampusAttendance.status).filter(
            CampusAttendance.batch_id.in_(batch_ids), CampusAttendance.day >= start, CampusAttendance.day <= end,
        ):
            if status == "excused":
                continue
            row = by_day.setdefault(day, [0, 0])
            row[1] += 1
            row[0] += status in campus_metrics.ATTENDED
    points = []
    day = start
    while day <= end:
        att, marked = by_day.get(day, (0, 0))
        points.append({"label": day.strftime("%d %b"), "value": _pct(att, marked)})
        day += timedelta(days=1)
    total_att = sum(v[0] for v in by_day.values())
    total_marked = sum(v[1] for v in by_day.values())
    return points, _pct(total_att, total_marked)


def low_attendance_cohorts(db, inst, start, end, floor):
    out = []
    info = campus_metrics.attendance_rate(db, inst.id, start, end)
    names = dict(db.query(InstitutionBatch.id, InstitutionBatch.name).filter_by(institution_id=inst.id))
    for batch_id, (attended, marked) in info["by_batch"].items():
        rate = _pct(attended, marked)
        if marked and rate < floor:
            out.append({"batch_id": batch_id, "name": names.get(batch_id, f"Batch {batch_id}"), "rate": rate})
    return sorted(out, key=lambda r: r["rate"])


def build(db, institution_id, user, days=30, period=None):
    inst, _ = admin_scope(db, institution_id, user)
    if period is not None:
        if period not in extra.PERIODS:
            raise HTTPException(422, "Choose today, 7d, 30d or term.")
        days = extra.days_for(db, inst, period)
    elif days not in (7, 30, 90, 365):
        raise HTTPException(422, "Choose a period of 7, 30, 90 or 365 days.")
    today = tuition_service.local_today(inst)

    students = db.query(InstitutionMember).filter_by(institution_id=inst.id, role="student", status="active").count()
    staff = db.query(InstitutionMember).filter(InstitutionMember.institution_id == inst.id, InstitutionMember.status == "active", InstitutionMember.role.in_(STAFF_ROLES)).count()
    att_points, att_rate = attendance_series(db, inst, min(days, 90))

    # Fees: collected and assessed come from the tuition ledger (the live fee system).
    collected = assessed = overdue = 0.0
    overdue_accounts = 0
    currency = "INR"
    try:
        summary = tuition_service.summary(db, inst.id, user)
        totals, accounts = summary.get("totals") or {}, summary.get("accounts") or {}
        collected, assessed, overdue = _num(totals.get("paid")), _num(totals.get("assessed")), _num(totals.get("overdue"))
        overdue_accounts = int(accounts.get("overdue") or 0)
        currency = summary.get("currency") or "INR"
    except HTTPException as error:
        if error.status_code != 409:  # mixed currencies: fee figures stay 0
            raise

    pending = campus_admin_approvals.collect(db, inst)
    stage_counts = {k: 0 for k in ("INQUIRY", "APPLIED", "DOCS_VERIFIED", "SHORTLISTED", "OFFER_SENT", "ENROLLED", "WAITLISTED", "REJECTED")}
    for app in db.query(AdmissionApplication).filter_by(institution_id=inst.id).limit(2000):
        stage_counts[campus_admin_enroll.brief_stage(db, app)] += 1

    # Hostel and transport utilisation.
    hostel_dash = campus_hostel_dashboard.dashboard(db, inst.id, user, 7)
    occ = hostel_dash["occupancy"]
    hostel = {"occupied": int(occ.get("occupied") or 0), "available": int(occ.get("available") or 0), "maintenance": int(occ.get("maintenance") or 0)}
    capacity = db.query(func.coalesce(func.sum(CampusTransportRoute.capacity), 0)).filter_by(institution_id=inst.id).scalar() or 0
    riders = db.query(CampusTransportAssignment).filter_by(institution_id=inst.id, status="active").count()
    transport = {"occupied": int(min(riders, capacity) if capacity else riders), "available": int(max(capacity - riders, 0))}

    # Critical alerts: overdue fees, compliance expiries, overdue gate passes, low-attendance cohorts.
    alerts = []
    if overdue > 0:
        alerts.append({"key": "overdue_fees", "tone": "red", "text": f"{currency} {overdue:,.0f} overdue across {overdue_accounts} account(s)", "href": "/finance/dues", "weight": 4})
    soon = today + timedelta(days=30)
    expiring = (
        db.query(CampusTransportVehicleDocument).join(CampusTransportVehicle, CampusTransportVehicle.id == CampusTransportVehicleDocument.vehicle_id)
        .filter(CampusTransportVehicle.institution_id == inst.id, CampusTransportVehicleDocument.expires_at <= soon).count()
    )
    if expiring:
        alerts.append({"key": "compliance", "tone": "amber", "text": f"{expiring} vehicle document(s) expired or expiring within 30 days", "href": "/transport/vehicles", "weight": 3})
    late = int((hostel_dash["outings"] or {}).get("overdue") or 0)
    if late:
        alerts.append({"key": "overdue_passes", "tone": "red", "text": f"{late} student(s) not back after the time on their gate pass", "href": "/hostel/gate-passes", "weight": 5})
    year = db.query(CampusAcademicYear).filter_by(institution_id=inst.id, is_active=True).first()
    floor = _num(year.min_attendance_pct) if year else 75.0
    cohorts = low_attendance_cohorts(db, inst, today - timedelta(days=min(days, 90) - 1), today, floor)
    for cohort in cohorts[:2]:
        alerts.append({"key": f"low_attendance_{cohort['batch_id']}", "tone": "amber", "text": f"{cohort['name']} attendance is {cohort['rate']}%, below {floor:g}%", "href": "/academics/attendance", "weight": 2})
    alerts.sort(key=lambda a: -a["weight"])

    return {
        "as_of": today.isoformat(), "days": days, "currency": currency, "overview": extra.build(db, inst, hostel, period or f"{days}d", days),
        "kpis": {
            "active_students": students, "active_staff": staff, "campus_attendance_pct": att_rate,
            "fee_collection_rate": _pct(collected, assessed), "total_collected": collected, "pending_approvals": len(pending),
        },
        "charts": {
            "admissions_funnel": [{"label": k.replace("_", " ").title(), "value": v} for k, v in stage_counts.items()],
            "collection_trend": campus_metrics.collection_trend(db, inst, min(days, 90)),
            "hostel_utilization": [{"label": k.title(), "value": v} for k, v in hostel.items()],
            "transport_utilization": [{"label": k.title(), "value": v} for k, v in transport.items()],
            "attendance_trend": att_points,
        },
        "top_approvals": pending[:5],
        "top_alerts": [{k: v for k, v in a.items() if k != "weight"} for a in alerts[:5]],
    }
