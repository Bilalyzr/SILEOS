"""Cross-department oversight (Phase A4): a compact live health card each for Finance, Hostel and Transport."""
from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy import func

from app.models.campus_transport import CampusTransportAssignment, CampusTransportRoute
from app.models.campus_transport_fleet import CampusTransportVehicle, CampusTransportVehicleDocument
from app.services import campus_admin_approvals, campus_hostel_dashboard, tuition_service
from app.services.campus_admin_common import admin_scope


def _stat(label, value, tone="neutral"):
    return {"label": label, "value": value, "tone": tone}


def finance(db, inst, user):
    overdue = assessed = paid = 0.0
    accounts = 0
    currency = "INR"
    try:
        summary = tuition_service.summary(db, inst.id, user)
        totals = summary.get("totals") or {}
        overdue, assessed, paid = float(totals.get("overdue") or 0), float(totals.get("assessed") or 0), float(totals.get("paid") or 0)
        accounts = int((summary.get("accounts") or {}).get("overdue") or 0)
        currency = summary.get("currency") or "INR"
    except HTTPException as error:
        if error.status_code != 409:
            raise
    waiting = sum(1 for i in campus_admin_approvals.collect(db, inst) if i["module"] == "Finance")
    rate = round(100 * paid / assessed, 1) if assessed else 0.0
    alerts = []
    if overdue > 0:
        alerts.append(f"{currency} {overdue:,.0f} overdue across {accounts} account(s)")
    if waiting:
        alerts.append(f"{waiting} finance approval(s) waiting for you")
    return {"key": "finance", "title": "Finance", "href": "/finance/dashboard", "healthy": not alerts, "alerts": alerts,
            "stats": [_stat("Collected", f"{rate}%"), _stat("Overdue accounts", accounts, "bad" if accounts else "good"), _stat("Awaiting approval", waiting, "warn" if waiting else "good")]}


def hostel(db, inst, user):
    dash = campus_hostel_dashboard.dashboard(db, inst.id, user, 7)
    occ = dash["occupancy"]
    occupied, available, maintenance = int(occ.get("occupied") or 0), int(occ.get("available") or 0), int(occ.get("maintenance") or 0)
    total = occupied + available + maintenance
    late = int((dash["outings"] or {}).get("overdue") or 0)
    alerts = [f"{late} student(s) not back after the time on their gate pass"] if late else []
    return {"key": "hostel", "title": "Hostel", "href": "/hostel/dashboard", "healthy": not alerts, "alerts": alerts,
            "stats": [_stat("Bed occupancy", f"{round(100 * occupied / total, 1) if total else 0}%"), _stat("Beds free", available), _stat("Overdue gate passes", late, "bad" if late else "good")]}


def transport(db, inst, today):
    capacity = db.query(func.coalesce(func.sum(CampusTransportRoute.capacity), 0)).filter_by(institution_id=inst.id).scalar() or 0
    riders = db.query(CampusTransportAssignment).filter_by(institution_id=inst.id, status="active").count()
    docs = db.query(CampusTransportVehicleDocument).join(CampusTransportVehicle, CampusTransportVehicle.id == CampusTransportVehicleDocument.vehicle_id).filter(CampusTransportVehicle.institution_id == inst.id)
    expired = docs.filter(CampusTransportVehicleDocument.expires_at < today).count()
    soon = docs.filter(CampusTransportVehicleDocument.expires_at >= today, CampusTransportVehicleDocument.expires_at <= today + timedelta(days=30)).count()
    alerts = []
    if expired:
        alerts.append(f"{expired} vehicle document(s) expired")
    if soon:
        alerts.append(f"{soon} vehicle document(s) expire within 30 days")
    return {"key": "transport", "title": "Transport", "href": "/transport/dashboard", "healthy": not alerts, "alerts": alerts,
            "stats": [_stat("Seats used", f"{round(100 * min(riders, capacity) / capacity, 1) if capacity else 0}%"), _stat("Expired documents", expired, "bad" if expired else "good"), _stat("Expiring in 30 days", soon, "warn" if soon else "good")]}


def build(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    today = tuition_service.local_today(inst)
    return {"as_of": today.isoformat(), "cards": [finance(db, inst, user), hostel(db, inst, user), transport(db, inst, today)]}
