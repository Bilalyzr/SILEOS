"""Adds Phase TC4 demo data to the Sona campus so every teacher page has rows (idempotent).

Rooms and bookings, an upcoming exam with invigilation duty, a re-evaluation request, a mentor intervention,
borrowed library books (one overdue) and a class notice for the standing teacher login and the department teacher.

    docker exec -w /app -e PYTHONPATH=/app development-backend-1 python scripts/seed_teacher_tc4_demo.py
"""
import sys
from datetime import date, datetime, timedelta, timezone

from app.core.database import SessionLocal
from app.models.campus_exams import CampusExam, CampusExamMark, CampusExamPaper
from app.models.campus_operations import CampusTerm
from app.models.campus_pilot import CampusAnnouncement
from app.models.campus_student import ExamReevalRequest, StudentLibraryBorrow
from app.models.campus_teacher_ops import CampusIntervention, CampusInvigilation, CampusRoom, CampusRoomBooking
from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.user import User
from app.services.campus_teacher_roster import batch_ids_for, stats_for, students_by_batch

HOST = "sileos.sashainfinity.com"
NOW = datetime.now(timezone.utc)
db = SessionLocal()

owner = db.query(User).filter(User.user_email == f"sona-admin@{HOST}").first()
if not owner:
    sys.exit("The Sona demo campus is not seeded on this database.")
iid = db.query(InstitutionMember.institution_id).filter_by(user_id=owner.id, role="owner").scalar()
teachers = []
for email in (f"sona-teacher@{HOST}", "karthik.subramanian@sona-demo.example.com"):
    m = db.query(InstitutionMember).join(User, User.id == InstitutionMember.user_id).filter(User.user_email == email, InstitutionMember.institution_id == iid).first()
    if m:
        teachers.append(m)
if not teachers:
    sys.exit("No demo teachers found.")
made = []

# rooms and one pending booking
rooms = {}
for name, kind, cap, appr in (("Computer Lab 1", "LAB", 60, False), ("Smart Classroom A", "SMART_CLASSROOM", 80, False), ("Seminar Hall", "SEMINAR_HALL", 250, True)):
    r = db.query(CampusRoom).filter_by(institution_id=iid, name=name).first()
    if not r:
        r = CampusRoom(institution_id=iid, name=name, kind=kind, capacity=cap, needs_approval=appr)
        db.add(r)
        db.flush()
        made.append(f"room {name}")
    rooms[kind] = r
day = (NOW + timedelta(days=2)).replace(hour=10, minute=0, second=0, microsecond=0)
if not db.query(CampusRoomBooking).filter_by(institution_id=iid, member_id=teachers[0].id).first():
    db.add(CampusRoomBooking(institution_id=iid, room_id=rooms["SEMINAR_HALL"].id, member_id=teachers[0].id, starts_at=day, ends_at=day + timedelta(hours=2), purpose="Guest lecture", status="pending"))
    db.add(CampusRoomBooking(institution_id=iid, room_id=rooms["LAB"].id, member_id=teachers[0].id, starts_at=day + timedelta(days=1), ends_at=day + timedelta(days=1, hours=2), purpose="Practical batch A", status="approved"))
    made.append("bookings")

# an upcoming exam paper per batch the teachers belong to, with invigilation duty
term = db.query(CampusTerm).filter_by(institution_id=iid).order_by(CampusTerm.id).first()
exam = db.query(CampusExam).filter_by(institution_id=iid, name="Model Exam").first()
if not exam and term:
    exam = CampusExam(institution_id=iid, term_id=term.id, name="Model Exam", kind="midterm", status="scheduled", created_by=owner.id)
    db.add(exam)
    db.flush()
    made.append("exam Model Exam")
seen_batches = set()
for t in teachers:
    for bid in batch_ids_for(db, type("I", (), {"id": iid}), t):
        if bid in seen_batches or not exam:
            continue
        seen_batches.add(bid)
        paper = db.query(CampusExamPaper).filter_by(exam_id=exam.id, batch_id=bid).first()
        if not paper:
            b = db.get(InstitutionBatch, bid)
            paper = CampusExamPaper(exam_id=exam.id, batch_id=bid, subject=f"{b.department or 'General'} Core", max_marks=100, pass_marks=40,
                                    starts_at=NOW + timedelta(days=21 + len(seen_batches)), duration_minutes=180, room=f"Hall {len(seen_batches)}", created_by=owner.id)
            db.add(paper)
            db.flush()
            made.append(f"paper {paper.subject}")
        for t2 in teachers:
            if not db.query(CampusInvigilation).filter_by(paper_id=paper.id, member_id=t2.id).first() and len(seen_batches) <= 2:
                db.add(CampusInvigilation(institution_id=iid, paper_id=paper.id, member_id=t2.id, hall=paper.room, reporting_at=paper.starts_at - timedelta(minutes=30)))

# a re-evaluation request on an already-marked paper, an intervention for a flagged student, a class notice, borrowed books
lead = teachers[0]
ids = batch_ids_for(db, type("I", (), {"id": iid}), lead)
roster = students_by_batch(db, ids)
marked = (db.query(CampusExamMark, CampusExamPaper).join(CampusExamPaper, CampusExamPaper.id == CampusExamMark.paper_id)
          .filter(CampusExamPaper.batch_id.in_(ids or [0]), CampusExamMark.member_id.in_(list(roster) or [0]), CampusExamMark.absent.is_(False)).first())
if marked and not db.query(ExamReevalRequest).filter_by(institution_id=iid, student_member_id=marked[0].member_id, exam_id=marked[1].exam_id).first():
    db.add(ExamReevalRequest(institution_id=iid, student_member_id=marked[0].member_id, exam_id=marked[1].exam_id, subject=marked[1].subject,
                             reason="I believe the last question was not fully credited.", status="PENDING"))
    made.append("re-evaluation request")
flagged = [m for m, s in stats_for(db, list(roster)).items() if s["at_risk"]]
if flagged and not db.query(CampusIntervention).filter_by(institution_id=iid, mentor_member_id=lead.id).first():
    db.add(CampusIntervention(institution_id=iid, student_member_id=flagged[0], mentor_member_id=lead.id, batch_id=roster[flagged[0]],
                              trigger_reason="Attendance below 75%", notes="Spoke to the student; family travel last month.",
                              action_plan="Weekly check-in and catch-up sessions on Saturdays.", follow_up_on=date.today() + timedelta(days=14), status="in_progress"))
    made.append("intervention")
if ids and not db.query(CampusAnnouncement).filter_by(institution_id=iid, created_by=lead.user_id, priority="IMPORTANT").first():
    db.add(CampusAnnouncement(institution_id=iid, batch_id=ids[0], title="Lab internals next week", body="Bring your record notebooks. Internals start Monday 9 AM in Computer Lab 1.",
                              priority="IMPORTANT", created_by=lead.user_id))
    made.append("class notice")
for i, t in enumerate(teachers):
    if not db.query(StudentLibraryBorrow).filter_by(institution_id=iid, student_member_id=t.id).first():
        db.add(StudentLibraryBorrow(institution_id=iid, student_member_id=t.id, book_title="Introduction to Algorithms", author="Cormen et al.", issued_at=date.today() - timedelta(days=30), due_at=date.today() - timedelta(days=5) if i == 0 else date.today() + timedelta(days=9), status="ISSUED"))
        db.add(StudentLibraryBorrow(institution_id=iid, student_member_id=t.id, book_title="Digital Design", author="M. Morris Mano", issued_at=date.today() - timedelta(days=3), due_at=date.today() + timedelta(days=11), status="ISSUED"))
        made.append(f"loans for member {t.id}")
db.commit()
print("created:", ", ".join(made) or "nothing (already seeded)")
