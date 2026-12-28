"""Parent portal API (/api/v1/parent). The parent is the session; a child is only ever reached through the guard."""
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.routers.parent_student import router as student_router
from app.schemas.parent import PrefsIn, ProfileIn, ReplyIn
from app.services import parent_dashboard, parent_family, parent_fees, parent_messages, parent_profile, parent_ptm
from app.services.parent_guard import current_parent

router = APIRouter()
router.include_router(student_router, prefix="/students/{student_id}")


@router.get("/children")
def children(db: Session = Depends(get_db), user=Depends(current_parent)):
    return parent_dashboard.children(db, user)


@router.get("/dashboard")
def dashboard(student_id: Optional[int] = Query(default=None, alias="studentId", gt=0),
              institution_id: Optional[int] = Query(default=None, alias="institutionId", gt=0),
              period: Literal["week", "term", "all"] = "term",
              db: Session = Depends(get_db), user=Depends(current_parent)):
    return parent_dashboard.dashboard(db, user, student_id, institution_id, period)


@router.get("/fees/summary")
def fees_summary(db: Session = Depends(get_db), user=Depends(current_parent)):
    return parent_fees.summary(db, user)


@router.get("/profile")
def profile(db: Session = Depends(get_db), user=Depends(current_parent)):
    return parent_profile.get(db, user)


@router.put("/profile")
def save_profile(data: ProfileIn, db: Session = Depends(get_db), user=Depends(current_parent)):
    return parent_profile.save(db, user, data)


@router.get("/preferences")
def preferences(db: Session = Depends(get_db), user=Depends(current_parent)):
    return parent_family.get_prefs(db, user)


@router.put("/preferences")
def save_preferences(data: PrefsIn, db: Session = Depends(get_db), user=Depends(current_parent)):
    return parent_family.save_prefs(db, user, data)


@router.get("/ptm-bookings")
def bookings(db: Session = Depends(get_db), user=Depends(current_parent)):
    return parent_ptm.mine(db, user)


@router.delete("/ptm-bookings/{slot_id}")
def cancel_booking(slot_id: int, db: Session = Depends(get_db), user=Depends(current_parent)):
    return parent_ptm.cancel(db, user, slot_id)


@router.get("/threads")
def threads(db: Session = Depends(get_db), user=Depends(current_parent)):
    return parent_messages.listing(db, user)


@router.get("/threads/{thread_id}")
def thread(thread_id: int, db: Session = Depends(get_db), user=Depends(current_parent)):
    return parent_messages.read(db, user, thread_id)


@router.post("/threads/{thread_id}/messages", status_code=201)
def reply(thread_id: int, data: ReplyIn, db: Session = Depends(get_db), user=Depends(current_parent)):
    return parent_messages.reply(db, user, thread_id, data.body)


@router.post("/threads/{thread_id}/resolve")
def resolve(thread_id: int, db: Session = Depends(get_db), user=Depends(current_parent)):
    return parent_messages.resolve(db, user, thread_id)
