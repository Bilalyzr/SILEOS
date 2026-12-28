"""Hostel and transport reads for one linked child."""
from app.models.campus_hostel import CampusHostelRollCall, CampusHostelRollCallEntry
from app.models.campus_transport_fleet import CampusTransportTripIncident, CampusTransportTripLog
from app.services import campus_hostel, campus_hostel_mess, campus_transport, parent_commute
from app.services.parent_academics import local_now

DELAY_TYPES = ("TRAFFIC_DELAY", "BREAKDOWN", "ACCIDENT", "ROUTE_DEVIATION")  # staff-only behaviour reports are left out


def hostel(db, child):
    iid, parent, student = child.institution.id, child.parent, child.student.id
    out = dict(campus_hostel.me(db, iid, parent, student))
    calls = (db.query(CampusHostelRollCall, CampusHostelRollCallEntry)
             .join(CampusHostelRollCallEntry, CampusHostelRollCallEntry.roll_call_id == CampusHostelRollCall.id)
             .filter(CampusHostelRollCallEntry.member_id == child.member.id)
             .order_by(CampusHostelRollCall.call_date.desc(), CampusHostelRollCall.id.desc()).limit(14))
    out["roll_calls"] = [{"date": c.call_date.isoformat(), "session": c.session_type, "status": e.status} for c, e in calls]
    out["mess"] = campus_hostel_mess.my_mess(db, iid, parent, student) if out.get("resident") else None
    out["can_approve_gate_pass"] = bool(child.link.can_approve_gate_pass)
    return out


def incidents(db, child, route_id):
    rows = (db.query(CampusTransportTripIncident)
            .filter(CampusTransportTripIncident.institution_id == child.institution.id, CampusTransportTripIncident.route_id == route_id,
                    CampusTransportTripIncident.incident_type.in_(DELAY_TYPES), CampusTransportTripIncident.resolved_at.is_(None))
            .order_by(CampusTransportTripIncident.created_at.desc()).limit(10))
    out = [{"id": r.id, "type": r.incident_type, "severity": r.severity, "created_at": r.created_at.isoformat() if r.created_at else None} for r in rows]
    # The desk can also mark today's trip delayed or cancelled without logging an incident.
    reported = {r.trip_id for r in rows}
    trips = db.query(CampusTransportTripLog).filter(
        CampusTransportTripLog.institution_id == child.institution.id, CampusTransportTripLog.route_id == route_id,
        CampusTransportTripLog.trip_date == local_now(child).date(), CampusTransportTripLog.status.in_(("DELAYED", "CANCELLED")))
    out += [{"id": -t.id, "type": f"{t.shift}_TRIP_{t.status}", "severity": "", "created_at": None} for t in trips if t.id not in reported]
    return out


def transport(db, child):
    out = dict(campus_transport.me(db, child.institution.id, child.parent, child.student.id))
    route = out.get("route")
    out["incidents"] = incidents(db, child, route["id"]) if route else []
    out["pass"] = parent_commute.pass_details(db, child)
    return out
