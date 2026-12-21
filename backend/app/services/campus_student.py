"""
Student domain services (Phase S1): Academics, Attendance, Exams, Progress,
Notices, Certificates, Library -- strictly self-scoped per student.
"""
import json
import math
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, List, Optional, Dict
from sqlalchemy import and_, func, or_, text
from sqlalchemy.orm import Session, joinedload
from sqlalchemy.exc import IntegrityError

from fastapi import HTTPException

from app.models.campus_student import (
    TimetableSlot,
    StudentAttendanceSummary,
    StudentLeaveRequest,
    EnrolledCourse,
    CourseMaterial,
    CampusAssignment,
    CampusAssignmentSubmission,
    StudentExamSchedule,
    HallTicketStatus,
    StudentResult,
    ReevaluationRequest,
    StudentProgressSnapshot,
    CampusNotice,
    StudentServiceRequest,
    StudentLibraryBorrow,
    AttendanceStatusEnum,
    LeaveType,
    LeaveRequestStatus,
    TimetableStatus,
    SubmissionStatus,
    LeaveType as LeaveTypeEnum,
    LeaveRequestStatus as LeaveStatusEnum,
    TimetableStatus as TimetableStatusEnum,
    ServiceRequestStatus,
    ServiceRequestType,
)
from app.models.campus_operations import CampusAttendance, CampusAssessment, CampusScore
from app.models.institution import Institution, InstitutionMember, InstitutionBatchMember, InstitutionBatch
from app.models.user import User
from app.services import institution_service as institution_svc
from app.services import tuition_service
from app.services import campus_transport as transport_service
from app.services import campus_hostel as hostel_service
from app.services import campus_finance as finance_service


def _money(value: Any) -> Decimal:
    return Decimal(str(value if value is not None else 0))


def _json_loads(text: str, fallback: Any = None) -> Any:  # callers pass one argument; a bare call used to raise TypeError
    empty = [] if fallback is None else fallback
    try:
        return json.loads(text) if text else empty
    except Exception:
        return empty


def _json_dumps(obj: Any) -> str:
    return json.dumps(obj, default=str)


# =====================================================================
# Helpers
# =====================================================================

def _student_scope(db: Session, institution_id: int, user) -> tuple:
    """Verify student access and return institution + member."""
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    if member.role != "student":
        raise HTTPException(403, "Students only")
    return institution, member


def _require_student_member(db: Session, institution_id: int, member_id: int) -> InstitutionMember:
    """The target of a staff action must be an active student of this campus."""
    member = db.query(InstitutionMember).filter_by(
        id=member_id, institution_id=institution_id, role="student", status="active"
    ).first()
    if not member:
        raise HTTPException(404, "Student not found in this campus.")
    return member


def _get_student_member(db: Session, institution_id: int, student_user_id: int) -> InstitutionMember:
    """Get institution member for a student user (for guardian/parent access)."""
    member = (
        db.query(InstitutionMember)
        .filter_by(institution_id=institution_id, user_id=student_user_id, role="student", status="active")
        .first()
    )
    if not member:
        raise HTTPException(404, "Student not found on this campus.")
    return member


def _verify_course_access(db: Session, institution_id: int, student_member_id: int, course_id: int) -> None:
    """Verify student is enrolled in the course."""
    from app.models.campus_student import EnrolledCourse
    enrolled = db.query(EnrolledCourse).filter_by(
        institution_id=institution_id, student_member_id=student_member_id, course_id=course_id, status="ACTIVE"
    ).first()
    if not enrolled:
        raise HTTPException(404, "Course not found.")


# =====================================================================
# Timetable
# =====================================================================

def get_timetable(
    db: Session,
    institution_id: int,
    student_member_id: int,
    day_of_week: Optional[int] = None,
) -> List[Dict]:
    """Get student's timetable for the week or a specific day."""
    query = db.query(TimetableSlot).filter_by(
        institution_id=institution_id,
        student_member_id=student_member_id,
    )
    if day_of_week is not None:
        query = query.filter(TimetableSlot.day_of_week == day_of_week)
    slots = query.order_by(TimetableSlot.day_of_week, TimetableSlot.period_no).all()
    return [
        {
            "id": s.id,
            "day_of_week": s.day_of_week,
            "period_no": s.period_no,
            "start_time": s.start_time,
            "end_time": s.end_time,
            "course_id": s.course_id,
            "course_name": s.course_name,
            "faculty_name": s.faculty_name,
            "room_no": s.room_no,
            "status": s.status.value,
            "effective_from": s.effective_from.isoformat() if s.effective_from else None,
            "effective_to": s.effective_to.isoformat() if s.effective_to else None,
        }
        for s in slots
    ]


def create_timetable_slot(
    db: Session,
    institution_id: int,
    user,
    data: Dict,
) -> Dict:
    """Create a timetable slot (admin/teacher only)."""
    institution, _ = institution_svc.scope(db, institution_id, user, ("owner", "admin", "teacher"))
    _require_student_member(db, institution.id, data["student_member_id"])
    from app.models.campus_student import TimetableSlot, TimetableStatus
    
    slot = TimetableSlot(
        institution_id=institution.id,
        student_member_id=data["student_member_id"],
        day_of_week=data["day_of_week"],
        period_no=data["period_no"],
        start_time=data["start_time"],
        end_time=data["end_time"],
        course_id=data["course_id"],
        course_name=data["course_name"],
        faculty_name=data["faculty_name"],
        room_no=data.get("room_no", ""),
        status=TimetableStatus(data.get("status", "REGULAR")),
        effective_from=data.get("effective_from"),
        effective_to=data.get("effective_to"),
    )
    db.add(slot)
    institution_svc.save(db)
    return {"id": slot.id}


# =====================================================================
# Attendance
# =====================================================================

def get_attendance_summary(
    db: Session,
    institution_id: int,
    student_member_id: int,
    course_id: Optional[int] = None,
) -> List[Dict]:
    """Get attendance summary for a student."""
    query = db.query(StudentAttendanceSummary).filter_by(
        institution_id=institution_id,
        student_member_id=student_member_id,
    )
    if course_id:
        query = query.filter(StudentAttendanceSummary.course_id == course_id)
    rows = query.all()
    return [
        {
            "id": r.id,
            "course_id": r.course_id,
            "course_code": r.course_code,
            "course_name": r.course_name,
            "total_sessions": r.total_sessions,
            "attended_sessions": r.attended_sessions,
            "od_excused_sessions": r.od_excused_sessions,
            "percentage": r.percentage,
            "min_required_pct": r.min_required_pct,
            "status": r.status.value,
            "classes_needed_to_recover": r.classes_needed_to_recover,
            "last_calculated_at": r.last_calculated_at.isoformat() if r.last_calculated_at else None,
        }
        for r in rows
    ]


def recalculate_attendance(
    db: Session,
    institution_id: int,
    user,
    student_member_id: int,
    course_id: Optional[int] = None,
) -> Dict:
    """Recalculate attendance for a student (admin/teacher)."""
    institution, _ = institution_svc.scope(db, institution_id, user, ("owner", "admin", "teacher"))
    _require_student_member(db, institution.id, student_member_id)
    from app.models.campus_operations import CampusAttendance
    
    # Get attendance records for the student
    query = db.query(CampusAttendance).join(
        InstitutionMember, InstitutionMember.id == CampusAttendance.member_id
    ).filter(
        InstitutionMember.institution_id == institution.id,
        InstitutionMember.id == student_member_id,
    )
    
    # Group by batch/course to calculate per-course attendance
    # This is a simplified version - full implementation would link to batches/courses
    records = query.all()
    
    total = len(records)
    attended = sum(1 for r in records if r.status in ("PRESENT", "LATE"))
    od_excused = sum(1 for r in records if r.status in ("EXCUSED", "ON_DUTY"))
    percentage = (attended / total * 100) if total > 0 else 0
    
    # Update or create summary
    from app.models.campus_student import StudentAttendanceSummary
    summary = db.query(StudentAttendanceSummary).filter_by(
        institution_id=institution.id,
        student_member_id=student_member_id,
    ).first()
    
    if not summary:
        summary = StudentAttendanceSummary(
            institution_id=institution.id,
            student_member_id=student_member_id,
            course_id=0,
            course_code="OVERALL",
            course_name="Overall",
        )
        db.add(summary)
    
    summary.total_sessions = total
    summary.attended_sessions = attended
    summary.od_excused_sessions = od_excused
    summary.percentage = round(percentage, 2)
    summary.min_required_pct = 75.0
    # Status: SAFE >= 80%, WARNING 70-79%, AT_RISK < 70%
    if percentage >= 80:
        summary.status = "SAFE"
    elif percentage >= 70:
        summary.status = "WARNING"
    else:
        summary.status = "AT_RISK"
    # Classes needed to reach 75%: ceil(75% * total - attended)
    needed = (75 * total / 100) - attended
    summary.classes_needed_to_recover = max(0, math.ceil(needed)) if percentage < 75 else 0
    summary.last_calculated_at = func.now()
    
    institution_svc.save(db)
    
    return {
        "total_sessions": total,
        "attended_sessions": attended,
        "percentage": round(percentage, 2),
        "status": summary.status,
        "classes_needed_to_recover": summary.classes_needed_to_recover,
    }


def create_leave_request(
    db: Session,
    institution_id: int,
    user,
    data: Dict,
) -> Dict:
    """Create a leave request for the authenticated student."""
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    from app.models.campus_student import StudentLeaveRequest, LeaveType, LeaveStatus
    from app.services.campus_student_proofs import check_attachment
    if data["to_date"] < data["from_date"]:
        raise HTTPException(422, "The end date is before the start date.")
    attachment = check_attachment(db, institution.id, member.id, data.get("attachment_url"))
    
    leave = StudentLeaveRequest(
        institution_id=institution.id,
        student_member_id=member.id,
        leave_type=LeaveTypeEnum(data["leave_type"]),
        from_date=data["from_date"],
        to_date=data["to_date"],
        reason=data.get("reason", ""),
        attachment_url=attachment,
    )
    db.add(leave)
    institution_svc.save(db)
    return {"id": leave.id, "status": leave.status.value}


def list_leave_requests(
    db: Session,
    institution_id: int,
    user,
    status: Optional[str] = None,
) -> List[Dict]:
    """List leave requests for the authenticated student."""
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    query = db.query(StudentLeaveRequest).filter_by(
        institution_id=institution.id,
        student_member_id=member.id,
    )
    if status:
        query = query.filter(StudentLeaveRequest.status == LeaveStatusEnum(status))
    rows = query.order_by(StudentLeaveRequest.created_at.desc()).limit(50).all()
    return [
        {
            "id": r.id,
            "leave_type": r.leave_type.value,
            "from_date": r.from_date.isoformat(),
            "to_date": r.to_date.isoformat(),
            "reason": r.reason,
            "attachment_url": r.attachment_url if (r.attachment_url or "").startswith("https://") else None,
            "proof_file": r.attachment_url[6:] if (r.attachment_url or "").startswith("proof:") else None,
            "status": r.status.value,
            "reviewed_by": r.reviewed_by,
            "review_remark": r.review_remark,
            "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


def update_leave_request(
    db: Session,
    institution_id: int,
    user,
    leave_id: int,
    data: Dict,
) -> Dict:
    """Approve/reject a leave request (admin/teacher)."""
    institution, member = institution_svc.scope(db, institution_id, user, ("owner", "admin", "teacher"))
    from app.models.campus_student import StudentLeaveRequest, LeaveRequestStatus as LeaveStatusEnum
    
    leave = db.query(StudentLeaveRequest).filter_by(
        id=leave_id, institution_id=institution.id
    ).first()
    if not leave:
        raise HTTPException(404, "Leave request not found.")
    if leave.status != LeaveStatusEnum.PENDING:
        raise HTTPException(409, "Leave already reviewed.")
    if member.role == "teacher":   # a teacher decides only for students in their own batches
        from app.services.campus_teacher_roster import batch_ids_for, students_by_batch
        if leave.student_member_id not in students_by_batch(db, batch_ids_for(db, institution, member)):
            raise HTTPException(404, "Leave request not found.")
    
    leave.status = LeaveStatusEnum(data["status"])
    leave.reviewed_by = user.id
    leave.review_remark = data.get("review_remark")
    leave.reviewed_at = func.now()
    institution_svc.save(db)
    return {"id": leave.id, "status": leave.status.value}


# =====================================================================
# Courses & CampusAssignments
# =====================================================================

def list_enrolled_courses(
    db: Session,
    institution_id: int,
    student_member_id: int,
) -> List[Dict]:
    """List courses the student is enrolled in."""
    from app.models.campus_student import EnrolledCourse
    
    rows = db.query(EnrolledCourse).filter_by(
        institution_id=institution_id,
        student_member_id=student_member_id,
        status="ACTIVE",
    ).all()
    return [
        {
            "id": r.id,
            "course_id": r.course_id,
            "course_code": r.course_code,
            "title": r.title,
            "credits": r.credits,
            "faculty_name": r.faculty_name,
            "syllabus_total_units": r.syllabus_total_units,
            "syllabus_completed_units": r.syllabus_completed_units,
            "syllabus_pct": r.syllabus_pct,
            "enrollment_date": r.enrollment_date.isoformat(),
            "status": r.status,
        }
        for r in rows
    ]


def get_course_materials(
    db: Session,
    institution_id: int,
    student_member_id: int,
    course_id: int,
) -> List[Dict]:
    """Get course materials for a student's enrolled course."""
    from app.models.campus_student import CourseMaterial
    
    _verify_course_access(db, institution_id, student_member_id, course_id)
    rows = db.query(CourseMaterial).filter_by(
        institution_id=institution_id,
        course_id=course_id,
        published=True,
    ).order_by(CourseMaterial.unit_no, CourseMaterial.uploaded_at).all()
    return [
        {
            "id": r.id,
            "course_id": r.course_id,
            "unit_no": r.unit_no,
            "unit_title": r.unit_title,
            "title": r.title,
            "material_type": r.material_type,
            "file_url": r.file_url,
            "uploaded_at": r.uploaded_at.isoformat() if r.uploaded_at else None,
            "uploaded_by": r.uploaded_by,
        }
        for r in rows
    ]


def create_campus_assignment(
    db: Session,
    institution_id: int,
    user,
    data: Dict,
) -> Dict:
    """Create a campus assignment (admin/teacher/finance)."""
    institution, _ = institution_svc.scope(db, institution_id, user, ("owner", "admin", "teacher"))
    from app.models.campus_student import CampusAssignment
    
    due_at = data["due_at"]
    if isinstance(due_at, str):
        due_at = datetime.fromisoformat(due_at)
    if due_at.tzinfo is None:
        due_at = due_at.replace(tzinfo=timezone.utc)
    
    assignment = CampusAssignment(
        institution_id=institution.id,
        course_id=data["course_id"],
        title=data["title"],
        instructions=data.get("instructions"),
        due_at=due_at,
        max_marks=data.get("max_marks", 0),
        allow_late=data.get("allow_late", False),
        created_by=user.id,
    )
    db.add(assignment)
    institution_svc.save(db)
    return {"id": assignment.id}


def list_assignments(
    db: Session,
    institution_id: int,
    student_member_id: int,
    course_id: Optional[int] = None,
) -> List[Dict]:
    """List assignments for the student's courses."""
    _verify_course_access(db, institution_id, student_member_id, course_id) if course_id else None
    
    from app.models.institution import InstitutionBatchMember
    query = db.query(CampusAssignment).filter_by(institution_id=institution_id).filter(CampusAssignment.status != "DRAFT")
    if course_id:
        query = query.filter(CampusAssignment.course_id == course_id)
    my_batches = {r[0] for r in db.query(InstitutionBatchMember.batch_id).filter_by(member_id=student_member_id)}
    rows = [a for a in query.order_by(CampusAssignment.due_at).all() if not a.batch_id or a.batch_id in my_batches]
    
    # Get submissions for this student
    from app.models.campus_student import CampusAssignmentSubmission
    submissions = db.query(CampusAssignmentSubmission).filter_by(
        institution_id=institution_id,
        student_member_id=student_member_id,
    ).all()
    submission_map = {s.assignment_id: s for s in submissions}
    
    return [
        {
            "id": a.id,
            "course_id": a.course_id,
            "title": a.title,
            "instructions": a.instructions,
            "due_at": a.due_at.isoformat(),
            "max_marks": a.max_marks,
            "allow_late": a.allow_late,
            "status": a.status,
            "submission": {
                "status": submission_map[a.id].submission_status.value if a.id in submission_map else "ASSIGNED",
                "submitted_at": submission_map[a.id].submitted_at.isoformat() if a.id in submission_map and submission_map[a.id].submitted_at else None,
                "marks_obtained": submission_map[a.id].marks_obtained,
                "faculty_feedback": submission_map[a.id].faculty_feedback,
                "needs_revision": bool(submission_map[a.id].needs_revision),
            } if a.id in submission_map else None,
        }
        for a in rows
    ]


def submit_assignment(
    db: Session,
    institution_id: int,
    user,
    assignment_id: int,
    data: Dict,
) -> Dict:
    """Submit an assignment."""
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    from app.models.campus_student import CampusAssignment, CampusAssignmentSubmission, SubmissionStatus
    
    assignment = db.query(CampusAssignment).filter_by(id=assignment_id, institution_id=institution.id).first()
    if not assignment:
        raise HTTPException(404, "CampusAssignment not found.")
    
    enrolled = db.query(EnrolledCourse).filter_by(
        institution_id=institution.id, student_member_id=member.id, course_id=assignment.course_id
    ).first()
    if not enrolled:
        raise HTTPException(403, "You are not enrolled in this course.")

    if assignment.status != "PUBLISHED":
        raise HTTPException(409, "This assignment is not open for submissions.")
    due_at = assignment.due_at
    if due_at.tzinfo is None:
        due_at = due_at.replace(tzinfo=timezone.utc)
    is_late = due_at < datetime.now(timezone.utc)
    existing = db.query(CampusAssignmentSubmission).filter_by(assignment_id=assignment_id, student_member_id=member.id).first()
    if is_late and not assignment.allow_late and not (existing and existing.needs_revision):
        raise HTTPException(400, "CampusAssignment deadline passed and late submission not allowed.")
    new_status = SubmissionStatus.LATE_SUBMITTED if is_late else SubmissionStatus.SUBMITTED
    
    submission = db.query(CampusAssignmentSubmission).filter_by(
        assignment_id=assignment_id, student_member_id=member.id
    ).first()
    
    if submission:
        if submission.submission_status == SubmissionStatus.GRADED:
            raise HTTPException(409, "This submission is already graded.")
        submission.submission_status = new_status
        submission.submitted_at = func.now()
        submission.file_url = data.get("file_url")
        submission.student_note = data.get("student_note")
        submission.needs_revision = False
    else:
        submission = CampusAssignmentSubmission(
            institution_id=institution.id,
            assignment_id=assignment_id,
            student_member_id=member.id,
            submission_status=new_status,
            submitted_at=func.now(),
            file_url=data.get("file_url"),
            student_note=data.get("student_note"),
        )
        db.add(submission)
    
    institution_svc.save(db)
    return {"id": submission.id, "status": submission.submission_status.value, "submitted_at": submission.submitted_at.isoformat() if submission.submitted_at else None}


def grade_assignment(
    db: Session,
    institution_id: int,
    user,
    assignment_id: int,
    student_member_id: int,
    data: Dict,
) -> Dict:
    """Grade an assignment (teacher/admin)."""
    institution, _ = institution_svc.scope(db, institution_id, user, ("owner", "admin", "teacher"))
    from app.models.campus_student import CampusAssignment, CampusAssignmentSubmission, SubmissionStatus
    
    submission = db.query(CampusAssignmentSubmission).filter_by(
        assignment_id=assignment_id,
        student_member_id=student_member_id,
        institution_id=institution.id,
    ).first()
    if not submission:
        raise HTTPException(404, "Submission not found.")
    
    assignment = db.query(CampusAssignment).filter_by(id=assignment_id, institution_id=institution.id).first()
    marks = data["marks_obtained"]
    if marks < 0 or (assignment and assignment.max_marks is not None and marks > assignment.max_marks):
        raise HTTPException(422, "Marks must be between 0 and the assignment's maximum.")
    submission.submission_status = SubmissionStatus.GRADED
    submission.marks_obtained = marks
    submission.faculty_feedback = data.get("faculty_feedback")
    submission.graded_by = user.id
    submission.graded_at = func.now()
    institution_svc.save(db)
    return {"id": submission.id, "status": submission.submission_status.value, "marks_obtained": submission.marks_obtained}


# =====================================================================
# Exams & Hall Tickets
# =====================================================================

def get_exam_schedule(
    db: Session,
    institution_id: int,
    student_member_id: int,
) -> List[Dict]:
    """Get student's exam schedule."""
    rows = db.query(StudentExamSchedule).filter_by(
        institution_id=institution_id,
        student_member_id=student_member_id,
    ).order_by(StudentExamSchedule.date).all()
    return [
        {
            "id": r.id,
            "exam_id": r.exam_id,
            "exam_name": r.exam_name,
            "course_code": r.course_code,
            "course_name": r.course_name,
            "date": r.date.isoformat(),
            "start_time": r.start_time,
            "end_time": r.end_time,
            "hall_no": r.hall_no,
            "seat_no": r.seat_no,
        }
        for r in rows
    ]


def get_hall_ticket_status(
    db: Session,
    institution_id: int,
    student_member_id: int,
    exam_cycle_id: int,
) -> Dict:
    """Get hall ticket eligibility status (dual gate: attendance + finance)."""
    # Always compute on-the-fly to ensure up-to-date finance clearance
    return compute_hall_ticket_status(db, institution_id, student_member_id, exam_cycle_id)


def compute_hall_ticket_status(
    db: Session,
    institution_id: int,
    student_member_id: int,
    exam_cycle_id: int,
) -> Dict:
    """Compute dual-gated hall ticket eligibility."""
    from app.services import campus_finance as finance_service
    from app.models.campus_student import ExamCycle, StudentAttendanceSummary
    from app.models.campus_operations import CampusAttendance
    
    # Get exam cycle
    exam_cycle = db.query(ExamCycle).filter_by(id=exam_cycle_id, institution_id=institution_id).first()
    if not exam_cycle:
        raise HTTPException(404, "Exam cycle not found.")
    
    # Attendance: the period's attended over marked (excused leaves out), against the active year's minimum.
    # Attendance is stored lower-case; comparing against upper-case words (as this once did) counted nobody as present.
    from app.models.campus_admin import CampusAcademicYear, CampusCondonation
    from app.services import campus_metrics, tuition_service

    institution = db.get(Institution, institution_id)
    year = db.query(CampusAcademicYear).filter_by(institution_id=institution_id, is_active=True).first()
    minimum = float(year.min_attendance_pct) if year else 75.0
    today = tuition_service.local_today(institution)
    since = year.start_date if year and year.start_date <= today else today - timedelta(days=90)
    from app.models.campus_operations import CampusAttendance

    # By member, not through the batch: the member already belongs to this institution, and a row's batch may be gone.
    rows = [(st or "").lower() for (st,) in db.query(CampusAttendance.status).filter(
        CampusAttendance.member_id == student_member_id, CampusAttendance.day >= since, CampusAttendance.day <= today)]
    marked = [st for st in rows if st != "excused"]
    info = {"marked": len(marked), "attended": sum(st in campus_metrics.ATTENDED for st in marked)}
    percentage = round(100.0 * info["attended"] / info["marked"], 1) if info["marked"] else 0.0
    # No marked attendance yet means nothing to fall short of; it must not lock a new student out.
    has_condonation = db.query(CampusCondonation).filter_by(
        institution_id=institution_id, student_member_id=student_member_id, exam_cycle_id=exam_cycle_id, status="ACTIVE").first() is not None
    attendance_cleared = info["marked"] == 0 or percentage >= minimum or has_condonation

    # Finance clearance
    clearance = finance_service.get_student_clearance(db, institution_id, student_member_id)
    finance_cleared = clearance["total_due"] == 0
    finance_balance_due = clearance["total_due"]
    
    block_reasons = []
    if not attendance_cleared:
        block_reasons.append(f"Attendance below minimum threshold ({round(percentage, 1)}% against {minimum:g}%)")
    if not finance_cleared:
        block_reasons.append(f"Outstanding dues: {finance_balance_due}")
    
    is_eligible = attendance_cleared and finance_cleared
    
    # Save computed status
    from app.models.campus_student import HallTicketStatus
    status = db.query(HallTicketStatus).filter_by(
        institution_id=institution_id,
        student_member_id=student_member_id,
        exam_cycle_id=exam_cycle_id,
    ).first()
    
    if not status:
        status = HallTicketStatus(
            institution_id=institution_id,
            student_member_id=student_member_id,
            exam_cycle_id=exam_cycle_id,
        )
        db.add(status)
    
    status.attendance_pct = round(percentage, 2)
    status.attendance_cleared = 1 if attendance_cleared else 0
    status.has_condonation = 1 if has_condonation else 0
    status.finance_cleared = 1 if finance_cleared else 0
    status.finance_balance_due = _money(finance_balance_due)
    status.is_eligible = 1 if is_eligible else 0
    status.block_reasons = json.dumps(block_reasons) if block_reasons else None
    status.computed_at = func.now()
    
    institution_svc.save(db)
    
    return {
        "attendance_pct": round(percentage, 2),
        "attendance_cleared": attendance_cleared,
        "has_condonation": has_condonation,
        "finance_cleared": finance_cleared,
        "finance_balance_due": float(finance_balance_due),
        "is_eligible": is_eligible,
        "block_reasons": block_reasons,
    }


# =====================================================================
# Results & Progress
# =====================================================================

def get_student_results(
    db: Session,
    institution_id: int,
    student_member_id: int,
) -> List[Dict]:
    rows = db.query(StudentResult).filter_by(
        institution_id=institution_id,
        student_member_id=student_member_id,
    ).order_by(StudentResult.term_label.desc()).all()
    return [
        {
            "id": r.id,
            "term_label": r.term_label,
            "sgpa": r.sgpa,
            "cgpa": r.cgpa,
            "result_status": r.result_status,
            "subjects": _json_loads(r.subjects),
            "published_at": r.published_at.isoformat() if r.published_at else None,
        }
        for r in rows
    ]


def _mentor_entries(db: Session, institution_id: int, student_member_id: int):
    """The student's own mentor interventions (written on /teacher/progress), newest first. Visible to the mentee by design."""
    from app.models.campus_teacher_ops import CampusIntervention
    from app.services.campus_teacher_roster import names

    rows = (db.query(CampusIntervention).filter_by(institution_id=institution_id, student_member_id=student_member_id)
            .order_by(CampusIntervention.id.desc()).limit(20).all())
    mentors = names(db, [r.mentor_member_id for r in rows])
    out = []
    for r in rows:
        parts = [r.trigger_reason]
        if r.notes:
            parts.append(r.notes)
        if r.action_plan:
            parts.append(f"Plan: {r.action_plan}")
        if r.follow_up_on:
            parts.append(f"Follow-up on {r.follow_up_on.isoformat()}")
        out.append({"date": r.created_at.date().isoformat() if r.created_at else None, "mentor": mentors.get(r.mentor_member_id, "Mentor"),
                    "feedback": " ".join(parts), "type": r.status})
    return out, rows


def get_progress_snapshot(
    db: Session,
    institution_id: int,
    student_member_id: int,
) -> Dict:
    snap = db.query(StudentProgressSnapshot).filter_by(
        institution_id=institution_id,
        student_member_id=student_member_id,
    ).first()
    entries, rows = _mentor_entries(db, institution_id, student_member_id)
    live = next((r for r in rows if r.status != "resolved"), None)
    base = {
        "term_history": _json_loads(snap.term_history) if snap else [],
        "subject_mastery": _json_loads(snap.subject_mastery) if snap else [],
        "mentor_feedback": entries + (_json_loads(snap.mentor_feedback) if snap else []),
        "at_risk_flag": bool(snap.at_risk_flag) if snap else False,
        "intervention_plan": snap.intervention_plan if snap else None,
    }
    if snap and snap.snapshot_at:
        base["snapshot_at"] = snap.snapshot_at.isoformat()
    if live:
        base["at_risk_flag"] = True
        base["intervention_plan"] = live.action_plan or base["intervention_plan"]
    return base


# =====================================================================
# Notices & Service Requests
# =====================================================================

def list_notices(
    db: Session,
    institution_id: int,
    student_member_id: int,
    category: Optional[str] = None,
    is_read: Optional[bool] = None,
    limit: int = 50,
) -> List[Dict]:
    from app.models.campus_student import StudentNoticeRead
    query = db.query(CampusNotice).filter_by(institution_id=institution_id)
    if category:
        query = query.filter(CampusNotice.category == category)
    read_ids = {
        r[0] for r in db.query(StudentNoticeRead.notice_id).filter_by(
            institution_id=institution_id, student_member_id=student_member_id
        ).all()
    }
    from app.services import campus_admin_notices

    rows = query.order_by(CampusNotice.pinned.desc(), CampusNotice.published_at.desc()).limit(300).all()
    # Archived or lapsed notices drop out, and a notice aimed at roles or batches reaches only those students.
    my_batches = campus_admin_notices.student_batch_ids(db, student_member_id)
    rows = [r for r in rows if r.target_scope in ("ALL", "BATCH", "PROGRAM") and campus_admin_notices.visible_to_student(r, my_batches)]
    rows = rows[: limit * 3 if is_read is not None else limit]
    if is_read is not None:
        rows = [r for r in rows if (r.id in read_ids) == is_read][:limit]
    return [
        {
            "id": r.id,
            "title": r.title,
            "body": r.body,
            "category": r.category,
            "priority": r.priority,
            "target_scope": r.target_scope,
            "published_at": r.published_at.isoformat() if r.published_at else None,
            "is_read": r.id in read_ids,
            "attachment_url": r.attachment_url,
            "pinned": bool(r.pinned),
        }
        for r in rows
    ]


def mark_notice_read(db: Session, institution_id: int, user, notice_id: int) -> Dict:
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    notice = db.query(CampusNotice).filter_by(id=notice_id, institution_id=institution.id).first()
    if not notice:
        raise HTTPException(404, "Notice not found.")
    from app.models.campus_student import StudentNoticeRead
    exists = db.query(StudentNoticeRead).filter_by(
        notice_id=notice.id, student_member_id=member.id
    ).first()
    if not exists:
        db.add(StudentNoticeRead(institution_id=institution.id, notice_id=notice.id, student_member_id=member.id))
        institution_svc.save(db)
    return {"id": notice.id, "is_read": True}


def create_service_request(
    db: Session,
    institution_id: int,
    user,
    data: Dict,
) -> Dict:
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    from app.models.campus_student import StudentServiceRequest, ServiceRequestType, ServiceRequestStatus
    
    req = StudentServiceRequest(
        institution_id=institution.id,
        student_member_id=member.id,
        request_type=ServiceRequestType(data["request_type"]),
        purpose=data["purpose"],
        details=data.get("details"),
    )
    db.add(req)
    institution_svc.save(db)
    return {"id": req.id, "status": req.status.value}


def list_service_requests(
    db: Session,
    institution_id: int,
    user,
    status: Optional[str] = None,
) -> List[Dict]:
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    from app.models.campus_student import StudentServiceRequest, ServiceRequestStatus
    
    query = db.query(StudentServiceRequest).filter_by(
        institution_id=institution.id,
        student_member_id=member.id,
    )
    if status:
        query = query.filter(StudentServiceRequest.status == ServiceRequestStatus(status))
    rows = query.order_by(StudentServiceRequest.created_at.desc()).limit(50).all()
    return [
        {
            "id": r.id,
            "request_type": r.request_type.value,
            "purpose": r.purpose,
            "details": r.details,
            "status": r.status.value,
            "document_url": r.document_url,
            "reviewed_by": r.reviewed_by,
            "review_remark": r.review_remark,
            "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


def update_service_request(
    db: Session,
    institution_id: int,
    user,
    request_id: int,
    data: Dict,
) -> Dict:
    institution, _ = institution_svc.scope(db, institution_id, user, ("owner", "admin"))
    from app.models.campus_student import StudentServiceRequest, ServiceRequestStatus
    
    req = db.query(StudentServiceRequest).filter_by(id=request_id, institution_id=institution.id).first()
    if not req:
        raise HTTPException(404, "Service request not found.")
    
    req.status = ServiceRequestStatus(data["status"])
    req.reviewed_by = user.id
    req.review_remark = data.get("review_remark")
    req.document_url = data.get("document_url")
    req.reviewed_at = func.now()
    institution_svc.save(db)
    return {"id": req.id, "status": req.status.value}


# =====================================================================
# Library
# =====================================================================

def list_library_borrows(
    db: Session,
    institution_id: int,
    student_member_id: int,
    status: Optional[str] = None,
) -> List[Dict]:
    query = db.query(StudentLibraryBorrow).filter_by(
        institution_id=institution_id,
        student_member_id=student_member_id,
    )
    if status:
        query = query.filter(StudentLibraryBorrow.status == status)
    rows = query.order_by(StudentLibraryBorrow.issued_at.desc()).all()
    return [
        {
            "id": r.id,
            "book_title": r.book_title,
            "isbn": r.isbn,
            "author": r.author,
            "issued_at": r.issued_at.isoformat(),
            "due_at": r.due_at.isoformat(),
            "returned_at": r.returned_at.isoformat() if r.returned_at else None,
            "fine_amount": float(r.fine_amount),
            "status": r.status,
        }
        for r in rows
    ]


def return_library_book(
    db: Session,
    institution_id: int,
    user,
    borrow_id: int,
    data: Dict,
) -> Dict:
    """Record a book return. Library-desk staff only: the date is today and the
    fine is computed on the server (a student can never set their own fine)."""
    institution, _ = institution_svc.scope(db, institution_id, user, ("owner", "admin"))
    borrow = db.query(StudentLibraryBorrow).filter_by(id=borrow_id, institution_id=institution.id).first()
    if not borrow:
        raise HTTPException(404, "Borrow record not found.")
    if borrow.status == "RETURNED":
        raise HTTPException(409, "Already returned.")

    today = date.today()
    overdue_days = max(0, (today - borrow.due_at).days)
    per_day = _money(data.get("fine_per_day", 0) or 0)
    borrow.returned_at = today
    borrow.fine_amount = per_day * overdue_days
    borrow.status = "RETURNED"
    institution_svc.save(db)
    return {"id": borrow.id, "status": borrow.status, "fine_amount": float(borrow.fine_amount), "overdue_days": overdue_days}


# =====================================================================
# Dashboard Aggregation
# =====================================================================

def get_student_dashboard(
    db: Session,
    institution_id: int,
    user,
    days: int = 30,
) -> Dict:
    """Aggregated student dashboard data."""
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    student_member_id = member.id
    
    # Attendance summaries
    attendance_summaries = get_attendance_summary(db, institution_id, student_member_id)
    at_risk_count = sum(1 for a in attendance_summaries if a["status"] == "AT_RISK")
    warning_count = sum(1 for a in attendance_summaries if a["status"] == "WARNING")
    
    # Pending assignments
    from app.models.campus_student import CampusAssignment, CampusAssignmentSubmission
    assignments = db.query(CampusAssignment).join(
        EnrolledCourse, EnrolledCourse.course_id == CampusAssignment.course_id
    ).filter(
        EnrolledCourse.institution_id == institution_id,
        EnrolledCourse.student_member_id == member.id,
        EnrolledCourse.status == "ACTIVE",
    ).all()
    
    pending_assignments = 0
    overdue_assignments = 0
    for a in assignments:
        sub = db.query(CampusAssignmentSubmission).filter_by(
            assignment_id=a.id, student_member_id=member.id
        ).first()
        if not sub or a.due_at < datetime.now(timezone.utc):
            overdue_assignments += 1
        elif sub and sub.submission_status.value in ("ASSIGNED", "SUBMITTED"):
            pending_assignments += 1
    
    # Fee balance
    clearance = finance_service.get_student_clearance(db, institution_id, student_member_id)
    
    # Upcoming exams
    exams = db.query(StudentExamSchedule).filter_by(
        institution_id=institution_id,
        student_member_id=member.id,
    ).filter(StudentExamSchedule.date >= date.today()).order_by(StudentExamSchedule.date).limit(5).all()
    
    # Unread notices
    unread_notices = len(list_notices(db, institution_id, member.id, is_read=False, limit=200))
    
    return {
        "attendance": {
            "at_risk": at_risk_count,
            "warning": warning_count,
            "total_courses": len(set(a["course_id"] for a in attendance_summaries)),
        },
        "assignments": {
            "pending": pending_assignments,
            "overdue": overdue_assignments,
        },
        "fees": {
            "balance_due": clearance["total_due"],
            "status": "clear" if clearance["total_due"] == 0 else "due",
        },
        "upcoming_exams": [
            {
                "id": e.id,
                "exam_name": e.exam_name,
                "course_name": e.course_name,
                "date": e.date.isoformat(),
                "hall_no": e.hall_no,
            }
            for e in exams
        ],
        "unread_notices": unread_notices,
    }


# =====================================================================
# Helper functions
# =====================================================================

def _verify_course_access(db: Session, institution_id: int, student_member_id: int, course_id: int) -> None:
    from app.models.campus_student import EnrolledCourse
    enrolled = db.query(EnrolledCourse).filter_by(
        institution_id=institution_id, student_member_id=student_member_id, course_id=course_id, status="ACTIVE"
    ).first()
    if not enrolled:
        raise HTTPException(404, "Course not found.")


def institution_svc_save(db: Session) -> None:
    from app.services import institution_service as institution_svc
    institution_svc.save(db)
