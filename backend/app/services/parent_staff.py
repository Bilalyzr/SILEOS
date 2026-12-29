"""The campus side of the parent portal: guardian rights, meeting slots and replies to parents."""
from fastapi import HTTPException

from app.models.campus_operations import ParentStudent
from app.models.campus_parent import ParentMessageThread, ParentPickupPerson, PtmSlot
from app.models.institution import InstitutionMember
from app.models.user import User, UserProfile
from app.services import institution_service as institution_svc, parent_messages as messages
from app.services.parent_family import pickup_dict
from app.services.parent_ptm import slot_dict

CONTACT_ROLES = ("owner", "admin", "teacher", "warden", "transport", "manager")
SLOT_ROLES = ("owner", "admin", "teacher")
MANAGERS = ("owner", "admin")


def _link_dict(link, parent_member, student_member, names):
    return {"parent_member_id": parent_member.id, "student_member_id": student_member.id, "parent_name": names.get(parent_member.user_id, ""),
            "student_name": names.get(student_member.user_id, ""), "relation": link.relation, "is_primary_contact": bool(link.is_primary_contact),
            "can_approve_gate_pass": bool(link.can_approve_gate_pass), "can_pay_fees": bool(link.can_pay_fees), "status": link.status}


def links(db, institution_id, user):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.OPERATIONS)
    members = db.query(InstitutionMember).filter(InstitutionMember.institution_id == institution.id, InstitutionMember.status == "active",
                                                 InstitutionMember.role.in_(("parent", "student"))).all()
    parents = {m.user_id: m for m in members if m.role == "parent"}
    students = {m.user_id: m for m in members if m.role == "student"}
    names = dict(db.query(User.id, User.display_name).filter(User.id.in_([*parents, *students])))
    rows = db.query(ParentStudent).filter(ParentStudent.parent_user_id.in_(list(parents)), ParentStudent.status == "ACTIVE")
    emails = dict(db.query(User.id, User.user_email).filter(User.id.in_(list(parents))))
    phones = dict(db.query(UserProfile.user_id, UserProfile.phone).filter(UserProfile.user_id.in_(list(parents))))
    pickups = {}
    for p in db.query(ParentPickupPerson).filter_by(institution_id=institution.id, status="ACTIVE").order_by(ParentPickupPerson.id):
        pickups.setdefault((p.parent_user_id, p.student_user_id), []).append(pickup_dict(p))
    return [{**_link_dict(r, parents[r.parent_user_id], students[r.student_user_id], names),
             "parent_email": emails.get(r.parent_user_id) or "", "parent_phone": phones.get(r.parent_user_id) or "",
             "pickup_persons": pickups.get((r.parent_user_id, r.student_user_id), [])}
            for r in rows if r.student_user_id in students]


def teachers(db, institution_id, user):
    """Whom a meeting slot can be published for: managers choose any teacher, a teacher only themself."""
    institution, member = institution_svc.scope(db, institution_id, user, SLOT_ROLES)
    query = (db.query(User.id, User.display_name).join(InstitutionMember, InstitutionMember.user_id == User.id)
             .filter(InstitutionMember.institution_id == institution.id, InstitutionMember.role == "teacher",
                     InstitutionMember.status == "active").order_by(User.display_name))
    if member.role not in MANAGERS:
        query = query.filter(User.id == user.id)
    return [{"user_id": uid, "name": name or "Teacher"} for uid, name in query]


def set_flags(db, institution_id, user, parent_member_id, student_member_id, data):
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.OPERATIONS, lock=True)
    parent = db.query(InstitutionMember).filter_by(id=parent_member_id, institution_id=institution.id, role="parent").first()
    student = db.query(InstitutionMember).filter_by(id=student_member_id, institution_id=institution.id, role="student").first()
    link = db.query(ParentStudent).filter_by(parent_user_id=parent.user_id, student_user_id=student.user_id, status="ACTIVE").first() \
        if parent and student else None
    if not link:
        raise HTTPException(404, "Guardian link not found.")
    for key, value in data.model_dump().items():
        setattr(link, key, value)
    institution_svc.audit(db, institution.id, user, "member.guardian_rights",
                          f"parent {parent.user_id} student {student.user_id} gate_pass={data.can_approve_gate_pass} fees={data.can_pay_fees}")
    institution_svc.save(db)
    names = dict(db.query(User.id, User.display_name).filter(User.id.in_((parent.user_id, student.user_id))))
    return _link_dict(link, parent, student, names)


def slots(db, institution_id, user):
    institution, member = institution_svc.scope(db, institution_id, user, SLOT_ROLES)
    query = db.query(PtmSlot).filter_by(institution_id=institution.id)
    if member.role not in MANAGERS:
        query = query.filter_by(teacher_user_id=user.id)
    return [slot_dict(r, mine=True) for r in query.order_by(PtmSlot.day.desc(), PtmSlot.start_time).limit(200)]


def create_slot(db, institution_id, user, data):
    institution, member = institution_svc.scope(db, institution_id, user, SLOT_ROLES, lock=True)
    teacher_id = data.teacher_user_id or user.id
    if member.role not in MANAGERS and teacher_id != user.id:
        raise HTTPException(403, "Teachers publish their own slots only.")
    if not db.query(InstitutionMember.id).filter_by(institution_id=institution.id, user_id=teacher_id, role="teacher", status="active").first():
        raise HTTPException(422, "Choose a teacher of this campus.")
    overlap = db.query(PtmSlot.id).filter(PtmSlot.institution_id == institution.id, PtmSlot.teacher_user_id == teacher_id, PtmSlot.day == data.day,
                                          PtmSlot.status != "CANCELLED", PtmSlot.start_time < data.end_time, PtmSlot.end_time > data.start_time).first()
    if overlap:
        raise HTTPException(409, "This teacher already has a slot at that time.")
    same_start = db.query(PtmSlot).filter_by(institution_id=institution.id, teacher_user_id=teacher_id, day=data.day, start_time=data.start_time).first()
    row = same_start or PtmSlot(institution_id=institution.id, teacher_user_id=teacher_id, day=data.day, start_time=data.start_time)
    row.teacher_name = (db.get(User, teacher_id).display_name or "Teacher")[:120]
    row.course_or_role, row.end_time, row.mode, row.room_or_link = data.course_or_role, data.end_time, data.mode, data.room_or_link
    row.status, row.booked_by_parent_id, row.student_user_id, row.agenda, row.summary_notes = "AVAILABLE", None, None, "", ""
    db.add(row)
    institution_svc.save(db)
    return slot_dict(row, mine=True)


def close_slot(db, institution_id, user, slot_id, data):
    institution, member = institution_svc.scope(db, institution_id, user, SLOT_ROLES, lock=True)
    row = db.query(PtmSlot).filter_by(id=slot_id, institution_id=institution.id).first()
    if not row or (member.role not in MANAGERS and row.teacher_user_id != user.id):
        raise HTTPException(404, "Meeting slot not found.")
    if data.status == "COMPLETED" and row.status != "BOOKED":
        raise HTTPException(409, "Only a booked meeting can be completed.")
    row.status, row.summary_notes = data.status, data.summary_notes
    institution_svc.save(db)
    return slot_dict(row, mine=True)


def _inbox(db, institution_id, user):
    institution, member = institution_svc.scope(db, institution_id, user, CONTACT_ROLES)
    query = db.query(ParentMessageThread).filter_by(institution_id=institution.id)
    if member.role in MANAGERS:  # the office shares its inbox
        return query.filter((ParentMessageThread.recipient_user_id == user.id) | (ParentMessageThread.recipient_role == "ADMIN"))
    return query.filter_by(recipient_user_id=user.id)


def threads(db, institution_id, user):
    return [messages.thread_dict(db, t) for t in _inbox(db, institution_id, user).order_by(ParentMessageThread.last_message_at.desc()).limit(100)]


def _thread(db, institution_id, user, thread_id):
    thread = _inbox(db, institution_id, user).filter(ParentMessageThread.id == thread_id).first()
    if not thread:
        raise HTTPException(404, "Conversation not found.")
    return thread


def read_thread(db, institution_id, user, thread_id):
    thread = _thread(db, institution_id, user, thread_id)
    messages.mark_read(db, thread, user.id)
    return messages.thread_dict(db, thread, messages=True)


def reply_thread(db, institution_id, user, thread_id, body):
    thread = _thread(db, institution_id, user, thread_id)
    messages.append(db, thread, user, thread.recipient_role, body)
    institution_svc.save(db)
    return messages.thread_dict(db, thread, messages=True)
