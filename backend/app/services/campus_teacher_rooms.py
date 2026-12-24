"""Room and lab bookings with conflict checks, plus a teacher's library loans and reservations."""
from datetime import date, datetime, time, timedelta, timezone
from typing import Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.campus_student import StudentLibraryBorrow, StudentLibraryReservation
from app.models.campus_teacher_ops import BOOKING_STATUSES, ROOM_KINDS, CampusRoom, CampusRoomBooking
from app.services import institution_service as institution_svc
from app.services.campus_student_library import MAX_OPEN, OPEN, _dict as reservation_dict
from app.services.campus_teacher_roster import names, scope

MAX_HOURS = 8
LIVE = ("pending", "approved")  # these hold the room; rejected and cancelled bookings do not


def _utc(v):
    return v if v.tzinfo else v.replace(tzinfo=timezone.utc)


def _booking_out(b: CampusRoomBooking, rooms: Dict[int, CampusRoom], nm: Dict[int, str]) -> dict:
    room = rooms.get(b.room_id)
    return {"id": b.id, "room_id": b.room_id, "room_name": room.name if room else "", "room_kind": room.kind if room else "",
            "member_id": b.member_id, "member_name": nm.get(b.member_id, ""), "starts_at": _utc(b.starts_at).isoformat(),
            "ends_at": _utc(b.ends_at).isoformat(), "purpose": b.purpose, "status": b.status, "decision_note": b.decision_note}


def conflicts(db: Session, room_id: int, starts_at, ends_at, exclude_id: Optional[int] = None) -> List[CampusRoomBooking]:
    q = db.query(CampusRoomBooking).filter(CampusRoomBooking.room_id == room_id, CampusRoomBooking.status.in_(LIVE),
                                           CampusRoomBooking.starts_at < ends_at, CampusRoomBooking.ends_at > starts_at)
    if exclude_id:
        q = q.filter(CampusRoomBooking.id != exclude_id)
    return q.order_by(CampusRoomBooking.starts_at).all()


def _room(db, institution, room_id: int) -> CampusRoom:
    room = db.get(CampusRoom, room_id)
    if not room or room.institution_id != institution.id or not room.active:
        raise HTTPException(404, "Room not found.")
    return room


def _check_window(starts_at, ends_at):
    s, e = _utc(starts_at), _utc(ends_at)
    if e <= s:
        raise HTTPException(422, "The end time must be after the start time.")
    if e - s > timedelta(hours=MAX_HOURS):
        raise HTTPException(422, f"A booking can be at most {MAX_HOURS} hours.")
    if s < datetime.now(timezone.utc) - timedelta(minutes=5):
        raise HTTPException(422, "Choose a start time in the future.")
    return s, e


def list_rooms(db: Session, institution_id: int, user, kind: Optional[str] = None, day: Optional[date] = None) -> List[dict]:
    institution, _ = scope(db, institution_id, user)
    q = db.query(CampusRoom).filter_by(institution_id=institution.id, active=True)
    if kind:
        if kind not in ROOM_KINDS:
            raise HTTPException(422, "Unknown room type.")
        q = q.filter(CampusRoom.kind == kind)
    day = day or date.today()
    lo = datetime.combine(day, time.min, tzinfo=timezone.utc)
    out = []
    for room in q.order_by(CampusRoom.kind, CampusRoom.name):
        taken = conflicts(db, room.id, lo, lo + timedelta(days=1))
        out.append({"id": room.id, "name": room.name, "kind": room.kind, "capacity": room.capacity, "needs_approval": room.needs_approval,
                    "booked": [{"starts_at": _utc(b.starts_at).isoformat(), "ends_at": _utc(b.ends_at).isoformat(), "status": b.status} for b in taken]})
    return out


def check(db: Session, institution_id: int, user, room_id: int, starts_at, ends_at) -> dict:
    institution, _ = scope(db, institution_id, user)
    _room(db, institution, room_id)
    s, e = _check_window(starts_at, ends_at)
    hits = conflicts(db, room_id, s, e)
    return {"available": not hits, "conflicts": [{"starts_at": _utc(b.starts_at).isoformat(), "ends_at": _utc(b.ends_at).isoformat(), "status": b.status} for b in hits]}


def book(db: Session, institution_id: int, user, data: dict) -> dict:
    institution, member = institution_svc.scope(db, institution_id, user, institution_svc.STAFF, lock=True)  # lock serialises overlap checks
    institution_svc.require_staff_record(member)
    room = _room(db, institution, data["room_id"])
    s, e = _check_window(data["starts_at"], data["ends_at"])
    if conflicts(db, room.id, s, e):
        raise HTTPException(409, f"{room.name} is already booked in that time. Pick another slot or room.")
    row = CampusRoomBooking(institution_id=institution.id, room_id=room.id, member_id=member.id, starts_at=s, ends_at=e,
                            purpose=data.get("purpose", "").strip(), status="pending" if room.needs_approval else "approved")
    db.add(row)
    institution_svc.save(db)
    return _booking_out(row, {room.id: room}, names(db, [member.id]))


def my_bookings(db: Session, institution_id: int, user) -> List[dict]:
    institution, member = scope(db, institution_id, user)
    rows = db.query(CampusRoomBooking).filter_by(institution_id=institution.id, member_id=member.id).order_by(CampusRoomBooking.starts_at.desc()).limit(100).all()
    rooms = {r.id: r for r in db.query(CampusRoom).filter(CampusRoom.id.in_({b.room_id for b in rows}))} if rows else {}
    return [_booking_out(b, rooms, {}) for b in rows]


def cancel(db: Session, institution_id: int, user, booking_id: int) -> dict:
    institution, member = scope(db, institution_id, user)
    row = db.get(CampusRoomBooking, booking_id)
    if not row or row.institution_id != institution.id or row.member_id != member.id:
        raise HTTPException(404, "Booking not found.")
    if row.status not in LIVE:
        raise HTTPException(409, "This booking is already closed.")
    row.status = "cancelled"
    institution_svc.save(db)
    return _booking_out(row, {r.id: r for r in db.query(CampusRoom).filter_by(id=row.room_id)}, {})


# ---- owner / admin desk (API only; there is no admin screen for rooms yet)

def create_room(db: Session, institution_id: int, user, data: dict) -> dict:
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.OPERATIONS)
    if data["kind"] not in ROOM_KINDS:
        raise HTTPException(422, "Unknown room type.")
    room = CampusRoom(institution_id=institution.id, name=data["name"].strip(), kind=data["kind"], capacity=data.get("capacity", 0),
                      needs_approval=bool(data.get("needs_approval", data["kind"] == "SEMINAR_HALL")))
    db.add(room)
    institution_svc.save(db)
    return {"id": room.id, "name": room.name, "kind": room.kind}


def list_all_bookings(db: Session, institution_id: int, user, status: Optional[str] = None) -> List[dict]:
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.OPERATIONS)
    q = db.query(CampusRoomBooking).filter_by(institution_id=institution.id)
    if status:
        if status not in BOOKING_STATUSES:
            raise HTTPException(422, "Unknown status.")
        q = q.filter(CampusRoomBooking.status == status)
    rows = q.order_by(CampusRoomBooking.starts_at).limit(300).all()
    rooms = {r.id: r for r in db.query(CampusRoom).filter_by(institution_id=institution.id)}
    return [_booking_out(b, rooms, names(db, {x.member_id for x in rows})) for b in rows]


def decide(db: Session, institution_id: int, user, booking_id: int, approve: bool, note: str) -> dict:
    institution, _ = institution_svc.scope(db, institution_id, user, institution_svc.OPERATIONS, lock=True)
    row = db.get(CampusRoomBooking, booking_id)
    if not row or row.institution_id != institution.id:
        raise HTTPException(404, "Booking not found.")
    if row.status != "pending":
        raise HTTPException(409, "Only a pending booking can be decided.")
    if approve and conflicts(db, row.room_id, row.starts_at, row.ends_at, exclude_id=row.id):
        raise HTTPException(409, "Another booking now holds this slot.")
    row.status, row.decided_by, row.decision_note = ("approved" if approve else "rejected"), user.id, note.strip()
    institution_svc.save(db)
    return _booking_out(row, {r.id: r for r in db.query(CampusRoom).filter_by(id=row.room_id)}, {})


# ---------------------------------------------------------------- library (staff borrower)

def loans(db: Session, institution_id: int, user) -> dict:
    institution, member = scope(db, institution_id, user)
    today = date.today()
    out = []
    for b in db.query(StudentLibraryBorrow).filter(StudentLibraryBorrow.institution_id == institution.id, StudentLibraryBorrow.student_member_id == member.id,
                                                   StudentLibraryBorrow.returned_at.is_(None)).order_by(StudentLibraryBorrow.due_at):
        out.append({"id": b.id, "book_title": b.book_title, "author": b.author, "issued_at": b.issued_at.isoformat(), "due_at": b.due_at.isoformat(),
                    "overdue": b.due_at < today, "days_overdue": max(0, (today - b.due_at).days)})
    res = db.query(StudentLibraryReservation).filter_by(institution_id=institution.id, student_member_id=member.id).order_by(StudentLibraryReservation.id.desc()).limit(50).all()
    return {"loans": out, "reservations": [reservation_dict(r) for r in res]}


def catalog(db: Session, institution_id: int, user, q: str) -> List[dict]:
    """The campus catalogue (kept on the admin Library desk), then titles already lent or reserved."""
    from app.models.campus_admin import CampusLibraryBook

    institution, _ = scope(db, institution_id, user)
    if not q.strip():
        return []
    term = f"%{q.strip().lower()}%"
    books = (db.query(CampusLibraryBook).filter(CampusLibraryBook.institution_id == institution.id,
             func.lower(CampusLibraryBook.title).like(term) | func.lower(CampusLibraryBook.author).like(term)).order_by(CampusLibraryBook.title).limit(25).all())
    out = [{"book_title": b.title, "author": b.author or None, "available_copies": b.available_copies, "isbn": b.isbn or None} for b in books]
    seen = {b["book_title"].lower() for b in out}
    rows = (db.query(StudentLibraryBorrow.book_title, StudentLibraryBorrow.author).filter(StudentLibraryBorrow.institution_id == institution.id,
            func.lower(StudentLibraryBorrow.book_title).like(term)).distinct().limit(25).all())
    return (out + [{"book_title": t, "author": a} for t, a in rows if t.lower() not in seen])[:25]


def reserve(db: Session, institution_id: int, user, data: dict) -> dict:
    institution, member = scope(db, institution_id, user)
    title = data["book_title"].strip()
    open_rows = db.query(StudentLibraryReservation).filter(StudentLibraryReservation.institution_id == institution.id,
                                                           StudentLibraryReservation.student_member_id == member.id, StudentLibraryReservation.status.in_(OPEN)).all()
    if len(open_rows) >= MAX_OPEN:
        raise HTTPException(409, f"You already have {MAX_OPEN} open reservations.")
    if any(r.book_title.lower() == title.lower() for r in open_rows):
        raise HTTPException(409, "You already have an open reservation for this book.")
    row = StudentLibraryReservation(institution_id=institution.id, student_member_id=member.id, book_title=title,
                                    author=(data.get("author") or "").strip() or None, note=(data.get("note") or "").strip() or None)
    db.add(row)
    institution_svc.save(db)
    return reservation_dict(row)


def cancel_reservation(db: Session, institution_id: int, user, rid: int) -> dict:
    institution, member = scope(db, institution_id, user)
    row = db.query(StudentLibraryReservation).filter_by(id=rid, institution_id=institution.id, student_member_id=member.id).first()
    if not row:
        raise HTTPException(404, "Reservation not found.")
    if row.status not in OPEN:
        raise HTTPException(409, "Only an open reservation can be cancelled.")
    row.status = "CANCELLED"
    institution_svc.save(db)
    return reservation_dict(row)
