"""Teacher profile and workload, leave with substitute handover, and batch class notices."""
import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import BinaryIO, List

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.campus_operations import CampusLearningCourse
from app.models.campus_pilot import CampusEvent
from app.models.campus_pilot import CampusAnnouncement
from app.models.campus_teacher_ops import CampusLeaveHandover, CampusStaffProfile
from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.user import User
from app.services import campus_staff as staff_svc
from app.services import institution_service as institution_svc
from app.services.campus_teacher_courses import MAX_BYTES, MEDIA, _kind
from app.services.campus_teacher_roster import batch_ids_for, names, require_batch, scope

NOTICE_NAME = re.compile(r"^([0-9a-f]{32})\.(pdf|pptx|ppt|mp4|webm|png|jpg)$")
PRIORITIES = ("NORMAL", "IMPORTANT", "URGENT")
PHONE = re.compile(r"^[0-9+()\-\s]{6,30}$")


def _utc(v):
    return v if v is None or v.tzinfo else v.replace(tzinfo=timezone.utc)


# ---------------------------------------------------------------- profile


def _profile_row(db, institution, member) -> CampusStaffProfile:
    row = db.get(CampusStaffProfile, member.id)
    if row is None:
        row = CampusStaffProfile(member_id=member.id, institution_id=institution.id, employee_id=f"EMP-{member.id:04d}", designation="Faculty")
        db.add(row)
        db.flush()
    return row


def profile(db: Session, institution_id: int, user) -> dict:
    institution, member = scope(db, institution_id, user)
    institution_svc.require_staff_record(member)
    row = _profile_row(db, institution, member)
    account = db.get(User, member.user_id)
    ids = batch_ids_for(db, institution, member)
    courses = db.query(CampusLearningCourse).filter(CampusLearningCourse.institution_id == institution.id,
                                                    CampusLearningCourse.batch_id.in_(ids or [0])).order_by(CampusLearningCourse.title).all()
    bnames = {b.id: b.name for b in db.query(InstitutionBatch).filter(InstitutionBatch.id.in_(ids or [0]))}
    now = datetime.now(timezone.utc)
    week_start = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    events = db.query(CampusEvent).filter(CampusEvent.institution_id == institution.id, CampusEvent.teacher_id == member.id,
                                          CampusEvent.kind == "class", CampusEvent.starts_at >= week_start,
                                          CampusEvent.starts_at < week_start + timedelta(days=7)).all()
    hours = round(sum((_utc(e.ends_at) - _utc(e.starts_at)).total_seconds() for e in events) / 3600, 1)
    institution_svc.save(db)
    return {"member_id": member.id, "name": account.display_name, "email": account.user_email, "role": member.role, "department": member.department,
            "employee_id": row.employee_id, "designation": row.designation, "phone": row.phone, "office_hours": row.office_hours,
            "notifications": {"email": row.notify_email, "push": row.notify_push, "digest": row.notify_digest},
            "workload": {"course_count": len(courses), "batch_count": len(ids), "weekly_hours": hours, "weekly_classes": len(events),
                         "courses": [{"id": c.id, "title": c.title, "batch_name": bnames.get(c.batch_id, "")} for c in courses]}}


def update_profile(db: Session, institution_id: int, user, data: dict) -> dict:
    institution, member = scope(db, institution_id, user)
    institution_svc.require_staff_record(member)
    row = _profile_row(db, institution, member)
    if data.get("phone") is not None:
        phone = data["phone"].strip()
        if phone and not PHONE.match(phone):
            raise HTTPException(422, "Enter a valid phone number.")
        row.phone = phone
    if data.get("office_hours") is not None:
        row.office_hours = data["office_hours"].strip()[:200]
    for key, col in (("notify_email", "notify_email"), ("notify_push", "notify_push"), ("notify_digest", "notify_digest")):
        if data.get(key) is not None:
            setattr(row, col, bool(data[key]))
    institution_svc.save(db)
    return profile(db, institution_id, user)


# ---------------------------------------------------------------- leave handover


def leave_slots(db: Session, institution_id: int, user, starts_on, ends_on) -> List[dict]:
    """Classes the teacher would miss in the range, each with the colleagues free to cover it."""
    institution, member = scope(db, institution_id, user)
    institution_svc.require_staff_record(member)
    if ends_on < starts_on or (ends_on - starts_on).days >= 60:
        raise HTTPException(422, "Choose a valid date range of at most 60 days.")
    teachers = (db.query(InstitutionMember, User).join(User, User.id == InstitutionMember.user_id)
                .filter(InstitutionMember.institution_id == institution.id, InstitutionMember.status == "active", InstitutionMember.role == "teacher",
                        User.is_active.is_(True)).order_by(User.display_name).all())
    bnames = {b.id: b.name for b in db.query(InstitutionBatch).filter_by(institution_id=institution.id)}
    out = []
    for event in staff_svc._events_in_range(db, institution, member.id, starts_on, ends_on):
        busy = staff_svc._busy_member_ids(db, institution, event) | {member.id}
        out.append({"event_id": event.id, "title": event.title, "batch_name": bnames.get(event.batch_id, ""), "room": event.room,
                    "starts_at": _utc(event.starts_at).isoformat(), "ends_at": _utc(event.ends_at).isoformat(),
                    "candidates": [{"member_id": m.id, "name": u.display_name} for m, u in teachers if m.id not in busy]})
    return out


def apply_leave(db: Session, institution_id: int, user, data, handovers: List[dict]) -> dict:
    institution, member = scope(db, institution_id, user)
    institution_svc.require_staff_record(member)
    slots = {s["event_id"]: s for s in leave_slots(db, institution_id, user, data.starts_on, data.ends_on)}
    picks = {}
    for h in handovers:
        slot = slots.get(h["event_id"])
        if slot is None:
            raise HTTPException(422, "A chosen class is not in your leave period.")
        if h["member_id"] not in {c["member_id"] for c in slot["candidates"]}:
            raise HTTPException(422, f"That colleague is not free for {slot['title']}.")
        picks[h["event_id"]] = h["member_id"]
    leave = staff_svc.create_leave(db, institution_id, user, data)
    for event_id, mid in picks.items():
        db.add(CampusLeaveHandover(leave_id=leave["id"], event_id=event_id, proposed_member_id=mid))
    institution_svc.save(db)
    return {**leave, "handover_count": len(picks), "classes_affected": len(slots)}


# ---------------------------------------------------------------- notices


def _notice_out(n: CampusAnnouncement, bnames) -> dict:
    return {"id": n.id, "title": n.title, "body": n.body, "priority": n.priority or "NORMAL", "batch_id": n.batch_id,
            "batch_name": bnames.get(n.batch_id, ""), "course_id": n.course_id, "attachment_url": n.attachment_url,
            "published_at": n.created_at.isoformat() if n.created_at else None}


def list_notices(db: Session, institution_id: int, user) -> List[dict]:
    institution, member = scope(db, institution_id, user)
    q = db.query(CampusAnnouncement).filter(CampusAnnouncement.institution_id == institution.id, CampusAnnouncement.batch_id.isnot(None))
    if member.role == "teacher":
        q = q.filter(CampusAnnouncement.created_by == user.id)
    bnames = {b.id: b.name for b in db.query(InstitutionBatch).filter_by(institution_id=institution.id)}
    return [_notice_out(n, bnames) for n in q.order_by(CampusAnnouncement.id.desc()).limit(100)]


def post_notice(db: Session, institution_id: int, user, data: dict) -> dict:
    """A class notice is a batch announcement: students read it in their notices feed (`/pilot/announcements`)."""
    institution, member = scope(db, institution_id, user)
    batch = require_batch(db, institution, member, data["batch_id"])
    if data.get("course_id"):
        course = db.get(CampusLearningCourse, data["course_id"])
        if not course or course.institution_id != institution.id or course.batch_id != batch.id:
            raise HTTPException(422, "That course does not belong to the batch.")
    if data["priority"] not in PRIORITIES:
        raise HTTPException(422, "Priority must be NORMAL, IMPORTANT or URGENT.")
    att = (data.get("attachment") or "").strip() or None
    if att and not ((att.startswith("https://") and len(att) <= 500) or (att.startswith("notice:") and NOTICE_NAME.match(att[7:]))):
        raise HTTPException(422, "Attach an uploaded file or an https link.")
    row = CampusAnnouncement(institution_id=institution.id, batch_id=batch.id, title=data["title"].strip(), body=data["body"].strip(),
                             priority=data["priority"], course_id=data.get("course_id"), attachment_url=att, created_by=user.id)
    db.add(row)
    institution_svc.audit(db, institution.id, user, "announcement.created", row.title)
    institution_svc.save(db)
    db.refresh(row)
    return _notice_out(row, {batch.id: batch.name})


def _notice_dir(institution_id: int) -> Path:
    path = Path(get_settings().UPLOAD_DIR) / "notice-files" / str(institution_id)
    path.mkdir(parents=True, exist_ok=True)
    return path


def upload_attachment(db: Session, institution_id: int, user, stream: BinaryIO) -> dict:
    institution, _ = scope(db, institution_id, user)
    data = stream.read(MAX_BYTES + 1)
    if not data:
        raise HTTPException(422, "The file is empty.")
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "The file is larger than 25 MB.")
    kind = _kind(data)
    if not kind:
        raise HTTPException(415, "Upload a PDF, PowerPoint, MP4/WebM video, PNG or JPG file.")
    name = f"{uuid.uuid4().hex}.{kind}"
    (_notice_dir(institution.id) / name).write_bytes(data)
    return {"attachment": f"notice:{name}", "name": name, "size": len(data)}


def open_attachment(db: Session, institution_id: int, user, name: str):
    """Staff open any notice file of their campus; a student only one posted to a batch they sit in."""
    m = NOTICE_NAME.match(name)
    if not m:
        raise HTTPException(404, "File not found.")
    institution, member = institution_svc.scope(db, institution_id, user, institution_svc.STAFF + ("student",))
    path = _notice_dir(institution.id) / name
    if not path.is_file():
        raise HTTPException(404, "File not found.")
    if member.role == "student":
        notice = db.query(CampusAnnouncement).filter_by(institution_id=institution.id, attachment_url=f"notice:{name}").first()
        mine = {r[0] for r in db.query(InstitutionBatchMember.batch_id).filter_by(member_id=member.id)}
        if not notice or (notice.batch_id and notice.batch_id not in mine):
            raise HTTPException(404, "File not found.")
    return path, MEDIA[m.group(2)]
