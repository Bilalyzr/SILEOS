"""Campus hostel (H1): transfers, checkout clearance, gate-pass gate, roll call, mess, complaints."""

from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.campus_hostel import (
    ApplicationApprove,
    ApplicationCreate,
    BedBlock,
    ClearanceSave,
    ComplaintAssign,
    ComplaintCreate,
    ComplaintTransition,
    FeedbackCreate,
    GenderSet,
    ManualPassCreate,
    GuestMealCreate,
    MealPlanSet,
    MessRate,
    MenuPut,
    PassDecision,
    PlanBulk,
    RebateCreate,
    RollCallOpen,
    RollEntriesPut,
    TransferCreate,
)
from app.services import campus_hostel as hostel
from app.services import campus_hostel_applications as applications
from app.services import campus_hostel_dashboard as dashboard
from app.services import campus_hostel_directory as directory
from app.services import campus_hostel_complaints as complaints
from app.services import campus_hostel_mess as mess
from app.services import campus_hostel_rollcall as rollcall
from app.services.auth_service import AuthService


router = APIRouter()
Current = Depends(AuthService.get_current_active_user)
P = "/{institution_id}/hostel"


# ------------------------------------------------- residency lifecycle


@router.post(P + "/allocations/{allocation_id}/transfer")
def allocation_transfer(institution_id: int, allocation_id: int, data: TransferCreate, db: Session = Depends(get_db), user=Current):
    return hostel.transfer(db, institution_id, user, allocation_id, data)


@router.get(P + "/transfers")
def transfers(institution_id: int, member_id: int | None = Query(default=None, gt=0), db: Session = Depends(get_db), user=Current):
    return hostel.transfer_history(db, institution_id, user, member_id)


@router.get(P + "/allocations/{allocation_id}/clearance")
def clearance_get(institution_id: int, allocation_id: int, db: Session = Depends(get_db), user=Current):
    return hostel.get_clearance(db, institution_id, user, allocation_id)


@router.put(P + "/allocations/{allocation_id}/clearance")
def clearance_put(institution_id: int, allocation_id: int, data: ClearanceSave, db: Session = Depends(get_db), user=Current):
    return hostel.save_clearance(db, institution_id, user, allocation_id, data)


@router.put(P + "/residents/{member_id}/gender")
def resident_gender(institution_id: int, member_id: int, data: GenderSet, db: Session = Depends(get_db), user=Current):
    return hostel.set_gender(db, institution_id, user, member_id, data.gender)


@router.get(P + "/candidates")
def allocation_candidates(institution_id: int, db: Session = Depends(get_db), user=Current):
    return directory.candidates(db, institution_id, user)


@router.get(P + "/residents")
def residents(institution_id: int, db: Session = Depends(get_db), user=Current):
    return directory.residents(db, institution_id, user)


@router.get(P + "/dashboard")
def hostel_dashboard(institution_id: int, days: int = Query(default=7), db: Session = Depends(get_db), user=Current):
    return dashboard.dashboard(db, institution_id, user, days)


@router.get(P + "/applications")
def applications_list(institution_id: int, status: str | None = Query(default=None, pattern="^(pending|approved|rejected|withdrawn)$"), db: Session = Depends(get_db), user=Current):
    return applications.listing(db, institution_id, user, status)


@router.post(P + "/applications", status_code=201)
def application_create(institution_id: int, data: ApplicationCreate, db: Session = Depends(get_db), user=Current):
    return applications.create(db, institution_id, user, data)


@router.get(P + "/applications/blocks")
def application_blocks(institution_id: int, db: Session = Depends(get_db), user=Current):
    return applications.block_choices(db, institution_id, user)


@router.get(P + "/applications/me")
def applications_mine(institution_id: int, student_user_id: int | None = Query(default=None, gt=0), db: Session = Depends(get_db), user=Current):
    return applications.mine(db, institution_id, user, student_user_id)


@router.post(P + "/applications/{application_id}/withdraw")
def application_withdraw(institution_id: int, application_id: int, db: Session = Depends(get_db), user=Current):
    return applications.withdraw(db, institution_id, user, application_id)


@router.post(P + "/applications/{application_id}/approve")
def application_approve(institution_id: int, application_id: int, data: ApplicationApprove, db: Session = Depends(get_db), user=Current):
    return applications.approve(db, institution_id, user, application_id, data)


@router.post(P + "/applications/{application_id}/reject")
def application_reject(institution_id: int, application_id: int, data: PassDecision, db: Session = Depends(get_db), user=Current):
    return applications.reject(db, institution_id, user, application_id, data.note)


@router.get(P + "/archive")
def vacated_archive(institution_id: int, db: Session = Depends(get_db), user=Current):
    return directory.archive(db, institution_id, user)


# --------------------------------------------------------- gate pass


@router.post(P + "/passes/manual", status_code=201)
def pass_manual(institution_id: int, data: ManualPassCreate, db: Session = Depends(get_db), user=Current):
    return hostel.manual_pass(db, institution_id, user, data)


@router.get(P + "/passes/{pass_id}/slip")
def pass_slip(institution_id: int, pass_id: int, db: Session = Depends(get_db), user=Current):
    return hostel.pass_slip(db, institution_id, user, pass_id)


@router.post(P + "/passes/{pass_id}/verify-guardian")
def pass_verify_guardian(institution_id: int, pass_id: int, db: Session = Depends(get_db), user=Current):
    return hostel.verify_guardian(db, institution_id, user, pass_id)


@router.post(P + "/passes/{pass_id}/check-out")
def pass_check_out(institution_id: int, pass_id: int, db: Session = Depends(get_db), user=Current):
    return hostel.gate_out(db, institution_id, user, pass_id)


@router.post(P + "/passes/{pass_id}/check-in")
def pass_check_in(institution_id: int, pass_id: int, db: Session = Depends(get_db), user=Current):
    return hostel.gate_in(db, institution_id, user, pass_id)


# --------------------------------------------------------- roll call


@router.get(P + "/roll-calls")
def roll_calls(
    institution_id: int,
    block_id: int | None = Query(default=None, gt=0),
    day: date | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    db: Session = Depends(get_db),
    user=Current,
):
    return rollcall.list_sessions(db, institution_id, user, block_id, day, date_from, date_to)


@router.get(P + "/roll-calls/absences")
def roll_call_absences(
    institution_id: int,
    member_id: int | None = Query(default=None, gt=0),
    date_from: date | None = None,
    date_to: date | None = None,
    db: Session = Depends(get_db),
    user=Current,
):
    return rollcall.absences(db, institution_id, user, member_id, date_from, date_to)


@router.get(P + "/roll-calls/me")
def my_roll_calls(
    institution_id: int,
    date_from: date | None = None,
    date_to: date | None = None,
    db: Session = Depends(get_db),
    user=Current,
):
    """The resident's own attendance history (Excel hostel matrix: View Own
    Attendance). Must stay registered before /roll-calls/{call_id}."""
    return rollcall.my_attendance(db, institution_id, user, date_from, date_to)


@router.get(P + "/roll-calls/{call_id}.csv")
def roll_call_entries_csv(institution_id: int, call_id: int, db: Session = Depends(get_db), user=Current):
    """One session's sheet as CSV (Excel: Mark, Lock & Export)."""
    from fastapi.responses import Response

    rows = rollcall.entries_csv(db, institution_id, user, call_id)
    return Response(
        content=rows,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=roll-call-{call_id}.csv"},
    )


@router.post(P + "/roll-calls", status_code=201)
def roll_call_open(institution_id: int, data: RollCallOpen, db: Session = Depends(get_db), user=Current):
    return rollcall.open_session(db, institution_id, user, data)


@router.get(P + "/roll-calls/{call_id}")
def roll_call_get(institution_id: int, call_id: int, db: Session = Depends(get_db), user=Current):
    return rollcall.get_session(db, institution_id, user, call_id)


@router.put(P + "/roll-calls/{call_id}/entries")
def roll_call_entries(institution_id: int, call_id: int, data: RollEntriesPut, db: Session = Depends(get_db), user=Current):
    return rollcall.put_entries(db, institution_id, user, call_id, data)


@router.post(P + "/roll-calls/{call_id}/lock")
def roll_call_lock(institution_id: int, call_id: int, db: Session = Depends(get_db), user=Current):
    return rollcall.lock_session(db, institution_id, user, call_id)


# -------------------------------------------------------------- mess


@router.get(P + "/mess/menu")
def mess_menu(institution_id: int, db: Session = Depends(get_db), user=Current):
    return mess.get_menu(db, institution_id, user)


@router.put(P + "/mess/menu")
def mess_menu_put(institution_id: int, data: MenuPut, db: Session = Depends(get_db), user=Current):
    return mess.put_menu(db, institution_id, user, data)


@router.get(P + "/mess/plans")
def mess_plans(institution_id: int, db: Session = Depends(get_db), user=Current):
    return mess.list_plans(db, institution_id, user)


@router.put(P + "/mess/plans")
def mess_plans_bulk(institution_id: int, data: PlanBulk, db: Session = Depends(get_db), user=Current):
    return mess.bulk_plans(db, institution_id, user, data)


@router.get(P + "/mess/feedback")
def mess_feedback(institution_id: int, date_from: date | None = None, date_to: date | None = None, db: Session = Depends(get_db), user=Current):
    return mess.list_feedback(db, institution_id, user, date_from, date_to)


@router.post(P + "/mess/feedback", status_code=201)
def mess_feedback_create(institution_id: int, data: FeedbackCreate, db: Session = Depends(get_db), user=Current):
    return mess.give_feedback(db, institution_id, user, data)


@router.put(P + "/mess/plans/{member_id}")
def mess_plan_set(institution_id: int, member_id: int, data: MealPlanSet, db: Session = Depends(get_db), user=Current):
    return mess.set_plan(db, institution_id, user, member_id, data)


@router.get(P + "/mess/me")
def mess_me(institution_id: int, student_user_id: int | None = Query(default=None, gt=0), db: Session = Depends(get_db), user=Current):
    return mess.my_mess(db, institution_id, user, student_user_id)


@router.get(P + "/mess/guests")
def mess_guests(institution_id: int, day: date | None = None, db: Session = Depends(get_db), user=Current):
    return mess.list_guest_meals(db, institution_id, user, day)


@router.post(P + "/mess/guests", status_code=201)
def mess_guest_create(institution_id: int, data: GuestMealCreate, db: Session = Depends(get_db), user=Current):
    return mess.log_guest_meal(db, institution_id, user, data)


@router.get(P + "/mess/headcount")
def mess_headcount(institution_id: int, day: date | None = None, block_id: int | None = Query(default=None, gt=0), db: Session = Depends(get_db), user=Current):
    return mess.headcount(db, institution_id, user, day, block_id)


@router.get(P + "/mess/rate")
def mess_rate(institution_id: int, db: Session = Depends(get_db), user=Current):
    return mess.get_rate(db, institution_id, user)


@router.put(P + "/mess/rate")
def mess_rate_set(institution_id: int, data: MessRate, db: Session = Depends(get_db), user=Current):
    return mess.set_rate(db, institution_id, user, data.mess_rate_per_day)


@router.get(P + "/mess/rebates")
def mess_rebates(
    institution_id: int,
    status: str | None = Query(default=None, pattern="^(pending|approved|rejected)$"),
    student_user_id: int | None = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    user=Current,
):
    return mess.list_rebates(db, institution_id, user, status, student_user_id)


@router.post(P + "/mess/rebates", status_code=201)
def mess_rebate_create(institution_id: int, data: RebateCreate, db: Session = Depends(get_db), user=Current):
    return mess.create_rebate(db, institution_id, user, data)


@router.post(P + "/mess/rebates/{rebate_id}/approve")
def mess_rebate_approve(institution_id: int, rebate_id: int, data: PassDecision, db: Session = Depends(get_db), user=Current):
    return mess.decide_rebate(db, institution_id, user, rebate_id, True, data.note)


@router.post(P + "/mess/rebates/{rebate_id}/reject")
def mess_rebate_reject(institution_id: int, rebate_id: int, data: PassDecision, db: Session = Depends(get_db), user=Current):
    return mess.decide_rebate(db, institution_id, user, rebate_id, False, data.note)


# -------------------------------------------------------- complaints


@router.get(P + "/complaints")
def complaint_list(
    institution_id: int,
    status: str | None = Query(default=None, pattern="^(open|assigned|in_progress|resolved|closed|overdue)$"),
    db: Session = Depends(get_db),
    user=Current,
):
    return complaints.list_complaints(db, institution_id, user, status)


@router.post(P + "/complaints", status_code=201)
def complaint_create(institution_id: int, data: ComplaintCreate, db: Session = Depends(get_db), user=Current):
    return complaints.create_complaint(db, institution_id, user, data)


@router.post(P + "/complaints/{complaint_id}/assign")
def complaint_assign(institution_id: int, complaint_id: int, data: ComplaintAssign, db: Session = Depends(get_db), user=Current):
    return complaints.assign(db, institution_id, user, complaint_id, data)


@router.post(P + "/complaints/{complaint_id}/confirm")
def complaint_confirm(institution_id: int, complaint_id: int, db: Session = Depends(get_db), user=Current):
    return complaints.respond_to_resolution(db, institution_id, user, complaint_id, True)


@router.post(P + "/complaints/{complaint_id}/reopen")
def complaint_reopen(institution_id: int, complaint_id: int, db: Session = Depends(get_db), user=Current):
    return complaints.respond_to_resolution(db, institution_id, user, complaint_id, False)


@router.post(P + "/complaints/{complaint_id}/bed-block")
def complaint_bed_block(institution_id: int, complaint_id: int, data: BedBlock, db: Session = Depends(get_db), user=Current):
    return complaints.set_bed_block(db, institution_id, user, complaint_id, data)


@router.post(P + "/complaints/{complaint_id}/status")
def complaint_status(institution_id: int, complaint_id: int, data: ComplaintTransition, db: Session = Depends(get_db), user=Current):
    return complaints.transition(db, institution_id, user, complaint_id, data)
