"""Campus Teacher endpoints (Phase TC1): /teacher/today, /teacher/attendance, /teacher/progress."""

from datetime import date, datetime, timedelta, timezone
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.campus_action_center import CampusActionItem
from app.models.campus_operations import CampusAttendance, CampusAssessment, CampusScore
from app.models.campus_student import CampusAssignment, CampusAssignmentSubmission as CampusSubmission
from app.models.campus_pilot import CampusEvent
from app.models.campus_pilot import CampusAnnouncement, CampusNoticeRead
from app.models.campus_student import LeaveRequestStatus, LeaveType, StudentLeaveRequest as CampusLeave
from app.models.institution import (
    InstitutionBatch,
    InstitutionBatchMember,
    InstitutionMember,
    InstitutionAssignment,
    InstitutionCourse,
)
from app.models.user import User
from app.services import institution_service as institution_svc
from app.services.auth_service import AuthService
from app.services.campus_staff import substituted_event_ids


router = APIRouter()
Current = Depends(AuthService.get_current_active_user)


# ---------------------------------------------------------------- schemas

class TeacherTodayAction(BaseModel):
    id: str
    kind: str
    title: str
    detail: str
    priority: Literal["low", "normal", "high", "urgent"]
    status: Literal["open", "snoozed", "done"]
    due_at: datetime | None = None
    href: str | None = None
    cta_label: str | None = None


class TeacherTodaySchedule(BaseModel):
    id: int
    title: str
    kind: Literal["class", "event", "exam", "meeting"]
    starts_at: datetime
    ends_at: datetime
    location: str | None = None
    batch_name: str
    course_name: str


class TeacherTodayNotice(BaseModel):
    id: int
    title: str
    detail: str
    tone: Literal["new", "read"]
    href: str


class TeacherTodayPayload(BaseModel):
    role: str
    generated_at: datetime
    greeting: str
    headline: str
    metrics: list[dict]
    actions: list[TeacherTodayAction]
    schedule: list[TeacherTodaySchedule]
    notices: list[TeacherTodayNotice]


class TeacherAttendanceRow(BaseModel):
    batch_name: str
    course_name: str
    present: int
    total: int
    percent: int


class TeacherProgressSnapshot(BaseModel):
    classes_taught: int
    assignments_graded: int
    pending_grading: int
    average_score: float


# ---------------------------------------------------------------- helpers

def _utc(value):
    if value is None:
        return None
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def _local_window(institution):
    try:
        return ZoneInfo(institution.timezone)
    except ZoneInfoNotFoundError:
        return ZoneInfo("Asia/Kolkata")


def _member_batch_ids(db, member_id):
    return [
        row[0]
        for row in db.query(InstitutionBatchMember.batch_id)
        .filter_by(member_id=member_id)
        .all()
    ]


def _teacher_action(row):
    return {
        "id": f"task-{row.id}",
        "kind": row.kind,
        "title": row.title,
        "detail": row.detail,
        "priority": row.priority,
        "status": row.status,
        "due_at": _utc(row.due_at),
        "href": row.action_url or None,
        "cta_label": "Open" if row.action_url else None,
    }


def _system_action(key, kind, title, detail, priority, href, cta_label="Review"):
    return {
        "id": key,
        "kind": kind,
        "title": title,
        "detail": detail,
        "priority": priority,
        "status": "open",
        "due_at": None,
        "href": href,
        "cta_label": cta_label,
    }


# ---------------------------------------------------------------- endpoints

@router.get("/{institution_id}/teacher/today")
def teacher_today(institution_id: int, db: Session = Depends(get_db), user=Current):
    """Teacher-specific today dashboard: timetable, notices, and action queue."""
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.STAFF)
    if actor.role != "teacher":
        raise HTTPException(403, "Only teachers may access this endpoint.")

    now = datetime.now(timezone.utc)
    local_now = now.astimezone(_local_window(institution))
    day_start = datetime.combine(local_now.date(), datetime.min.time(), _local_window(institution)).astimezone(timezone.utc)
    day_end = day_start + timedelta(days=1)
    batch_ids = _member_batch_ids(db, actor.id)
    base = f"/institutions/{institution_id}"

    # Today's classes (events where this teacher is the teacher_id or substituting)
    covering = substituted_event_ids(db, actor.id)
    events = (
        db.query(CampusEvent)
        .filter(
            CampusEvent.institution_id == institution_id,
            CampusEvent.starts_at >= day_start,
            CampusEvent.starts_at < day_end,
            or_(
                CampusEvent.teacher_id == actor.id,
                CampusEvent.batch_id.is_(None),
                CampusEvent.batch_id.in_(batch_ids),
                CampusEvent.id.in_(covering) if covering else False,
            ),
        )
        .order_by(CampusEvent.starts_at)
        .limit(20)
        .all()
    )

    schedule = []
    for event in events:
        batch = db.get(InstitutionBatch, event.batch_id) if event.batch_id else None
        # Get course name from assignment
        course_name = ""
        if batch:
            assignment = (
                db.query(InstitutionAssignment)
                .join(InstitutionCourse, InstitutionCourse.id == InstitutionAssignment.institution_course_id)
                .join(User, User.id == InstitutionCourse.course_id)
                .filter(
                    InstitutionAssignment.batch_id == batch.id,
                    InstitutionCourse.institution_id == institution_id,
                )
                .first()
            )
            if assignment:
                course = db.get(User, assignment.institution_course_id)
                if course:
                    course_name = getattr(course, "post_title", "") or "Course"
        schedule.append({
            "id": event.id,
            "title": event.title,
            "kind": event.kind,
            "starts_at": _utc(event.starts_at),
            "ends_at": _utc(event.ends_at),
            "location": event.room,
            "batch_name": batch.name if batch else "All batches",
            "course_name": course_name,
        })

    # Notices for this teacher's batches
    notice_query = db.query(CampusAnnouncement).filter(
        CampusAnnouncement.institution_id == institution_id,
        or_(
            CampusAnnouncement.batch_id.is_(None),
            CampusAnnouncement.batch_id.in_(batch_ids),
        ),
    )
    announcements = notice_query.order_by(CampusAnnouncement.created_at.desc()).limit(8).all()
    read_ids = {
        row[0]
        for row in db.query(CampusNoticeRead.announcement_id)
        .filter(
            CampusNoticeRead.member_id == actor.id,
            CampusNoticeRead.announcement_id.in_([item.id for item in announcements] or [-1]),
        )
        .all()
    }

    notices = []
    for item in announcements:
        notices.append({
            "id": item.id,
            "title": item.title,
            "detail": item.body[:240],
            "tone": "new" if item.id not in read_ids else "read",
            "href": base + "/daily?view=announcements",
        })

    # Teacher's action items (assigned to them or unassigned)
    task_query = db.query(CampusActionItem).filter(
        CampusActionItem.institution_id == institution_id,
        CampusActionItem.status.in_(["open", "snoozed"]),
    )
    task_query = task_query.filter(
        or_(
            CampusActionItem.assigned_member_id.is_(None),
            CampusActionItem.assigned_member_id == actor.id,
        )
    )
    tasks = [
        row
        for row in task_query.order_by(
            CampusActionItem.due_at.is_(None), CampusActionItem.due_at, CampusActionItem.id
        ).limit(20).all()
        if row.status != "snoozed" or not row.snoozed_until or _utc(row.snoozed_until) <= now
    ]
    actions = [_teacher_action(row) for row in tasks]

    # Add teacher-specific system actions
    # 1. Pending grading (ungraded assessments)
    assessments = (
        db.query(CampusAssessment, InstitutionBatch)
        .join(InstitutionBatch, InstitutionBatch.id == CampusAssessment.batch_id)
        .filter(
            InstitutionBatch.institution_id == institution_id,
            InstitutionBatch.id.in_(batch_ids),
        )
        .all()
    )
    ungraded = 0
    for assessment, batch in assessments:
        learner_count = db.query(InstitutionBatchMember).join(
            InstitutionMember,
            InstitutionMember.id == InstitutionBatchMember.member_id,
        ).filter(
            InstitutionBatchMember.batch_id == batch.id,
            InstitutionMember.role == "student",
            InstitutionMember.status == "active",
        ).count()
        scored = db.query(CampusScore).filter_by(assessment_id=assessment.id).count()
        ungraded += max(0, learner_count - scored)

    if ungraded:
        actions.append(
            _system_action(
                "system-ungraded",
                "grading",
                f"{ungraded} assessment result{'s' if ungraded != 1 else ''} need grading",
                "Complete grading so learners and families see current progress.",
                "high",
                base + "/teacher/academics",
                "Open grading",
            )
        )

    # 2. Attendance not submitted
    batches_recorded = (
        db.query(CampusAttendance)
        .join(InstitutionBatch, InstitutionBatch.id == CampusAttendance.batch_id)
        .filter(
            InstitutionBatch.institution_id == institution_id,
            InstitutionBatch.id.in_(batch_ids),
            CampusAttendance.day == local_now.date(),
        )
        .with_entities(func.count(func.distinct(CampusAttendance.batch_id)))
        .scalar()
        or 0
    )
    if len(batch_ids) and batches_recorded < len(batch_ids):
        actions.append(
            _system_action(
                "system-attendance",
                "attendance",
                "Today's attendance is incomplete",
                f"{len(batch_ids) - batches_recorded} batch{'es' if len(batch_ids) - batches_recorded != 1 else ''} still need a register.",
                "high",
                base + "/teacher/academics",
                "Take attendance",
            )
        )

    # 3. At-risk students (below 75% attendance)
    at_risk_count = 0
    for batch_id in batch_ids:
        members = (
            db.query(InstitutionBatchMember)
            .join(InstitutionMember, InstitutionMember.id == InstitutionBatchMember.member_id)
            .filter(
                InstitutionBatchMember.batch_id == batch_id,
                InstitutionMember.role == "student",
                InstitutionMember.status == "active",
            )
            .all()
        )
        for member in members:
            total_att = (
                db.query(CampusAttendance)
                .filter(
                    CampusAttendance.batch_id == batch_id,
                    CampusAttendance.member_id == member.id,
                )
                .count()
            )
            present_att = (
                db.query(CampusAttendance)
                .filter(
                    CampusAttendance.batch_id == batch_id,
                    CampusAttendance.member_id == member.id,
                    CampusAttendance.status.in_(["present", "late", "excused"]),
                )
                .count()
            )
            if total_att > 0 and (present_att * 100 / total_att) < 75:
                at_risk_count += 1

    if at_risk_count:
        actions.append(
            _system_action(
                "system-at-risk",
                "student_at_risk",
                f"{at_risk_count} student{'s' if at_risk_count != 1 else ''} below 75% attendance",
                "Review attendance and consider intervention.",
                "high",
                base + "/teacher/batches",
                "View students",
            )
        )

    # 4. Pending OD approvals (leave/OD requests from students)
    pending_ods = (
        db.query(CampusLeave)
        .join(InstitutionBatchMember, InstitutionBatchMember.member_id == CampusLeave.student_member_id)
        .filter(
            InstitutionBatchMember.batch_id.in_(batch_ids),
            CampusLeave.status == LeaveRequestStatus.PENDING,
            CampusLeave.leave_type == LeaveType.ON_DUTY_EVENT,
        )
        .count()
    )
    if pending_ods:
        actions.append(
            _system_action(
                "system-od-approval",
                "od_approval",
                f"{pending_ods} OD/On-Duty request{'s' if pending_ods != 1 else ''} awaiting approval",
                "Students have requested on-duty leave for your classes.",
                "normal",
                base + "/teacher/academics",
                "Review OD requests",
            )
        )

    # Greeting
    hour = local_now.hour
    greeting = "Good morning" if hour < 12 else "Good afternoon" if hour < 17 else "Good evening"

    # Metrics
    active_students = sum(
        db.query(InstitutionBatchMember)
        .join(InstitutionMember, InstitutionMember.id == InstitutionBatchMember.member_id)
        .filter(
            InstitutionBatchMember.batch_id == batch_id,
            InstitutionMember.role == "student",
            InstitutionMember.status == "active",
        ).count()
        for batch_id in batch_ids
    )

    metrics = [
        {
            "key": "classes",
            "label": "Classes Today",
            "value": str(len(schedule)),
            "detail": f"{len(schedule)} scheduled",
            "tone": "orange",
        },
        {
            "key": "students",
            "label": "Students",
            "value": str(active_students),
            "detail": "Across your batches",
            "tone": "blue",
        },
        {
            "key": "actions",
            "label": "Priority Actions",
            "value": str(len([a for a in actions if a["priority"] in ("high", "urgent")])),
            "detail": "Need your attention",
            "tone": "amber",
        },
        {
            "key": "notices",
            "label": "Unread Notices",
            "value": str(len([n for n in notices if n["tone"] == "new"])),
            "detail": "From campus",
            "tone": "blue",
        },
    ]

    return {
        "role": "teacher",
        "generated_at": now,
        "greeting": greeting,
        "headline": "Everything for today's teaching, in one view.",
        "metrics": metrics,
        "actions": actions[:30],
        "schedule": schedule,
        "notices": notices,
    }


@router.get("/{institution_id}/teacher/attendance")
def teacher_attendance(institution_id: int, db: Session = Depends(get_db), user=Current):
    """Teacher attendance summary per class/batch."""
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.STAFF)
    if actor.role != "teacher":
        raise HTTPException(403, "Only teachers may access this endpoint.")

    batch_ids = _member_batch_ids(db, actor.id)
    if not batch_ids:
        return []

    rows = []
    for batch_id in batch_ids:
        batch = db.get(InstitutionBatch, batch_id)
        if not batch:
            continue

        # Get course name for this batch
        assignment = (
            db.query(InstitutionAssignment)
            .join(InstitutionCourse, InstitutionCourse.id == InstitutionAssignment.institution_course_id)
            .filter(
                InstitutionAssignment.batch_id == batch_id,
                InstitutionCourse.institution_id == institution_id,
            )
            .first()
        )
        course_name = ""
        if assignment:
            course = db.get(User, assignment.institution_course_id)
            if course:
                course_name = getattr(course, "post_title", "") or "Course"

        # Attendance stats for this batch
        total_att = (
            db.query(CampusAttendance)
            .filter(CampusAttendance.batch_id == batch_id)
            .count()
        )
        present_att = (
            db.query(CampusAttendance)
            .filter(
                CampusAttendance.batch_id == batch_id,
                CampusAttendance.status.in_(["present", "late", "excused"]),
            )
            .count()
        )

        rows.append({
            "batch_name": batch.name,
            "course_name": course_name,
            "present": present_att,
            "total": total_att,
            "percent": round(present_att * 100 / total_att) if total_att else 0,
        })

    return rows


@router.get("/{institution_id}/teacher/progress")
def teacher_progress(institution_id: int, db: Session = Depends(get_db), user=Current):
    """Teacher progress snapshot: classes taught, assignments graded, pending, average score."""
    institution, actor = institution_svc.scope(db, institution_id, user, institution_svc.STAFF)
    if actor.role != "teacher":
        raise HTTPException(403, "Only teachers may access this endpoint.")

    batch_ids = _member_batch_ids(db, actor.id)
    if not batch_ids:
        return {
            "classes_taught": 0,
            "assignments_graded": 0,
            "pending_grading": 0,
            "average_score": 0.0,
        }

    # Count classes taught (attendance sessions submitted)
    classes_taught = (
        db.query(CampusAttendance)
        .join(InstitutionBatch, InstitutionBatch.id == CampusAttendance.batch_id)
        .filter(
            InstitutionBatch.institution_id == institution_id,
            InstitutionBatch.id.in_(batch_ids),
        )
        .with_entities(func.count(func.distinct(CampusAttendance.batch_id, CampusAttendance.day)))
        .scalar()
        or 0
    )

    # Assignments graded vs pending
    # Get assignments for this teacher's batches
    assignment_ids = [
        row[0]
        for row in db.query(CampusAssignment.id)
        .filter(CampusAssignment.batch_id.in_(batch_ids))
        .all()
    ]

    submissions = (
        db.query(CampusSubmission)
        .filter(CampusSubmission.assignment_id.in_(assignment_ids))
        .all()
        if assignment_ids
        else []
    )
    graded = sum(1 for s in submissions if s.marks_obtained is not None)
    pending = sum(1 for s in submissions if s.marks_obtained is None)

    # Average score across graded submissions
    scores = [s.marks_obtained for s in submissions if s.marks_obtained is not None]
    avg_score = sum(scores) / len(scores) if scores else 0.0

    return {
        "classes_taught": classes_taught,
        "assignments_graded": graded,
        "pending_grading": pending,
        "average_score": round(avg_score, 1),
    }