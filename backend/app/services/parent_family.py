"""Notices, authorised pickup people and notification preferences."""
from datetime import datetime, timezone

from fastapi import HTTPException

from app.models.campus_parent import ParentNoticeAck, ParentNotificationPrefs, ParentPickupPerson
from app.models.campus_student import CampusNotice
from app.schemas.parent import PrefsIn
from app.services import campus_admin_notices, institution_service as institution_svc
from app.services.parent_guard import refuse_view_as

MAX_PICKUP = 5


def _visible(notice, batch_ids, now):
    if notice.archived_at or (notice.expires_at and institution_svc.utc(notice.expires_at) <= now):
        return False
    if notice.target_scope not in ("ALL", "BATCH", "PROGRAM"):
        return False
    if notice.target_roles and "parent" not in notice.target_roles:
        return False
    return not notice.target_batch_ids or bool(set(notice.target_batch_ids) & set(batch_ids))


def _notice_rows(db, child):
    batch_ids = campus_admin_notices.student_batch_ids(db, child.member.id)
    now = datetime.now(timezone.utc)
    rows = (db.query(CampusNotice).filter_by(institution_id=child.institution.id)
            .order_by(CampusNotice.pinned.desc(), CampusNotice.published_at.desc()).limit(200))
    return [r for r in rows if _visible(r, batch_ids, now)]


def notices(db, child):
    rows = _notice_rows(db, child)
    acked = dict(db.query(ParentNoticeAck.notice_id, ParentNoticeAck.acknowledged_at)
                 .filter(ParentNoticeAck.parent_user_id == child.parent.id, ParentNoticeAck.notice_id.in_([r.id for r in rows])))
    return [{"id": r.id, "title": r.title, "body": r.body, "category": r.category, "priority": r.priority, "pinned": bool(r.pinned),
             "published_at": r.published_at.isoformat() if r.published_at else None,
             "attachment_url": r.attachment_url if (r.attachment_url or "").startswith("https://") else None,
             "acknowledged_at": acked[r.id].isoformat() if r.id in acked else None} for r in rows]


def acknowledge(db, child, notice_id):
    if notice_id not in {r.id for r in _notice_rows(db, child)}:
        raise HTTPException(404, "Notice not found.")
    if not db.query(ParentNoticeAck.id).filter_by(notice_id=notice_id, parent_user_id=child.parent.id).first():
        db.add(ParentNoticeAck(notice_id=notice_id, parent_user_id=child.parent.id))
        institution_svc.save(db)
    return {"notice_id": notice_id, "acknowledged": True}


def pickup_dict(r):
    return {"id": r.id, "full_name": r.full_name, "relation": r.relation, "phone": r.phone, "id_proof_type": r.id_proof_type,
            "id_proof_last4": r.id_proof_last4, "photo_url": r.photo_url, "status": r.status}


def _mine(db, child):
    return db.query(ParentPickupPerson).filter_by(institution_id=child.institution.id, parent_user_id=child.parent.id, student_user_id=child.student.id)


def pickup_list(db, child):
    return [pickup_dict(r) for r in _mine(db, child).order_by(ParentPickupPerson.id)]


def _may_release(child):
    refuse_view_as(child.parent)
    if not child.link.can_approve_gate_pass:
        raise HTTPException(403, "The campus has not allowed you to authorise who collects this student.")


def pickup_add(db, child, data):
    _may_release(child)
    if _mine(db, child).filter_by(status="ACTIVE").count() >= MAX_PICKUP:
        raise HTTPException(409, f"You can authorise up to {MAX_PICKUP} people.")
    row = ParentPickupPerson(institution_id=child.institution.id, parent_user_id=child.parent.id, student_user_id=child.student.id,
                             status="ACTIVE", **data.model_dump())
    db.add(row)
    db.flush()
    institution_svc.audit(db, child.institution.id, child.parent, "parent.pickup_added", f"#{row.id} for student {child.student.id}")
    institution_svc.save(db)
    return pickup_dict(row)


def pickup_deactivate(db, child, person_id):
    refuse_view_as(child.parent)
    row = _mine(db, child).filter_by(id=person_id).first()
    if not row:
        raise HTTPException(404, "Person not found.")
    row.status = "INACTIVE"
    institution_svc.audit(db, child.institution.id, child.parent, "parent.pickup_removed", f"#{row.id}")
    institution_svc.save(db)
    return pickup_dict(row)


def get_prefs(db, parent):
    row = db.query(ParentNotificationPrefs).filter_by(parent_user_id=parent.id).first()
    return PrefsIn(**(row.prefs if row else {})).model_dump()


def save_prefs(db, parent, data):
    row = db.query(ParentNotificationPrefs).filter_by(parent_user_id=parent.id).first()
    if not row:
        row = ParentNotificationPrefs(parent_user_id=parent.id)
        db.add(row)
    row.prefs = data.model_dump()
    institution_svc.save(db)
    return row.prefs
