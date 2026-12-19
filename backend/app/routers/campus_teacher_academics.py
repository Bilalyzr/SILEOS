"""Teacher Timetable & Attendance routes (Phase TC6)."""
from datetime import date
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services import campus_teacher_academics as svc
from app.services.auth_service import AuthService

router = APIRouter()
Current = Depends(AuthService.get_current_active_user)
T = "/{institution_id}/teacher"


class EntryIn(BaseModel):
    student_id: int
    status: Literal["PRESENT", "ABSENT", "LATE", "OD"]
    remark: Optional[str] = Field(default=None, max_length=200)


class SubmitIn(BaseModel):
    session_id: int
    entries: List[EntryIn] = Field(min_length=1, max_length=500)


class LectureIn(BaseModel):
    course_id: int
    batch_id: int
    date: date
    unit_id: Optional[int] = None
    topic_covered: str = Field(min_length=3, max_length=300)
    delivery_mode: Literal["LECTURE", "LAB", "TUTORIAL"] = "LECTURE"
    notes: str = Field(default="", max_length=2000)
    mark_unit_completed: bool = False


class RemarkIn(BaseModel):
    remark: Optional[str] = Field(default=None, max_length=500)


@router.get(T + "/timetable")
def get_timetable(institution_id: int, db: Session = Depends(get_db), user=Current):
    return svc.timetable(db, institution_id, user)


@router.get(T + "/students/batch/{batch_id}")
def get_batch_roster(institution_id: int, batch_id: int, day: Optional[date] = Query(None, alias="date"), db: Session = Depends(get_db), user=Current):
    return svc.batch_roster(db, institution_id, user, batch_id, day)


@router.get(T + "/attendance/session")
def get_session(institution_id: int, slot_id: int, day: date = Query(alias="date"), db: Session = Depends(get_db), user=Current):
    return svc.session(db, institution_id, user, slot_id, day)


@router.post(T + "/attendance/submit")
def post_submit(institution_id: int, body: SubmitIn, db: Session = Depends(get_db), user=Current):
    return svc.submit(db, institution_id, user, body.session_id, [e.model_dump() for e in body.entries])


@router.get(T + "/lecture-logs")
def get_logs(institution_id: int, db: Session = Depends(get_db), user=Current):
    return svc.list_logs(db, institution_id, user)


@router.post(T + "/lecture-logs", status_code=201)
def post_log(institution_id: int, body: LectureIn, db: Session = Depends(get_db), user=Current):
    return svc.add_log(db, institution_id, user, body.model_dump())


@router.get(T + "/od-requests")
def get_od(institution_id: int, db: Session = Depends(get_db), user=Current):
    return svc.od_requests(db, institution_id, user)


@router.post(T + "/od-requests/{request_id}/{action}")
def post_od(institution_id: int, request_id: int, action: Literal["approve", "reject"], body: RemarkIn, db: Session = Depends(get_db), user=Current):
    return svc.decide_od(db, institution_id, user, request_id, action == "approve", body.remark)
