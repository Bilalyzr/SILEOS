"""Notices, authorised pickup people and notification preferences."""
from datetime import datetime, timezone

from fastapi import HTTPException

from app.models.campus_parent import ParentNoticeAck, ParentNotificationPrefs, ParentPickupPerson
from app.models.campus_pilot import CampusAnnouncement
from app.models.campus_student import CampusNotice
from app.schemas.parent import PrefsIn
from app.services import campus_admin_notices, campus_teacher_profile, institution_service as institution_svc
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
             "attachment_file": r.attachment_url[7:] if (r.attachment_url or "").startswith("notice:") else None,
             "acknowledged_at": acked[r.id].isoformat() if r.id in acked else None} for r in rows]


def class_notices(db, child):
    """What the child's own class teachers posted. Copies of campus notices are left to the circulars list."""
    batch_ids = campus_admin_notices.student_batch_ids(db, child.member.id)
    if not batch_ids:
        return []
    mirrored = {i for ids, in db.query(CampusNotice.mirror_ids).filter_by(institution_id=child.institution.id) for i in (ids or [])}
    rows = (db.query(CampusAnnouncement)
            .filter(CampusAnnouncement.institution_id == child.institution.id, CampusAnnouncement.batch_id.in_(batch_ids))
            .order_by(CampusAnnouncement.id.desc()).limit(100))
    return [{"id": r.id, "title": r.title, "body": r.body, "priority": r.priority,
             "published_at": r.created_at.isoformat() if r.created_at else None,
             "attachment_url": r.attachment_url if (r.attachment_url or "").startswith("https://") else None}
            for r in rows if r.id not in mirrored][:30]


def acknowledge(db, child, notice_id):
    refuse_view_as(child.parent)  # a read confirmation must be the parent's own
    if notice_id not in {r.id for r in _notice_rows(db, child)}:
        raise HTTPException(404, "Notice not found.")
    if not db.query(ParentNoticeAck.id).filter_by(notice_id=notice_id, parent_user_id=child.parent.id).first():
        db.add(ParentNoticeAck(notice_id=notice_id, parent_user_id=child.parent.id))
        institution_svc.save(db)
    return {"notice_id": notice_id, "acknowledged": True}


def attachment(db, child, notice_id):
    """An uploaded circular file, served only for a notice this parent can read."""
    row = next((r for r in _notice_rows(db, child) if r.id == notice_id), None)
    stored = (row.attachment_url or "") if row else ""
    match = campus_teacher_profile.NOTICE_NAME.match(stored[7:]) if stored.startswith("notice:") else None
    if not match:
        raise HTTPException(404, "File not found.")
    path = campus_teacher_profile._notice_dir(child.institution.id) / stored[7:]
    if not path.is_file():
        raise HTTPException(404, "File not found.")
    return path, campus_teacher_profile.MEDIA[match.group(2)], stored[7:]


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
    return PrefsIn(**{k: v for k, v in ((row.prefs or {}) if row else {}).items() if k in PrefsIn.model_fields}).model_dump()


def save_prefs(db, parent, data):
    row = db.query(ParentNotificationPrefs).filter_by(parent_user_id=parent.id).first()
    if not row:
        row = ParentNotificationPrefs(parent_user_id=parent.id)
        db.add(row)
    row.prefs = {**(row.prefs or {}), **data.model_dump()}  # keeps the alternate phone stored beside them
    institution_svc.save(db)
    return data.model_dump()
