"""Campus transport: routes, stops, assignments, boarding and the learner view."""

from typing import Literal
from datetime import date, timedelta
import re

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.campus_transport import AssignmentCreate, BoardingPut, RouteCreate, RouteUpdate
from app.services import campus_export
from app.services import campus_transport as service
from app.services.auth_service import AuthService


router = APIRouter()
Current = Depends(AuthService.get_current_active_user)


def _ascii(value):
    return re.sub(r"[^A-Za-z0-9._-]+", "-", value).strip("-") or "route"


@router.get("/{institution_id}/transport/routes")
def routes(institution_id: int, db: Session = Depends(get_db), user=Current):
    return service.list_routes(db, institution_id, user)


@router.post("/{institution_id}/transport/routes", status_code=201)
def route_create(institution_id: int, data: RouteCreate, db: Session = Depends(get_db), user=Current):
    return service.create_route(db, institution_id, user, data)


@router.patch("/{institution_id}/transport/routes/{route_id}")
def route_update(institution_id: int, route_id: int, data: RouteUpdate, db: Session = Depends(get_db), user=Current):
    return service.update_route(db, institution_id, user, route_id, data)


@router.get("/{institution_id}/transport/routes/{route_id}/roster")
def roster(institution_id: int, route_id: int, day: date | None = None, db: Session = Depends(get_db), user=Current):
    return service.roster(db, institution_id, user, route_id, day)


@router.get("/{institution_id}/transport/routes/{route_id}/roster.csv")
def roster_csv(institution_id: int, route_id: int, fmt: Literal["csv", "xlsx", "pdf"] = Query(default="csv", alias="format"), db: Session = Depends(get_db), user=Current):
    body, name = service.roster_csv(db, institution_id, user, route_id)
    return campus_export.respond(db, institution_id, user, report="transport_roster", body=body, stem=f"transport-{_ascii(name)}", fmt=fmt, detail=f"route #{route_id}")


@router.get("/{institution_id}/transport/routes/{route_id}/boarding.csv")
def boarding_csv(
    institution_id: int,
    route_id: int,
    start: date | None = None,
    end: date | None = None,
    fmt: Literal["csv", "xlsx", "pdf"] = Query(default="csv", alias="format"),
    db: Session = Depends(get_db),
    user=Current,
):
    end = end or date.today()
    start = start or end - timedelta(days=29)
    body, name = service.boarding_csv(db, institution_id, user, route_id, start, end)
    return campus_export.respond(
        db, institution_id, user, report="transport_boarding", body=body, fmt=fmt,
        stem=f"boarding-{_ascii(name)}-{start.isoformat()}-to-{end.isoformat()}", detail=f"route #{route_id}, {start} to {end}",
    )


@router.get("/{institution_id}/transport/occupancy.csv")
def occupancy_csv(institution_id: int, fmt: Literal["csv", "xlsx", "pdf"] = Query(default="csv", alias="format"), db: Session = Depends(get_db), user=Current):
    body = service.occupancy_csv(db, institution_id, user)
    return campus_export.respond(db, institution_id, user, report="transport_occupancy", body=body, stem="transport-occupancy", fmt=fmt)


@router.put("/{institution_id}/transport/routes/{route_id}/boarding")
def boarding(institution_id: int, route_id: int, data: BoardingPut, db: Session = Depends(get_db), user=Current):
    return service.put_boarding(db, institution_id, user, route_id, data)


@router.post("/{institution_id}/transport/routes/{route_id}/assignments", status_code=201)
def assignment_create(institution_id: int, route_id: int, data: AssignmentCreate, db: Session = Depends(get_db), user=Current):
    return service.assign_student(db, institution_id, user, route_id, data)


@router.post("/{institution_id}/transport/assignments/{assignment_id}/end")
def assignment_end(institution_id: int, assignment_id: int, db: Session = Depends(get_db), user=Current):
    return service.end_assignment(db, institution_id, user, assignment_id)


@router.get("/{institution_id}/transport/assignments")
def assignments(
    institution_id: int,
    status: str = Query(default="active"),
    route_id: int | None = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    user=Current,
):
    """Campus-wide rider roster with passes and the Finance fee badge (T3)."""
    return service.list_assignments(db, institution_id, user, status, route_id)


@router.post("/{institution_id}/transport/trips/generate")
def trips_generate(institution_id: int, data: dict, db: Session = Depends(get_db), user=Current):
    """Populate the dispatch board for a date+shift (spec T3 'Generate Today's
    Trips')."""
    from datetime import date as date_type

    trip_date = data.get("trip_date")
    shift = data.get("shift", "MORNING")
    if not trip_date:
        from fastapi import HTTPException

        raise HTTPException(422, "trip_date is required")
    return service.generate_trips(db, institution_id, user, date_type.fromisoformat(trip_date), shift)


@router.get("/{institution_id}/transport/me")
def me(
    institution_id: int,
    student_user_id: int | None = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    user=Current,
):
    return service.me(db, institution_id, user, student_user_id)
