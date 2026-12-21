"""Rooms, room bookings and the library desk (Phase A4).

Rooms and bookings are the same rows the teacher's /teacher/resources page uses. A loan is written to the
campus ledger AND to the student/teacher loan table, so the borrower's own Library view shows it at once.
"""
from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace

from fastapi import HTTPException
from sqlalchemy import func

from app.models.campus_admin import CampusLibraryBook, CampusLibraryTxn
from app.models.campus_student import StudentLibraryBorrow, StudentLibraryReservation
from app.models.campus_teacher_ops import ROOM_KINDS, CampusRoom, CampusRoomBooking
from app.models.institution import InstitutionMember
from app.models.user import User
from app.services import campus_finance, campus_teacher_rooms as rooms_svc, institution_service as institution_svc
from app.services.campus_admin_common import admin_scope, money

FINE_PER_DAY = 2.0


def _names(db, member_ids):
    rows = db.query(InstitutionMember.id, User.display_name).join(User, User.id == InstitutionMember.user_id).filter(InstitutionMember.id.in_(list(member_ids) or [0])).all()
    return {i: n for i, n in rows}


# ------------------------------------------------------------------- rooms
def _room(r, pending=0):
    return {"id": r.id, "name": r.name, "kind": r.kind, "capacity": r.capacity, "needs_approval": r.needs_approval, "active": r.active, "pending_bookings": pending}


def list_rooms(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    pending = dict(db.query(CampusRoomBooking.room_id, func.count()).filter_by(institution_id=inst.id, status="pending").group_by(CampusRoomBooking.room_id).all())
    return [_room(r, pending.get(r.id, 0)) for r in db.query(CampusRoom).filter_by(institution_id=inst.id).order_by(CampusRoom.name)]


def save_room(db, institution_id, user, data, room_id=None):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    if data.kind not in ROOM_KINDS:
        raise HTTPException(422, "Unknown room type.")
    row = db.query(CampusRoom).filter_by(id=room_id, institution_id=inst.id).first() if room_id else None
    if room_id and not row:
        raise HTTPException(404, "Room not found.")
    dup = db.query(CampusRoom).filter(CampusRoom.institution_id == inst.id, func.lower(CampusRoom.name) == data.name.strip().lower())
    if row:
        dup = dup.filter(CampusRoom.id != row.id)
    if dup.first():
        raise HTTPException(409, "A room with this name already exists.")
    if row is None:
        row = CampusRoom(institution_id=inst.id, name=data.name.strip(), kind=data.kind)
        db.add(row)
    row.name, row.kind, row.capacity, row.needs_approval, row.active = data.name.strip(), data.kind, data.capacity, data.needs_approval, data.active
    institution_svc.audit(db, inst.id, user, "admin.room_saved", row.name)
    institution_svc.save(db)
    return _room(row)


def list_bookings(db, institution_id, user, status=None):
    """Bookings with a flag when another live booking holds the same room at the same time."""
    inst, _ = admin_scope(db, institution_id, user)
    q = db.query(CampusRoomBooking).filter_by(institution_id=inst.id)
    if status:
        q = q.filter(CampusRoomBooking.status == status)
    rows = q.order_by(CampusRoomBooking.starts_at.desc()).limit(300).all()
    rooms = {r.id: r for r in db.query(CampusRoom).filter_by(institution_id=inst.id)}
    names = _names(db, {b.member_id for b in rows})
    out = []
    for b in rows:
        item = rooms_svc._booking_out(b, rooms, names)
        item["conflict"] = b.status in ("pending", "approved") and bool(rooms_svc.conflicts(db, b.room_id, b.starts_at, b.ends_at, exclude_id=b.id))
        out.append(item)
    return out


# ----------------------------------------------------------------- library
def book_dict(b, on_loan=0):
    return {"id": b.id, "isbn": b.isbn, "title": b.title, "author": b.author, "category": b.category, "total_copies": b.total_copies,
            "available_copies": b.available_copies, "shelf_code": b.shelf_code, "on_loan": on_loan}


def list_books(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    out = dict(db.query(CampusLibraryTxn.book_id, func.count()).filter(CampusLibraryTxn.institution_id == inst.id, CampusLibraryTxn.returned_at.is_(None)).group_by(CampusLibraryTxn.book_id).all())
    return [book_dict(b, out.get(b.id, 0)) for b in db.query(CampusLibraryBook).filter_by(institution_id=inst.id).order_by(CampusLibraryBook.title)]


def _on_loan(db, book_id):
    return db.query(CampusLibraryTxn).filter_by(book_id=book_id).filter(CampusLibraryTxn.returned_at.is_(None)).count()


def add_book(db, institution_id, user, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    if data.isbn and db.query(CampusLibraryBook).filter_by(institution_id=inst.id, isbn=data.isbn).first():
        raise HTTPException(409, "A book with this ISBN is already in the catalogue.")
    row = CampusLibraryBook(institution_id=inst.id, isbn=data.isbn, title=data.title, author=data.author, category=data.category,
                            total_copies=data.total_copies, available_copies=data.total_copies, shelf_code=data.shelf_code)
    db.add(row)
    institution_svc.audit(db, inst.id, user, "admin.book_added", data.title[:80])
    institution_svc.save(db)
    return book_dict(row)


def update_book(db, institution_id, user, book_id, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = db.query(CampusLibraryBook).filter_by(id=book_id, institution_id=inst.id).with_for_update().first()
    if not row:
        raise HTTPException(404, "Book not found.")
    out = _on_loan(db, row.id)
    if data.total_copies < out:
        raise HTTPException(409, f"{out} copy(ies) are on loan, so the total cannot be below {out}.")
    if data.isbn and db.query(CampusLibraryBook).filter(CampusLibraryBook.institution_id == inst.id, CampusLibraryBook.isbn == data.isbn, CampusLibraryBook.id != row.id).first():
        raise HTTPException(409, "Another book already has this ISBN.")
    row.isbn, row.title, row.author, row.category, row.shelf_code = data.isbn, data.title, data.author, data.category, data.shelf_code
    row.total_copies, row.available_copies = data.total_copies, data.total_copies - out
    institution_svc.audit(db, inst.id, user, "admin.book_updated", row.title[:80])
    institution_svc.save(db)
    return book_dict(row, out)


def delete_book(db, institution_id, user, book_id):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = db.query(CampusLibraryBook).filter_by(id=book_id, institution_id=inst.id).first()
    if not row:
        raise HTTPException(404, "Book not found.")
    if db.query(CampusLibraryTxn).filter_by(book_id=row.id).first():
        raise HTTPException(409, "This book has a loan history, so it cannot be deleted. Set its copies to what is on loan instead.")
    db.delete(row)
    institution_svc.audit(db, inst.id, user, "admin.book_deleted", row.title[:80])
    institution_svc.save(db)
    return {"deleted": book_id}


def _txn(db, t, book=None, borrower=None, today=None):
    today = today or date.today()
    borrow = db.get(StudentLibraryBorrow, t.borrow_id) if t.borrow_id else None
    due = borrow.due_at if borrow else institution_svc.utc(t.due_at).date()
    overdue = max(0, ((t.returned_at.date() if t.returned_at else today) - due).days) if (t.returned_at or due < today) else 0
    fine = money(t.fine_amount) if t.returned_at else round(overdue * FINE_PER_DAY, 2)
    book = book or db.get(CampusLibraryBook, t.book_id)
    return {"id": t.id, "book_id": t.book_id, "book_title": book.title if book else "", "borrower_member_id": t.borrower_member_id, "borrower": borrower or "",
            "borrower_role": t.borrower_role, "issued_at": institution_svc.utc(t.issued_at).isoformat(), "due_on": due.isoformat(),
            "returned_at": institution_svc.utc(t.returned_at).isoformat() if t.returned_at else None, "days_overdue": overdue, "fine_amount": fine,
            "fine_invoiced": t.fine_invoice_id is not None, "status": "RETURNED" if t.returned_at else ("OVERDUE" if overdue else "ISSUED")}


def list_transactions(db, institution_id, user, status=None):
    inst, _ = admin_scope(db, institution_id, user)
    rows = db.query(CampusLibraryTxn).filter_by(institution_id=inst.id).order_by(CampusLibraryTxn.id.desc()).limit(300).all()
    names = _names(db, {t.borrower_member_id for t in rows})
    out = [_txn(db, t, borrower=names.get(t.borrower_member_id, "")) for t in rows]
    return [r for r in out if not status or r["status"] == status]


def issue_book(db, institution_id, user, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    book = db.query(CampusLibraryBook).filter_by(id=data.book_id, institution_id=inst.id).with_for_update().first()
    if not book:
        raise HTTPException(404, "Book not found.")
    borrower = db.query(InstitutionMember).filter(InstitutionMember.id == data.borrower_member_id, InstitutionMember.institution_id == inst.id,
                                                  InstitutionMember.status == "active", InstitutionMember.role.in_(("student", "teacher"))).first()
    if not borrower:
        raise HTTPException(404, "Borrower not found. Books go to students and teachers.")
    if book.available_copies < 1:
        raise HTTPException(409, "No copy of this book is available.")
    holding = db.query(CampusLibraryTxn).filter_by(book_id=book.id, borrower_member_id=borrower.id).filter(CampusLibraryTxn.returned_at.is_(None)).first()
    if holding:
        raise HTTPException(409, "This person already has a copy of this book.")
    now, today = datetime.now(timezone.utc), date.today()
    borrow = StudentLibraryBorrow(institution_id=inst.id, student_member_id=borrower.id, book_title=book.title, isbn=book.isbn or None, author=book.author or None,
                                  issued_at=today, due_at=today + timedelta(days=data.days), status="ISSUED")
    db.add(borrow)
    db.flush()
    book.available_copies -= 1
    row = CampusLibraryTxn(institution_id=inst.id, book_id=book.id, borrower_member_id=borrower.id, borrower_role=borrower.role, issued_at=now,
                           due_at=now + timedelta(days=data.days), status="ISSUED", borrow_id=borrow.id)
    db.add(row)
    # An open reservation of this title by the borrower is now fulfilled.
    for r in db.query(StudentLibraryReservation).filter(StudentLibraryReservation.institution_id == inst.id, StudentLibraryReservation.student_member_id == borrower.id,
                                                       StudentLibraryReservation.status.in_(("PENDING", "READY")), func.lower(StudentLibraryReservation.book_title) == book.title.lower()):
        r.status, r.handled_by, r.handled_at = "FULFILLED", user.id, now
    db.flush()
    institution_svc.audit(db, inst.id, user, "admin.book_issued", f"{book.title[:60]} to member #{borrower.id}")
    institution_svc.save(db)
    return _txn(db, row, book)


def return_book(db, institution_id, user, txn_id):
    """Closes the loan, works out the overdue fine and, for a student, raises it as an invoice in Finance."""
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = db.query(CampusLibraryTxn).filter_by(id=txn_id, institution_id=inst.id).first()
    if not row:
        raise HTTPException(404, "Transaction not found.")
    if row.returned_at is not None:
        raise HTTPException(409, "This book was already returned.")
    today = date.today()
    borrow = db.get(StudentLibraryBorrow, row.borrow_id) if row.borrow_id else None
    due = borrow.due_at if borrow else institution_svc.utc(row.due_at).date()
    fine = round(max(0, (today - due).days) * FINE_PER_DAY, 2)
    row.returned_at, row.status, row.fine_amount = datetime.now(timezone.utc), "RETURNED", fine
    if borrow:
        borrow.returned_at, borrow.status, borrow.fine_amount = today, "RETURNED", fine
    book = db.query(CampusLibraryBook).filter_by(id=row.book_id).with_for_update().first()
    if book:
        book.available_copies = min(book.total_copies, book.available_copies + 1)
    if fine > 0 and row.borrower_role == "student":
        title = book.title if book else "book"
        invoice = campus_finance.create_invoice(db, inst.id, user, SimpleNamespace(
            student_member_id=row.borrower_member_id, academic_year=inst.academic_year, term_label="Library fine",
            line_items=[{"description": f"Overdue fine: {title}", "amount": fine}], due_date=today + timedelta(days=14), source_module="LIBRARY"), commit=False)
        row.fine_invoice_id = invoice.get("id")
    institution_svc.audit(db, inst.id, user, "admin.book_returned", f"txn #{row.id}, fine {fine}")
    institution_svc.save(db)
    return _txn(db, row, book)
