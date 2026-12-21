"""Academic years, departments, batches, staff, facilities, library and notices (Phase A1)."""
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app.models.campus_admin import (
    CampusAcademicYear, CampusDepartment, CampusFacility, CampusLibraryBook, CampusLibraryTxn,
)
from app.models.campus_student import CampusNotice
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


# ------------------------------------------------------------------- library
def book_dict(b):
    return {
        "id": b.id, "isbn": b.isbn, "title": b.title, "author": b.author, "category": b.category,
        "total_copies": b.total_copies, "available_copies": b.available_copies, "shelf_code": b.shelf_code,
    }


def list_books(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    return [book_dict(b) for b in db.query(CampusLibraryBook).filter_by(institution_id=inst.id).order_by(CampusLibraryBook.title)]


def add_book(db, institution_id, user, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = CampusLibraryBook(
        institution_id=inst.id, isbn=data.isbn, title=data.title, author=data.author, category=data.category,
        total_copies=data.total_copies, available_copies=data.total_copies, shelf_code=data.shelf_code,
    )
    db.add(row)
    institution_svc.audit(db, inst.id, user, "admin.book_added", data.title[:80])
    institution_svc.save(db)
    return book_dict(row)


FINE_PER_DAY = 2.0


def _txn_dict(t, now=None):
    now = now or datetime.now(timezone.utc)
    due = institution_svc.utc(t.due_at)
    status = t.status
    fine = money(t.fine_amount)
    if t.returned_at is None and due < now:
        status = "OVERDUE"
        fine = round(((now - due).days or 0) * FINE_PER_DAY, 2)
    return {
        "id": t.id, "book_id": t.book_id, "borrower_member_id": t.borrower_member_id, "borrower_role": t.borrower_role,
        "issued_at": institution_svc.utc(t.issued_at).isoformat() if t.issued_at else None, "due_at": due.isoformat(),
        "returned_at": institution_svc.utc(t.returned_at).isoformat() if t.returned_at else None,
        "fine_amount": fine, "status": status,
    }


def issue_book(db, institution_id, user, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    book = db.query(CampusLibraryBook).filter_by(id=data.book_id, institution_id=inst.id).with_for_update().first()
    if not book:
        raise HTTPException(404, "Book not found.")
    if book.available_copies < 1:
        raise HTTPException(409, "No copy of this book is available.")
    borrower = db.query(InstitutionMember).filter_by(id=data.borrower_member_id, institution_id=inst.id, status="active").first()
    if not borrower:
        raise HTTPException(404, "Borrower not found.")
    book.available_copies -= 1
    row = CampusLibraryTxn(
        institution_id=inst.id, book_id=book.id, borrower_member_id=borrower.id, borrower_role=borrower.role,
        issued_at=datetime.now(timezone.utc), due_at=datetime.now(timezone.utc) + timedelta(days=data.days), status="ISSUED",
    )
    db.add(row)
    db.flush()
    institution_svc.audit(db, inst.id, user, "admin.book_issued", f"{book.title[:60]} → member #{borrower.id}")
    institution_svc.save(db)
    return _txn_dict(row)


def return_book(db, institution_id, user, txn_id):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = db.query(CampusLibraryTxn).filter_by(id=txn_id, institution_id=inst.id).first()
    if not row:
        raise HTTPException(404, "Transaction not found.")
    if row.returned_at is not None:
        raise HTTPException(409, "This book was already returned.")
    info = _txn_dict(row)
    row.returned_at, row.status, row.fine_amount = datetime.now(timezone.utc), "RETURNED", info["fine_amount"]
    book = db.query(CampusLibraryBook).filter_by(id=row.book_id).with_for_update().first()
    if book:
        book.available_copies = min(book.total_copies, book.available_copies + 1)
    institution_svc.audit(db, inst.id, user, "admin.book_returned", f"txn #{row.id}")
    institution_svc.save(db)
    return _txn_dict(row)


def list_transactions(db, institution_id, user, status=None):
    inst, _ = admin_scope(db, institution_id, user)
    rows = [_txn_dict(t) for t in db.query(CampusLibraryTxn).filter_by(institution_id=inst.id).order_by(CampusLibraryTxn.id.desc()).limit(300)]
    return [r for r in rows if not status or r["status"] == status]


# ------------------------------------------------------------------- notices
def notice_dict(n):
    return {
        "id": n.id, "title": n.title, "body": n.body, "category": n.category, "priority": n.priority,
        "target_roles": list(n.target_roles or []), "target_batch_ids": list(n.target_batch_ids or []),
        "published_by": n.published_by, "published_at": institution_svc.utc(n.published_at).isoformat() if n.published_at else None,
        "expires_at": institution_svc.utc(n.expires_at).isoformat() if n.expires_at else None, "attachment_url": n.attachment_url,
    }


def list_notices(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    return [notice_dict(n) for n in db.query(CampusNotice).filter_by(institution_id=inst.id).order_by(CampusNotice.id.desc()).limit(200)]


def publish_notice(db, institution_id, user, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    bad = [r for r in data.target_roles if r not in ("student", "teacher", "parent", "finance", "warden", "transport", "manager", "admin")]
    if bad:
        raise HTTPException(422, f"Unknown target role: {bad[0]}.")
    if data.target_batch_ids:
        found = db.query(InstitutionBatch.id).filter(InstitutionBatch.institution_id == inst.id, InstitutionBatch.id.in_(data.target_batch_ids)).count()
        if found != len(set(data.target_batch_ids)):
            raise HTTPException(422, "A target batch does not belong to this campus.")
    expires = None
    if data.expires_at:
        try:
            expires = datetime.fromisoformat(data.expires_at.replace("Z", "+00:00"))
        except ValueError:
            raise HTTPException(422, "expires_at must be an ISO date-time.")
    scope = "BATCH" if data.target_batch_ids else "ALL"
    row = CampusNotice(
        institution_id=inst.id, title=data.title, body=data.body, category=data.category, priority=data.priority,
        target_scope=scope, attachment_url=data.attachment_url, target_roles=data.target_roles,
        target_batch_ids=data.target_batch_ids, published_by=user.id, expires_at=expires,
    )
    db.add(row)
    db.flush()
    institution_svc.audit(db, inst.id, user, "admin.notice_published", data.title[:80])
    institution_svc.save(db)
    return notice_dict(row)
