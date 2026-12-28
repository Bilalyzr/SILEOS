"""Message threads between a parent and campus staff about one child. Used by both sides."""
from datetime import datetime, timezone

from fastapi import HTTPException

from app.models.campus_parent import ParentMessage, ParentMessageThread
from app.models.institution import InstitutionMember
from app.models.user import User
from app.services import institution_service as institution_svc
from app.services.parent_guard import child_of, linked_children

# recipient role -> (campus membership roles, module it needs)
RECIPIENTS = {"TEACHER": (("teacher",), None), "HOSTEL": (("warden",), "HOSTEL"),
              "TRANSPORT": (("transport",), "TRANSPORT"), "ADMIN": (("owner", "admin"), None)}


def contacts(db, child):
    out = []
    for kind, (roles, module) in RECIPIENTS.items():
        if module and not child.enabled(module):
            continue
        rows = (db.query(User.id, User.display_name).join(InstitutionMember, InstitutionMember.user_id == User.id)
                .filter(InstitutionMember.institution_id == child.institution.id, InstitutionMember.status == "active",
                        InstitutionMember.role.in_(roles), User.is_active.is_(True)).order_by(User.display_name))
        out += [{"user_id": uid, "name": name, "role": kind} for uid, name in rows]
    return out


def message_dict(m):
    return {"id": m.id, "sender_id": m.sender_user_id, "sender_role": m.sender_role, "body": m.body, "is_read": bool(m.is_read),
            "created_at": institution_svc.utc(m.created_at).isoformat() if m.created_at else None}


def thread_dict(db, t, messages=False):
    names = dict(db.query(User.id, User.display_name).filter(User.id.in_((t.parent_user_id, t.student_user_id, t.recipient_user_id))))
    out = {"id": t.id, "student_id": t.student_user_id, "student_name": names.get(t.student_user_id, ""), "parent_name": names.get(t.parent_user_id, ""),
           "recipient_user_id": t.recipient_user_id, "recipient_name": names.get(t.recipient_user_id, ""), "recipient_role": t.recipient_role,
           "subject": t.subject, "status": t.status, "last_message_at": institution_svc.utc(t.last_message_at).isoformat()}
    if messages:
        out["messages"] = [message_dict(m) for m in db.query(ParentMessage).filter_by(thread_id=t.id).order_by(ParentMessage.id)]
    return out


def append(db, thread, user, sender_role, body):
    now = datetime.now(timezone.utc)
    db.add(ParentMessage(thread_id=thread.id, sender_user_id=user.id, sender_role=sender_role, body=body, is_read=False, created_at=now))
    thread.last_message_at, thread.status = now, "OPEN"


def mark_read(db, thread, reader_id):
    changed = (db.query(ParentMessage).filter(ParentMessage.thread_id == thread.id, ParentMessage.sender_user_id != reader_id,
                                              ParentMessage.is_read.is_(False)).update({"is_read": True}, synchronize_session=False))
    if changed:
        db.commit()


def listing(db, parent):
    linked = {(c.institution.id, c.student.id) for c in linked_children(db, parent) if not c.suspended}
    rows = db.query(ParentMessageThread).filter_by(parent_user_id=parent.id).order_by(ParentMessageThread.last_message_at.desc()).limit(100)
    return [thread_dict(db, t) for t in rows if (t.institution_id, t.student_user_id) in linked]


def create(db, child, data):
    if not any(c["user_id"] == data.recipient_user_id and c["role"] == data.recipient_role for c in contacts(db, child)):
        raise HTTPException(422, "Choose a contact from this student's campus.")
    thread = ParentMessageThread(institution_id=child.institution.id, parent_user_id=child.parent.id, student_user_id=child.student.id,
                                 recipient_user_id=data.recipient_user_id, recipient_role=data.recipient_role, subject=data.subject,
                                 status="OPEN", last_message_at=datetime.now(timezone.utc))
    db.add(thread)
    db.flush()
    append(db, thread, child.parent, "PARENT", data.body)
    institution_svc.save(db)
    return thread_dict(db, thread, messages=True)


def _own(db, parent, thread_id):
    thread = db.query(ParentMessageThread).filter_by(id=thread_id, parent_user_id=parent.id).first()
    if not thread:
        raise HTTPException(404, "Conversation not found.")
    child_of(db, parent, thread.student_user_id, thread.institution_id)  # a revoked link closes the history too
    return thread


def read(db, parent, thread_id):
    thread = _own(db, parent, thread_id)
    if getattr(parent, "_impersonated_by", None) is None:
        mark_read(db, thread, parent.id)
    return thread_dict(db, thread, messages=True)


def reply(db, parent, thread_id, body):
    thread = _own(db, parent, thread_id)
    append(db, thread, parent, "PARENT", body)
    institution_svc.save(db)
    return thread_dict(db, thread, messages=True)


def resolve(db, parent, thread_id):
    thread = _own(db, parent, thread_id)
    thread.status = "RESOLVED"
    institution_svc.save(db)
    return thread_dict(db, thread)
