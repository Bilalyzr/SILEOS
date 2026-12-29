"""The staff around one child: who a guardian may message or meet, and nobody else."""
from app.models.campus_admin import CampusMasterSlot
from app.models.campus_hostel import CampusHostelAllocation, CampusHostelBlock, CampusHostelRoom
from app.models.campus_operations import ParentStudent
from app.models.campus_pilot import CampusEvent
from app.models.campus_student import StudentProfileRecord
from app.models.campus_transport import CampusTransportAssignment
from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.user import User, UserProfile

MENTOR, SUBJECT = "Class Mentor", "Subject Teacher"


def _people(db, child, *filters):
    return (db.query(InstitutionMember.id, User.id, User.display_name, User.user_email)
            .join(User, User.id == InstitutionMember.user_id)
            .filter(InstitutionMember.institution_id == child.institution.id, InstitutionMember.status == "active",
                    User.is_active.is_(True), *filters).order_by(User.display_name).all())


def _batch_ids(db, child):
    return [b for b, in db.query(InstitutionBatchMember.batch_id).filter_by(member_id=child.member.id)]


def teachers(db, child):
    """Class mentors first, then everyone who is in, timetabled for or holding a class with the child's batch."""
    batches = _batch_ids(db, child)
    if not batches:
        return []
    mentors = {m for m, in db.query(InstitutionBatch.mentor_member_id).filter(InstitutionBatch.id.in_(batches)) if m}
    ids = set(mentors)
    ids.update(m for m, in db.query(InstitutionBatchMember.member_id).filter(InstitutionBatchMember.batch_id.in_(batches)))
    ids.update(m for m, in db.query(CampusMasterSlot.teacher_member_id).filter(CampusMasterSlot.batch_id.in_(batches)))
    ids.update(m for m, in db.query(CampusEvent.teacher_id).filter(CampusEvent.batch_id.in_(batches)) if m)
    rows = _people(db, child, InstitutionMember.id.in_(ids or {0}), InstitutionMember.role == "teacher")
    out = [{"user_id": uid, "name": name, "email": email, "title": MENTOR if member in mentors else SUBJECT}
           for member, uid, name, email in rows]
    return sorted(out, key=lambda p: p["title"] != MENTOR)


def mentor(db, child):
    """The class mentor, whatever their campus role is."""
    ids = [m for m, in db.query(InstitutionBatch.mentor_member_id).filter(InstitutionBatch.id.in_(_batch_ids(db, child) or [0])) if m]
    rows = _people(db, child, InstitutionMember.id.in_(ids)) if ids else []
    return {"name": rows[0][2], "email": rows[0][3]} if rows else None


def blood_group(db, child):
    row = (db.query(StudentProfileRecord.blood_group)
           .filter_by(institution_id=child.institution.id, student_member_id=child.member.id).first())
    return (row and row[0]) or ""


def other_guardians(db, child):
    """The child's other linked parents on this campus: name, relation and phone."""
    links = dict(db.query(ParentStudent.parent_user_id, ParentStudent.relation)
                 .filter(ParentStudent.student_user_id == child.student.id, ParentStudent.status == "ACTIVE",
                         ParentStudent.parent_user_id != child.parent.id))
    if not links:
        return []
    rows = _people(db, child, InstitutionMember.user_id.in_(links), InstitutionMember.role == "parent")
    phones = dict(db.query(UserProfile.user_id, UserProfile.phone).filter(UserProfile.user_id.in_(links)))
    return [{"name": name, "relation": links[uid], "phone": phones.get(uid) or ""} for _, uid, name, _email in rows]


def room(db, child):
    return db.query(CampusHostelAllocation).filter_by(member_id=child.member.id, status="active").first()


def rides(db, child):
    return db.query(CampusTransportAssignment.id).filter_by(institution_id=child.institution.id, member_id=child.member.id,
                                                            status="active").first() is not None


def _staff(db, child, roles, title, only=None):
    filters = [InstitutionMember.role.in_(roles)]
    if only:
        filters.append(InstitutionMember.id == only)
    return [{"user_id": uid, "name": name, "email": email, "title": title} for _, uid, name, email in _people(db, child, *filters)]


def wardens(db, child):
    """The warden of the child's own block; every warden only when the block has none."""
    allocation = room(db, child) if child.enabled("HOSTEL") else None
    if not allocation:
        return []
    place = db.get(CampusHostelRoom, allocation.room_id)
    block = db.get(CampusHostelBlock, place.block_id) if place else None
    return _staff(db, child, ("warden",), "Hostel Warden", only=block.warden_member_id if block else None)


def transport_desk(db, child):
    return _staff(db, child, ("transport", "manager"), "Transport Manager") if child.enabled("TRANSPORT") and rides(db, child) else []


def admin_desk(db, child):
    return _staff(db, child, ("owner", "admin"), "Campus Admin Desk")
