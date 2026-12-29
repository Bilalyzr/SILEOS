"""Staff side of the parent portal, inside a campus."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.parent import LinkFlagsIn, PtmCloseIn, PtmSlotIn, ReplyIn
from app.services import parent_staff as service
from app.services.auth_service import AuthService

router = APIRouter()
Current = Depends(AuthService.get_current_active_user)
P = "/{institution_id}"


@router.get(P + "/parent-links")
def parent_links(institution_id: int, db: Session = Depends(get_db), user=Current):
    return service.links(db, institution_id, user)


@router.put(P + "/parent-links/{parent_member_id}/{student_member_id}")
def parent_link_rights(institution_id: int, parent_member_id: int, student_member_id: int, data: LinkFlagsIn, db: Session = Depends(get_db), user=Current):
    return service.set_flags(db, institution_id, user, parent_member_id, student_member_id, data)


@router.get(P + "/ptm-teachers")
def ptm_teachers(institution_id: int, db: Session = Depends(get_db), user=Current):
    return service.teachers(db, institution_id, user)


@router.get(P + "/ptm-slots")
def ptm_slots(institution_id: int, db: Session = Depends(get_db), user=Current):
    return service.slots(db, institution_id, user)


@router.post(P + "/ptm-slots", status_code=201)
def ptm_slot_create(institution_id: int, data: PtmSlotIn, db: Session = Depends(get_db), user=Current):
    return service.create_slot(db, institution_id, user, data)


@router.patch(P + "/ptm-slots/{slot_id}")
def ptm_slot_close(institution_id: int, slot_id: int, data: PtmCloseIn, db: Session = Depends(get_db), user=Current):
    return service.close_slot(db, institution_id, user, slot_id, data)


@router.get(P + "/parent-threads")
def parent_threads(institution_id: int, db: Session = Depends(get_db), user=Current):
    return service.threads(db, institution_id, user)


@router.get(P + "/parent-threads/{thread_id}")
def parent_thread(institution_id: int, thread_id: int, db: Session = Depends(get_db), user=Current):
    return service.read_thread(db, institution_id, user, thread_id)


@router.post(P + "/parent-threads/{thread_id}/messages", status_code=201)
def parent_thread_reply(institution_id: int, thread_id: int, data: ReplyIn, db: Session = Depends(get_db), user=Current):
    return service.reply_thread(db, institution_id, user, thread_id, data.body)
