"""Campus admin API (Phase A1): /api/v1/institutions/{institution_id}/admin/...

Owner and admin members (Camp-Admin) may use it; every other Campus role gets 403. The few platform-only
surfaces (plan and usage, role matrix, system audit log) answer 403 to the owner and admins as well.
"""
from typing import Optional

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.campus_admin import (
    AcademicYearIn, AdvanceIn, AssignIn, CalendarIn, CourseIn, FinalizeIn, PaperIn, PublishTimetableIn, TermIn, AllocationIn, ApprovalDecision, DocCheckIn, ImportIn, OfferFeeIn, PromoteIn, RequestMoveIn, ScoreIn, StaffCreateIn, StudentProfileIn, BatchAdminIn, BookIn, CondonationIn, DepartmentIn, EnrollIn, ExamCycleIn,
    ExamSlotIn, FacilityIn, GradingScaleIn, IssueIn, MasterSlotIn, NoticeIn, StaffProfileIn, UnlockIn,
)
from app.services import (
    campus_admin_academics as academics, campus_admin_approvals as approvals, campus_admin_exam_desk as exam_desk, campus_admin_dashboard as dashboard, campus_admin_desk as desk, campus_admin_hr as hr, campus_admin_people as people, campus_admin_access as access, campus_admin_enroll as enrollment,
    campus_admin_exams as exams, campus_admin_platform as platform, campus_admin_structure as structure,
    campus_admin_timetable as timetable,
)
from app.schemas.campus_admin_a4 import AdminProfileIn, InstitutionProfileIn, PoliciesIn, RoomIn
from app.services import (
    campus_admin_approval_detail as approval_detail, campus_admin_notices as notices, campus_admin_oversight as oversight,
    campus_admin_resources as resources, campus_admin_settings as settings,
)
from app.services.auth_service import AuthService

router = APIRouter()
Current = Depends(AuthService.get_current_active_user)
P = "/{institution_id}/admin"


# ---------------------------------------------------------------- dashboard
@router.get(P + "/dashboard")
def admin_dashboard(institution_id: int, days: int = Query(default=30), period: Optional[str] = Query(default=None), db: Session = Depends(get_db), user=Current):
    return dashboard.build(db, institution_id, user, days, period)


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
def timetable_list(institution_id: int, batch_id: Optional[int] = Query(default=None, gt=0), teacher_member_id: Optional[int] = Query(default=None, gt=0), room_no: Optional[str] = Query(default=None, max_length=80), db: Session = Depends(get_db), user=Current):
    return timetable.list_slots(db, institution_id, user, batch_id, teacher_member_id, room_no)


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
    return resources.list_books(db, institution_id, user)


@router.post(P + "/library/books", status_code=201)
def books_create(institution_id: int, data: BookIn, db: Session = Depends(get_db), user=Current):
    return resources.add_book(db, institution_id, user, data)


@router.get(P + "/library/transactions")
def library_transactions(institution_id: int, status: Optional[str] = Query(default=None), db: Session = Depends(get_db), user=Current):
    return resources.list_transactions(db, institution_id, user, status)


@router.post(P + "/library/issue", status_code=201)
def library_issue(institution_id: int, data: IssueIn, db: Session = Depends(get_db), user=Current):
    return resources.issue_book(db, institution_id, user, data)


@router.post(P + "/library/transactions/{txn_id}/return")
def library_return(institution_id: int, txn_id: int, db: Session = Depends(get_db), user=Current):
    return resources.return_book(db, institution_id, user, txn_id)


@router.get(P + "/notices")
def notices_list(institution_id: int, db: Session = Depends(get_db), user=Current):
    return notices.list_notices(db, institution_id, user)


@router.post(P + "/notices", status_code=201)
def notices_publish(institution_id: int, data: NoticeIn, db: Session = Depends(get_db), user=Current):
    return notices.publish_notice(db, institution_id, user, data)


# ------------------------------------------- Phase A4: approvals hub, resources, settings, profile
@router.get(P + "/approvals/{kind}/{item_id}")
def approval_detail_get(institution_id: int, kind: str, item_id: int, db: Session = Depends(get_db), user=Current):
    return approval_detail.detail(db, institution_id, user, kind, item_id)


@router.get(P + "/oversight")
def oversight_get(institution_id: int, db: Session = Depends(get_db), user=Current):
    return oversight.build(db, institution_id, user)


@router.get(P + "/rooms")
def rooms_list(institution_id: int, db: Session = Depends(get_db), user=Current):
    return resources.list_rooms(db, institution_id, user)


@router.post(P + "/rooms", status_code=201)
def rooms_create(institution_id: int, data: RoomIn, db: Session = Depends(get_db), user=Current):
    return resources.save_room(db, institution_id, user, data)


@router.put(P + "/rooms/{room_id}")
def rooms_update(institution_id: int, room_id: int, data: RoomIn, db: Session = Depends(get_db), user=Current):
    return resources.save_room(db, institution_id, user, data, room_id)


@router.get(P + "/room-bookings")
def room_bookings(institution_id: int, status: Optional[str] = Query(default=None), db: Session = Depends(get_db), user=Current):
    return resources.list_bookings(db, institution_id, user, status)


@router.put(P + "/library/books/{book_id}")
def books_update(institution_id: int, book_id: int, data: BookIn, db: Session = Depends(get_db), user=Current):
    return resources.update_book(db, institution_id, user, book_id, data)


@router.delete(P + "/library/books/{book_id}")
def books_delete(institution_id: int, book_id: int, db: Session = Depends(get_db), user=Current):
    return resources.delete_book(db, institution_id, user, book_id)


@router.post(P + "/notices/{notice_id}/pin")
def notices_pin(institution_id: int, notice_id: int, pinned: bool = Query(default=True), db: Session = Depends(get_db), user=Current):
    return notices.set_pinned(db, institution_id, user, notice_id, pinned)


@router.post(P + "/notices/{notice_id}/unpublish")
def notices_unpublish(institution_id: int, notice_id: int, db: Session = Depends(get_db), user=Current):
    return notices.unpublish(db, institution_id, user, notice_id)


@router.get(P + "/settings")
def settings_get(institution_id: int, db: Session = Depends(get_db), user=Current):
    return settings.get(db, institution_id, user)


@router.put(P + "/settings/institution")
def settings_institution(institution_id: int, data: InstitutionProfileIn, db: Session = Depends(get_db), user=Current):
    return settings.save_institution(db, institution_id, user, data)


@router.put(P + "/settings/policies")
def settings_policies(institution_id: int, data: PoliciesIn, db: Session = Depends(get_db), user=Current):
    return settings.save_policies(db, institution_id, user, data)


@router.get(P + "/profile")
def admin_profile(institution_id: int, db: Session = Depends(get_db), user=Current):
    return settings.profile(db, institution_id, user)


@router.patch(P + "/profile")
def admin_profile_update(institution_id: int, data: AdminProfileIn, db: Session = Depends(get_db), user=Current):
    return settings.update_profile(db, institution_id, user, data)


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


# ------------------------------------------------- Phase A2: admissions desk
@router.get(P + "/applications/{application_id}")
def application_detail(institution_id: int, application_id: int, db: Session = Depends(get_db), user=Current):
    return desk.detail(db, institution_id, user, application_id)


@router.put(P + "/applications/{application_id}/score")
def application_score(institution_id: int, application_id: int, data: ScoreIn, db: Session = Depends(get_db), user=Current):
    return desk.set_score(db, institution_id, user, application_id, data.score)


@router.put(P + "/applications/{application_id}/offer-fee")
def application_offer_fee(institution_id: int, application_id: int, data: OfferFeeIn, db: Session = Depends(get_db), user=Current):
    return desk.set_offer_fee(db, institution_id, user, application_id, data.amount)


@router.put(P + "/applications/{application_id}/documents/{document_id}")
def application_document(institution_id: int, application_id: int, document_id: int, data: DocCheckIn, db: Session = Depends(get_db), user=Current):
    return desk.verify_document(db, institution_id, user, application_id, document_id, data.status, data.reason)


@router.post(P + "/applications/{application_id}/advance")
def application_advance(institution_id: int, application_id: int, data: AdvanceIn, db: Session = Depends(get_db), user=Current):
    return desk.advance(db, institution_id, user, application_id, data.action, data.reason)


@router.get(P + "/seat-quotas")
def seat_quotas(institution_id: int, db: Session = Depends(get_db), user=Current):
    return desk.seat_quotas(db, institution_id, user)


@router.get(P + "/enrollments")
def enrollment_log(institution_id: int, db: Session = Depends(get_db), user=Current):
    return desk.handover_log(db, institution_id, user)


# ------------------------------------------------------ Admin View as
@router.get(P + "/view-as/accounts")
def view_as_accounts(institution_id: int, role: str = Query(default=""), q: str = Query(default=""), db: Session = Depends(get_db), user=Current):
    return access.accounts(db, institution_id, user, role, q)


@router.get(P + "/view-as/sessions")
def view_as_sessions(institution_id: int, limit: int = Query(default=50), db: Session = Depends(get_db), user=Current):
    return access.sessions(db, institution_id, user, limit)


# ------------------------------------------------------ Phase A2: people
@router.get(P + "/students")
def students_directory(institution_id: int, db: Session = Depends(get_db), user=Current):
    return people.directory(db, institution_id, user)


@router.get(P + "/students/{member_id}")
def student_detail(institution_id: int, member_id: int, db: Session = Depends(get_db), user=Current):
    return people.student_detail(db, institution_id, user, member_id)


@router.put(P + "/students/{member_id}/profile")
def student_profile(institution_id: int, member_id: int, data: StudentProfileIn, db: Session = Depends(get_db), user=Current):
    return people.update_profile(db, institution_id, user, member_id, data)


@router.post(P + "/students/import")
def students_import(institution_id: int, data: ImportIn, db: Session = Depends(get_db), user=Current):
    return people.import_students(db, institution_id, user, data.rows, data.dry_run)


@router.get(P + "/service-requests")
def requests_list(institution_id: int, request_type: Optional[str] = Query(default=None), status: Optional[str] = Query(default=None), db: Session = Depends(get_db), user=Current):
    return people.list_requests(db, institution_id, user, request_type, status)


@router.post(P + "/service-requests/{request_id}/move")
def requests_move(institution_id: int, request_id: int, data: RequestMoveIn, db: Session = Depends(get_db), user=Current):
    return people.move_request(db, institution_id, user, request_id, data.to, data.remark)


@router.get(P + "/service-requests/{request_id}/certificate.pdf")
def requests_pdf(institution_id: int, request_id: int, db: Session = Depends(get_db), user=Current):
    content = people.certificate_pdf(db, institution_id, user, request_id)
    return Response(content, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="certificate-{request_id}.pdf"', "Cache-Control": "private, no-store"})


@router.post(P + "/promotions")
def promotions(institution_id: int, data: PromoteIn, db: Session = Depends(get_db), user=Current):
    return people.promote(db, institution_id, user, data)


@router.get(P + "/alumni")
def alumni_list(institution_id: int, db: Session = Depends(get_db), user=Current):
    return people.alumni(db, institution_id, user)


# --------------------------------------------------------- Phase A2: staff
@router.get(P + "/staff-roles")
def staff_roles(institution_id: int, db: Session = Depends(get_db), user=Current):
    return hr.mintable_roles(db, institution_id, user)


@router.post(P + "/staff", status_code=201)
def staff_create(institution_id: int, data: StaffCreateIn, db: Session = Depends(get_db), user=Current):
    return hr.onboard(db, institution_id, user, data)


@router.get(P + "/workload")
def workload(institution_id: int, db: Session = Depends(get_db), user=Current):
    return hr.workload(db, institution_id, user)


@router.put(P + "/workload/{member_id}")
def workload_allocate(institution_id: int, member_id: int, data: AllocationIn, db: Session = Depends(get_db), user=Current):
    return hr.allocate(db, institution_id, user, member_id, data)


@router.get(P + "/leaves")
def leaves(institution_id: int, status: Optional[str] = Query(default=None), db: Session = Depends(get_db), user=Current):
    return hr.leave_queue(db, institution_id, user, status)


@router.get(P + "/courses")
def courses(institution_id: int, db: Session = Depends(get_db), user=Current):
    return hr.courses(db, institution_id, user)


# ------------------------------------------------- Phase A3: academics
@router.get(P + "/timetable/rooms")
def timetable_rooms(institution_id: int, db: Session = Depends(get_db), user=Current):
    return timetable.rooms(db, institution_id, user)


@router.post(P + "/timetable/check")
def timetable_check(institution_id: int, data: MasterSlotIn, exclude_id: Optional[int] = Query(default=None, gt=0), db: Session = Depends(get_db), user=Current):
    return timetable.check_slot(db, institution_id, user, data, exclude_id)


@router.post(P + "/timetable/publish")
def timetable_publish(institution_id: int, data: PublishTimetableIn, db: Session = Depends(get_db), user=Current):
    return timetable.publish(db, institution_id, user, data.starts_on, data.ends_on)


@router.get(P + "/catalog")
def catalog_list(institution_id: int, db: Session = Depends(get_db), user=Current):
    return academics.list_courses(db, institution_id, user)


@router.post(P + "/catalog", status_code=201)
def catalog_create(institution_id: int, data: CourseIn, db: Session = Depends(get_db), user=Current):
    return academics.save_course(db, institution_id, user, data)


@router.put(P + "/catalog/{course_id}")
def catalog_update(institution_id: int, course_id: int, data: CourseIn, db: Session = Depends(get_db), user=Current):
    return academics.save_course(db, institution_id, user, data, course_id)


@router.get(P + "/syllabus-progress")
def syllabus_progress(institution_id: int, db: Session = Depends(get_db), user=Current):
    return academics.syllabus_progress(db, institution_id, user)


@router.get(P + "/attendance-monitor")
def attendance_monitor(institution_id: int, batch_id: Optional[int] = Query(default=None, gt=0), department_id: Optional[int] = Query(default=None, gt=0), db: Session = Depends(get_db), user=Current):
    return academics.attendance_monitor(db, institution_id, user, batch_id, department_id)


@router.get(P + "/condonation-history")
def condonation_history(institution_id: int, db: Session = Depends(get_db), user=Current):
    return academics.condonation_history(db, institution_id, user)


@router.get(P + "/calendar")
def calendar_list(institution_id: int, db: Session = Depends(get_db), user=Current):
    return academics.list_calendar(db, institution_id, user)


@router.post(P + "/calendar", status_code=201)
def calendar_add(institution_id: int, data: CalendarIn, db: Session = Depends(get_db), user=Current):
    return academics.add_calendar_entry(db, institution_id, user, data)


@router.delete(P + "/calendar/{entry_id}")
def calendar_delete(institution_id: int, entry_id: int, db: Session = Depends(get_db), user=Current):
    return academics.delete_calendar_entry(db, institution_id, user, entry_id)


@router.post(P + "/terms", status_code=201)
def terms_create(institution_id: int, data: TermIn, db: Session = Depends(get_db), user=Current):
    return academics.save_term(db, institution_id, user, data)


@router.put(P + "/terms/{term_id}")
def terms_update(institution_id: int, term_id: int, data: TermIn, db: Session = Depends(get_db), user=Current):
    return academics.save_term(db, institution_id, user, data, term_id)


# ----------------------------------------------------- Phase A3: exam desk
@router.get(P + "/exam-cycles/{cycle_id}/schedule")
def exam_schedule(institution_id: int, cycle_id: int, db: Session = Depends(get_db), user=Current):
    return exam_desk.schedule(db, institution_id, user, cycle_id)


@router.post(P + "/exam-papers", status_code=201)
def exam_paper_add(institution_id: int, data: PaperIn, db: Session = Depends(get_db), user=Current):
    return exam_desk.add_paper(db, institution_id, user, data)


@router.delete(P + "/exam-papers/{paper_id}")
def exam_paper_delete(institution_id: int, paper_id: int, db: Session = Depends(get_db), user=Current):
    return exam_desk.delete_paper(db, institution_id, user, paper_id)


@router.get(P + "/exam-papers/{paper_id}/teachers")
def exam_paper_teachers(institution_id: int, paper_id: int, db: Session = Depends(get_db), user=Current):
    return exam_desk.free_teachers(db, institution_id, user, paper_id)


@router.post(P + "/exam-papers/{paper_id}/invigilators", status_code=201)
def exam_invigilator_assign(institution_id: int, paper_id: int, data: AssignIn, db: Session = Depends(get_db), user=Current):
    return exam_desk.assign(db, institution_id, user, paper_id, data.member_id, data.hall)


@router.delete(P + "/invigilators/{invigilation_id}")
def exam_invigilator_remove(institution_id: int, invigilation_id: int, db: Session = Depends(get_db), user=Current):
    return exam_desk.unassign(db, institution_id, user, invigilation_id)


@router.get(P + "/exam-cycles/{cycle_id}/moderation")
def exam_moderation(institution_id: int, cycle_id: int, db: Session = Depends(get_db), user=Current):
    return exam_desk.moderation(db, institution_id, user, cycle_id)


@router.get(P + "/marks-sheets/{paper_id}")
def marks_sheet(institution_id: int, paper_id: int, db: Session = Depends(get_db), user=Current):
    return exam_desk.sheet_detail(db, institution_id, user, paper_id)


@router.post(P + "/marks-sheets/{paper_id}/approve")
def marks_approve(institution_id: int, paper_id: int, db: Session = Depends(get_db), user=Current):
    return exam_desk.approve_sheet(db, institution_id, user, paper_id)


@router.get(P + "/exam-cycles/{cycle_id}/publish-preview")
def publish_preview(institution_id: int, cycle_id: int, db: Session = Depends(get_db), user=Current):
    return exams.publish_preview(db, institution_id, user, cycle_id)


@router.get(P + "/reevaluations")
def reevaluations(institution_id: int, db: Session = Depends(get_db), user=Current):
    return exam_desk.reevals(db, institution_id, user)


@router.post(P + "/reevaluations/{reeval_id}/finalize")
def reevaluation_finalize(institution_id: int, reeval_id: int, data: FinalizeIn, db: Session = Depends(get_db), user=Current):
    return exam_desk.finalize_reeval(db, institution_id, user, reeval_id, data.reject, data.remark)
