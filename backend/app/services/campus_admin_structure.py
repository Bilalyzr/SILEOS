"""Academic years, departments, batches, staff and facilities (Phase A1). The library and notices moved to Phase A4 modules."""

from fastapi import HTTPException

from app.models.campus_admin import (
    CampusAcademicYear, CampusDepartment, CampusFacility,
)
from app.models.campus_teacher_ops import CampusStaffProfile
from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.services import institution_service as institution_svc
from app.services.campus_admin_common import admin_scope, money


# ------------------------------------------------------------ academic years
def year_dict(y):
    return {
        "id": y.id, "label": y.label, "start_date": y.start_date.isoformat(), "end_date": y.end_date.isoformat(),
        "is_active": y.is_active, "min_attendance_pct": money(y.min_attendance_pct),
        "approval_expense_limit": money(y.approval_expense_limit),
    }


def list_years(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    return [year_dict(y) for y in db.query(CampusAcademicYear).filter_by(institution_id=inst.id).order_by(CampusAcademicYear.start_date.desc())]


def save_year(db, institution_id, user, data, year_id=None):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    if data.end_date <= data.start_date:
        raise HTTPException(422, "The year must end after it starts.")
    row = db.query(CampusAcademicYear).filter_by(id=year_id, institution_id=inst.id).first() if year_id else None
    if year_id and not row:
        raise HTTPException(404, "Academic year not found.")
    clash = db.query(CampusAcademicYear).filter_by(institution_id=inst.id, label=data.label)
    if row:
        clash = clash.filter(CampusAcademicYear.id != row.id)
    if clash.first():
        raise HTTPException(409, "An academic year with this label already exists.")
    if row is None:
        row = CampusAcademicYear(institution_id=inst.id, label=data.label, start_date=data.start_date, end_date=data.end_date)
        db.add(row)
    row.label, row.start_date, row.end_date = data.label, data.start_date, data.end_date
    row.min_attendance_pct, row.approval_expense_limit = data.min_attendance_pct, data.approval_expense_limit
    if data.is_active:  # exactly one active year per campus
        db.query(CampusAcademicYear).filter(CampusAcademicYear.institution_id == inst.id).update({"is_active": False})
    row.is_active = data.is_active
    institution_svc.audit(db, inst.id, user, "admin.academic_year_saved", row.label)
    institution_svc.save(db)
    return year_dict(row)


# --------------------------------------------------------------- departments
def dept_dict(d):
    return {"id": d.id, "code": d.code, "name": d.name, "head_member_id": d.head_member_id, "status": d.status}


def list_departments(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    return [dept_dict(d) for d in db.query(CampusDepartment).filter_by(institution_id=inst.id).order_by(CampusDepartment.code)]


def save_department(db, institution_id, user, data, dept_id=None):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = db.query(CampusDepartment).filter_by(id=dept_id, institution_id=inst.id).first() if dept_id else None
    if dept_id and not row:
        raise HTTPException(404, "Department not found.")
    dup = db.query(CampusDepartment).filter_by(institution_id=inst.id, code=data.code)
    if row:
        dup = dup.filter(CampusDepartment.id != row.id)
    if dup.first():
        raise HTTPException(409, "A department with this code already exists.")
    if row is None:
        row = CampusDepartment(institution_id=inst.id, code=data.code, name=data.name)
        db.add(row)
    row.code, row.name, row.head_member_id, row.status = data.code, data.name, data.head_member_id, data.status
    institution_svc.audit(db, inst.id, user, "admin.department_saved", row.code)
    institution_svc.save(db)
    return dept_dict(row)


# ------------------------------------------------------------------- batches
def strength(db, batch_id) -> int:
    """Students in the batch. Teachers are batch members too (that is how they see their batches), so they do not count."""
    return (
        db.query(InstitutionBatchMember).join(InstitutionMember, InstitutionMember.id == InstitutionBatchMember.member_id)
        .filter(InstitutionBatchMember.batch_id == batch_id, InstitutionMember.role == "student").count()
    )


def next_roll_no(db, batch) -> str:
    """Roll number for the next student: <batch code or name initials>-<running number>, unique inside the batch."""
    import re

    prefix = (batch.code or re.sub(r"[^A-Za-z0-9]+", "", batch.name)[:6] or "B").upper()
    taken = {r for (r,) in db.query(InstitutionBatchMember.roll_no).filter_by(batch_id=batch.id) if r}
    n = len(taken) + 1
    while f"{prefix}-{n:03d}" in taken:
        n += 1
    return f"{prefix}-{n:03d}"


def batch_dict(db, b):
    live = strength(db, b.id)
    return {
        "id": b.id, "code": b.code, "name": b.name, "program_id": b.program_id, "department_id": b.department_id,
        "academic_year": b.academic_year, "academic_year_id": b.academic_year_id, "max_capacity": b.max_capacity,
        "current_strength": live, "mentor_member_id": b.mentor_member_id, "status": b.status,
    }


def list_batches(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    return [batch_dict(db, b) for b in db.query(InstitutionBatch).filter_by(institution_id=inst.id).order_by(InstitutionBatch.name)]


def save_batch(db, institution_id, user, data, batch_id=None):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = db.query(InstitutionBatch).filter_by(id=batch_id, institution_id=inst.id).first() if batch_id else None
    if batch_id and not row:
        raise HTTPException(404, "Batch not found.")
    if row is None:
        institution_svc.capacity(db, inst, "batches")
        row = InstitutionBatch(institution_id=inst.id, name=data.name, academic_year=data.academic_year)
        db.add(row)
    if data.max_capacity and row.id and data.max_capacity < strength(db, row.id):
        raise HTTPException(409, "The capacity cannot be lower than the students already in the batch.")
    if data.mentor_member_id:
        mentor = db.query(InstitutionMember).filter_by(id=data.mentor_member_id, institution_id=inst.id, role="teacher", status="active").first()
        if not mentor:
            raise HTTPException(422, "The mentor must be an active teacher of this campus.")
    row.name, row.academic_year, row.code = data.name, data.academic_year, data.code
    row.program_id, row.department_id, row.academic_year_id = data.program_id, data.department_id, data.academic_year_id
    row.max_capacity, row.mentor_member_id, row.status = data.max_capacity, data.mentor_member_id, data.status
    try:
        db.flush()
    except Exception:
        db.rollback()
        raise HTTPException(409, "A batch with this name already exists for the academic year.")
    row.current_strength = strength(db, row.id)
    institution_svc.audit(db, inst.id, user, "admin.batch_saved", row.name)
    institution_svc.save(db)
    return batch_dict(db, row)


# --------------------------------------------------------------------- staff
def staff_dict(db, m, p):
    from app.models.user import User

    user = db.get(User, m.user_id)
    return {
        "id": m.id, "emp_code": getattr(p, "employee_id", "") or "", "name": user.display_name if user else "",
        "email": user.user_email if user else "", "phone": getattr(p, "phone", "") or "",
        "department_id": getattr(p, "department_id", None), "designation": getattr(p, "designation", "") or "",
        "staff_type": getattr(p, "staff_type", "TEACHING") or "TEACHING", "role_key": getattr(p, "role_key", "") or m.role,
        "assigned_course_ids": list(getattr(p, "assigned_course_ids", None) or []),
        "max_weekly_hours": getattr(p, "max_weekly_hours", 0) or 0, "status": getattr(p, "status", "ACTIVE") or "ACTIVE",
        "member_role": m.role,
    }


def list_staff(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    rows = db.query(InstitutionMember).filter(
        InstitutionMember.institution_id == inst.id, InstitutionMember.role.in_(("teacher", "admin", "finance", "warden", "manager", "transport")),
        InstitutionMember.status == "active",
    ).order_by(InstitutionMember.id).all()
    profiles = {p.member_id: p for p in db.query(CampusStaffProfile).filter_by(institution_id=inst.id)}
    return [staff_dict(db, m, profiles.get(m.id)) for m in rows]


def save_staff_profile(db, institution_id, user, member_id, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    member = db.query(InstitutionMember).filter_by(id=member_id, institution_id=inst.id).first()
    if not member or member.role in ("student", "parent"):
        raise HTTPException(404, "Staff member not found.")
    from app.models.user import User

    target = db.get(User, member.user_id)
    if target is not None and getattr(target, "role", None) in institution_svc.PLATFORM_ADMIN_ROLES:
        raise HTTPException(403, "A Superadmin account cannot be edited here.")
    row = db.get(CampusStaffProfile, member.id)
    if row is None:
        row = CampusStaffProfile(member_id=member.id, institution_id=inst.id)
        db.add(row)
    row.employee_id, row.designation, row.phone = data.emp_code, data.designation, data.phone
    row.department_id, row.staff_type, row.role_key = data.department_id, data.staff_type, data.role_key
    row.assigned_course_ids, row.max_weekly_hours, row.status = data.assigned_course_ids, data.max_weekly_hours, data.status
    institution_svc.audit(db, inst.id, user, "admin.staff_profile_saved", f"member #{member.id}")
    institution_svc.save(db)
    return staff_dict(db, member, row)


# ---------------------------------------------------------------- facilities
def facility_dict(f):
    return {"id": f.id, "code": f.code, "name": f.name, "type": f.facility_type, "capacity": f.capacity, "status": f.status}


def list_facilities(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    return [facility_dict(f) for f in db.query(CampusFacility).filter_by(institution_id=inst.id).order_by(CampusFacility.code)]


def save_facility(db, institution_id, user, data, facility_id=None):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = db.query(CampusFacility).filter_by(id=facility_id, institution_id=inst.id).first() if facility_id else None
    if facility_id and not row:
        raise HTTPException(404, "Facility not found.")
    dup = db.query(CampusFacility).filter_by(institution_id=inst.id, code=data.code)
    if row:
        dup = dup.filter(CampusFacility.id != row.id)
    if dup.first():
        raise HTTPException(409, "A facility with this code already exists.")
    if row is None:
        row = CampusFacility(institution_id=inst.id, code=data.code, name=data.name)
        db.add(row)
    row.code, row.name, row.facility_type, row.capacity, row.status = data.code, data.name, data.facility_type, data.capacity, data.status
    institution_svc.audit(db, inst.id, user, "admin.facility_saved", row.code)
    institution_svc.save(db)
    return facility_dict(row)
