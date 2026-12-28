"""A guardian's consent on a hostel gate pass. It writes the same fields the warden reads."""
from datetime import datetime, timezone

from fastapi import HTTPException

from app.models.campus_hostel import CampusHostelPass
from app.models.institution import Institution
from app.services import campus_hostel, institution_service as institution_svc
from app.services.parent_guard import refuse_view_as


def passes(db, child):
    rows = (db.query(CampusHostelPass).filter_by(institution_id=child.institution.id, member_id=child.member.id)
            .order_by(CampusHostelPass.leaves_at.desc()).limit(50))
    return [campus_hostel.pass_dict(db, r) for r in rows]


def consent(db, child, pass_id, data):
    refuse_view_as(child.parent)
    if not child.link.can_approve_gate_pass:
        raise HTTPException(403, "The campus has not allowed you to approve gate passes for this student.")
    # Same lock the gate takes, so a decline cannot race the student walking out.
    db.query(Institution).filter_by(id=child.institution.id).with_for_update().one()
    row = (db.query(CampusHostelPass).populate_existing()
           .filter_by(id=pass_id, institution_id=child.institution.id, member_id=child.member.id).first())
    if not row:
        raise HTTPException(404, "Gate pass not found.")
    if row.status not in ("pending", "approved"):
        raise HTTPException(409, "This gate pass can no longer be changed.")
    if institution_svc.utc(row.returns_at) <= datetime.now(timezone.utc):
        raise HTTPException(409, "This gate pass has expired.")
    if row.guardian_decision == "DECLINED" and row.guardian_verified_by != child.parent.id:
        raise HTTPException(409, "Another guardian has declined this gate pass.")
    agreed = data.decision == "VERIFIED"
    row.guardian_decision, row.guardian_decision_reason = data.decision, "" if agreed else data.reason
    row.guardian_verified, row.guardian_verified_by, row.guardian_verified_at = agreed, child.parent.id, datetime.now(timezone.utc)
    institution_svc.audit(db, child.institution.id, child.parent, "hostel.pass_guardian_verified" if agreed else "hostel.pass_guardian_declined", f"#{row.id}")
    institution_svc.save(db)
    return campus_hostel.pass_dict(db, row)
