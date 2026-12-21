"""Campus notices and circulars (Phase A4): publish to an audience, pin, unpublish (archive) and expiry.

Students read `campus_notices` directly and filter by audience. Teachers read class announcements, so a notice for
teachers is mirrored into `campus_announcements` (one per target batch, or one for the whole campus) and the mirror
is removed when the notice is unpublished or lapses.
"""
from datetime import datetime, timezone

from fastapi import HTTPException

from app.models.campus_pilot import CampusAnnouncement, CampusNoticeRead
from app.models.campus_student import CampusNotice
from app.models.institution import InstitutionBatch, InstitutionBatchMember
from app.services import institution_service as institution_svc
from app.services.campus_admin_common import admin_scope

ROLES = ("student", "teacher", "parent", "finance", "warden", "transport", "manager", "admin")


def _iso(v):
    return institution_svc.utc(v).isoformat() if v else None


def notice_dict(n, now=None):
    now = now or datetime.now(timezone.utc)
    expired = bool(n.expires_at and institution_svc.utc(n.expires_at) <= now)
    state = "ARCHIVED" if n.archived_at else ("EXPIRED" if expired else "ACTIVE")
    return {"id": n.id, "title": n.title, "body": n.body, "category": n.category, "priority": n.priority, "pinned": bool(n.pinned), "state": state,
            "target_roles": list(n.target_roles or []), "target_batch_ids": list(n.target_batch_ids or []),
            "audience": "Specific batches" if n.target_batch_ids else ("Specific roles" if n.target_roles else "All campus"),
            "published_at": _iso(n.published_at), "expires_at": _iso(n.expires_at), "archived_at": _iso(n.archived_at), "attachment_url": n.attachment_url}


def visible_to_student(n, batch_ids, now=None) -> bool:
    """Whether a student in `batch_ids` should see this notice."""
    now = now or datetime.now(timezone.utc)
    if n.archived_at or (n.expires_at and institution_svc.utc(n.expires_at) <= now):
        return False
    if n.target_roles and "student" not in n.target_roles:
        return False
    return not n.target_batch_ids or bool(set(n.target_batch_ids) & set(batch_ids))


def student_batch_ids(db, member_id) -> list[int]:
    return [b for (b,) in db.query(InstitutionBatchMember.batch_id).filter_by(member_id=member_id)]


def _drop_mirrors(db, n):
    ids = list(n.mirror_ids or [])
    if ids:
        db.query(CampusNoticeRead).filter(CampusNoticeRead.announcement_id.in_(ids)).delete(synchronize_session=False)
        db.query(CampusAnnouncement).filter(CampusAnnouncement.id.in_(ids)).delete(synchronize_session=False)
    n.mirror_ids = []


def _mirror(db, inst, user, n):
    if n.target_roles and "teacher" not in n.target_roles:
        return
    targets = n.target_batch_ids or [None]
    made = []
    for batch_id in targets:
        row = CampusAnnouncement(institution_id=inst.id, batch_id=batch_id, title=n.title, body=n.body, priority=n.priority, attachment_url=n.attachment_url, created_by=user.id)
        db.add(row)
        db.flush()
        made.append(row.id)
    n.mirror_ids = made


def sweep_expired(db, inst):
    """Archive what has lapsed so it leaves the teachers' announcements too."""
    now = datetime.now(timezone.utc)
    for n in db.query(CampusNotice).filter(CampusNotice.institution_id == inst.id, CampusNotice.archived_at.is_(None), CampusNotice.expires_at.isnot(None), CampusNotice.expires_at <= now):
        n.archived_at = now
        _drop_mirrors(db, n)


def list_notices(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    sweep_expired(db, inst)
    institution_svc.save(db)
    rows = db.query(CampusNotice).filter_by(institution_id=inst.id).order_by(CampusNotice.pinned.desc(), CampusNotice.id.desc()).limit(300).all()
    return [notice_dict(n) for n in rows]


def publish_notice(db, institution_id, user, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    bad = [r for r in data.target_roles if r not in ROLES]
    if bad:
        raise HTTPException(422, f"Unknown target role: {bad[0]}.")
    batches = set(data.target_batch_ids)
    if batches and db.query(InstitutionBatch.id).filter(InstitutionBatch.institution_id == inst.id, InstitutionBatch.id.in_(batches)).count() != len(batches):
        raise HTTPException(422, "A target batch does not belong to this campus.")
    expires = None
    if data.expires_at:
        try:
            expires = datetime.fromisoformat(data.expires_at.replace("Z", "+00:00"))
        except ValueError:
            raise HTTPException(422, "expires_at must be an ISO date or date-time.")
        if institution_svc.utc(expires) <= datetime.now(timezone.utc):
            raise HTTPException(422, "The expiry must be in the future.")
    n = CampusNotice(institution_id=inst.id, title=data.title, body=data.body, category=data.category, priority=data.priority,
                     target_scope="BATCH" if batches else "ALL", attachment_url=data.attachment_url, target_roles=list(data.target_roles),
                     target_batch_ids=sorted(batches), published_by=user.id, expires_at=expires, pinned=False)
    db.add(n)
    db.flush()
    _mirror(db, inst, user, n)
    institution_svc.audit(db, inst.id, user, "admin.notice_published", data.title[:80])
    institution_svc.save(db)
    return notice_dict(n)


def _get(db, inst, notice_id):
    n = db.query(CampusNotice).filter_by(id=notice_id, institution_id=inst.id).first()
    if not n:
        raise HTTPException(404, "Notice not found.")
    return n


def set_pinned(db, institution_id, user, notice_id, pinned):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    n = _get(db, inst, notice_id)
    if n.archived_at:
        raise HTTPException(409, "An unpublished notice cannot be pinned.")
    n.pinned = bool(pinned)
    institution_svc.audit(db, inst.id, user, "admin.notice_pinned" if pinned else "admin.notice_unpinned", n.title[:80])
    institution_svc.save(db)
    return notice_dict(n)


def unpublish(db, institution_id, user, notice_id):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    n = _get(db, inst, notice_id)
    if n.archived_at:
        raise HTTPException(409, "This notice is already unpublished.")
    n.archived_at, n.pinned = datetime.now(timezone.utc), False
    _drop_mirrors(db, n)
    institution_svc.audit(db, inst.id, user, "admin.notice_unpublished", n.title[:80])
    institution_svc.save(db)
    return notice_dict(n)
