"""Library reservations (student request, library-desk review) and book issue (library desk)."""
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.campus_student import StudentLibraryBorrow, StudentLibraryReservation
from app.models.institution import InstitutionMember
from app.models.user import User
from app.services import institution_service as institution_svc

DESK = ("owner", "admin")  # the library desk
OPEN = ("PENDING", "READY")
MAX_OPEN = 5


def _dict(r: StudentLibraryReservation, student_name: Optional[str] = None) -> Dict:
    return {
        "id": r.id, "book_title": r.book_title, "author": r.author, "note": r.note, "status": r.status,
        "staff_note": r.staff_note, "student_member_id": r.student_member_id, "student_name": student_name,
        "created_at": r.created_at.isoformat() if r.created_at else None,
        "handled_at": r.handled_at.isoformat() if r.handled_at else None,
    }


def create_reservation(db: Session, institution_id: int, user, data: Dict) -> Dict:
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    title = data["book_title"].strip()
    open_rows = db.query(StudentLibraryReservation).filter(
        StudentLibraryReservation.institution_id == institution.id,
        StudentLibraryReservation.student_member_id == member.id,
        StudentLibraryReservation.status.in_(OPEN),
    ).all()
    if len(open_rows) >= MAX_OPEN:
        raise HTTPException(409, f"You already have {MAX_OPEN} open reservations. Cancel one or wait for the desk.")
    if any(r.book_title.lower() == title.lower() for r in open_rows):
        raise HTTPException(409, "You already have an open reservation for this book.")
    on_loan = db.query(StudentLibraryBorrow).filter(
        StudentLibraryBorrow.institution_id == institution.id,
        StudentLibraryBorrow.student_member_id == member.id,
        StudentLibraryBorrow.returned_at.is_(None),
    ).all()
    if any(b.book_title.lower() == title.lower() for b in on_loan):
        raise HTTPException(409, "This book is already issued to you.")
    row = StudentLibraryReservation(
        institution_id=institution.id, student_member_id=member.id, book_title=title,
        author=(data.get("author") or "").strip() or None, note=(data.get("note") or "").strip() or None,
    )
    db.add(row)
    institution_svc.save(db)
    return _dict(row)


def list_my_reservations(db: Session, institution_id: int, user) -> List[Dict]:
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    rows = (
        db.query(StudentLibraryReservation)
        .filter_by(institution_id=institution.id, student_member_id=member.id)
        .order_by(StudentLibraryReservation.id.desc()).limit(100).all()
    )
    return [_dict(r) for r in rows]


def cancel_reservation(db: Session, institution_id: int, user, reservation_id: int) -> Dict:
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    row = db.query(StudentLibraryReservation).filter_by(
        id=reservation_id, institution_id=institution.id, student_member_id=member.id
    ).first()
    if not row:
        raise HTTPException(404, "Reservation not found.")
    if row.status not in OPEN:
        raise HTTPException(409, "Only an open reservation can be cancelled.")
    row.status = "CANCELLED"
    institution_svc.save(db)
    return _dict(row)


def list_all_reservations(db: Session, institution_id: int, user, status: Optional[str] = None) -> List[Dict]:
    institution, _ = institution_svc.scope(db, institution_id, user, DESK)
    q = (
        db.query(StudentLibraryReservation, User.display_name)
        .join(InstitutionMember, InstitutionMember.id == StudentLibraryReservation.student_member_id)
        .outerjoin(User, User.id == InstitutionMember.user_id)
        .filter(StudentLibraryReservation.institution_id == institution.id)
    )
    if status:
        q = q.filter(StudentLibraryReservation.status == status)
    return [_dict(r, name) for r, name in q.order_by(StudentLibraryReservation.id.desc()).limit(200).all()]


def review_reservation(db: Session, institution_id: int, user, reservation_id: int, data: Dict) -> Dict:
    institution, _ = institution_svc.scope(db, institution_id, user, DESK)
    row = db.query(StudentLibraryReservation).filter_by(id=reservation_id, institution_id=institution.id).first()
    if not row:
        raise HTTPException(404, "Reservation not found.")
    if row.status not in OPEN:
        raise HTTPException(409, "This reservation is already closed.")
    row.status = data["status"]
    row.staff_note = data.get("staff_note")
    row.handled_by = user.id
    row.handled_at = datetime.now(timezone.utc)
    institution_svc.save(db)
    return _dict(row)


def issue_book(db: Session, institution_id: int, user, data: Dict) -> Dict:
    institution, _ = institution_svc.scope(db, institution_id, user, DESK)
    student = db.query(InstitutionMember).filter_by(
        id=data["student_member_id"], institution_id=institution.id, role="student", status="active"
    ).first()
    if not student:
        raise HTTPException(404, "Student not found in this campus.")
    reservation = None
    if data.get("reservation_id"):
        reservation = db.query(StudentLibraryReservation).filter_by(
            id=data["reservation_id"], institution_id=institution.id, student_member_id=student.id
        ).first()
        if not reservation or reservation.status not in OPEN:
            raise HTTPException(404, "Open reservation for this student not found.")
    today = date.today()
    borrow = StudentLibraryBorrow(
        institution_id=institution.id, student_member_id=student.id, book_title=data["book_title"].strip(),
        isbn=data.get("isbn"), author=data.get("author"), issued_at=today,
        due_at=today + timedelta(days=int(data.get("due_days", 14))), status="ISSUED",
    )
    db.add(borrow)
    if reservation:
        reservation.status = "FULFILLED"
        reservation.handled_by = user.id
        reservation.handled_at = datetime.now(timezone.utc)
    institution_svc.save(db)
    return {"id": borrow.id, "due_at": borrow.due_at.isoformat(), "status": borrow.status}
