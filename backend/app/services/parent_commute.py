"""The child's bus pass details, and the stop-change or cancellation requests a guardian sends the transport desk."""
from fastapi import HTTPException

from app.models.campus_transport import CampusTransportAssignment, CampusTransportRoute
from app.models.campus_transport_fleet import CampusTransportStaff
from app.models.campus_transport_rider_requests import CampusTransportRiderRequest
from app.models.institution import InstitutionMember
from app.services import institution_service as institution_svc


def _active(db, child):
    return (db.query(CampusTransportAssignment)
            .filter_by(institution_id=child.institution.id, member_id=child.member.id, status="active").first())


def pass_details(db, child):
    """Extra fields for the route card and the digital pass; None when the child does not ride."""
    row = _active(db, child)
    if not row:
        return None
    route = db.get(CampusTransportRoute, row.route_id)
    attendant = db.get(CampusTransportStaff, route.attendant_id) if route.attendant_id else None
    return {"pass_number": row.pass_number, "shift": row.shift, "valid_to": row.valid_to.isoformat() if row.valid_to else None,
            "started_on": row.started_on.isoformat(), "route_code": route.route_code,
            "attendant": {"name": attendant.name, "phone": attendant.phone} if attendant else None}


def _dict(r):
    return {"id": r.id, "request_type": r.request_type, "note": r.note, "status": r.status, "reply": r.resolution_note or "",
            "created_at": r.created_at.isoformat() if r.created_at else None}


def requests(db, child):
    rows = (db.query(CampusTransportRiderRequest).filter_by(institution_id=child.institution.id, member_id=child.member.id)
            .order_by(CampusTransportRiderRequest.id.desc()).limit(20))
    return [_dict(r) for r in rows]


def create(db, child, data):
    db.query(InstitutionMember).filter_by(id=child.member.id).with_for_update().one()  # one open request at a time
    if not _active(db, child):
        raise HTTPException(409, "No active bus allocation to change.")
    if any(r["status"] == "pending" and r["request_type"] == data.request_type for r in requests(db, child)):
        raise HTTPException(409, "A request of this kind is already waiting for the transport desk.")
    name = child.parent.display_name or "parent"
    row = CampusTransportRiderRequest(institution_id=child.institution.id, member_id=child.member.id, request_type=data.request_type,
                                      note=f"{data.note}\n(Submitted by parent: {name})")
    db.add(row)
    db.flush()
    institution_svc.audit(db, child.institution.id, child.parent, "parent.transport_request", f"#{row.id} {data.request_type}")
    institution_svc.save(db)
    db.refresh(row)
    return _dict(row)
