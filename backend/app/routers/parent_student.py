"""Everything about one linked child. Every route depends on the guard, so none can be reached without a link."""
from typing import Optional

from fastapi import APIRouter, Depends, File, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.parent import CheckoutIn, ConsentIn, LeaveIn, PickupIn, PtmBookIn, RideRequestIn, ThreadIn
from app.schemas.tuition import OnlineVerify
from app.services import (parent_academics, parent_commute, parent_money, parent_family, parent_fees, parent_gatepass, parent_leave, parent_messages,
                          parent_progress, parent_ptm, parent_services)
from app.services.parent_guard import child_of, current_parent

router = APIRouter()


def guard(module: Optional[str] = None):
    def resolve(student_id: int, institution_id: Optional[int] = Query(default=None, alias="institutionId", gt=0),
                db: Session = Depends(get_db), user=Depends(current_parent)):
        return child_of(db, user, student_id, institution_id, module)

    return Depends(resolve)


ANY, EXAMS, FEES, HOSTEL, BUS, NOTICES = guard(), guard("EXAMS"), guard("FINANCE"), guard("HOSTEL"), guard("TRANSPORT"), guard("NOTICES")


@router.get("/attendance")
def attendance(child=ANY, db: Session = Depends(get_db)):
    return parent_academics.attendance(db, child)


@router.get("/timetable")
def timetable(child=ANY, db: Session = Depends(get_db)):
    return parent_academics.timetable(db, child)


@router.get("/assignments")
def assignments(child=ANY, db: Session = Depends(get_db)):
    return parent_academics.assignments(db, child)


@router.get("/courses")
def courses(child=ANY, db: Session = Depends(get_db)):
    return parent_academics.courses(db, child)


@router.get("/leaves")
def leaves(child=ANY, db: Session = Depends(get_db)):
    return parent_leave.listing(db, child)


@router.post("/leaves", status_code=201)
def apply_leave(data: LeaveIn, child=ANY, db: Session = Depends(get_db)):
    return parent_leave.apply(db, child, data)


@router.post("/leaves/proof", status_code=201)
def upload_leave_proof(file: UploadFile = File(...), child=ANY, db: Session = Depends(get_db)):
    return parent_leave.upload(db, child, file.file)


@router.get("/leaves/proof/{name}")
def leave_proof(name: str, child=ANY):
    path, media = parent_leave.proof(child, name)
    return FileResponse(path, media_type=media, headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
                                                         "Content-Disposition": f'inline; filename="{name}"'})


@router.get("/exam-readiness")
def exam_readiness(child=EXAMS, db: Session = Depends(get_db)):
    return parent_progress.readiness(db, child)


@router.get("/mentoring")
def mentoring(child=ANY, db: Session = Depends(get_db)):
    return parent_progress.mentoring(db, child)


@router.get("/exams")
def exams(child=EXAMS, db: Session = Depends(get_db)):
    return parent_academics.exams(db, child)


@router.get("/results")
def results(child=EXAMS, db: Session = Depends(get_db)):
    return parent_academics.term_results(db, child)


@router.get("/exams/{exam_id}/hall-ticket")
def hall_ticket(exam_id: int, child=EXAMS, db: Session = Depends(get_db)):
    return parent_academics.hall_ticket(db, child, exam_id)


@router.get("/fees")
def fees(child=FEES, db: Session = Depends(get_db)):
    return {**parent_fees.child_fees(db, child), "onlinePayments": parent_money.online_payments(db, child)}


@router.get("/fee-statement")
def fee_statement(child=FEES, db: Session = Depends(get_db)):
    return parent_money.statement(db, child)


@router.post("/fee-orders/{order_id}/verify")
def verify_order(order_id: int, data: OnlineVerify, child=FEES, db: Session = Depends(get_db)):
    return parent_money.verify(db, child, order_id, data)


@router.post("/fee-orders/{order_id}/reconcile")
def reconcile_order(order_id: int, child=FEES, db: Session = Depends(get_db)):
    return parent_money.reconcile(db, child, order_id)


@router.post("/fees/{assignment_id}/checkout", status_code=201)
def checkout(assignment_id: int, data: CheckoutIn, child=FEES, db: Session = Depends(get_db)):
    return parent_fees.checkout(db, child, assignment_id, data)


@router.get("/receipts/{receipt_id}")
def receipt(receipt_id: int, child=FEES, db: Session = Depends(get_db)):
    return parent_fees.receipt(db, child, receipt_id)


@router.get("/hostel")
def hostel(child=HOSTEL, db: Session = Depends(get_db)):
    return parent_services.hostel(db, child)


@router.get("/gate-passes")
def gate_passes(child=HOSTEL, db: Session = Depends(get_db)):
    return parent_gatepass.passes(db, child)


@router.post("/gate-passes/{pass_id}/consent")
def consent(pass_id: int, data: ConsentIn, child=HOSTEL, db: Session = Depends(get_db)):
    return parent_gatepass.consent(db, child, pass_id, data)


@router.get("/transport")
def transport(child=BUS, db: Session = Depends(get_db)):
    return parent_services.transport(db, child)


@router.get("/transport/requests")
def ride_requests(child=BUS, db: Session = Depends(get_db)):
    return parent_commute.requests(db, child)


@router.post("/transport/requests", status_code=201)
def create_ride_request(data: RideRequestIn, child=BUS, db: Session = Depends(get_db)):
    return parent_commute.create(db, child, data)


@router.get("/notices")
def notices(child=NOTICES, db: Session = Depends(get_db)):
    return parent_family.notices(db, child)


@router.get("/class-notices")
def class_notices(child=NOTICES, db: Session = Depends(get_db)):
    return parent_family.class_notices(db, child)


@router.get("/notices/{notice_id}/attachment")
def notice_attachment(notice_id: int, child=NOTICES, db: Session = Depends(get_db)):
    path, media, name = parent_family.attachment(db, child, notice_id)
    return FileResponse(path, media_type=media, headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.post("/notices/{notice_id}/acknowledge")
def acknowledge(notice_id: int, child=NOTICES, db: Session = Depends(get_db)):
    return parent_family.acknowledge(db, child, notice_id)


@router.get("/pickup-persons")
def pickup_persons(child=ANY, db: Session = Depends(get_db)):
    return parent_family.pickup_list(db, child)


@router.post("/pickup-persons", status_code=201)
def add_pickup_person(data: PickupIn, child=ANY, db: Session = Depends(get_db)):
    return parent_family.pickup_add(db, child, data)


@router.delete("/pickup-persons/{person_id}")
def remove_pickup_person(person_id: int, child=ANY, db: Session = Depends(get_db)):
    return parent_family.pickup_deactivate(db, child, person_id)


@router.get("/ptm-slots")
def ptm_slots(child=ANY, db: Session = Depends(get_db)):
    return parent_ptm.available(db, child)


@router.post("/ptm-slots/{slot_id}/book", status_code=201)
def book_slot(slot_id: int, data: PtmBookIn, child=ANY, db: Session = Depends(get_db)):
    return parent_ptm.book(db, child, slot_id, data.agenda)


@router.get("/contacts")
def contacts(child=ANY, db: Session = Depends(get_db)):
    return parent_messages.contacts(db, child)


@router.post("/threads", status_code=201)
def start_thread(data: ThreadIn, child=ANY, db: Session = Depends(get_db)):
    return parent_messages.create(db, child, data)
