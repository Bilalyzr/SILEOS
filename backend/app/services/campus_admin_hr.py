"""Staff onboarding, faculty workload and the leave desk for the admin (Phase A2)."""
from datetime import date, timedelta

from fastapi import HTTPException

from app.models.campus_admin import CampusMasterSlot
from app.models.campus_pilot import CampusEvent
from app.models.campus_staff import CampusLeaveRequest, CampusLeaveType
from app.models.campus_teacher_ops import CampusLeaveHandover, CampusStaffProfile
from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.campus_operations import CampusLearningCourse
from app.models.user import User
from app.schemas.institution import CampAccountCreate
from app.services import campus_admin_structure as structure, institution_service as institution_svc, tuition_service
from app.services.campus_admin_common import admin_scope, is_superadmin

STAFF_ROLES = ("admin", "manager", "teacher", "finance", "warden", "transport")


def mintable_roles(db, institution_id, user) -> list[str]:
    """Roles this login may give a new staff member. A Superadmin is never on the list: that account is not made here."""
    _, member = admin_scope(db, institution_id, user)
    allowed = institution_svc.CAMP_ID_HIERARCHY.get(member.role, ())
    return [r for r in STAFF_ROLES if r in allowed]


def onboard(db, institution_id, user, data):
    admin_scope(db, institution_id, user)
    if data.role not in mintable_roles(db, institution_id, user):
        raise HTTPException(403, "Your login cannot create this kind of staff account.")
    created = institution_svc.create_camp_account(db, institution_id, user, CampAccountCreate(full_name=data.full_name, email=data.email, role=data.role, department=""))
    member = db.query(InstitutionMember).filter_by(institution_id=institution_id, user_id=created["user_id"]).one()
    member_id = member.id
    profile = structure.save_staff_profile(db, institution_id, user, member_id, data.profile)
    return {**profile, "temporary_password": created["temporary_password"], "email": created["email"]}


# ------------------------------------------------------------------ workload
def _hours(slot) -> float:
    start = slot.start_time.hour * 60 + slot.start_time.minute
    end = slot.end_time.hour * 60 + slot.end_time.minute
    return max(end - start, 0) / 60


def workload(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    teachers = db.query(InstitutionMember).filter_by(institution_id=inst.id, role="teacher", status="active").order_by(InstitutionMember.id).all()
    profiles = {p.member_id: p for p in db.query(CampusStaffProfile).filter_by(institution_id=inst.id)}
    users = {u.id: u for u in db.query(User).filter(User.id.in_([t.user_id for t in teachers] or [0]))}
    slots = db.query(CampusMasterSlot).filter(CampusMasterSlot.institution_id == inst.id, CampusMasterSlot.status != "CANCELLED").all()
    batches = {b.id: b.name for b in db.query(InstitutionBatch).filter_by(institution_id=inst.id)}
    courses = {c.id: c.title for c in db.query(CampusLearningCourse).filter_by(institution_id=inst.id)}
    out = []
    for t in teachers:
        p = profiles.get(t.id)
        mine = [s for s in slots if (s.substitute_teacher_member_id if s.status == "SUBSTITUTE" and s.substitute_teacher_member_id else s.teacher_member_id) == t.id]
        hours = round(sum(_hours(s) for s in mine), 1)
        cap = (p.max_weekly_hours if p else 0) or 0
        taught = {m for (m,) in db.query(InstitutionBatchMember.batch_id).filter_by(member_id=t.id)}
        course_ids = list((p.assigned_course_ids if p else None) or [])
        out.append({
            "member_id": t.id, "name": users[t.user_id].display_name if t.user_id in users else "", "weekly_hours": hours, "max_weekly_hours": cap,
            "over_cap": bool(cap and hours > cap), "periods": len(mine), "batch_ids": sorted(taught), "batches": [batches[b] for b in sorted(taught) if b in batches],
            "course_ids": course_ids, "courses": [courses[c] for c in course_ids if c in courses],
        })
    return out


def allocate(db, institution_id, user, member_id, data):
    """Give a teacher their batches and courses. Batches are what camp_teacher sees, so this takes effect on their next load."""
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    teacher = db.query(InstitutionMember).filter_by(id=member_id, institution_id=inst.id, role="teacher", status="active").first()
    if not teacher:
        raise HTTPException(404, "Teacher not found.")
    batch_ids = set(data.batch_ids)
    if batch_ids and db.query(InstitutionBatch).filter(InstitutionBatch.institution_id == inst.id, InstitutionBatch.id.in_(batch_ids)).count() != len(batch_ids):
        raise HTTPException(422, "A batch does not belong to this campus.")
    course_ids = set(data.course_ids)
    if course_ids and db.query(CampusLearningCourse).filter(CampusLearningCourse.institution_id == inst.id, CampusLearningCourse.id.in_(course_ids)).count() != len(course_ids):
        raise HTTPException(422, "A course does not belong to this campus.")
    have = {r.batch_id: r for r in db.query(InstitutionBatchMember).filter_by(member_id=teacher.id)}
    for bid, row in have.items():
        if bid not in batch_ids:
            db.delete(row)
    for bid in batch_ids - set(have):
        db.add(InstitutionBatchMember(batch_id=bid, member_id=teacher.id))
    profile = db.get(CampusStaffProfile, teacher.id)
    if profile is None:
        profile = CampusStaffProfile(member_id=teacher.id, institution_id=inst.id)
        db.add(profile)
    profile.assigned_course_ids = sorted(course_ids)
    if data.max_weekly_hours is not None:
        profile.max_weekly_hours = data.max_weekly_hours
    institution_svc.audit(db, inst.id, user, "admin.faculty_allocated", f"teacher #{teacher.id}: {len(batch_ids)} batch(es), {len(course_ids)} course(s)")
    institution_svc.save(db)
    return next(w for w in workload(db, institution_id, user) if w["member_id"] == teacher.id)


# --------------------------------------------------------------------- leaves
def _local_slots(db, inst, leave):
    weekdays = {(leave.starts_on + timedelta(days=i)).isoweekday() for i in range((leave.ends_on - leave.starts_on).days + 1)}
    return db.query(CampusMasterSlot).filter(
        CampusMasterSlot.institution_id == inst.id, CampusMasterSlot.teacher_member_id == leave.member_id,
        CampusMasterSlot.status != "CANCELLED", CampusMasterSlot.day_of_week.in_(weekdays),
    ).order_by(CampusMasterSlot.day_of_week, CampusMasterSlot.period_no).all()


def leave_queue(db, institution_id, user, status=None):
    inst, _ = admin_scope(db, institution_id, user)
    q = db.query(CampusLeaveRequest).filter_by(institution_id=inst.id)
    if status:
        q = q.filter(CampusLeaveRequest.status == status)
    names = {}

    def name(member_id):
        if member_id not in names:
            m = db.get(InstitutionMember, member_id)
            u = db.get(User, m.user_id) if m else None
            names[member_id] = u.display_name if u else ""
        return names[member_id]

    out = []
    for lv in q.order_by(CampusLeaveRequest.id.desc()).limit(200):
        ltype = db.get(CampusLeaveType, lv.type_id)
        affected = [{"id": s.id, "day_of_week": s.day_of_week, "period_no": s.period_no, "batch_id": s.batch_id, "room_no": s.room_no,
                     "substitute": name(s.substitute_teacher_member_id) if s.substitute_teacher_member_id else ""} for s in _local_slots(db, inst, lv)]
        nominated = sorted({name(h.proposed_member_id) for h in db.query(CampusLeaveHandover).filter_by(leave_id=lv.id)})
        out.append({
            "id": lv.id, "member_id": lv.member_id, "teacher": name(lv.member_id), "type": ltype.name if ltype else "", "starts_on": lv.starts_on.isoformat(),
            "ends_on": lv.ends_on.isoformat(), "days": lv.days, "note": lv.note, "status": lv.status, "decision_note": lv.decision_note,
            "affected_slots": affected, "nominated_substitutes": nominated,
        })
    return out


def courses(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    return [{"id": c.id, "title": c.title, "batch_id": c.batch_id, "published": bool(c.published)} for c in db.query(CampusLearningCourse).filter_by(institution_id=inst.id).order_by(CampusLearningCourse.title)]
