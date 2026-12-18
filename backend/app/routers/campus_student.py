"""
Student domain endpoints (Phase S1): Academics, Attendance, Exams, Progress,
Notices, Certificates, Library — strictly self-scoped per student.
"""
from datetime import date, datetime
from typing import Optional, List

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.campus_student import (
    TimetableSlotCreate,
    AttendanceSummaryRefresh,
    StudentLeaveRequestCreate,
    LeaveRequestUpdate,
    AssignmentSubmissionCreate,
    AssignmentSubmissionGrade,
    ExamReevalCreate,
    ExamReevalReview,
    LibraryIssue,
    LibraryReservationCreate,
    LibraryReservationReview,
    StudentProfileSelfUpdate,
    StudentProfileStaffUpdate,
    StudentServiceRequestCreate,
    ServiceRequestUpdate,
    LibraryBorrowReturn,
    NoticeQueryParams,
    AssignmentQueryParams,
)
from app.services import campus_student as engine
from app.services import campus_student_extras as extras
from app.services import campus_student_library as library
from app.services import campus_student_proofs as proofs
from app.services import institution_service as institution_svc
from app.services.auth_service import AuthService

router = APIRouter()
Current = Depends(AuthService.get_current_active_user)


# =====================================================================
# Timetable
# =====================================================================

@router.get("/{institution_id}/student/timetable")
def get_timetable(
    institution_id: int,
    day_of_week: Optional[int] = Query(default=None, ge=0, le=6),
    db: Session = Depends(get_db),
    user=Current,
):
    """Get student's timetable for the week or a specific day."""
    institution, member = engine._student_scope(db, institution_id, user)
    return engine.get_timetable(db, institution_id, member.id, day_of_week)


@router.post("/{institution_id}/student/timetable", status_code=status.HTTP_201_CREATED)
def create_timetable_slot(
    institution_id: int,
    data: TimetableSlotCreate,
    db: Session = Depends(get_db),
    user=Current,
):
    """Create a timetable slot (admin/teacher only)."""
    return engine.create_timetable_slot(db, institution_id, user, data.model_dump())


# =====================================================================
# Attendance
# =====================================================================

@router.get("/{institution_id}/student/attendance")
def get_attendance_summary(
    institution_id: int,
    course_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    user=Current,
):
    """Get attendance summary for the authenticated student."""
    institution, member = engine._student_scope(db, institution_id, user)
    return engine.get_attendance_summary(db, institution_id, member.id, course_id)


@router.post("/{institution_id}/student/attendance/recalculate")
def recalculate_attendance(
    institution_id: int,
    data: AttendanceSummaryRefresh,
    db: Session = Depends(get_db),
    user=Current,
):
    """Recalculate attendance for a student (admin/teacher)."""
    return engine.recalculate_attendance(db, institution_id, user, data.student_member_id, data.course_id)


# =====================================================================
# Leave Requests
# =====================================================================

@router.post("/{institution_id}/student/leave", status_code=status.HTTP_201_CREATED)
def create_leave_request(
    institution_id: int,
    data: StudentLeaveRequestCreate,
    db: Session = Depends(get_db),
    user=Current,
):
    """Create a leave request for the authenticated student."""
    return engine.create_leave_request(db, institution_id, user, data.model_dump())


@router.get("/{institution_id}/student/leave")
def list_leave_requests(
    institution_id: int,
    status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    user=Current,
):
    """List leave requests for the authenticated student."""
    return engine.list_leave_requests(db, institution_id, user, status)


@router.post("/{institution_id}/student/leave/{leave_id}/review")
def review_leave_request(
    institution_id: int,
    leave_id: int,
    data: LeaveRequestUpdate,
    db: Session = Depends(get_db),
    user=Current,
):
    """Approve/reject a leave request (admin/teacher)."""
    return engine.update_leave_request(db, institution_id, user, leave_id, data.model_dump())


# =====================================================================
# Courses & Materials
# =====================================================================

@router.get("/{institution_id}/student/courses")
def list_enrolled_courses(
    institution_id: int,
    db: Session = Depends(get_db),
    user=Current,
):
    """List courses the student is enrolled in."""
    institution, member = engine._student_scope(db, institution_id, user)
    return engine.list_enrolled_courses(db, institution_id, member.id)


@router.get("/{institution_id}/student/courses/{course_id}/materials")
def get_course_materials(
    institution_id: int,
    course_id: int,
    db: Session = Depends(get_db),
    user=Current,
):
    """Get course materials for a student's enrolled course."""
    institution, member = engine._student_scope(db, institution_id, user)
    return engine.get_course_materials(db, institution_id, member.id, course_id)


# =====================================================================
# Assignments
# =====================================================================

@router.post("/{institution_id}/campus-assignments", status_code=status.HTTP_201_CREATED)
def create_campus_assignment(
    institution_id: int,
    data: dict,
    db: Session = Depends(get_db),
    user=Current,
):
    """Create a campus assignment (owner, admin, teacher)."""
    institution, _ = institution_svc.scope(db, institution_id, user, ("owner", "admin", "teacher"))
    return engine.create_campus_assignment(db, institution_id, user, data)


@router.get("/{institution_id}/student/assignments")
def list_assignments(
    institution_id: int,
    course_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    user=Current,
):
    """List assignments for the student's courses."""
    institution, member = engine._student_scope(db, institution_id, user)
    return engine.list_assignments(db, institution_id, member.id, course_id)


@router.post("/{institution_id}/student/assignments/{assignment_id}/submit", status_code=status.HTTP_201_CREATED)
def submit_assignment(
    institution_id: int,
    assignment_id: int,
    data: AssignmentSubmissionCreate,
    db: Session = Depends(get_db),
    user=Current,
):
    """Submit an assignment."""
    return engine.submit_assignment(db, institution_id, user, assignment_id, data.model_dump())


@router.post("/{institution_id}/student/assignments/{assignment_id}/grade")
def grade_assignment(
    institution_id: int,
    assignment_id: int,
    student_member_id: int,
    data: AssignmentSubmissionGrade,
    db: Session = Depends(get_db),
    user=Current,
):
    """Grade an assignment (teacher/admin)."""
    return engine.grade_assignment(db, institution_id, user, assignment_id, student_member_id, data.model_dump())


# =====================================================================
# Exams & Hall Tickets
# =====================================================================

@router.get("/{institution_id}/student/exams")
def get_exam_schedule(
    institution_id: int,
    db: Session = Depends(get_db),
    user=Current,
):
    """Get student's exam schedule."""
    institution, member = engine._student_scope(db, institution_id, user)
    return engine.get_exam_schedule(db, institution_id, member.id)


@router.get("/{institution_id}/student/hall-ticket/{exam_cycle_id}")
def get_hall_ticket_status(
    institution_id: int,
    exam_cycle_id: int,
    student_member_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    user=Current,
):
    """Get hall ticket eligibility status (dual gate: attendance + finance).
    Student can only see their own. Admin/Finance can check any student.
    """
    institution, member = institution_svc.scope(db, institution_id, user, ("student", "owner", "admin", "finance"))
    if member.role == "student":
        # Students only ever see their own ticket status.
        target_member_id = member.id
    elif student_member_id is None:
        raise HTTPException(422, "student_member_id is required.")
    else:
        target_member_id = student_member_id
    return engine.get_hall_ticket_status(db, institution_id, target_member_id, exam_cycle_id)


# =====================================================================
# Results & Progress
# =====================================================================

@router.get("/{institution_id}/student/results")
def get_student_results(
    institution_id: int,
    db: Session = Depends(get_db),
    user=Current,
):
    """Get student's term-wise results."""
    institution, member = engine._student_scope(db, institution_id, user)
    return engine.get_student_results(db, institution_id, member.id)


@router.get("/{institution_id}/student/progress")
def get_progress_snapshot(
    institution_id: int,
    db: Session = Depends(get_db),
    user=Current,
):
    """Get student's progress snapshot."""
    institution, member = engine._student_scope(db, institution_id, user)
    return engine.get_progress_snapshot(db, institution_id, member.id)


# =====================================================================
# Notices
# =====================================================================

@router.get("/{institution_id}/student/notices")
def list_notices(
    institution_id: int,
    category: Optional[str] = Query(default=None),
    is_read: Optional[bool] = Query(default=None),
    limit: int = Query(default=50, le=200),
    db: Session = Depends(get_db),
    user=Current,
):
    """List campus notices for the student."""
    institution, member = engine._student_scope(db, institution_id, user)
    return engine.list_notices(db, institution_id, member.id, category, is_read, limit)


@router.post("/{institution_id}/student/notices/{notice_id}/read")
def mark_notice_read(
    institution_id: int,
    notice_id: int,
    db: Session = Depends(get_db),
    user=Current,
):
    """Mark a notice as read."""
    institution, member = engine._student_scope(db, institution_id, user)
    return engine.mark_notice_read(db, institution_id, user, notice_id)


# =====================================================================
# Service Requests
# =====================================================================

@router.post("/{institution_id}/student/service-requests", status_code=status.HTTP_201_CREATED)
def create_service_request(
    institution_id: int,
    data: StudentServiceRequestCreate,
    db: Session = Depends(get_db),
    user=Current,
):
    """Create a service request (certificate, grievance, etc.)."""
    return engine.create_service_request(db, institution_id, user, data.model_dump())


@router.get("/{institution_id}/student/service-requests")
def list_service_requests(
    institution_id: int,
    status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    user=Current,
):
    """List service requests for the student."""
    return engine.list_service_requests(db, institution_id, user, status)


@router.post("/{institution_id}/student/service-requests/{request_id}/review")
def review_service_request(
    institution_id: int,
    request_id: int,
    data: ServiceRequestUpdate,
    db: Session = Depends(get_db),
    user=Current,
):
    """Review a service request (admin)."""
    return engine.update_service_request(db, institution_id, user, request_id, data.model_dump())


# =====================================================================
# Library
# =====================================================================

@router.get("/{institution_id}/student/library")
def list_library_borrows(
    institution_id: int,
    status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    user=Current,
):
    """List library borrows for the student."""
    institution, member = engine._student_scope(db, institution_id, user)
    return engine.list_library_borrows(db, institution_id, member.id, status)


@router.post("/{institution_id}/student/library/{borrow_id}/return")
def return_library_book(
    institution_id: int,
    borrow_id: int,
    data: LibraryBorrowReturn,
    db: Session = Depends(get_db),
    user=Current,
):
    """Record a book return (library-desk staff; the server sets the date and fine)."""
    return engine.return_library_book(db, institution_id, user, borrow_id, data.model_dump())


# =====================================================================
# Dashboard Aggregation
# =====================================================================

@router.get("/{institution_id}/student/dashboard")
def get_student_dashboard(
    institution_id: int,
    days: int = Query(default=30, ge=7, le=365),
    db: Session = Depends(get_db),
    user=Current,
):
    """Aggregated student dashboard data."""
    institution, member = engine._student_scope(db, institution_id, user)
    return engine.get_student_dashboard(db, institution_id, user, days)


# =====================================================================
# Library reservations and issue
# =====================================================================

@router.post("/{institution_id}/student/library/reservations", status_code=status.HTTP_201_CREATED)
def create_library_reservation(institution_id: int, data: LibraryReservationCreate, db: Session = Depends(get_db), user=Current):
    return library.create_reservation(db, institution_id, user, data.model_dump())


@router.get("/{institution_id}/student/library/reservations")
def list_my_library_reservations(institution_id: int, db: Session = Depends(get_db), user=Current):
    return library.list_my_reservations(db, institution_id, user)


@router.get("/{institution_id}/student/library/reservations/all")
def list_all_library_reservations(
    institution_id: int, status: Optional[str] = Query(default=None), db: Session = Depends(get_db), user=Current,
):
    return library.list_all_reservations(db, institution_id, user, status)


@router.post("/{institution_id}/student/library/reservations/{reservation_id}/cancel")
def cancel_library_reservation(institution_id: int, reservation_id: int, db: Session = Depends(get_db), user=Current):
    return library.cancel_reservation(db, institution_id, user, reservation_id)


@router.post("/{institution_id}/student/library/reservations/{reservation_id}/review")
def review_library_reservation(
    institution_id: int, reservation_id: int, data: LibraryReservationReview, db: Session = Depends(get_db), user=Current,
):
    return library.review_reservation(db, institution_id, user, reservation_id, data.model_dump())


@router.post("/{institution_id}/student/library/issue", status_code=status.HTTP_201_CREATED)
def issue_library_book(institution_id: int, data: LibraryIssue, db: Session = Depends(get_db), user=Current):
    return library.issue_book(db, institution_id, user, data.model_dump())


# =====================================================================
# Leave / on-duty proof files
# =====================================================================

@router.post("/{institution_id}/student/leave/proof", status_code=status.HTTP_201_CREATED)
def upload_leave_proof(institution_id: int, file: UploadFile = File(...), db: Session = Depends(get_db), user=Current):
    """Student uploads a PDF/PNG/JPG/WEBP (max 5 MB); the returned `proof` value goes in the leave request."""
    return proofs.save_proof(db, institution_id, user, file.file)


@router.get("/{institution_id}/student/leave/proof/{name}")
def download_leave_proof(institution_id: int, name: str, db: Session = Depends(get_db), user=Current):
    path, media = proofs.open_proof(db, institution_id, user, name)
    return FileResponse(path, media_type=media, headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": f'inline; filename="{name}"'})


@router.get("/{institution_id}/student/leave/all")
def list_all_leave_requests(
    institution_id: int, status: Optional[str] = Query(default=None), db: Session = Depends(get_db), user=Current,
):
    """Staff view of every student's leave / OD request, with proof."""
    return proofs.list_all_leaves(db, institution_id, user, status)


# =====================================================================
# Re-evaluation requests
# =====================================================================

@router.post("/{institution_id}/student/reevaluation-requests", status_code=status.HTTP_201_CREATED)
def create_reevaluation_request(
    institution_id: int, data: ExamReevalCreate, db: Session = Depends(get_db), user=Current,
):
    return extras.create_reeval(db, institution_id, user, data.model_dump())


@router.get("/{institution_id}/student/reevaluation-requests")
def list_my_reevaluation_requests(institution_id: int, db: Session = Depends(get_db), user=Current):
    return extras.list_my_reevals(db, institution_id, user)


@router.get("/{institution_id}/student/reevaluation-requests/all")
def list_all_reevaluation_requests(
    institution_id: int, status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db), user=Current,
):
    return extras.list_all_reevals(db, institution_id, user, status)


@router.post("/{institution_id}/student/reevaluation-requests/{reeval_id}/review")
def review_reevaluation_request(
    institution_id: int, reeval_id: int, data: ExamReevalReview,
    db: Session = Depends(get_db), user=Current,
):
    return extras.review_reeval(db, institution_id, user, reeval_id, data.model_dump())


# =====================================================================
# Student profile
# =====================================================================

@router.get("/{institution_id}/student/profile")
def get_my_profile(institution_id: int, db: Session = Depends(get_db), user=Current):
    return extras.get_my_profile(db, institution_id, user)


@router.put("/{institution_id}/student/profile")
def update_my_profile(
    institution_id: int, data: StudentProfileSelfUpdate, db: Session = Depends(get_db), user=Current,
):
    return extras.update_my_profile(db, institution_id, user, data.model_dump(exclude_unset=True))


@router.get("/{institution_id}/student/profile/{member_id}")
def get_student_profile(institution_id: int, member_id: int, db: Session = Depends(get_db), user=Current):
    return extras.get_student_profile_for_staff(db, institution_id, user, member_id)


@router.put("/{institution_id}/student/profile/{member_id}")
def update_student_profile(
    institution_id: int, member_id: int, data: StudentProfileStaffUpdate,
    db: Session = Depends(get_db), user=Current,
):
    return extras.update_student_profile_for_staff(
        db, institution_id, user, member_id, data.model_dump(exclude_unset=True)
    )


# =====================================================================
# Re-exports for backward compatibility
# =====================================================================

# Re-export enums for frontend
from app.schemas.campus_student import (
    AttendanceStatus,
    LeaveType,
    LeaveStatus,
    TimetableStatus,
    AssignmentStatus,
    SubmissionStatus,
    LeaveStatus,
    ServiceRequestStatus,
    ServiceRequestType,
    AttendanceStatusEnum,
    TimetableStatus,
)