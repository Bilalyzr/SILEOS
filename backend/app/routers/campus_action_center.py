"""Role-aware Today dashboard endpoints."""

from datetime import date, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services import campus_action_center as service
from app.services import campus_export
from app.services import campus_report_schedules as schedules
from app.services import campus_saved_views as saved_views
from app.services import campus_metrics as metrics
from app.services.auth_service import AuthService


router = APIRouter()
Current = Depends(AuthService.get_current_active_user)


class ActionCreate(BaseModel):
    kind: str = Field(default="task", min_length=2, max_length=30)
    title: str = Field(min_length=2, max_length=180)
    detail: str = Field(default="", max_length=3000)
    priority: Literal["low", "normal", "high", "urgent"] = "normal"
    assigned_member_id: int | None = None
    due_at: datetime | None = None
    href: str = Field(default="", max_length=500)


class ActionUpdate(BaseModel):
    status: Literal["open", "done", "snoozed"]


class SavedViewCreate(BaseModel):
    page: str = Field(min_length=2, max_length=40)
    name: str = Field(min_length=1, max_length=60)
    query: str = Field(default="", max_length=400)
    shared: bool = False


class ScheduleCreate(BaseModel):
    report: Literal["aging", "collection"]
    frequency: Literal["weekly", "monthly"]
    format: Literal["csv", "xlsx", "pdf"] = "xlsx"
    member_ids: list[int] = Field(min_length=1, max_length=5)


class ScheduleActive(BaseModel):
    active: bool


@router.get("/{institution_id}/report-schedules")
def list_report_schedules(institution_id: int, db: Session = Depends(get_db), user=Current):
    return {"schedules": schedules.list_schedules(db, institution_id, user), "recipients": schedules.candidates(db, institution_id, user)}


@router.post("/{institution_id}/report-schedules", status_code=status.HTTP_201_CREATED)
def create_report_schedule(institution_id: int, body: ScheduleCreate, db: Session = Depends(get_db), user=Current):
    return schedules.create(db, institution_id, user, report=body.report, frequency=body.frequency, fmt=body.format, member_ids=body.member_ids)


@router.patch("/{institution_id}/report-schedules/{schedule_id}")
def set_report_schedule_active(institution_id: int, schedule_id: int, body: ScheduleActive, db: Session = Depends(get_db), user=Current):
    return schedules.set_active(db, institution_id, user, schedule_id, body.active)


@router.post("/{institution_id}/report-schedules/{schedule_id}/send-now")
def send_report_schedule_now(institution_id: int, schedule_id: int, db: Session = Depends(get_db), user=Current):
    return schedules.send_now(db, institution_id, user, schedule_id)


@router.delete("/{institution_id}/report-schedules/{schedule_id}")
def delete_report_schedule(institution_id: int, schedule_id: int, db: Session = Depends(get_db), user=Current):
    return schedules.delete(db, institution_id, user, schedule_id)


@router.get("/{institution_id}/saved-views")
def list_saved_views(institution_id: int, page: str = Query(min_length=2, max_length=40), db: Session = Depends(get_db), user=Current):
    return saved_views.list_views(db, institution_id, user, page)


@router.post("/{institution_id}/saved-views", status_code=status.HTTP_201_CREATED)
def create_saved_view(institution_id: int, body: SavedViewCreate, db: Session = Depends(get_db), user=Current):
    return saved_views.create(db, institution_id, user, page=body.page, name=body.name, query=body.query, shared=body.shared)


@router.delete("/{institution_id}/saved-views/{view_id}")
def delete_saved_view(institution_id: int, view_id: int, db: Session = Depends(get_db), user=Current):
    return saved_views.delete(db, institution_id, user, view_id)


@router.get("/{institution_id}/today")
def today(institution_id: int, db: Session = Depends(get_db), user=Current):
    return service.today(db, institution_id, user)


@router.get("/{institution_id}/dashboard")
def dashboard(
    institution_id: int,
    role: Literal["finance", "warden", "transport"] | None = None,
    days: int = Query(default=30, ge=7, le=365),
    student_user_id: int | None = Query(default=None, gt=0),
    compare: bool = Query(default=False),
    start: date | None = None,
    end: date | None = None,
    db: Session = Depends(get_db),
    user=Current,
):
    return metrics.dashboard(db, institution_id, user, role, days, student_user_id, compare, start, end)


@router.get("/{institution_id}/attendance.csv")
def attendance_csv(
    institution_id: int,
    start: date | None = None,
    end: date | None = None,
    batch_id: int | None = Query(default=None, gt=0),
    fmt: Literal["csv", "xlsx", "pdf"] = Query(default="csv", alias="format"),
    db: Session = Depends(get_db),
    user=Current,
):
    end = end or date.today()
    start = start or end - timedelta(days=29)
    name, body = metrics.attendance_csv(db, institution_id, user, start, end, batch_id)
    return campus_export.respond(
        db, institution_id, user, report="attendance", body=body, fmt=fmt,
        stem=name.rsplit(".", 1)[0], detail=f"{start} to {end}" + (f", batch #{batch_id}" if batch_id else ""),
    )


@router.post("/{institution_id}/today/actions", status_code=status.HTTP_201_CREATED)
def create_action(
    institution_id: int,
    data: ActionCreate,
    db: Session = Depends(get_db),
    user=Current,
):
    return service.create_action(db, institution_id, user, data)


@router.patch("/{institution_id}/today/actions/{action_id}")
def update_action(
    institution_id: int,
    action_id: str,
    data: ActionUpdate,
    db: Session = Depends(get_db),
    user=Current,
):
    return service.update_action(db, institution_id, action_id, user, data.status)

