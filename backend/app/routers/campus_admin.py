"""Campus admin API (Phase A1): /api/v1/institutions/{institution_id}/admin/...

Owner and admin members (Camp-Admin) may use it; every other Campus role gets 403. The few platform-only
surfaces (plan and usage, role matrix, system audit log) answer 403 to the owner and admins as well.
"""
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.campus_admin import (
    AcademicYearIn, ApprovalDecision, BatchAdminIn, BookIn, CondonationIn, DepartmentIn, EnrollIn, ExamCycleIn,
    ExamSlotIn, FacilityIn, GradingScaleIn, IssueIn, MasterSlotIn, NoticeIn, StaffProfileIn, UnlockIn,
)
from app.services import (
    campus_admin_approvals as approvals, campus_admin_dashboard as dashboard, campus_admin_enroll as enrollment,
    campus_admin_exams as exams, campus_admin_platform as platform, campus_admin_structure as structure,
    campus_admin_timetable as timetable,
)
from app.services.auth_service import AuthService

router = APIRouter()
Current = Depends(AuthService.get_current_active_user)
P = "/{institution_id}/admin"


# ---------------------------------------------------------------- dashboard
@router.get(P + "/dashboard")
def admin_dashboard(institution_id: int, days: int = Query(default=30), db: Session = Depends(get_db), user=Current):
    return dashboard.build(db, institution_id, user, days)


# ---------------------------------------------------------------- approvals
@router.get(P + "/approvals")
def approvals_inbox(institution_id: int, kind: Optional[str] = Query(default=None), db: Session = Depends(get_db), user=Current):
    return approvals.inbox(db, institution_id, user, kind)


@router.post(P + "/approvals/{kind}/{item_id}/approve")
def approvals_approve(institution_id: int, kind: str, item_id: int, data: ApprovalDecision = ApprovalDecision(), db: Session = Depends(get_db), user=Current):
    return approvals.decide(db, institution_id, user, kind, item_id, True, data.note)


@router.post(P + "/approvals/{kind}/{item_id}/reject")
def approvals_reject(institution_id: int, kind: str, item_id: int, data: ApprovalDecision = ApprovalDecision(), db: Session = Depends(get_db), user=Current):
    return approvals.decide(db, institution_id, user, kind, item_id, False, data.note)


# ------------------------------------------------------- academic structure
@router.get(P + "/academic-years")
def years_list(institution_id: int, db: Session = Depends(get_db), user=Current):
    return structure.list_years(db, institution_id, user)


@router.post(P + "/academic-years", status_code=201)
def years_create(institution_id: int, data: AcademicYearIn, db: Session = Depends(get_db), user=Current):
    return structure.save_year(db, institution_id, user, data)


@router.put(P + "/academic-years/{year_id}")
def years_update(institution_id: int, year_id: int, data: AcademicYearIn, db: Session = Depends(get_db), user=Current):
    return structure.save_year(db, institution_id, user, data, year_id)


@router.get(P + "/departments")
def departments_list(institution_id: int, db: Session = Depends(get_db), user=Current):
    return structure.list_departments(db, institution_id, user)


@router.post(P + "/departments", status_code=201)
def departments_create(institution_id: int, data: DepartmentIn, db: Session = Depends(get_db), user=Current):
    return structure.save_department(db, institution_id, user, data)


@router.put(P + "/departments/{department_id}")
def departments_update(institution_id: int, department_id: int, data: DepartmentIn, db: Session = Depends(get_db), user=Current):
    return structure.save_department(db, institution_id, user, data, department_id)


@router.get(P + "/batches")
def batches_list(institution_id: int, db: Session = Depends(get_db), user=Current):
    return structure.list_batches(db, institution_id, user)


@router.post(P + "/batches", status_code=201)
def batches_create(institution_id: int, data: BatchAdminIn, db: Session = Depends(get_db), user=Current):
    return structure.save_batch(db, institution_id, user, data)


@router.put(P + "/batches/{batch_id}")
def batches_update(institution_id: int, batch_id: int, data: BatchAdminIn, db: Session = Depends(get_db), user=Current):
    return structure.save_batch(db, institution_id, user, data, batch_id)


@router.get(P + "/staff")
def staff_list(institution_id: int, db: Session = Depends(get_db), user=Current):
    return structure.list_staff(db, institution_id, user)


@router.put(P + "/staff/{member_id}")
def staff_update(institution_id: int, member_id: int, data: StaffProfileIn, db: Session = Depends(get_db), user=Current):
    return structure.save_staff_profile(db, institution_id, user, member_id, data)


# ---------------------------------------------------------------- admissions
@router.get(P + "/applications")
def applications_list(institution_id: int, stage: Optional[str] = Query(default=None), db: Session = Depends(get_db), user=Current):
    return enrollment.list_applications(db, institution_id, user, stage)


@router.post(P + "/applications/{application_id}/enroll", status_code=201)
def applications_enroll(institution_id: int, application_id: int, data: EnrollIn, db: Session = Depends(get_db), user=Current):
    return enrollment.enroll(db, institution_id, user, application_id, data)


# ----------------------------------------------------------------- timetable
@router.get(P + "/timetable")
def timetable_list(institution_id: int, batch_id: Optional[int] = Query(default=None, gt=0), teacher_member_id: Optional[int] = Query(default=None, gt=0), db: Session = Depends(get_db), user=Current):
    return timetable.list_slots(db, institution_id, user, batch_id, teacher_member_id)


@router.post(P + "/timetable", status_code=201)
def timetable_create(institution_id: int, data: MasterSlotIn, db: Session = Depends(get_db), user=Current):
    return timetable.save_slot(db, institution_id, user, data)


@router.put(P + "/timetable/{slot_id}")
def timetable_update(institution_id: int, slot_id: int, data: MasterSlotIn, db: Session = Depends(get_db), user=Current):
    return timetable.save_slot(db, institution_id, user, data, slot_id)


@router.delete(P + "/timetable/{slot_id}")
def timetable_delete(institution_id: int, slot_id: int, db: Session = Depends(get_db), user=Current):
    return timetable.delete_slot(db, institution_id, user, slot_id)


@router.get(P + "/condonations")
def condonations_list(institution_id: int, exam_cycle_id: Optional[int] = Query(default=None, gt=0), db: Session = Depends(get_db), user=Current):
    return timetable.list_condonations(db, institution_id, user, exam_cycle_id)


@router.post(P + "/condonations", status_code=201)
def condonations_grant(institution_id: int, data: CondonationIn, db: Session = Depends(get_db), user=Current):
    return timetable.grant_condonation(db, institution_id, user, data)


@router.post(P + "/condonations/{condonation_id}/revoke")
def condonations_revoke(institution_id: int, condonation_id: int, db: Session = Depends(get_db), user=Current):
    return timetable.revoke_condonation(db, institution_id, user, condonation_id)


# --------------------------------------------------------------------- exams
@router.get(P + "/exam-cycles")
def cycles_list(institution_id: int, db: Session = Depends(get_db), user=Current):
    return exams.list_cycles(db, institution_id, user)


@router.post(P + "/exam-cycles", status_code=201)
def cycles_create(institution_id: int, data: ExamCycleIn, db: Session = Depends(get_db), user=Current):
    return exams.save_cycle(db, institution_id, user, data)


@router.put(P + "/exam-cycles/{cycle_id}")
def cycles_update(institution_id: int, cycle_id: int, data: ExamCycleIn, db: Session = Depends(get_db), user=Current):
    return exams.save_cycle(db, institution_id, user, data, cycle_id)


@router.post(P + "/exam-cycles/{cycle_id}/exams/{exam_id}")
def cycles_attach_exam(institution_id: int, cycle_id: int, exam_id: int, db: Session = Depends(get_db), user=Current):
    return exams.attach_exam(db, institution_id, user, cycle_id, exam_id)


@router.post(P + "/exam-cycles/{cycle_id}/publish")
def cycles_publish(institution_id: int, cycle_id: int, db: Session = Depends(get_db), user=Current):
    return exams.publish_cycle(db, institution_id, user, cycle_id)


@router.get(P + "/exam-slots")
def exam_slots_list(institution_id: int, exam_cycle_id: Optional[int] = Query(default=None, gt=0), db: Session = Depends(get_db), user=Current):
    return exams.list_exam_slots(db, institution_id, user, exam_cycle_id)


@router.post(P + "/exam-slots", status_code=201)
def exam_slots_create(institution_id: int, data: ExamSlotIn, db: Session = Depends(get_db), user=Current):
    return exams.add_exam_slot(db, institution_id, user, data)


@router.get(P + "/grading-scale")
def grading_get(institution_id: int, db: Session = Depends(get_db), user=Current):
    return exams.list_rules(db, institution_id, user)


@router.put(P + "/grading-scale")
def grading_put(institution_id: int, data: GradingScaleIn, db: Session = Depends(get_db), user=Current):
    return exams.put_rules(db, institution_id, user, data)


@router.post(P + "/marks-sheets/{paper_id}/unlock")
def marks_unlock(institution_id: int, paper_id: int, data: UnlockIn, db: Session = Depends(get_db), user=Current):
    return exams.unlock_paper(db, institution_id, user, paper_id, data.reason)


# ------------------------------------------------- facilities, library, notices
@router.get(P + "/facilities")
def facilities_list(institution_id: int, db: Session = Depends(get_db), user=Current):
    return structure.list_facilities(db, institution_id, user)


@router.post(P + "/facilities", status_code=201)
def facilities_create(institution_id: int, data: FacilityIn, db: Session = Depends(get_db), user=Current):
    return structure.save_facility(db, institution_id, user, data)


@router.put(P + "/facilities/{facility_id}")
def facilities_update(institution_id: int, facility_id: int, data: FacilityIn, db: Session = Depends(get_db), user=Current):
    return structure.save_facility(db, institution_id, user, data, facility_id)


@router.get(P + "/library/books")
def books_list(institution_id: int, db: Session = Depends(get_db), user=Current):
    return structure.list_books(db, institution_id, user)


@router.post(P + "/library/books", status_code=201)
def books_create(institution_id: int, data: BookIn, db: Session = Depends(get_db), user=Current):
    return structure.add_book(db, institution_id, user, data)


@router.get(P + "/library/transactions")
def library_transactions(institution_id: int, status: Optional[str] = Query(default=None), db: Session = Depends(get_db), user=Current):
    return structure.list_transactions(db, institution_id, user, status)


@router.post(P + "/library/issue", status_code=201)
def library_issue(institution_id: int, data: IssueIn, db: Session = Depends(get_db), user=Current):
    return structure.issue_book(db, institution_id, user, data)


@router.post(P + "/library/transactions/{txn_id}/return")
def library_return(institution_id: int, txn_id: int, db: Session = Depends(get_db), user=Current):
    return structure.return_book(db, institution_id, user, txn_id)


@router.get(P + "/notices")
def notices_list(institution_id: int, db: Session = Depends(get_db), user=Current):
    return structure.list_notices(db, institution_id, user)


@router.post(P + "/notices", status_code=201)
def notices_publish(institution_id: int, data: NoticeIn, db: Session = Depends(get_db), user=Current):
    return structure.publish_notice(db, institution_id, user, data)


# ----------------------------------------------- Superadmin only (admin: 403)
@router.get(P + "/plan-usage")
def plan_usage(institution_id: int, db: Session = Depends(get_db), user=Current):
    return platform.plan_usage(db, institution_id, user)


@router.get(P + "/role-matrix")
def role_matrix(institution_id: int, db: Session = Depends(get_db), user=Current):
    return platform.role_matrix(db, institution_id, user)


@router.get(P + "/system-audit")
def system_audit(institution_id: int, limit: int = Query(default=200, ge=1, le=500), db: Session = Depends(get_db), user=Current):
    return platform.system_audit(db, institution_id, user, limit)
