"""Adds teaching content to the Sona demo campus so /teacher/courses has data.

Per batch: the standing teacher login and the department teacher join the batch; each subject becomes a
course with enrolled students, a syllabus (some units done), a published and a draft material, and two
assignments with submissions in every state. Idempotent: courses that already exist are left alone.

    docker exec -w /app -e PYTHONPATH=/app development-backend-1 python scripts/seed_teacher_courses_demo.py
"""
import sys
from datetime import date, datetime, timedelta, timezone

from app.core.database import SessionLocal
from app.models.campus_operations import CampusLearningCourse
from app.models.campus_student import (
    CampusAssignment, CampusAssignmentSubmission, CampusSyllabusUnit, CourseMaterial, EnrolledCourse, SubmissionStatus,
)
from app.models.institution import Institution, InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.user import User

HOST = "sileos.sashainfinity.com"
SUBJECTS = {
    "B.E. CSE - Year 2": [("CS201", "Data Structures"), ("CS202", "Database Management Systems"), ("MA203", "Discrete Mathematics")],
    "B.E. ECE - Year 3": [("EC301", "Digital Signal Processing"), ("EC302", "VLSI Design"), ("HS303", "Technical Communication")],
    "B.E. Mechanical - Year 1": [("MA101", "Engineering Mathematics"), ("PH102", "Engineering Physics"), ("ME103", "Engineering Graphics")],
}
UNITS = ["Foundations", "Core concepts", "Worked problems", "Applications", "Revision and review"]
NOW = datetime.now(timezone.utc)

db = SessionLocal()
owner = db.query(User).filter(User.user_email == f"sona-admin@{HOST}").first()
if not owner:
    sys.exit("The Sona demo campus is not seeded on this database.")
inst = db.query(Institution).filter_by(id=db.query(InstitutionMember.institution_id).filter_by(user_id=owner.id, role="owner").scalar()).one()
standing = db.query(InstitutionMember).join(User, User.id == InstitutionMember.user_id).filter(
    User.user_email == f"sona-teacher@{HOST}", InstitutionMember.institution_id == inst.id).first()
teachers = db.query(InstitutionMember).filter_by(institution_id=inst.id, role="teacher", status="active").all()
made = 0
for batch in db.query(InstitutionBatch).filter_by(institution_id=inst.id).all():
    subjects = SUBJECTS.get(batch.name)
    if not subjects:
        continue
    dept = [t for t in teachers if t.department and t.department.lower().startswith(batch.department.lower()[:4])]
    for t in ([standing] if standing else []) + dept[:1]:
        if not db.query(InstitutionBatchMember).filter_by(batch_id=batch.id, member_id=t.id).first():
            db.add(InstitutionBatchMember(batch_id=batch.id, member_id=t.id))
    students = [m for m in db.query(InstitutionMember).join(InstitutionBatchMember, InstitutionBatchMember.member_id == InstitutionMember.id)
                .filter(InstitutionBatchMember.batch_id == batch.id, InstitutionMember.role == "student")]
    for idx, (code, title) in enumerate(subjects):
        if db.query(CampusLearningCourse).filter_by(institution_id=inst.id, batch_id=batch.id, title=title).first():
            continue
        course = CampusLearningCourse(institution_id=inst.id, batch_id=batch.id, title=title, summary=f"{title} for {batch.name}",
                                      published=True, created_by=owner.id)
        db.add(course)
        db.flush()
        done = (idx + 2) % 5 + 1  # 1..5 units completed, varied per course
        units = []
        for n, name in enumerate(UNITS, 1):
            u = CampusSyllabusUnit(institution_id=inst.id, course_id=course.id, unit_no=n, title=name,
                                   topics="\n".join(f"{name}: topic {k}" for k in (1, 2, 3)),
                                   completed_at=NOW - timedelta(days=40 - n * 7) if n <= done else None, completed_by=owner.id if n <= done else None)
            db.add(u)
            units.append(u)
        db.flush()
        for s in students:
            db.add(EnrolledCourse(institution_id=inst.id, student_member_id=s.id, course_id=course.id, course_code=code, title=title,
                                  credits=3, faculty_name="", enrollment_date=date(2026, 7, 6), syllabus_total_units=len(UNITS),
                                  syllabus_completed_units=done, syllabus_pct=done * 100 / len(UNITS)))
        db.add(CourseMaterial(institution_id=inst.id, course_id=course.id, unit_id=units[0].id, unit_no=1, unit_title=units[0].title,
                              title=f"{title} — unit 1 slides", material_type="LINK", file_url="https://example.com/slides", uploaded_by=owner.id, published=True))
        db.add(CourseMaterial(institution_id=inst.id, course_id=course.id, unit_id=units[1].id, unit_no=2, unit_title=units[1].title,
                              title=f"{title} — unit 2 notes (draft)", material_type="PDF", file_url="https://example.com/notes.pdf", uploaded_by=owner.id, published=False))
        for a_no, (due, status) in enumerate(((NOW - timedelta(days=5), "PUBLISHED"), (NOW + timedelta(days=9), "PUBLISHED")), 1):
            a = CampusAssignment(institution_id=inst.id, course_id=course.id, batch_id=batch.id, status=status, title=f"{title}: assignment {a_no}",
                                 instructions="Solve the set and attach your working.", due_at=due, max_marks=20, allow_late=a_no == 1, created_by=owner.id)
            db.add(a)
            db.flush()
            if a_no == 2:
                continue
            for k, s in enumerate(students):
                state = k % 5  # 0 graded, 1 submitted, 2 late, 3 returned, 4 not submitted
                if state == 4:
                    continue
                sub = CampusAssignmentSubmission(
                    institution_id=inst.id, assignment_id=a.id, student_member_id=s.id,
                    submission_status=SubmissionStatus.GRADED if state == 0 else SubmissionStatus.LATE_SUBMITTED if state == 2 else SubmissionStatus.SUBMITTED if state == 1 else SubmissionStatus.ASSIGNED,
                    submitted_at=NOW - timedelta(days=6 if state == 2 else 7), file_url="https://example.com/work", student_note="Attached my solutions.",
                    needs_revision=state == 3)
                if state == 0:
                    sub.marks_obtained, sub.faculty_feedback, sub.graded_by, sub.graded_at = 12 + k % 8, "Well reasoned.", owner.id, NOW - timedelta(days=2)
                if state == 3:
                    sub.faculty_feedback = "Show the intermediate steps."
                db.add(sub)
        made += 1
db.commit()
print(f"courses created: {made}")
