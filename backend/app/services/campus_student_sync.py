"""Keeps what a student sees in step with what staff record: course enrolments and overall attendance."""
import math
from datetime import timedelta

from sqlalchemy import or_

from app.models.campus_admin import CampusAcademicYear, CampusMasterSlot
from app.models.campus_operations import CampusAttendance, CampusLearningCourse
from app.models.campus_student import CampusSyllabusUnit, EnrolledCourse
from app.models.institution import Institution, InstitutionBatchMember, InstitutionMember
from app.services import campus_metrics, tuition_service


def sync_enrolments(db, institution_id: int, member_id: int) -> None:
    """Enrol a student into the courses of their batches: published batch courses and timetabled ones (drafts stay hidden).

    Only adds missing rows, so a dropped enrolment stays dropped.
    """
    member = db.query(InstitutionMember).filter_by(id=member_id, institution_id=institution_id, role="student").first()
    if not member:
        return
    batch_ids = [b for (b,) in db.query(InstitutionBatchMember.batch_id).filter_by(member_id=member_id)]
    if not batch_ids:
        return
    timetabled = [c for (c,) in db.query(CampusMasterSlot.course_id).filter(
        CampusMasterSlot.institution_id == institution_id, CampusMasterSlot.batch_id.in_(batch_ids),
        CampusMasterSlot.status != "CANCELLED", CampusMasterSlot.course_id.isnot(None))]
    courses = db.query(CampusLearningCourse).filter(
        CampusLearningCourse.institution_id == institution_id,
        or_(CampusLearningCourse.id.in_(timetabled),
            (CampusLearningCourse.batch_id.in_(batch_ids)) & (CampusLearningCourse.published.is_(True)))).all()
    have = {c for (c,) in db.query(EnrolledCourse.course_id).filter_by(institution_id=institution_id, student_member_id=member_id)}
    today = tuition_service.local_today(db.get(Institution, institution_id))
    added = False
    for course in courses:
        if course.id in have:
            continue
        done = [u.completed_at is not None for u in db.query(CampusSyllabusUnit).filter_by(course_id=course.id)]
        db.add(EnrolledCourse(
            institution_id=institution_id, student_member_id=member_id, course_id=course.id,
            course_code=course.code or f"CRS-{course.id:03d}", title=course.title, credits=course.credits or 0, enrollment_date=today,
            syllabus_total_units=len(done), syllabus_completed_units=sum(done),
            syllabus_pct=round(100.0 * sum(done) / len(done), 1) if done else 0.0))
        added = True
    if added:
        db.commit()


def overall_attendance(db, institution_id: int, member_id: int):
    """The student's overall figure from the registers, by the same rule as the hall ticket. None when nothing is marked."""
    institution = db.get(Institution, institution_id)
    year = db.query(CampusAcademicYear).filter_by(institution_id=institution_id, is_active=True).first()
    minimum = float(year.min_attendance_pct) if year else 75.0
    today = tuition_service.local_today(institution)
    since = year.start_date if year and year.start_date <= today else today - timedelta(days=90)
    marks = [(s or "").lower() for (s,) in db.query(CampusAttendance.status).filter(
        CampusAttendance.member_id == member_id, CampusAttendance.day >= since, CampusAttendance.day <= today)]
    held = [s for s in marks if s != "excused"]
    if not marks:
        return None
    attended = sum(s in campus_metrics.ATTENDED for s in held)
    pct = round(100.0 * attended / len(held), 2) if held else 0.0
    short = bool(held) and pct < minimum
    needed = max(0, math.ceil((minimum * len(held) - 100 * attended) / (100 - minimum))) if short and minimum < 100 else 0
    return {
        "total_sessions": len(held), "attended_sessions": attended, "od_excused_sessions": len(marks) - len(held),
        "percentage": pct, "min_required_pct": minimum, "classes_needed_to_recover": needed,
        "status": "AT_RISK" if short else "WARNING" if held and pct < minimum + 5 else "SAFE",
    }
