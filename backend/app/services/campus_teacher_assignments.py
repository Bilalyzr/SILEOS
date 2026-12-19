"""Teacher assignment desk: create/publish/close assignments, list submissions, grade or return work.

Roster = students enrolled in the course (and, when the assignment names a batch, members of that batch).
Counters are always recomputed from the submission rows, so the desk never drifts from what students see.
"""
import math
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.campus_student import (
    CampusAssignment, CampusAssignmentSubmission as Submission, EnrolledCourse, SubmissionStatus,
)
from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.user import User
from app.services import institution_service as institution_svc
from app.services.campus_teacher_courses import course_for, scope_staff, teacher_courses

STATUSES = ("DRAFT", "PUBLISHED", "CLOSED")
MOVES = {"DRAFT": ("PUBLISHED",), "PUBLISHED": ("CLOSED",), "CLOSED": ("PUBLISHED",)}


def _utc(v):
    return v if v is None or v.tzinfo else v.replace(tzinfo=timezone.utc)


def roster(db: Session, a: CampusAssignment) -> List[InstitutionMember]:
    q = (
        db.query(InstitutionMember)
        .join(EnrolledCourse, EnrolledCourse.student_member_id == InstitutionMember.id)
        .filter(EnrolledCourse.course_id == a.course_id, EnrolledCourse.status == "ACTIVE",
                InstitutionMember.status == "active")
    )
    if a.batch_id:
        q = q.join(InstitutionBatchMember, InstitutionBatchMember.member_id == InstitutionMember.id).filter(
            InstitutionBatchMember.batch_id == a.batch_id)
    return q.all()


def sub_status(s: Optional[Submission]) -> str:
    if s is None:
        return "NOT_SUBMITTED"
    if s.submission_status == SubmissionStatus.GRADED:
        return "GRADED"
    if s.needs_revision:
        return "RETURNED_FOR_REVISION"
    if s.submission_status == SubmissionStatus.LATE_SUBMITTED:
        return "LATE"
    if s.submission_status == SubmissionStatus.SUBMITTED:
        return "SUBMITTED"
    return "NOT_SUBMITTED"


def counters(db: Session, a: CampusAssignment) -> Dict:
    ids = [m.id for m in roster(db, a)]
    subs = db.query(Submission).filter(Submission.assignment_id == a.id, Submission.student_member_id.in_(ids)).all() if ids else []
    return {
        "total_students": len(ids),
        "submitted_count": sum(1 for s in subs if s.submitted_at is not None),
        "graded_count": sum(1 for s in subs if s.submission_status == SubmissionStatus.GRADED),
    }


def _out(db: Session, a: CampusAssignment, names: Dict) -> Dict:
    return {
        "id": a.id, "course_id": a.course_id, "batch_id": a.batch_id or 0,
        "course_name": names["course"].get(a.course_id, ""), "batch_name": names["batch"].get(a.batch_id, "All batches"),
        "title": a.title, "instructions": a.instructions or "", "due_at": _utc(a.due_at).isoformat(),
        "max_marks": a.max_marks, "allow_late": bool(a.allow_late), "status": a.status,
        "created_by": a.created_by, "created_at": a.created_at.isoformat() if a.created_at else "",
        **counters(db, a),
    }


def _names(db, institution, member) -> Dict:
    courses = {c.id: c.title for c in teacher_courses(db, institution, member)}
    batches = {b.id: b.name for b in db.query(InstitutionBatch).filter_by(institution_id=institution.id)}
    return {"course": courses, "batch": batches}


def list_assignments(db: Session, institution_id: int, user, course_id: Optional[int] = None,
                     status: Optional[str] = None) -> List[Dict]:
    institution, member = scope_staff(db, institution_id, user)
    names = _names(db, institution, member)
    ids = [i for i in names["course"] if course_id is None or i == course_id]
    if not ids:
        return []
    q = db.query(CampusAssignment).filter(CampusAssignment.institution_id == institution.id,
                                          CampusAssignment.course_id.in_(ids))
    if status:
        if status not in STATUSES:
            raise HTTPException(422, "Unknown status.")
        q = q.filter(CampusAssignment.status == status)
    return [_out(db, a, names) for a in q.order_by(CampusAssignment.due_at.desc()).all()]


def create_assignment(db: Session, institution_id: int, user, data: Dict) -> Dict:
    institution, member = scope_staff(db, institution_id, user)
    course = course_for(db, institution, member, data["course_id"])
    batch_id = data.get("batch_id") or course.batch_id
    if course.batch_id and batch_id != course.batch_id:
        raise HTTPException(422, "This course belongs to a different batch.")
    if batch_id:
        batch = db.get(InstitutionBatch, batch_id)
        if not batch or batch.institution_id != institution.id:
            raise HTTPException(422, "Unknown batch.")
    due = _utc(data["due_at"])
    status = "DRAFT" if data.get("save_as_draft") else "PUBLISHED"
    if status == "PUBLISHED" and due <= datetime.now(timezone.utc):
        raise HTTPException(422, "The due date must be in the future to publish.")
    a = CampusAssignment(
        institution_id=institution.id, course_id=course.id, batch_id=batch_id, status=status,
        title=data["title"].strip(), instructions=(data.get("instructions") or "").strip(), due_at=due,
        max_marks=data["max_marks"], allow_late=bool(data.get("allow_late")), created_by=user.id)
    db.add(a)
    institution_svc.save(db)
    return _out(db, a, _names(db, institution, member))


def _assignment(db, institution, member, assignment_id: int) -> CampusAssignment:
    a = db.get(CampusAssignment, assignment_id)
    if not a or a.institution_id != institution.id:
        raise HTTPException(404, "Assignment not found.")
    course_for(db, institution, member, a.course_id)
    return a


def set_status(db: Session, institution_id: int, user, assignment_id: int, status: str) -> Dict:
    institution, member = scope_staff(db, institution_id, user)
    a = _assignment(db, institution, member, assignment_id)
    if status not in MOVES.get(a.status, ()):
        raise HTTPException(409, f"A {a.status.lower()} assignment cannot become {status.lower()}.")
    if status == "PUBLISHED" and _utc(a.due_at) <= datetime.now(timezone.utc) and not a.allow_late:
        raise HTTPException(422, "The due date has passed. Allow late submissions or create a new assignment.")
    a.status = status
    institution_svc.save(db)
    return _out(db, a, _names(db, institution, member))


def list_submissions(db: Session, institution_id: int, user, assignment_id: int) -> Dict:
    institution, member = scope_staff(db, institution_id, user)
    a = _assignment(db, institution, member, assignment_id)
    students = roster(db, a)
    subs = {s.student_member_id: s for s in db.query(Submission).filter_by(assignment_id=a.id)}
    users = {u.id: u for u in db.query(User).filter(User.id.in_([m.user_id for m in students]))} if students else {}
    rows = []
    for m in sorted(students, key=lambda x: (getattr(users.get(x.user_id), "display_name", "") or "").lower()):
        s = subs.get(m.id)
        u = users.get(m.user_id)
        rows.append({
            "id": s.id if s else 0, "assignment_id": a.id, "student_id": m.id,
            "student_name": (u.display_name if u else "") or f"Student {m.id}",
            "student_admission_no": getattr(m, "admission_no", "") or "",
            "submitted_at": s.submitted_at.isoformat() if s and s.submitted_at else None,
            "attachment_url": s.file_url if s else None, "submission_note": (s.student_note or "") if s else "",
            "status": sub_status(s), "marks_obtained": s.marks_obtained if s else None,
            "feedback": s.faculty_feedback if s else None,
            "graded_at": s.graded_at.isoformat() if s and s.graded_at else None,
            "graded_by": s.graded_by if s else None, "is_late": bool(s and s.submission_status == SubmissionStatus.LATE_SUBMITTED),
        })
    return {"assignment": _out(db, a, _names(db, institution, member)), "submissions": rows}


def grade_submission(db: Session, institution_id: int, user, assignment_id: int, student_member_id: int, data: Dict) -> Dict:
    institution, member = scope_staff(db, institution_id, user)
    a = _assignment(db, institution, member, assignment_id)
    if a.status == "DRAFT":
        raise HTTPException(409, "A draft assignment has no submissions.")
    if student_member_id not in {m.id for m in roster(db, a)}:
        raise HTTPException(404, "Student is not in this assignment.")
    s = db.query(Submission).filter_by(assignment_id=a.id, student_member_id=student_member_id).first()
    if not s or s.submitted_at is None:
        raise HTTPException(409, "This student has not submitted yet.")
    feedback = (data.get("feedback") or "").strip()
    if data["action"] == "return":
        if not feedback:
            raise HTTPException(422, "Add feedback explaining what to revise.")
        s.submission_status = SubmissionStatus.ASSIGNED
        s.needs_revision = True
        s.marks_obtained = None
        s.graded_at = s.graded_by = None
        s.faculty_feedback = feedback
    else:
        marks = data.get("marks_obtained")
        if marks is None or not math.isfinite(marks) or marks < 0 or marks > a.max_marks:
            raise HTTPException(422, f"Marks must be between 0 and {a.max_marks}.")
        s.submission_status = SubmissionStatus.GRADED
        s.needs_revision = False
        s.marks_obtained = round(float(marks), 2)
        s.faculty_feedback = feedback or None
        s.graded_by = user.id
        s.graded_at = func.now()
    institution_svc.save(db)
    db.refresh(s)
    return {"submission": {"student_id": student_member_id, "status": sub_status(s), "marks_obtained": s.marks_obtained,
                           "feedback": s.faculty_feedback, "graded_at": s.graded_at.isoformat() if s.graded_at else None},
            "counters": counters(db, a)}
