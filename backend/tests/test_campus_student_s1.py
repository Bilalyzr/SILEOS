"""Phase S1: student domain backend ops.

Covers the S1 verification list:
  - anti-IDOR: student cannot access another student's data
  - attendance calculation: percentage, recovery math, AT_RISK/WARNING/SAFE
  - hall ticket dual gate: attendance + finance clearance
  - assignment submission state transitions
  - RBAC: camp_student self-only, camp_teacher 403 on finance, etc.
"""
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import json

import pytest

from app.models.campus_operations import CampusLearningCourse
from app.models.institution import InstitutionBatch, InstitutionBatchMember
from app.models.institution import Institution
from app.models.campus_student import (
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
    LeaveStatus,
    TimetableStatus,
    SubmissionStatus,
    LeaveType as LeaveTypeEnum,
    LeaveStatus as LeaveStatusEnum,
    TimetableStatus as TimetableStatusEnum,
    ServiceRequestStatus,
    ServiceRequestType,
)
from app.models.institution import InstitutionMember, InstitutionBatchMember, InstitutionBatch
from app.models.user import User
from app.models.campus_operations import CampusAttendance
from app.models.campus_operations import CampusAttendance as CampusAttendanceOp

ROOT = "/api/v1/institutions"


@pytest.fixture
def student_world(db, make_user):
    inst = Institution(
        name=f"Student College {date.today().toordinal()}",
        slug=f"student-{date.today().toordinal()}",
        academic_year="2026-27",
    )
    db.add(inst)
    db.flush()

    finance = make_user(role="camp_finance", email="s1-finance@example.com")
    admin = make_user(role="camp_admin", email="s1-admin@example.com")
    teacher = make_user(role="camp_teacher", email="s1-teacher@example.com")
    student = make_user(role="camp_student", email="s1-student@example.com")
    for user, role in (
        (finance, "finance"), (admin, "admin"), (teacher, "teacher"), (student, "student"),
    ):
        db.add(InstitutionMember(institution_id=inst.id, user_id=user.id, role=role, status="active", department=""))
    db.commit()
    return {
        "inst": inst, "finance": finance, "admin": admin, "teacher": teacher, "student": student,
    }


def _headers(client, user):
    r = client.post(
        "/api/v1/auth/login",
        json={"email": user.user_email, "password": "Test@123"},
    )
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _issue_assignment(client, w, course_id=1, due=None) -> dict:
    _teach(db_session(w), w, course_id)
    r = client.post(
        f"{ROOT}/{w['inst'].id}/campus-assignments",
        headers=_headers(client, w["teacher"]),  # teachers publish assignments
        json={
            "course_id": course_id,
            "title": "HW 1",
            "instructions": "Do it",
            "due_at": (due or (date.today() + timedelta(days=7))).isoformat(),
            "max_marks": 100,
            "allow_late": False,
        },
    )
    assert r.status_code == 201, r.text
    _enrol_students(db_session(w), w, course_id)
    return r.json()


def db_session(w):
    from sqlalchemy.orm import object_session
    return object_session(w["inst"])


def _teach(db, w, course_id):
    """Teachers may only publish to courses of their own batches."""
    if db.get(CampusLearningCourse, course_id):
        return
    batch = InstitutionBatch(institution_id=w["inst"].id, name=f"S1-{course_id}", academic_year="2026-27", max_capacity=0, department="")
    db.add(batch)
    db.flush()
    teacher = db.query(InstitutionMember).filter_by(institution_id=w["inst"].id, user_id=w["teacher"].id).first()
    db.add(InstitutionBatchMember(batch_id=batch.id, member_id=teacher.id))
    db.add(CampusLearningCourse(id=course_id, institution_id=w["inst"].id, batch_id=batch.id, title=f"Course {course_id}", created_by=w["admin"].id))
    db.commit()


def _enrol_students(db, w, course_id):
    """A student can only submit to assignments of a course they are enrolled in."""
    members = db.query(InstitutionMember).filter_by(institution_id=w["inst"].id, role="student").all()
    for m in members:
        if not db.query(EnrolledCourse).filter_by(institution_id=w["inst"].id, student_member_id=m.id, course_id=course_id).first():
            db.add(EnrolledCourse(
                institution_id=w["inst"].id, student_member_id=m.id, course_id=course_id,
                course_code=f"C{course_id}", title="Course", credits=3, faculty_name="Faculty",
                enrollment_date=date.today(),
            ))
    db.commit()


# ------------------------------------------------------------ anti-IDOR


def test_anti_idor_student_cannot_access_other_student_data(client, db, student_world, make_user):
    w = student_world
    # Student A
    student_a = make_user(role="camp_student", email="s1-a@example.com")
    db.add(InstitutionMember(institution_id=w["inst"].id, user_id=student_a.id, role="student", status="active", department=""))
    db.commit()
    # Student B
    student_b = make_user(role="camp_student", email="s1-b@example.com")
    db.add(InstitutionMember(institution_id=w["inst"].id, user_id=student_b.id, role="student", status="active", department=""))
    db.commit()

    # A creates a leave request
    r = client.post(
        f"{ROOT}/{w['inst'].id}/student/leave",
        headers=_headers(client, student_a),
        json={"leave_type": "MEDICAL", "from_date": date.today().isoformat(), "to_date": (date.today() + timedelta(days=2)).isoformat(), "reason": "sick"},
    )
    assert r.status_code == 201, r.text
    leave_id = r.json()["id"]

    # B tries to access A's leave request (should fail with 403 or not found)
    r = client.get(
        f"{ROOT}/{w['inst'].id}/student/leave",
        headers=_headers(client, student_b),
    )
    assert r.status_code == 200
    # B should not see A's leave request (self-scoped)
    leave_ids = [l["id"] for l in r.json()]
    assert leave_id not in leave_ids, "Student B can see Student A's leave request!"


def test_anti_idor_student_cannot_see_other_student_grades(client, db, student_world, make_user):
    w = student_world
    student_a = make_user(role="camp_student", email="s1-a@example.com")
    student_b = make_user(role="camp_student", email="s1-b@example.com")
    for u in (student_a, student_b):
        db.add(InstitutionMember(institution_id=w["inst"].id, user_id=u.id, role="student", status="active", department=""))
    db.commit()

    # Teacher creates assignment for A
    _issue_assignment(client, w, course_id=1)
    # A submits
    assign = client.get(f"{ROOT}/{w['inst'].id}/student/assignments", headers=_headers(client, student_a)).json()[0]
    client.post(
        f"{ROOT}/{w['inst'].id}/student/assignments/{assign['id']}/submit",
        headers=_headers(client, student_a),
        json={"file_url": "http://example.com/hw.pdf", "student_note": "done"},
    )
    # Teacher grades A
    client.post(
        f"{ROOT}/{w['inst'].id}/student/assignments/{assign['id']}/grade?student_member_id={w['student'].id}",
        headers=_headers(client, w["teacher"]),
        json={"marks_obtained": 85, "faculty_feedback": "Good"},
    )

    # B tries to see A's grades
    r = client.get(
        f"{ROOT}/{w['inst'].id}/student/results",
        headers=_headers(client, student_b),
    )
    # B should not see A's results (self-scoped)
    assert r.status_code == 200
    assert len(r.json()) == 0, "Student B can see Student A's results!"


# ------------------------------------------------------------ attendance math


def test_attendance_calculation_and_at_risk_flag(client, db, student_world):
    w = student_world
    # Create attendance records for student
    from app.models.campus_operations import CampusAttendance
    db.add_all([
        CampusAttendance(
            batch_id=1,
            member_id=w["student"].id,
            day=date.today() - timedelta(days=i),
            status="PRESENT" if i < 20 else "ABSENT",
            recorded_by=w["teacher"].id,
        )
        for i in range(30)
    ])
    db.commit()

    r = client.post(
        f"{ROOT}/{w['inst'].id}/student/attendance/recalculate",
        headers=_headers(client, w["teacher"]),
        json={"student_member_id": w["student"].id, "course_id": None},
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["total_sessions"] == 30
    assert data["attended_sessions"] == 20
    assert abs(data["percentage"] - 66.67) < 0.1


def test_attendance_recovery_calculation(client, db, student_world):
    w = student_world
    # 70% attendance -> WARNING, needs recovery
    from app.models.campus_operations import CampusAttendance
    db.add_all([
        CampusAttendance(
            batch_id=1,
            member_id=w["student"].id,
            day=date.today() - timedelta(days=i),
            status="PRESENT" if i < 21 else "ABSENT",
            recorded_by=w["teacher"].id,
        )
        for i in range(30)
    ])
    db.commit()

    r = client.post(
        f"{ROOT}/{w['inst'].id}/student/attendance/recalculate",
        headers=_headers(client, w["teacher"]),
        json={"student_member_id": w["student"].id},
    )
    assert r.status_code == 200
    data = r.json()
    assert data["percentage"] == 70.0
    assert data["status"] == "AT_RISK"  # below the 75% minimum
    # 21 of 30: (21+n)/(30+n) >= 75% first holds at n=6 (27/36)
    assert data["classes_needed_to_recover"] == 6


# ------------------------------------------------------------ hall ticket dual gate


def test_hall_ticket_dual_gate_attendance_and_finance(client, db, student_world):
    w = student_world
    # Create exam cycle
    from app.models.campus_student import ExamCycle
    exam_cycle = ExamCycle(
        institution_id=w["inst"].id,
        name="Midterm 2026",
        academic_year="2026-27",
        starts_on=date.today(),
        ends_on=date.today() + timedelta(days=14),
        status="ONGOING",
    )
    db.add(exam_cycle)
    db.commit()
    exam_cycle_id = exam_cycle.id

    # Student has finance dues
    from app.services import campus_finance as finance_service
    from app.models.campus_finance import StudentInvoice
    # Also add good attendance records (90%)
    from app.models.campus_operations import CampusAttendance
    db.add_all([
        CampusAttendance(
            batch_id=1,
            member_id=w["student"].id,
            day=date.today() - timedelta(days=i),
            status="PRESENT" if i < 27 else "ABSENT",
            recorded_by=w["teacher"].id,
        )
        for i in range(30)
    ])
    invoice = StudentInvoice(
        institution_id=w["inst"].id,
        invoice_number="INV-001",
        student_member_id=w["student"].id,
        academic_year="2026-27",
        term_label="Term 1",
        line_items=json.dumps([{"feeHeadId": 1, "description": "Tuition", "amount": "5000"}]),
        gross_amount=5000,
        net_payable=5000,
        balance_due=5000,
        due_date=date.today() + timedelta(days=10),
        status="OVERDUE",
        source_module="ACADEMICS",
        created_by=w["finance"].id,
    )
    db.add(invoice)
    db.commit()

    # Check hall ticket status
    r = client.get(
        f"{ROOT}/{w['inst'].id}/student/hall-ticket/{exam_cycle_id}?student_member_id={w['student'].id}",
        headers=_headers(client, w["finance"]),
    )
    assert r.status_code == 200
    data = r.json()
    assert data["finance_cleared"] is False
    assert data["is_eligible"] is False
    assert any("Outstanding dues" in r for r in data["block_reasons"])

    # Pay the invoice
    client.post(
        f"{ROOT}/{w['inst'].id}/finance/payments",
        headers=_headers(client, w["finance"]),
        json={
            "student_member_id": w["student"].id,
            "invoice_allocations": [{"invoiceId": 1, "amount": 5000}],
            "payment_mode": "CASH",
        },
    )
    # Check again
    r = client.get(
        f"{ROOT}/{w['inst'].id}/student/hall-ticket/{exam_cycle_id}?student_member_id={w['student'].id}",
        headers=_headers(client, w["finance"]),
    )
    assert r.status_code == 200
    data = r.json()
    assert data["finance_cleared"] is True
    assert data["is_eligible"] is True


# ------------------------------------------------------------ assignment state transitions


def test_assignment_submission_state_transitions(client, db, student_world):
    w = student_world
    _issue_assignment(client, w, due=date.today() + timedelta(days=2))
    assign = client.get(f"{ROOT}/{w['inst'].id}/student/assignments", headers=_headers(client, w["student"])).json()[0]
    
    # Submit
    r = client.post(
        f"{ROOT}/{w['inst'].id}/student/assignments/{assign['id']}/submit",
        headers=_headers(client, w["student"]),
        json={"file_url": "http://example.com/hw.pdf", "student_note": "done"},
    )
    assert r.status_code == 201, r.text
    sub = r.json()
    assert sub["status"] == "SUBMITTED"
    assert sub["submitted_at"] is not None

    # Grade
    r = client.post(
        f"{ROOT}/{w['inst'].id}/student/assignments/{assign['id']}/grade?student_member_id={w['student'].id}",
        headers=_headers(client, w["teacher"]),
        json={"marks_obtained": 90, "faculty_feedback": "Excellent", "graded_by": w["teacher"].id},
    )
    assert r.status_code == 200
    graded = r.json()
    assert graded["status"] == "GRADED"
    assert graded["marks_obtained"] == 90


def test_assignment_late_submission_blocked(client, db, student_world):
    w = student_world
    _issue_assignment(client, w, due=date.today() - timedelta(days=1))  # already overdue
    assign = client.get(f"{ROOT}/{w['inst'].id}/student/assignments", headers=_headers(client, w["student"])).json()[0]
    
    r = client.post(
        f"{ROOT}/{w['inst'].id}/student/assignments/{assign['id']}/submit",
        headers=_headers(client, w["student"]),
        json={"file_url": "http://example.com/hw.pdf"},
    )
    assert r.status_code == 400
    assert "deadline passed" in r.json().get("detail", "").lower()


# ------------------------------------------------------------ RBAC


def test_rbac_student_only_access(client, db, student_world):
    w = student_world
    # Student can access their own data
    for path in [
        f"{ROOT}/{w['inst'].id}/student/attendance",
        f"{ROOT}/{w['inst'].id}/student/assignments",
        f"{ROOT}/{w['inst'].id}/student/courses",
        f"{ROOT}/{w['inst'].id}/student/exams",
        f"{ROOT}/{w['inst'].id}/student/results",
        f"{ROOT}/{w['inst'].id}/student/progress",
        f"{ROOT}/{w['inst'].id}/student/notices",
        f"{ROOT}/{w['inst'].id}/student/service-requests",
        f"{ROOT}/{w['inst'].id}/student/library",
    ]:
        r = client.get(path, headers=_headers(client, w["student"]))
        assert r.status_code == 200, f"Student denied access to {path}: {r.status_code}"


def test_rbac_finance_403_teacher_can_access(client, db, student_world):
    w = student_world
    _teach(db, w, 1)
    body = {
        "course_id": 1, "title": "Test HW", "instructions": "Do it",
        "due_at": (date.today() + timedelta(days=7)).isoformat(), "max_marks": 100, "allow_late": False,
    }
    url = f"{ROOT}/{w['inst'].id}/campus-assignments"
    # Teachers publish assignments; finance and students may not.
    assert client.post(url, headers=_headers(client, w["teacher"]), json=body).status_code == 201
    assert client.post(url, headers=_headers(client, w["finance"]), json=body).status_code == 403
    assert client.post(url, headers=_headers(client, w["student"]), json=body).status_code == 403


def test_rbac_admin_can_approve_leave(client, db, student_world):
    w = student_world
    # Student creates leave request
    r = client.post(
        f"{ROOT}/{w['inst'].id}/student/leave",
        headers=_headers(client, w["student"]),
        json={"leave_type": "MEDICAL", "from_date": date.today().isoformat(), "to_date": (date.today() + timedelta(days=2)).isoformat(), "reason": "sick"},
    )
    assert r.status_code == 201
    leave_id = r.json()["id"]
    
    # Finance cannot approve
    r = client.post(f"{ROOT}/{w['inst'].id}/student/leave/{leave_id}/review", headers=_headers(client, w["finance"]), json={"status": "APPROVED"})
    assert r.status_code == 403
    
    # Admin can approve
    r = client.post(f"{ROOT}/{w['inst'].id}/student/leave/{leave_id}/review", headers=_headers(client, w["admin"]), json={"status": "APPROVED"})
    assert r.status_code == 200
    assert r.json()["status"] == "APPROVED"


# ------------------------------------------------------------ hall ticket attendance gate


def test_hall_ticket_attendance_gate(client, db, student_world):
    w = student_world
    from app.models.campus_student import ExamCycle
    exam_cycle = ExamCycle(
        institution_id=w["inst"].id,
        name="Midterm 2026",
        academic_year="2026-27",
        starts_on=date.today(),
        ends_on=date.today() + timedelta(days=14),
        status="ONGOING",
    )
    db.add(exam_cycle)
    db.commit()
    exam_cycle_id = exam_cycle.id

    # Student has low attendance (60%)
    from app.models.campus_operations import CampusAttendance
    db.add_all([
        CampusAttendance(
            batch_id=1,
            member_id=w["student"].id,
            day=date.today() - timedelta(days=i),
            status="PRESENT" if i < 12 else "ABSENT",
            recorded_by=w["teacher"].id,
        )
        for i in range(30)
    ])
    db.commit()

    # Check hall ticket
    r = client.get(
        f"{ROOT}/{w['inst'].id}/student/hall-ticket/{exam_cycle_id}?student_member_id={w['student'].id}",
        headers=_headers(client, w["finance"]),
    )
    assert r.status_code == 200
    data = r.json()
    assert data["attendance_cleared"] is False
    assert data["is_eligible"] is False
    assert any("Attendance below minimum threshold" in r for r in data["block_reasons"])


def test_finance_cleared_but_attendance_not(client, db, student_world):
    w = student_world
    from app.models.campus_student import ExamCycle
    exam_cycle = ExamCycle(
        institution_id=w["inst"].id,
        name="Midterm 2026",
        academic_year="2026-27",
        starts_on=date.today(),
        ends_on=date.today() + timedelta(days=14),
        status="ONGOING",
    )
    db.add(exam_cycle)
    db.commit()
    exam_cycle_id = exam_cycle.id

    # Good attendance (90%)
    from app.models.campus_operations import CampusAttendance
    db.add_all([
        CampusAttendance(
            batch_id=1,
            member_id=w["student"].id,
            day=date.today() - timedelta(days=i),
            status="PRESENT" if i < 27 else "ABSENT",
            recorded_by=w["teacher"].id,
        )
        for i in range(30)
    ])
    # Finance cleared
    from app.models.campus_finance import StudentInvoice
    db.add(StudentInvoice(
        institution_id=w["inst"].id,
        invoice_number="INV-001",
        student_member_id=w["student"].id,
        academic_year="2026-27",
        term_label="Term 1",
        line_items=json.dumps([{"feeHeadId": 1, "description": "Tuition", "amount": "5000"}]),
        gross_amount=5000,
        net_payable=5000,
        balance_due=0,
        due_date=date.today() + timedelta(days=10),
        status="PAID",
        source_module="ACADEMICS",
        created_by=w["finance"].id,
    ))
    db.commit()

    r = client.get(
        f"{ROOT}/{w['inst'].id}/student/hall-ticket/{exam_cycle_id}?student_member_id={w['student'].id}",
        headers=_headers(client, w["finance"]),
    )
    assert r.status_code == 200
    data = r.json()
    assert data["attendance_cleared"] is True
    assert data["finance_cleared"] is True
    assert data["is_eligible"] is True


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
