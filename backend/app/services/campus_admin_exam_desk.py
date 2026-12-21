"""Exam schedule, invigilation roster, marks moderation and re-evaluation finalization for the admin (Phase A3).

A schedule entry is one exam paper (campus_exam_papers) under an exam named "<cycle> · <course>" that is attached to the
cycle. Teachers read papers and invigilation; students read the per-student schedule rows written here. One transaction each.
"""
from datetime import datetime, time, timedelta, timezone

from fastapi import HTTPException

from app.models.campus_admin import CampusGradingRule
from app.models.campus_exams import CampusExam, CampusExamMark, CampusExamPaper
from app.models.campus_operations import CampusLearningCourse, CampusTerm
from app.models.campus_student import ExamCycle, ExamReevalRequest, StudentExamSchedule
from app.models.campus_teacher_ops import CampusInvigilation
from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.user import User
from app.services import campus_admin_exams as exams_svc, campus_admin_structure as structure, campus_exams, institution_service as institution_svc, tuition_service
from app.services.campus_admin_common import admin_scope


def _name(db, member_id):
    m = db.get(InstitutionMember, member_id) if member_id else None
    u = db.get(User, m.user_id) if m else None
    return u.display_name if u else ""


def _cycle(db, inst, cycle_id, lock=False):
    q = db.query(ExamCycle).filter_by(id=cycle_id, institution_id=inst.id)
    row = (q.with_for_update() if lock else q).first()
    if not row:
        raise HTTPException(404, "Exam cycle not found.")
    return row


def _bounds(db, paper):
    start = institution_svc.utc(paper.starts_at)
    return start, start + timedelta(minutes=paper.duration_minutes)


def _overlaps(a, b):
    return a[0] < b[1] and b[0] < a[1]


# ------------------------------------------------------------------ schedule
def paper_dict(db, inst, paper, exam, names=None):
    zone = tuition_service._zone(inst)
    start, end = _bounds(db, paper)
    ls, le = start.astimezone(zone), end.astimezone(zone)
    batch = db.get(InstitutionBatch, paper.batch_id)
    return {
        "id": paper.id, "exam_id": exam.id, "exam_name": exam.name, "course_id": paper.course_id, "course": paper.subject, "batch_id": paper.batch_id,
        "batch": batch.name if batch else "", "date": ls.date().isoformat(), "start_time": ls.strftime("%H:%M"), "end_time": le.strftime("%H:%M"),
        "hall": paper.room, "seating_capacity": paper.seating_capacity, "max_marks": paper.max_marks, "pass_marks": paper.pass_marks,
        "students": structure.strength(db, paper.batch_id), "invigilators": [{"id": i.id, "member_id": i.member_id, "name": _name(db, i.member_id), "hall": i.hall} for i in db.query(CampusInvigilation).filter_by(paper_id=paper.id)],
    }


def _cycle_pairs(db, inst, cycle):
    return (
        db.query(CampusExamPaper, CampusExam).join(CampusExam, CampusExam.id == CampusExamPaper.exam_id)
        .filter(CampusExam.institution_id == inst.id, CampusExam.cycle_id == cycle.id).order_by(CampusExamPaper.starts_at).all()
    )


def schedule(db, institution_id, user, cycle_id):
    inst, _ = admin_scope(db, institution_id, user)
    cycle = _cycle(db, inst, cycle_id)
    return [paper_dict(db, inst, p, e) for p, e in _cycle_pairs(db, inst, cycle)]


def _term_for(db, inst, cycle):
    terms = db.query(CampusTerm).filter_by(institution_id=inst.id).all()
    for t in terms:
        if t.starts_on <= cycle.starts_on <= t.ends_on:
            return t
    if terms:
        return sorted(terms, key=lambda t: t.starts_on)[-1]
    raise HTTPException(409, "Add a term in the Academic Calendar first.")


def _exam_for(db, inst, cycle, course_title, user):
    name = f"{cycle.name} · {course_title}"[:160]
    exam = db.query(CampusExam).filter_by(institution_id=inst.id, cycle_id=cycle.id, name=name).first()
    if exam is None:
        exam = CampusExam(institution_id=inst.id, term_id=_term_for(db, inst, cycle).id, name=name, kind="other", status="scheduled", created_by=user.id, cycle_id=cycle.id)
        db.add(exam)
        db.flush()
    return exam


def _sync_students(db, inst, exam, paper, course):
    """The per-student rows camp_student reads, rebuilt for this paper's batch."""
    zone = tuition_service._zone(inst)
    start, end = _bounds(db, paper)
    members = (
        db.query(InstitutionBatchMember).join(InstitutionMember, InstitutionMember.id == InstitutionBatchMember.member_id)
        .filter(InstitutionBatchMember.batch_id == paper.batch_id, InstitutionMember.role == "student", InstitutionMember.status == "active").order_by(InstitutionBatchMember.id).all()
    )
    ids = [m.member_id for m in members]
    db.query(StudentExamSchedule).filter(StudentExamSchedule.exam_id == exam.id, StudentExamSchedule.student_member_id.in_(ids or [0])).delete(synchronize_session=False)
    for n, m in enumerate(members, start=1):
        db.add(StudentExamSchedule(
            institution_id=inst.id, student_member_id=m.member_id, exam_id=exam.id, exam_name=exam.name, course_code=(course.code if course else "") or "",
            course_name=paper.subject, date=start.astimezone(zone).date(), start_time=start.astimezone(zone).strftime("%H:%M"), end_time=end.astimezone(zone).strftime("%H:%M"),
            hall_no=paper.room, seat_no=str(n),
        ))
    return len(members)


def _check_hall(db, inst, paper_start, paper_end, hall, batch_id, exclude_id=None):
    if not hall:
        return
    q = db.query(CampusExamPaper, CampusExam).join(CampusExam, CampusExam.id == CampusExamPaper.exam_id).filter(CampusExam.institution_id == inst.id)
    for other, exam in q:
        if exclude_id and other.id == exclude_id:
            continue
        window = _bounds(db, other)
        if not _overlaps((paper_start, paper_end), window):
            continue
        if other.room.strip().lower() == hall.strip().lower():
            raise HTTPException(409, f"Hall {hall} is already used by {exam.name} at that time.")
        if other.batch_id == batch_id:
            raise HTTPException(409, f"This batch already has {exam.name} at that time.")


def add_paper(db, institution_id, user, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    cycle = _cycle(db, inst, data.exam_cycle_id, lock=True)
    if cycle.status == "PUBLISHED":
        raise HTTPException(409, "A published cycle cannot be rescheduled.")
    course = db.query(CampusLearningCourse).filter_by(id=data.course_id, institution_id=inst.id).first()
    if not course:
        raise HTTPException(404, "Course not found.")
    batch = db.query(InstitutionBatch).filter_by(id=data.batch_id, institution_id=inst.id).first()
    if not batch:
        raise HTTPException(404, "Batch not found.")
    if data.end_time <= data.start_time:
        raise HTTPException(422, "An exam must end after it starts.")
    if not (cycle.starts_on <= data.exam_date <= cycle.ends_on):
        raise HTTPException(422, "The date falls outside the exam cycle.")
    if data.pass_marks > data.max_marks:
        raise HTTPException(422, "Pass marks cannot exceed maximum marks.")
    strength = structure.strength(db, batch.id)
    if data.seating_capacity and strength > data.seating_capacity:
        raise HTTPException(409, f"Hall {data.hall} seats {data.seating_capacity} but {batch.name} has {strength} students.")
    zone = tuition_service._zone(inst)
    start = datetime.combine(data.exam_date, data.start_time, tzinfo=zone).astimezone(timezone.utc)
    end = datetime.combine(data.exam_date, data.end_time, tzinfo=zone).astimezone(timezone.utc)
    _check_hall(db, inst, start, end, data.hall, batch.id)
    exam = _exam_for(db, inst, cycle, course.title, user)
    if db.query(CampusExamPaper).filter_by(exam_id=exam.id, batch_id=batch.id).first():
        raise HTTPException(409, "This batch already has a paper for that course in this cycle.")
    paper = CampusExamPaper(exam_id=exam.id, batch_id=batch.id, subject=course.title, max_marks=data.max_marks, pass_marks=data.pass_marks, starts_at=start,
                            duration_minutes=int((end - start).total_seconds() // 60), room=data.hall.strip(), created_by=user.id, seating_capacity=data.seating_capacity, course_id=course.id)
    db.add(paper)
    db.flush()
    campus_exams._schedule_event(db, inst, exam, paper)  # the shared calendar entry teachers and students see; raises on a timetable conflict
    _sync_students(db, inst, exam, paper, course)
    institution_svc.audit(db, inst.id, user, "admin.exam_scheduled", f"{exam.name} · {batch.name} · {data.exam_date}")
    institution_svc.save(db)
    return paper_dict(db, inst, paper, exam)


def delete_paper(db, institution_id, user, paper_id):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = db.query(CampusExamPaper, CampusExam).join(CampusExam, CampusExam.id == CampusExamPaper.exam_id).filter(CampusExamPaper.id == paper_id, CampusExam.institution_id == inst.id).first()
    if not row:
        raise HTTPException(404, "Paper not found.")
    paper, exam = row
    cycle = db.get(ExamCycle, exam.cycle_id) if exam.cycle_id else None
    if cycle and cycle.status == "PUBLISHED":
        raise HTTPException(409, "A published cycle cannot be rescheduled.")
    if db.query(CampusExamMark).filter(CampusExamMark.paper_id == paper.id, CampusExamMark.marks.isnot(None)).first():
        raise HTTPException(409, "Marks are already entered for this paper.")
    ids = [m for (m,) in db.query(InstitutionBatchMember.member_id).filter_by(batch_id=paper.batch_id)]
    db.query(StudentExamSchedule).filter(StudentExamSchedule.exam_id == exam.id, StudentExamSchedule.student_member_id.in_(ids or [0])).delete(synchronize_session=False)
    db.query(CampusInvigilation).filter_by(paper_id=paper.id).delete(synchronize_session=False)
    db.query(CampusExamMark).filter_by(paper_id=paper.id).delete(synchronize_session=False)
    if paper.event_id:
        from app.models.campus_pilot import CampusEvent

        db.query(CampusEvent).filter_by(id=paper.event_id).delete(synchronize_session=False)
    db.delete(paper)
    db.flush()
    if db.query(CampusExamPaper).filter_by(exam_id=exam.id).count() == 0:
        db.delete(exam)
    institution_svc.audit(db, inst.id, user, "admin.exam_unscheduled", f"paper #{paper_id}")
    institution_svc.save(db)
    return {"deleted": paper_id}


# -------------------------------------------------------------- invigilation
def teacher_clash(db, inst, member_id, paper, exclude_paper_id=None):
    """The other paper this teacher is already invigilating at an overlapping time, if any."""
    window = _bounds(db, paper)
    for inv, other, exam in (
        db.query(CampusInvigilation, CampusExamPaper, CampusExam).join(CampusExamPaper, CampusExamPaper.id == CampusInvigilation.paper_id)
        .join(CampusExam, CampusExam.id == CampusExamPaper.exam_id).filter(CampusInvigilation.institution_id == inst.id, CampusInvigilation.member_id == member_id)
    ):
        if other.id != paper.id and _overlaps(window, _bounds(db, other)):
            return inv, other, exam
    return None


def assign(db, institution_id, user, paper_id, member_id, hall=""):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    paper = db.query(CampusExamPaper).join(CampusExam, CampusExam.id == CampusExamPaper.exam_id).filter(CampusExamPaper.id == paper_id, CampusExam.institution_id == inst.id).first()
    teacher = db.query(InstitutionMember).filter_by(id=member_id, institution_id=inst.id, role="teacher", status="active").first()
    if not paper or not teacher:
        raise HTTPException(404, "Paper or teacher not found.")
    if db.query(CampusInvigilation).filter_by(paper_id=paper.id, member_id=teacher.id).first():
        raise HTTPException(409, "This teacher is already assigned to the paper.")
    clash = teacher_clash(db, inst, teacher.id, paper)
    if clash:
        _, other, exam = clash
        raise HTTPException(409, f"{_name(db, teacher.id)} is already invigilating {exam.name} ({other.room or 'no hall'}) at that time.")
    row = CampusInvigilation(institution_id=inst.id, paper_id=paper.id, member_id=teacher.id, hall=(hall or paper.room).strip(), reporting_at=institution_svc.utc(paper.starts_at) - timedelta(minutes=30))
    db.add(row)
    db.flush()
    institution_svc.audit(db, inst.id, user, "admin.invigilator_assigned", f"paper #{paper.id} → {_name(db, teacher.id)}")
    institution_svc.save(db)
    return {"id": row.id, "paper_id": paper.id, "member_id": teacher.id}


def unassign(db, institution_id, user, invigilation_id):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = db.query(CampusInvigilation).filter_by(id=invigilation_id, institution_id=inst.id).first()
    if not row:
        raise HTTPException(404, "Assignment not found.")
    db.delete(row)
    institution_svc.save(db)
    return {"deleted": invigilation_id}


def free_teachers(db, institution_id, user, paper_id):
    """Active teachers with whether each is free for this paper's session, so the picker can grey the busy ones."""
    inst, _ = admin_scope(db, institution_id, user)
    paper = db.query(CampusExamPaper).join(CampusExam, CampusExam.id == CampusExamPaper.exam_id).filter(CampusExamPaper.id == paper_id, CampusExam.institution_id == inst.id).first()
    if not paper:
        raise HTTPException(404, "Paper not found.")
    out = []
    for t in db.query(InstitutionMember).filter_by(institution_id=inst.id, role="teacher", status="active").order_by(InstitutionMember.id):
        clash = teacher_clash(db, inst, t.id, paper)
        out.append({"member_id": t.id, "name": _name(db, t.id), "free": clash is None, "busy_with": clash[2].name if clash else ""})
    return out


# ---------------------------------------------------------------- moderation
def sheet_state(db, paper) -> str:
    if paper.approved_at is not None:
        return "APPROVED"
    if paper.locked_at is not None:
        return "SUBMITTED_LOCKED"
    entered = db.query(CampusExamMark).filter(CampusExamMark.paper_id == paper.id, (CampusExamMark.marks.isnot(None)) | (CampusExamMark.absent.is_(True))).count()
    return "DRAFT" if entered else "NOT_STARTED"


def stats(db, paper) -> dict:
    marks = db.query(CampusExamMark).filter_by(paper_id=paper.id).all()
    present = [m for m in marks if not m.absent and m.marks is not None]
    bins = [0] * 10
    for m in present:
        pct = float(m.marks) / float(paper.max_marks) * 100 if paper.max_marks else 0
        bins[min(int(pct // 10), 9)] += 1
    passed = sum(1 for m in present if float(m.marks) >= float(paper.pass_marks or 0))
    n = len(present)
    return {"entered": len(marks), "present": n, "absent": sum(1 for m in marks if m.absent), "pass_pct": round(passed / n * 100, 1) if n else 0.0,
            "average": round(sum(float(m.marks) for m in present) / n, 2) if n else 0.0, "highest": max((float(m.marks) for m in present), default=0.0),
            "lowest": min((float(m.marks) for m in present), default=0.0), "distribution": [{"label": f"{i * 10}-{i * 10 + 9 if i < 9 else 100}", "count": c} for i, c in enumerate(bins)]}


def moderation(db, institution_id, user, cycle_id):
    inst, _ = admin_scope(db, institution_id, user)
    cycle = _cycle(db, inst, cycle_id)
    rows = []
    for paper, exam in _cycle_pairs(db, inst, cycle):
        s = stats(db, paper)
        rows.append({"paper_id": paper.id, "course": paper.subject, "batch": (db.get(InstitutionBatch, paper.batch_id).name if db.get(InstitutionBatch, paper.batch_id) else ""),
                     "state": sheet_state(db, paper), "students": structure.strength(db, paper.batch_id), "entered": s["entered"], "pass_pct": s["pass_pct"], "average": s["average"]})
    approved = sum(r["state"] == "APPROVED" for r in rows)
    return {"cycle": exams_svc.cycle_dict(cycle), "sheets": rows, "approved": approved, "total": len(rows), "all_approved": bool(rows) and approved == len(rows)}


def sheet_detail(db, institution_id, user, paper_id):
    inst, _ = admin_scope(db, institution_id, user)
    row = db.query(CampusExamPaper, CampusExam).join(CampusExam, CampusExam.id == CampusExamPaper.exam_id).filter(CampusExamPaper.id == paper_id, CampusExam.institution_id == inst.id).first()
    if not row:
        raise HTTPException(404, "Marks sheet not found.")
    paper, exam = row
    return {"paper_id": paper.id, "course": paper.subject, "exam": exam.name, "max_marks": paper.max_marks, "pass_marks": paper.pass_marks, "state": sheet_state(db, paper),
            "stats": stats(db, paper), "students": structure.strength(db, paper.batch_id)}


def approve_sheet(db, institution_id, user, paper_id):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    row = db.query(CampusExamPaper, CampusExam).join(CampusExam, CampusExam.id == CampusExamPaper.exam_id).filter(CampusExamPaper.id == paper_id, CampusExam.institution_id == inst.id).first()
    if not row:
        raise HTTPException(404, "Marks sheet not found.")
    paper, exam = row
    if paper.locked_at is None:
        raise HTTPException(409, "Only a submitted, locked sheet can be approved.")
    if paper.approved_at is not None:
        raise HTTPException(409, "This sheet is already approved.")
    cycle = db.get(ExamCycle, exam.cycle_id) if exam.cycle_id else None
    if cycle and cycle.status == "PUBLISHED":
        raise HTTPException(409, "Results are already published for this cycle.")
    paper.approved_at, paper.approved_by = datetime.now(timezone.utc), user.id
    institution_svc.audit(db, inst.id, user, "admin.sheet_approved", f"{exam.name} · {paper.subject}")
    institution_svc.save(db)
    return sheet_detail(db, institution_id, user, paper_id)


# ------------------------------------------------------------- re-evaluation
def reeval_dict(db, r):
    paper_row = (
        db.query(CampusExamPaper, CampusExam).join(CampusExam, CampusExam.id == CampusExamPaper.exam_id)
        .join(InstitutionBatchMember, InstitutionBatchMember.batch_id == CampusExamPaper.batch_id)
        .filter(CampusExamPaper.exam_id == r.exam_id, CampusExamPaper.subject == r.subject, InstitutionBatchMember.member_id == r.student_member_id).first()
    )
    paper, exam = paper_row if paper_row else (None, db.get(CampusExam, r.exam_id))
    original = r.original_marks
    return {"id": r.id, "student_member_id": r.student_member_id, "student": _name(db, r.student_member_id), "exam": exam.name if exam else "", "subject": r.subject, "reason": r.reason,
            "status": r.status, "original_marks": original, "revised_marks": r.revised_marks, "max_marks": paper.max_marks if paper else None, "remark": r.staff_note or "",
            "finalized": r.finalized_at is not None, "can_finalize": r.status == "COMPLETED" and r.revised_marks is not None and r.finalized_at is None,
            "cycle_id": exam.cycle_id if exam else None}


def reevals(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    return [reeval_dict(db, r) for r in db.query(ExamReevalRequest).filter_by(institution_id=inst.id).order_by(ExamReevalRequest.id.desc()).limit(300)]


def finalize_reeval(db, institution_id, user, reeval_id, reject=False, remark=""):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    r = db.query(ExamReevalRequest).filter_by(id=reeval_id, institution_id=inst.id).with_for_update().first()
    if not r:
        raise HTTPException(404, "Request not found.")
    if r.finalized_at is not None:
        raise HTTPException(409, "This revision is already final.")
    if r.status != "COMPLETED" or r.revised_marks is None:
        raise HTTPException(409, "The teacher has not completed the re-evaluation yet.")
    paper = (
        db.query(CampusExamPaper).join(InstitutionBatchMember, InstitutionBatchMember.batch_id == CampusExamPaper.batch_id)
        .filter(CampusExamPaper.exam_id == r.exam_id, CampusExamPaper.subject == r.subject, InstitutionBatchMember.member_id == r.student_member_id).first()
    )
    mark = db.query(CampusExamMark).filter_by(paper_id=paper.id, member_id=r.student_member_id).first() if paper else None
    if reject:
        if not remark.strip():
            raise HTTPException(422, "Say why the revision is not accepted.")
        if mark is not None and r.original_marks is not None:
            mark.marks = r.original_marks  # put the original score back
        r.status, r.staff_note = "REJECTED", remark.strip()
        r.finalized_at = datetime.now(timezone.utc)
        institution_svc.audit(db, inst.id, user, "admin.reeval_rejected", f"#{r.id}")
        institution_svc.save(db)
        return {"reeval": reeval_dict(db, r), "result": None}
    exam = db.get(CampusExam, r.exam_id)
    cycle = db.get(ExamCycle, exam.cycle_id) if exam and exam.cycle_id else None
    result = exams_svc.recompute_student(db, inst, cycle, r.student_member_id) if cycle and cycle.status == "PUBLISHED" else None
    r.finalized_at = datetime.now(timezone.utc)
    institution_svc.audit(db, inst.id, user, "admin.reeval_finalized", f"#{r.id} {r.subject}: {r.original_marks} → {r.revised_marks}")
    institution_svc.save(db)
    return {"reeval": reeval_dict(db, r), "result": result}
