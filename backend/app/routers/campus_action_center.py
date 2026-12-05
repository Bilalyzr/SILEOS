"""Role-aware Today dashboard endpoints."""

from datetime import date, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services import campus_action_center as service
from app.services import campus_csv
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


@router.get("/{institution_id}/today")
def today(institution_id: int, db: Session = Depends(get_db), user=Current):
    return service.today(db, institution_id, user)


@router.get("/{institution_id}/dashboard")
def dashboard(
    institution_id: int,
    role: Literal["finance", "warden", "transport"] | None = None,
    days: int = Query(default=30, ge=7, le=365),
    student_user_id: int | None = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    user=Current,
):
    return metrics.dashboard(db, institution_id, user, role, days, student_user_id)


@router.get("/{institution_id}/attendance.csv")
def attendance_csv(
    institution_id: int,
    start: date | None = None,
    end: date | None = None,
    batch_id: int | None = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    user=Current,
):
    end = end or date.today()
    start = start or end - timedelta(days=29)
    name, body = metrics.attendance_csv(db, institution_id, user, start, end, batch_id)
    campus_csv.record_export(db, institution_id, user, "attendance", f"{start} to {end}" + (f", batch #{batch_id}" if batch_id else ""))
    return Response(
        body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{name}"', "Cache-Control": "private, no-store"},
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

