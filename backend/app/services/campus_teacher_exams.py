"""Teacher exams: marks sheets with draft/lock, schedule, invigilation duty and re-evaluation review."""
import math
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.campus_exams import CampusExam, CampusExamMark, CampusExamPaper
from app.models.campus_student import ExamReevalRequest
from app.models.campus_teacher_ops import CampusInvigilation
from app.models.institution import InstitutionBatch, InstitutionMember
from app.services import institution_service as institution_svc
from app.services.campus_teacher_roster import batch_ids_for, names, roll_number, scope, students_by_batch

CONTROLLERS = ("owner", "admin")  # there is no separate Exam Controller role; owner/admin unlock sheets


def _utc(v):
    return v if v is None or v.tzinfo else v.replace(tzinfo=timezone.utc)


def paper_for(db: Session, institution, member, paper_id: int, *, lock: bool = False):
    q = db.query(CampusExamPaper, CampusExam).join(CampusExam, CampusExam.id == CampusExamPaper.exam_id).filter(
        CampusExamPaper.id == paper_id, CampusExam.institution_id == institution.id)
    row = (q.with_for_update(of=CampusExamPaper) if lock else q).first()
    if not row or row[0].batch_id not in batch_ids_for(db, institution, member):
        raise HTTPException(404, "Exam paper not found.")
    return row


def _paper_out(db, paper, exam, bnames, counts) -> dict:
    total, filled = counts
    return {"paper_id": paper.id, "exam_id": exam.id, "exam_name": exam.name, "exam_kind": exam.kind, "exam_status": exam.status,
            "batch_id": paper.batch_id, "batch_name": bnames.get(paper.batch_id, ""), "subject": paper.subject,
            "max_marks": paper.max_marks, "pass_marks": paper.pass_marks, "starts_at": _utc(paper.starts_at).isoformat(),
            "duration_minutes": paper.duration_minutes, "room": paper.room, "locked": paper.locked_at is not None,
            "locked_at": _utc(paper.locked_at).isoformat() if paper.locked_at else None, "student_count": total, "marked_count": filled}


def list_papers(db: Session, institution_id: int, user, upcoming: bool = False) -> List[dict]:
    institution, member = scope(db, institution_id, user)
    ids = batch_ids_for(db, institution, member)
    if not ids:
        return []
    q = db.query(CampusExamPaper, CampusExam).join(CampusExam, CampusExam.id == CampusExamPaper.exam_id).filter(
        CampusExam.institution_id == institution.id, CampusExamPaper.batch_id.in_(ids))
    if upcoming:
        q = q.filter(CampusExamPaper.starts_at >= datetime.now(timezone.utc))
    rows = q.order_by(CampusExamPaper.starts_at).all()
    bnames = {b.id: b.name for b in db.query(InstitutionBatch).filter(InstitutionBatch.id.in_(ids))}
    roster = students_by_batch(db, ids)
    out = []
    for paper, exam in rows:
        students = [m for m, b in roster.items() if b == paper.batch_id]
        filled = db.query(CampusExamMark).filter(CampusExamMark.paper_id == paper.id, CampusExamMark.member_id.in_(students)).filter(
            (CampusExamMark.absent.is_(True)) | (CampusExamMark.marks.isnot(None))).count() if students else 0
        out.append(_paper_out(db, paper, exam, bnames, (len(students), filled)))
    return out


def sheet(db: Session, institution_id: int, user, paper_id: int) -> dict:
    institution, member = scope(db, institution_id, user)
    paper, exam = paper_for(db, institution, member, paper_id)
    students = [m for m, b in students_by_batch(db, [paper.batch_id]).items() if b == paper.batch_id]
    marks = {r.member_id: r for r in db.query(CampusExamMark).filter(CampusExamMark.paper_id == paper.id, CampusExamMark.member_id.in_(students))} if students else {}
    nm = names(db, students)
    rows = []
    for m in students:
        r = marks.get(m)
        rows.append({"member_id": m, "roll_number": roll_number(paper.batch_id, m), "name": nm.get(m, ""),
                     "marks": r.marks if r else None, "absent": bool(r.absent) if r else False, "remarks": r.remarks if r else ""})
    rows.sort(key=lambda x: x["roll_number"])
    bnames = {paper.batch_id: db.get(InstitutionBatch, paper.batch_id).name}
    filled = sum(1 for x in rows if x["absent"] or x["marks"] is not None)
    return {"paper": _paper_out(db, paper, exam, bnames, (len(rows), filled)), "rows": rows}


def save_sheet(db: Session, institution_id: int, user, paper_id: int, entries: List[dict], submit: bool) -> dict:
    institution, member = institution_svc.scope(db, institution_id, user, institution_svc.STAFF, lock=True)
    paper, exam = paper_for(db, institution, member, paper_id, lock=True)
    if paper.locked_at is not None:
        raise HTTPException(409, "This sheet is locked. Ask the Exam Controller to unlock it.")
    if exam.status == "published":
        raise HTTPException(409, "Results are published. Unpublish the exam to change marks.")
    allowed = {m for m, b in students_by_batch(db, [paper.batch_id]).items() if b == paper.batch_id}
    seen = set()
    for e in entries:
        if e["member_id"] in seen:
            raise HTTPException(422, "Each student may appear once per submission.")
        seen.add(e["member_id"])
        if e["member_id"] not in allowed:
            raise HTTPException(422, "Every student must belong to the paper's batch.")
        mk = e.get("marks")
        if not e.get("absent") and mk is not None and (not math.isfinite(mk) or mk < 0 or mk > paper.max_marks):
            raise HTTPException(422, f"Marks must be between 0 and {paper.max_marks:g}.")
    existing = {r.member_id: r for r in db.query(CampusExamMark).filter(CampusExamMark.paper_id == paper.id, CampusExamMark.member_id.in_(allowed))} if allowed else {}
    for e in entries:
        absent, mk = bool(e.get("absent")), e.get("marks")
        row = existing.get(e["member_id"])
        if not absent and mk is None:  # a draft keeps only the rows that are filled in; clearing a row removes it
            if row is not None:
                db.delete(row)
                existing.pop(e["member_id"])
            continue
        if row is None:
            row = CampusExamMark(paper_id=paper.id, member_id=e["member_id"])
            db.add(row)
            existing[e["member_id"]] = row
        row.absent, row.marks, row.remarks, row.graded_by = absent, None if absent else float(mk), (e.get("remarks") or "").strip()[:500], user.id
    if submit:
        missing = len(allowed) - len(existing)
        if missing:
            db.rollback()
            raise HTTPException(422, f"{missing} student(s) still have no marks. Enter marks or mark them absent before locking.")
        paper.locked_at, paper.locked_by = datetime.now(timezone.utc), user.id
    institution_svc.audit(db, institution.id, user, "exam.sheet_locked" if submit else "exam.marks_saved", f"{exam.name} · {paper.subject}: {len(entries)} row(s)")
    institution_svc.save(db)
    return sheet(db, institution_id, user, paper_id)


def unlock(db: Session, institution_id: int, user, paper_id: int) -> dict:
    institution, member = institution_svc.scope(db, institution_id, user, CONTROLLERS, lock=True)
    paper, exam = paper_for(db, institution, member, paper_id, lock=True)
    if paper.locked_at is None:
        raise HTTPException(409, "This sheet is not locked.")
    paper.locked_at = paper.locked_by = None
    institution_svc.audit(db, institution.id, user, "exam.sheet_unlocked", f"{exam.name} · {paper.subject}")
    institution_svc.save(db)
    return sheet(db, institution_id, user, paper_id)


# ---------------------------------------------------------------- invigilation


def invigilation(db: Session, institution_id: int, user) -> List[dict]:
    institution, member = scope(db, institution_id, user)
    q = (db.query(CampusInvigilation, CampusExamPaper, CampusExam).join(CampusExamPaper, CampusExamPaper.id == CampusInvigilation.paper_id)
         .join(CampusExam, CampusExam.id == CampusExamPaper.exam_id).filter(CampusInvigilation.institution_id == institution.id))
    if member.role == "teacher":
        q = q.filter(CampusInvigilation.member_id == member.id)
    return [{"id": inv.id, "exam_name": exam.name, "subject": paper.subject, "starts_at": _utc(paper.starts_at).isoformat(),
             "duration_minutes": paper.duration_minutes, "hall": inv.hall or paper.room, "reporting_at": _utc(inv.reporting_at).isoformat()}
            for inv, paper, exam in q.order_by(CampusExamPaper.starts_at).all()]


def assign_invigilator(db: Session, institution_id: int, user, paper_id: int, data: dict) -> dict:
    institution, _ = institution_svc.scope(db, institution_id, user, CONTROLLERS)
    paper = db.query(CampusExamPaper).join(CampusExam, CampusExam.id == CampusExamPaper.exam_id).filter(
        CampusExamPaper.id == paper_id, CampusExam.institution_id == institution.id).first()
    teacher = db.get(InstitutionMember, data["member_id"])
    if not paper or not teacher or teacher.institution_id != institution.id or teacher.role != "teacher":
        raise HTTPException(404, "Paper or teacher not found.")
    if db.query(CampusInvigilation).filter_by(paper_id=paper_id, member_id=teacher.id).first():
        raise HTTPException(409, "This teacher is already assigned to the paper.")
    from app.services import campus_admin_exam_desk

    clash = campus_admin_exam_desk.teacher_clash(db, institution, teacher.id, paper)
    if clash:
        raise HTTPException(409, f"This teacher is already invigilating {clash[2].name} at that time.")
    if _utc(data["reporting_at"]) > _utc(paper.starts_at):
        raise HTTPException(422, "Reporting time must be before the paper starts.")
    row = CampusInvigilation(institution_id=institution.id, paper_id=paper_id, member_id=teacher.id, hall=data.get("hall", "").strip(), reporting_at=data["reporting_at"])
    db.add(row)
    institution_svc.save(db)
    return {"id": row.id}


# ---------------------------------------------------------------- re-evaluation


def _reeval_out(db, r: ExamReevalRequest, nm, exam_names, paper, original) -> dict:
    return {"id": r.id, "student_member_id": r.student_member_id, "student_name": nm.get(r.student_member_id, ""),
            "exam_name": exam_names.get(r.exam_id, ""), "subject": r.subject, "reason": r.reason, "status": r.status,
            "original_marks": original, "max_marks": paper.max_marks if paper else None, "revised_marks": r.revised_marks,
            "remark": r.staff_note or "", "requested_at": r.created_at.isoformat() if r.created_at else None}


def _mine(db, institution, member, status: Optional[str] = None):
    ids = batch_ids_for(db, institution, member)
    roster = students_by_batch(db, ids)
    q = db.query(ExamReevalRequest).filter(ExamReevalRequest.institution_id == institution.id,
                                           ExamReevalRequest.student_member_id.in_(list(roster) or [0]))
    if status:
        q = q.filter(ExamReevalRequest.status == status)
    out = []
    for r in q.order_by(ExamReevalRequest.id.desc()).limit(200):
        paper = db.query(CampusExamPaper).filter_by(exam_id=r.exam_id, batch_id=roster[r.student_member_id], subject=r.subject).first()
        if paper:
            out.append((r, paper))
    return out


def list_reevals(db: Session, institution_id: int, user, status: Optional[str] = None) -> List[dict]:
    institution, member = scope(db, institution_id, user)
    rows = _mine(db, institution, member, status)
    nm = names(db, {r.student_member_id for r, _ in rows})
    exams = {e.id: e.name for e in db.query(CampusExam).filter(CampusExam.id.in_({r.exam_id for r, _ in rows}))} if rows else {}
    out = []
    for r, paper in rows:
        mark = db.query(CampusExamMark).filter_by(paper_id=paper.id, member_id=r.student_member_id).first()
        out.append(_reeval_out(db, r, nm, exams, paper, None if (mark is None or mark.absent) else mark.marks))
    return out


def review_reeval(db: Session, institution_id: int, user, reeval_id: int, data: dict) -> dict:
    institution, member = institution_svc.scope(db, institution_id, user, institution_svc.STAFF, lock=True)
    pair = next(((r, p) for r, p in _mine(db, institution, member) if r.id == reeval_id), None)
    if not pair:
        raise HTTPException(404, "Request not found.")
    r, paper = pair
    if r.status in ("REJECTED", "COMPLETED"):
        raise HTTPException(409, "This request is already closed.")
    remark = (data.get("remark") or "").strip()
    if not remark:
        raise HTTPException(422, "Add a verification remark.")
    if data["outcome"] == "reject":
        r.status = "REJECTED"
    else:
        rev = data.get("revised_marks")
        if rev is None or not math.isfinite(rev) or rev < 0 or rev > paper.max_marks:
            raise HTTPException(422, f"Revised marks must be between 0 and {paper.max_marks:g}.")
        mark = db.query(CampusExamMark).filter_by(paper_id=paper.id, member_id=r.student_member_id).first()
        if mark is None:
            mark = CampusExamMark(paper_id=paper.id, member_id=r.student_member_id, remarks="")
            db.add(mark)
        if r.original_marks is None and mark.marks is not None and not mark.absent:
            r.original_marks = float(mark.marks)  # kept so the admin can compare, and revert if the revision is not accepted
        mark.marks, mark.absent, mark.graded_by = float(rev), False, user.id
        r.revised_marks, r.status = float(rev), "COMPLETED"
    r.staff_note, r.reviewed_at, r.reviewed_by = remark, datetime.now(timezone.utc), user.id
    institution_svc.audit(db, institution.id, user, "exam.reeval_reviewed", f"#{r.id} {r.subject} → {r.status}")
    institution_svc.save(db)
    return next(x for x in list_reevals(db, institution_id, user) if x["id"] == reeval_id)
