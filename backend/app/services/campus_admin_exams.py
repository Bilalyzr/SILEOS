"""Exam controller for the admin: cycles, schedule, grading scale, unlock and publish (Phase A1)."""
import json
from datetime import date, datetime, timezone

from fastapi import HTTPException

from app.models.campus_admin import CYCLE_STATUSES, CampusAcademicYear, CampusCondonation, CampusExamSlot, CampusGradingRule
from app.models.campus_exams import CampusExam, CampusExamMark, CampusExamPaper
from app.models.campus_student import ExamCycle, StudentResult
from app.services import institution_service as institution_svc
from app.services.campus_admin_common import admin_scope, money

DEFAULT_MIN_ATTENDANCE = 75.0


def cycle_dict(c):
    return {
        "id": c.id, "name": c.name, "academic_year": c.academic_year, "academic_year_id": c.academic_year_id,
        "term_label": c.term_label or c.name, "start_date": c.starts_on.isoformat(), "end_date": c.ends_on.isoformat(),
        "status": c.status,
    }


def list_cycles(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    return [cycle_dict(c) for c in db.query(ExamCycle).filter_by(institution_id=inst.id).order_by(ExamCycle.starts_on.desc())]


def save_cycle(db, institution_id, user, data, cycle_id=None):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    if data.ends_on < data.starts_on:
        raise HTTPException(422, "The cycle must end on or after its start.")
    row = db.query(ExamCycle).filter_by(id=cycle_id, institution_id=inst.id).first() if cycle_id else None
    if cycle_id and not row:
        raise HTTPException(404, "Exam cycle not found.")
    if row and row.status == "PUBLISHED":
        raise HTTPException(409, "A published cycle can no longer be edited.")
    previous = row.status if row else None
    if row is None:
        if db.query(ExamCycle).filter_by(institution_id=inst.id, name=data.name, academic_year=data.academic_year).first():
            raise HTTPException(409, "An exam cycle with this name already exists for the year.")
        row = ExamCycle(institution_id=inst.id, name=data.name, academic_year=data.academic_year, starts_on=data.starts_on, ends_on=data.ends_on)
        db.add(row)
    if previous is not None and previous != data.status:
        order = [s for s in CYCLE_STATUSES if s != "PUBLISHED"]
        if order.index(data.status) > order.index(previous) + 1:
            raise HTTPException(409, f"Move the cycle one step at a time: {previous} → {order[order.index(previous) + 1]}.")
    row.name, row.academic_year, row.academic_year_id = data.name, data.academic_year, data.academic_year_id
    row.term_label, row.starts_on, row.ends_on, row.status = data.term_label, data.starts_on, data.ends_on, data.status
    db.flush()
    institution_svc.audit(db, inst.id, user, "admin.exam_cycle_saved", f"{row.name} · {row.status}")
    institution_svc.save(db)
    return cycle_dict(row)


def attach_exam(db, institution_id, user, cycle_id, exam_id):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    cycle = db.query(ExamCycle).filter_by(id=cycle_id, institution_id=inst.id).first()
    exam = db.query(CampusExam).filter_by(id=exam_id, institution_id=inst.id).first()
    if not cycle or not exam:
        raise HTTPException(404, "Cycle or exam not found.")
    if cycle.status == "PUBLISHED":
        raise HTTPException(409, "A published cycle cannot take more exams.")
    exam.cycle_id = cycle.id
    institution_svc.audit(db, inst.id, user, "admin.exam_attached", f"{exam.name} → {cycle.name}")
    institution_svc.save(db)
    return {"cycle_id": cycle.id, "exam_id": exam.id}


# ------------------------------------------------------------------ schedule
def slot_dict(s):
    return {
        "id": s.id, "exam_cycle_id": s.exam_cycle_id, "course_id": s.course_id, "batch_id": s.batch_id,
        "date": s.exam_date.isoformat(), "start_time": s.start_time.strftime("%H:%M"), "end_time": s.end_time.strftime("%H:%M"),
        "hall_no": s.hall_no, "invigilator_teacher_id": s.invigilator_member_id,
    }


def list_exam_slots(db, institution_id, user, cycle_id=None):
    inst, _ = admin_scope(db, institution_id, user)
    query = db.query(CampusExamSlot).filter_by(institution_id=inst.id)
    if cycle_id:
        query = query.filter_by(exam_cycle_id=cycle_id)
    return [slot_dict(s) for s in query.order_by(CampusExamSlot.exam_date, CampusExamSlot.start_time)]


def add_exam_slot(db, institution_id, user, data):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    cycle = db.query(ExamCycle).filter_by(id=data.exam_cycle_id, institution_id=inst.id).first()
    if not cycle:
        raise HTTPException(404, "Exam cycle not found.")
    if cycle.status == "PUBLISHED":
        raise HTTPException(409, "A published cycle cannot be rescheduled.")
    if data.end_time <= data.start_time:
        raise HTTPException(422, "An exam must end after it starts.")
    if not (cycle.starts_on <= data.exam_date <= cycle.ends_on):
        raise HTTPException(422, "The date falls outside the exam cycle.")
    same_day = db.query(CampusExamSlot).filter_by(institution_id=inst.id, exam_date=data.exam_date).all()
    for other in same_day:
        if not (data.start_time < other.end_time and other.start_time < data.end_time):
            continue
        if data.hall_no and other.hall_no and data.hall_no.strip().lower() == other.hall_no.strip().lower():
            raise HTTPException(409, f"Hall {data.hall_no} is already used at that time (slot #{other.id}).")
        if data.invigilator_member_id and other.invigilator_member_id == data.invigilator_member_id:
            raise HTTPException(409, f"The invigilator is already invigilating at that time (slot #{other.id}).")
        if other.batch_id == data.batch_id:
            raise HTTPException(409, f"The batch already has an exam at that time (slot #{other.id}).")
    row = CampusExamSlot(
        institution_id=inst.id, exam_cycle_id=cycle.id, course_id=data.course_id, batch_id=data.batch_id, exam_date=data.exam_date,
        start_time=data.start_time, end_time=data.end_time, hall_no=data.hall_no, invigilator_member_id=data.invigilator_member_id,
    )
    db.add(row)
    db.flush()
    institution_svc.audit(db, inst.id, user, "admin.exam_slot_added", f"#{row.id} {data.exam_date}")
    institution_svc.save(db)
    return slot_dict(row)


# ------------------------------------------------------------- grading scale
def rule_dict(r):
    return {"grade": r.grade, "min_pct": money(r.min_pct), "max_pct": money(r.max_pct), "grade_point": float(r.grade_point), "is_pass": r.is_pass}


def list_rules(db, institution_id, user):
    inst, _ = admin_scope(db, institution_id, user)
    return [rule_dict(r) for r in db.query(CampusGradingRule).filter_by(institution_id=inst.id).order_by(CampusGradingRule.min_pct.desc())]


def put_rules(db, institution_id, user, data):
    """Replace the grading scale. Bands must be valid and must not overlap."""
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    bands = sorted(data.rules, key=lambda r: r.min_pct)
    for r in bands:
        if r.max_pct < r.min_pct:
            raise HTTPException(422, f"Grade {r.grade}: the upper bound is below the lower bound.")
    for a, b in zip(bands, bands[1:]):
        if b.min_pct <= a.max_pct:
            raise HTTPException(422, f"Grades {a.grade} and {b.grade} overlap.")
    if len({r.grade for r in bands}) != len(bands):
        raise HTTPException(422, "A grade appears twice.")
    db.query(CampusGradingRule).filter_by(institution_id=inst.id).delete()
    for r in bands:
        db.add(CampusGradingRule(institution_id=inst.id, grade=r.grade, min_pct=r.min_pct, max_pct=r.max_pct, grade_point=r.grade_point, is_pass=r.is_pass))
    institution_svc.audit(db, inst.id, user, "admin.grading_scale_saved", f"{len(bands)} bands")
    institution_svc.save(db)
    return list_rules(db, institution_id, user)


def grade_for(rules, pct):
    """Band holding `pct`. A percentage between two bands falls to the lower one (82.5 with 80-82 and 83-100 is the 80-82 band)."""
    best = None
    for rule in rules:
        if float(rule.min_pct) <= pct:
            if best is None or float(rule.min_pct) > float(best.min_pct):
                best = rule
    return best


# ------------------------------------------------------------ unlock / publish
def unlock_paper(db, institution_id, user, paper_id, reason):
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    paper = (
        db.query(CampusExamPaper).join(CampusExam, CampusExam.id == CampusExamPaper.exam_id)
        .filter(CampusExamPaper.id == paper_id, CampusExam.institution_id == inst.id).first()
    )
    if not paper:
        raise HTTPException(404, "Marks sheet not found.")
    exam = db.get(CampusExam, paper.exam_id)
    if exam.cycle_id:
        cycle = db.get(ExamCycle, exam.cycle_id)
        if cycle and cycle.status == "PUBLISHED":
            raise HTTPException(409, "Results are already published for this cycle.")
    if paper.locked_at is None:
        raise HTTPException(409, "This sheet is not locked.")
    paper.locked_at = paper.locked_by = None
    paper.approved_at = paper.approved_by = None  # a sheet reopened for revision needs approving again
    institution_svc.audit(db, inst.id, user, "exam.sheet_unlocked", f"{exam.name} · {paper.subject} — {reason[:150]}")
    institution_svc.save(db)
    return {"paper_id": paper.id, "locked": False, "reason": reason}


def _attendance_rate(db, inst, member_id, since):
    from app.services import campus_metrics

    info = campus_metrics.attendance_rate(db, inst.id, since, date.today(), member_id=member_id)
    return info["rate"]


def _min_attendance(db, inst):
    year = db.query(CampusAcademicYear).filter_by(institution_id=inst.id, is_active=True).first()
    return (money(year.min_attendance_pct) if year else DEFAULT_MIN_ATTENDANCE), (year.start_date if year else date(date.today().year, 1, 1))


def _cycle_papers(db, inst, cycle):
    exams = db.query(CampusExam).filter_by(institution_id=inst.id, cycle_id=cycle.id).all()
    papers = db.query(CampusExamPaper).filter(CampusExamPaper.exam_id.in_([e.id for e in exams] or [0])).all()
    return exams, papers


def _subject_rows(db, rules, papers, only_student=None):
    """Per student: one row per subject (marks, percentage, grade from the scale, pass or fail)."""
    paper_by_id = {p.id: p for p in papers}
    query = db.query(CampusExamMark).filter(CampusExamMark.paper_id.in_([p.id for p in papers] or [0]))
    if only_student is not None:
        query = query.filter(CampusExamMark.member_id == only_student)
    per_student: dict[int, list[dict]] = {}
    for mark in query:
        paper = paper_by_id[mark.paper_id]
        pct = 0.0 if mark.absent or mark.marks is None or not paper.max_marks else float(mark.marks) / float(paper.max_marks) * 100
        rule = grade_for(rules, pct)
        passed = bool(rule and rule.is_pass) and (paper.pass_marks is None or (not mark.absent and float(mark.marks or 0) >= float(paper.pass_marks)))
        per_student.setdefault(mark.member_id, []).append({
            "subject": paper.subject, "marks": None if mark.absent else float(mark.marks or 0), "max_marks": float(paper.max_marks),
            "percentage": round(pct, 2), "grade": rule.grade if rule else "—", "grade_point": float(rule.grade_point) if rule else 0.0,
            "passed": passed, "absent": bool(mark.absent),
        })
    return per_student


def _write_result(db, inst, cycle, student_id, subjects, now, min_pct, since, condoned):
    term = cycle.term_label or cycle.name
    sgpa = round(sum(s["grade_point"] for s in subjects) / len(subjects), 2)
    earlier = db.query(StudentResult).filter(
        StudentResult.institution_id == inst.id, StudentResult.student_member_id == student_id, StudentResult.term_label != term,
        StudentResult.published_at.isnot(None),
    ).all()
    weight = [(r.sgpa, len(json.loads(r.subjects or "[]")) or 1) for r in earlier] + [(sgpa, len(subjects))]
    cgpa = round(sum(g * w for g, w in weight) / sum(w for _, w in weight), 2)
    rate = _attendance_rate(db, inst, student_id, since)
    withheld = rate is not None and rate < min_pct and student_id not in condoned
    status = "WITHHELD" if withheld else ("ARREAR" if any(not s["passed"] for s in subjects) else "PASS")
    row = db.query(StudentResult).filter_by(institution_id=inst.id, student_member_id=student_id, term_label=term).first()
    if row is None:
        row = StudentResult(institution_id=inst.id, student_member_id=student_id, term_label=term)
        db.add(row)
    row.sgpa, row.cgpa, row.result_status, row.subjects, row.published_at = sgpa, cgpa, status, json.dumps(subjects), now
    return row


def _context(db, inst, cycle):
    min_pct, since = _min_attendance(db, inst)
    condoned = {c.student_member_id for c in db.query(CampusCondonation).filter_by(institution_id=inst.id, exam_cycle_id=cycle.id, status="ACTIVE")}
    return min_pct, since, condoned


def recompute_student(db, inst, cycle, student_id):
    """Re-derive one student's official result after a mark changed (re-evaluation). Returns (old, new) or None."""
    rules = db.query(CampusGradingRule).filter_by(institution_id=inst.id).all()
    _, papers = _cycle_papers(db, inst, cycle)
    subjects = _subject_rows(db, rules, papers, only_student=student_id).get(student_id)
    if not subjects or not rules:
        return None
    term = cycle.term_label or cycle.name
    before = db.query(StudentResult).filter_by(institution_id=inst.id, student_member_id=student_id, term_label=term).first()
    old = (before.sgpa, before.cgpa, before.result_status) if before else None
    min_pct, since, condoned = _context(db, inst, cycle)
    row = _write_result(db, inst, cycle, student_id, subjects, before.published_at if before and before.published_at else datetime.now(timezone.utc), min_pct, since, condoned)
    return {"before": old, "after": (row.sgpa, row.cgpa, row.result_status)}


def publish_preview(db, institution_id, user, cycle_id):
    """What publishing would do, for the confirmation screen."""
    inst, _ = admin_scope(db, institution_id, user)
    cycle = db.query(ExamCycle).filter_by(id=cycle_id, institution_id=inst.id).first()
    if not cycle:
        raise HTTPException(404, "Exam cycle not found.")
    _, papers = _cycle_papers(db, inst, cycle)
    rules = db.query(CampusGradingRule).filter_by(institution_id=inst.id).all()
    per_student = _subject_rows(db, rules, papers) if rules else {}
    min_pct, since, condoned = _context(db, inst, cycle)
    withheld = sum(1 for sid in per_student if (r := _attendance_rate(db, inst, sid, since)) is not None and r < min_pct and sid not in condoned)
    arrears = sum(1 for subs in per_student.values() if any(not s["passed"] for s in subs))
    blockers = []
    if not rules:
        blockers.append("Define the grading scale.")
    if not papers:
        blockers.append("No exam paper is attached to this cycle.")
    unapproved = [p for p in papers if p.approved_at is None]
    if unapproved:
        blockers.append(f"{len(unapproved)} marks sheet(s) are not approved yet.")
    return {"cycle": cycle_dict(cycle), "sheets": len(papers), "approved": len(papers) - len(unapproved), "students": len(per_student),
            "withheld": withheld, "with_arrears": arrears, "blockers": blockers, "can_publish": not blockers and cycle.status != "PUBLISHED"}


def publish_cycle(db, institution_id, user, cycle_id):
    """Finalise and publish a cycle: every sheet must be approved; results are computed from the grading scale and
    written for each student (SGPA over this term, CGPA over every published term), then become visible to them."""
    inst, _ = admin_scope(db, institution_id, user, lock=True)
    cycle = db.query(ExamCycle).filter_by(id=cycle_id, institution_id=inst.id).with_for_update().first()
    if not cycle:
        raise HTTPException(404, "Exam cycle not found.")
    if cycle.status == "PUBLISHED":
        raise HTTPException(409, "This cycle is already published.")
    rules = db.query(CampusGradingRule).filter_by(institution_id=inst.id).all()
    if not rules:
        raise HTTPException(409, "Define the grading scale before publishing.")
    exams, papers = _cycle_papers(db, inst, cycle)
    if not papers:
        raise HTTPException(409, "No exam paper is attached to this cycle.")
    open_sheets = [p for p in papers if p.locked_at is None]
    if open_sheets:
        raise HTTPException(409, f"{len(open_sheets)} marks sheet(s) are not submitted and locked yet.")
    unapproved = [p for p in papers if p.approved_at is None]
    if unapproved:
        raise HTTPException(409, f"{len(unapproved)} marks sheet(s) are not approved yet.")
    min_pct, since, condoned = _context(db, inst, cycle)
    now = datetime.now(timezone.utc)
    published = 0
    for student_id, subjects in _subject_rows(db, rules, papers).items():
        _write_result(db, inst, cycle, student_id, subjects, now, min_pct, since, condoned)
        published += 1
    for exam in exams:
        exam.status, exam.published_at = "published", now
    cycle.status = "PUBLISHED"
    institution_svc.audit(db, inst.id, user, "admin.exam_cycle_published", f"{cycle.name}: {published} result(s)")
    institution_svc.save(db)
    return {"cycle": cycle_dict(cycle), "results_published": published}
