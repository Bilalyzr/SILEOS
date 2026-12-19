"""Teacher operations routes (Phase TC4): batches, progress, notices, exams, bookings, library, profile and leave."""
from datetime import date, datetime
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, File, Query, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.campus_staff import LeaveCreate
from app.services import campus_teacher_dashboard as dash
from app.services import campus_teacher_exams as exams
from app.services import campus_teacher_profile as profile
from app.services import campus_teacher_roster as roster
from app.services import campus_teacher_rooms as rooms
from app.services.auth_service import AuthService

router = APIRouter()
Current = Depends(AuthService.get_current_active_user)
T = "/{institution_id}/teacher"


class InterventionIn(BaseModel):
    student_member_id: int
    trigger_reason: str = Field(min_length=3, max_length=200)
    notes: str = Field(default="", max_length=4000)
    action_plan: str = Field(min_length=3, max_length=4000)
    follow_up_on: Optional[date] = None


class InterventionPatch(BaseModel):
    status: Optional[Literal["open", "in_progress", "resolved"]] = None
    notes: Optional[str] = Field(default=None, max_length=4000)
    action_plan: Optional[str] = Field(default=None, max_length=4000)
    follow_up_on: Optional[date] = None


class NoticeIn(BaseModel):
    batch_id: int
    course_id: Optional[int] = None
    title: str = Field(min_length=3, max_length=200)
    body: str = Field(min_length=3, max_length=5000)
    priority: Literal["NORMAL", "IMPORTANT", "URGENT"] = "NORMAL"
    attachment: Optional[str] = Field(default=None, max_length=500)


class SheetEntry(BaseModel):
    member_id: int
    marks: Optional[float] = None
    absent: bool = False
    remarks: str = Field(default="", max_length=500)


class SheetIn(BaseModel):
    entries: List[SheetEntry] = Field(max_length=500)
    submit: bool = False


class InvigilatorIn(BaseModel):
    member_id: int
    hall: str = Field(default="", max_length=80)
    reporting_at: datetime


class ReevalReview(BaseModel):
    outcome: Literal["revise", "reject"]
    revised_marks: Optional[float] = None
    remark: str = Field(default="", max_length=500)


class BookingIn(BaseModel):
    room_id: int
    starts_at: datetime
    ends_at: datetime
    purpose: str = Field(default="", max_length=200)


class RoomIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    kind: Literal["LAB", "SMART_CLASSROOM", "SEMINAR_HALL"]
    capacity: int = Field(default=0, ge=0, le=5000)
    needs_approval: Optional[bool] = None


class DecideIn(BaseModel):
    approve: bool
    note: str = Field(default="", max_length=300)


class ReserveIn(BaseModel):
    book_title: str = Field(min_length=2, max_length=200)
    author: Optional[str] = Field(default=None, max_length=120)
    note: Optional[str] = Field(default=None, max_length=500)


class ProfilePatch(BaseModel):
    phone: Optional[str] = Field(default=None, max_length=30)
    office_hours: Optional[str] = Field(default=None, max_length=200)
    notify_email: Optional[bool] = None
    notify_push: Optional[bool] = None
    notify_digest: Optional[bool] = None


class Handover(BaseModel):
    event_id: int
    member_id: int


class LeaveApply(LeaveCreate):
    handovers: List[Handover] = Field(default_factory=list, max_length=100)


# ---- batches, roster, progress
@router.get(T + "/dashboard")
def teacher_dashboard(institution_id: int, period: Literal["today", "7d", "term"] = "today", db: Session = Depends(get_db), user=Current):
    return dash.dashboard(db, institution_id, user, period)


@router.get(T + "/batches")
def get_batches(institution_id: int, db: Session = Depends(get_db), user=Current):
    return roster.list_batches(db, institution_id, user)


@router.get(T + "/batches/{batch_id}/students")
def get_roster(institution_id: int, batch_id: int, db: Session = Depends(get_db), user=Current):
    return roster.roster(db, institution_id, user, batch_id)


@router.get(T + "/students/{student_id}/academic")
def get_student(institution_id: int, student_id: int, db: Session = Depends(get_db), user=Current):
    return roster.student_academic(db, institution_id, user, student_id)


@router.get(T + "/progress/analytics")
def get_analytics(institution_id: int, batch_id: Optional[int] = Query(None), db: Session = Depends(get_db), user=Current):
    return roster.analytics(db, institution_id, user, batch_id)


@router.get(T + "/interventions")
def get_interventions(institution_id: int, status: Optional[str] = Query(None, pattern="^(open|in_progress|resolved)$"), db: Session = Depends(get_db), user=Current):
    return roster.list_interventions(db, institution_id, user, status)


@router.post(T + "/interventions", status_code=201)
def post_intervention(institution_id: int, body: InterventionIn, db: Session = Depends(get_db), user=Current):
    return roster.create_intervention(db, institution_id, user, body.model_dump())


@router.patch(T + "/interventions/{iv_id}")
def patch_intervention(institution_id: int, iv_id: int, body: InterventionPatch, db: Session = Depends(get_db), user=Current):
    return roster.update_intervention(db, institution_id, user, iv_id, body.model_dump(exclude_unset=True))


# ---- notices
@router.get(T + "/notices")
def get_notices(institution_id: int, db: Session = Depends(get_db), user=Current):
    return profile.list_notices(db, institution_id, user)


@router.post(T + "/notices", status_code=201)
def post_notice(institution_id: int, body: NoticeIn, db: Session = Depends(get_db), user=Current):
    return profile.post_notice(db, institution_id, user, body.model_dump())


@router.post(T + "/notices/upload", status_code=201)
def upload_notice_file(institution_id: int, file: UploadFile = File(...), db: Session = Depends(get_db), user=Current):
    return profile.upload_attachment(db, institution_id, user, file.file)


@router.get("/{institution_id}/notice-files/{name}")
def download_notice_file(institution_id: int, name: str, db: Session = Depends(get_db), user=Current):
    path, media = profile.open_attachment(db, institution_id, user, name)
    return FileResponse(path, media_type=media, headers={"Content-Disposition": f'inline; filename="{name}"'})


# ---- exams
@router.get(T + "/exam-papers")
def get_papers(institution_id: int, upcoming: bool = Query(False), db: Session = Depends(get_db), user=Current):
    return exams.list_papers(db, institution_id, user, upcoming)


@router.get(T + "/exam-papers/{paper_id}/sheet")
def get_sheet(institution_id: int, paper_id: int, db: Session = Depends(get_db), user=Current):
    return exams.sheet(db, institution_id, user, paper_id)


@router.put(T + "/exam-papers/{paper_id}/sheet")
def put_sheet(institution_id: int, paper_id: int, body: SheetIn, db: Session = Depends(get_db), user=Current):
    return exams.save_sheet(db, institution_id, user, paper_id, [e.model_dump() for e in body.entries], body.submit)


@router.post(T + "/exam-papers/{paper_id}/unlock")
def post_unlock(institution_id: int, paper_id: int, db: Session = Depends(get_db), user=Current):
    return exams.unlock(db, institution_id, user, paper_id)


@router.post(T + "/exam-papers/{paper_id}/invigilators", status_code=201)
def post_invigilator(institution_id: int, paper_id: int, body: InvigilatorIn, db: Session = Depends(get_db), user=Current):
    return exams.assign_invigilator(db, institution_id, user, paper_id, body.model_dump())


@router.get(T + "/invigilation")
def get_invigilation(institution_id: int, db: Session = Depends(get_db), user=Current):
    return exams.invigilation(db, institution_id, user)


@router.get(T + "/reevaluations")
def get_reevals(institution_id: int, status: Optional[str] = Query(None), db: Session = Depends(get_db), user=Current):
    return exams.list_reevals(db, institution_id, user, status)


@router.post(T + "/reevaluations/{reeval_id}/review")
def post_reeval_review(institution_id: int, reeval_id: int, body: ReevalReview, db: Session = Depends(get_db), user=Current):
    return exams.review_reeval(db, institution_id, user, reeval_id, body.model_dump())


# ---- rooms and library
@router.get(T + "/rooms")
def get_rooms(institution_id: int, kind: Optional[str] = Query(None), day: Optional[date] = Query(None), db: Session = Depends(get_db), user=Current):
    return rooms.list_rooms(db, institution_id, user, kind, day)


@router.get(T + "/rooms/check")
def get_room_check(institution_id: int, room_id: int, starts_at: datetime, ends_at: datetime, db: Session = Depends(get_db), user=Current):
    return rooms.check(db, institution_id, user, room_id, starts_at, ends_at)


@router.get(T + "/room-bookings")
def get_my_bookings(institution_id: int, db: Session = Depends(get_db), user=Current):
    return rooms.my_bookings(db, institution_id, user)


@router.post(T + "/room-bookings", status_code=201)
def post_booking(institution_id: int, body: BookingIn, db: Session = Depends(get_db), user=Current):
    return rooms.book(db, institution_id, user, body.model_dump())


@router.post(T + "/room-bookings/{booking_id}/cancel")
def post_cancel_booking(institution_id: int, booking_id: int, db: Session = Depends(get_db), user=Current):
    return rooms.cancel(db, institution_id, user, booking_id)


@router.post("/{institution_id}/rooms", status_code=201)
def post_room(institution_id: int, body: RoomIn, db: Session = Depends(get_db), user=Current):
    return rooms.create_room(db, institution_id, user, body.model_dump(exclude_unset=True))


@router.get("/{institution_id}/room-bookings")
def get_all_bookings(institution_id: int, status: Optional[str] = Query(None), db: Session = Depends(get_db), user=Current):
    return rooms.list_all_bookings(db, institution_id, user, status)


@router.post("/{institution_id}/room-bookings/{booking_id}/decide")
def post_decide(institution_id: int, booking_id: int, body: DecideIn, db: Session = Depends(get_db), user=Current):
    return rooms.decide(db, institution_id, user, booking_id, body.approve, body.note)


@router.get(T + "/library")
def get_library(institution_id: int, db: Session = Depends(get_db), user=Current):
    return rooms.loans(db, institution_id, user)


@router.get(T + "/library/catalog")
def get_catalog(institution_id: int, q: str = Query("", max_length=100), db: Session = Depends(get_db), user=Current):
    return rooms.catalog(db, institution_id, user, q)


@router.post(T + "/library/reservations", status_code=201)
def post_reservation(institution_id: int, body: ReserveIn, db: Session = Depends(get_db), user=Current):
    return rooms.reserve(db, institution_id, user, body.model_dump())


@router.post(T + "/library/reservations/{rid}/cancel")
def post_cancel_reservation(institution_id: int, rid: int, db: Session = Depends(get_db), user=Current):
    return rooms.cancel_reservation(db, institution_id, user, rid)


# ---- profile and leave
@router.get(T + "/profile")
def get_profile(institution_id: int, db: Session = Depends(get_db), user=Current):
    return profile.profile(db, institution_id, user)


@router.patch(T + "/profile")
def patch_profile(institution_id: int, body: ProfilePatch, db: Session = Depends(get_db), user=Current):
    return profile.update_profile(db, institution_id, user, body.model_dump(exclude_unset=True))


@router.get(T + "/leave/slots")
def get_leave_slots(institution_id: int, starts_on: date, ends_on: date, db: Session = Depends(get_db), user=Current):
    return profile.leave_slots(db, institution_id, user, starts_on, ends_on)


@router.post(T + "/leave", status_code=201)
def post_leave(institution_id: int, body: LeaveApply, db: Session = Depends(get_db), user=Current):
    return profile.apply_leave(db, institution_id, user, body, [h.model_dump() for h in body.handovers])
