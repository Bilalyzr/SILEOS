"""Teacher roster, student academic view and progress analytics (Phase TC4).

One computation of attendance %, latest score, average and the at-risk flag feeds the roster, the student
drawer and the progress charts, so the three pages can never disagree.
"""
from collections import defaultdict
from datetime import date, datetime, timezone
from typing import Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.campus_exams import CampusExam, CampusExamMark, CampusExamPaper
from app.models.campus_operations import CampusAssessment, CampusAttendance, CampusScore
from app.models.campus_student import StudentProfileRecord
from app.models.campus_teacher_ops import CampusIntervention
from app.models.institution import InstitutionBatch, InstitutionBatchMember, InstitutionMember
from app.models.user import User
from app.services import institution_service as institution_svc

ATTENDED = ("present", "late", "excused")
AT_RISK_ATTENDANCE = 75.0
AT_RISK_AVERAGE = 40.0
# Half-open percent ranges, so a fractional 74.9 or 89.9 can never fall between two bars.
BUCKETS = (("90+", 90.0, 1e9), ("75–89", 75.0, 90.0), ("60–74", 60.0, 75.0), ("40–59", 40.0, 60.0), ("<40", -1e9, 40.0))


def scope(db: Session, institution_id: int, user):
    return institution_svc.scope(db, institution_id, user, institution_svc.STAFF)


def batch_ids_for(db: Session, institution, member) -> List[int]:
    """A teacher works with the batches they belong to; owner and admin see every batch."""
    if member.role == "teacher":
        rows = (db.query(InstitutionBatchMember.batch_id).join(InstitutionBatch, InstitutionBatch.id == InstitutionBatchMember.batch_id)
                .filter(InstitutionBatchMember.member_id == member.id, InstitutionBatch.institution_id == institution.id))
    else:
        rows = db.query(InstitutionBatch.id).filter(InstitutionBatch.institution_id == institution.id)
    return [r[0] for r in rows]


def require_batch(db, institution, member, batch_id: int) -> InstitutionBatch:
    if batch_id not in batch_ids_for(db, institution, member):
        raise HTTPException(404, "Batch not found.")
    return db.get(InstitutionBatch, batch_id)


def students_by_batch(db: Session, batch_ids: List[int]) -> Dict[int, int]:
    """student member id -> batch id (first batch wins when a student sits in two)."""
    if not batch_ids:
        return {}
    rows = (db.query(InstitutionBatchMember.member_id, InstitutionBatchMember.batch_id)
            .join(InstitutionMember, InstitutionMember.id == InstitutionBatchMember.member_id)
            .filter(InstitutionBatchMember.batch_id.in_(batch_ids), InstitutionMember.role == "student", InstitutionMember.status == "active")
            .order_by(InstitutionBatchMember.batch_id))
    out: Dict[int, int] = {}
    for mid, bid in rows:
        out.setdefault(mid, bid)
    return out


def require_student(db, institution, member, student_id: int):
    """The student's batch id, or 404 when they are not in one of the caller's batches."""
    bid = students_by_batch(db, batch_ids_for(db, institution, member)).get(student_id)
    if bid is None:
        raise HTTPException(404, "Student not found.")
    return bid


def names(db: Session, member_ids) -> Dict[int, str]:
    ids = list(member_ids)
    if not ids:
        return {}
    rows = (db.query(InstitutionMember.id, User.display_name).join(User, User.id == InstitutionMember.user_id)
            .filter(InstitutionMember.id.in_(ids)))
    return {mid: (name or f"Member {mid}") for mid, name in rows}


def roll_number(batch_id: int, member_id: int) -> str:
    from app.services.campus_exams import _roll_number
    return _roll_number(batch_id, member_id)


def _pct(score, mx) -> Optional[float]:
    return round(score * 100 / mx, 1) if mx else None


def score_events(db: Session, student_ids) -> Dict[int, List[dict]]:
    """Every graded result per student as {when, pct, title, score, max}, newest last."""
    ids = list(student_ids)
    out: Dict[int, List[dict]] = defaultdict(list)
    if not ids:
        return out
    for mid, score, a in (db.query(CampusScore.member_id, CampusScore.score, CampusAssessment)
                          .join(CampusAssessment, CampusAssessment.id == CampusScore.assessment_id)
                          .filter(CampusScore.member_id.in_(ids))):
        when = datetime.combine(a.due_on, datetime.min.time(), tzinfo=timezone.utc) if a.due_on else datetime.min.replace(tzinfo=timezone.utc)
        out[mid].append({"when": when, "pct": _pct(score, a.max_score), "title": a.title, "score": score, "max": a.max_score})
    for mid, marks, mark_when, p, exam in (db.query(CampusExamMark.member_id, CampusExamMark.marks, CampusExamMark.updated_at, CampusExamPaper, CampusExam.name)
                                           .join(CampusExamPaper, CampusExamPaper.id == CampusExamMark.paper_id)
                                           .join(CampusExam, CampusExam.id == CampusExamPaper.exam_id)
                                           .filter(CampusExamMark.member_id.in_(ids), CampusExamMark.absent.is_(False), CampusExamMark.marks.isnot(None))):
        when = mark_when or datetime.min.replace(tzinfo=timezone.utc)
        out[mid].append({"when": when if when.tzinfo else when.replace(tzinfo=timezone.utc), "pct": _pct(marks, p.max_marks),
                         "title": f"{exam} · {p.subject}", "score": marks, "max": p.max_marks})
    for rows in out.values():
        rows.sort(key=lambda r: r["when"])
    return out


def attendance_counts(db: Session, student_ids) -> Dict[int, Dict[str, int]]:
    ids = list(student_ids)
    out: Dict[int, Dict[str, int]] = defaultdict(lambda: defaultdict(int))
    if ids:
        for mid, status in db.query(CampusAttendance.member_id, CampusAttendance.status).filter(CampusAttendance.member_id.in_(ids)):
            out[mid][status] += 1
    return out


def stats_for(db: Session, student_ids) -> Dict[int, dict]:
    """attendance_pct, latest_score, average, at_risk and the reasons, for each student id."""
    ids = list(student_ids)
    att = attendance_counts(db, ids)
    scores = score_events(db, ids)
    out = {}
    for mid in ids:
        counts = att.get(mid, {})
        total = sum(counts.values())
        attendance = round(sum(counts.get(s, 0) for s in ATTENDED) * 100 / total, 1) if total else None
        pcts = [r["pct"] for r in scores.get(mid, []) if r["pct"] is not None]
        average = round(sum(pcts) / len(pcts), 1) if pcts else None
        latest = scores[mid][-1]["pct"] if scores.get(mid) else None
        reasons = []
        if attendance is not None and attendance < AT_RISK_ATTENDANCE:
            reasons.append(f"Attendance {attendance:g}% is below {AT_RISK_ATTENDANCE:g}%")
        if average is not None and average < AT_RISK_AVERAGE:
            reasons.append(f"Average {average:g}% is below {AT_RISK_AVERAGE:g}%")
        out[mid] = {"attendance_pct": attendance, "latest_score": latest, "average": average, "at_risk": bool(reasons), "risk_reasons": reasons}
    return out


def list_batches(db: Session, institution_id: int, user) -> List[dict]:
    institution, member = scope(db, institution_id, user)
    ids = batch_ids_for(db, institution, member)
    counts = defaultdict(int)
    for bid in students_by_batch(db, ids).values():
        counts[bid] += 1
    # A teacher is the mentor of the students they have opened an intervention for.
    mentees = defaultdict(set)
    for bid, sid in db.query(CampusIntervention.batch_id, CampusIntervention.student_member_id).filter(
            CampusIntervention.institution_id == institution.id, CampusIntervention.mentor_member_id == member.id):
        mentees[bid].add(sid)
    return [{"id": b.id, "name": b.name, "department": b.department, "academic_year": b.academic_year, "student_count": counts[b.id],
             "mentee_count": len(mentees[b.id]), "is_mentor": bool(mentees[b.id])}
            for b in db.query(InstitutionBatch).filter(InstitutionBatch.id.in_(ids)).order_by(InstitutionBatch.name)] if ids else []


def roster(db: Session, institution_id: int, user, batch_id: int) -> List[dict]:
    institution, member = scope(db, institution_id, user)
    require_batch(db, institution, member, batch_id)
    mine = [m for m, b in students_by_batch(db, [batch_id]).items() if b == batch_id]
    st, nm = stats_for(db, mine), names(db, mine)
    rows = [{"member_id": m, "roll_number": roll_number(batch_id, m), "name": nm.get(m, ""), **st[m]} for m in mine]
    return sorted(rows, key=lambda r: r["roll_number"])


def student_academic(db: Session, institution_id: int, user, student_id: int) -> dict:
    institution, member = scope(db, institution_id, user)
    bid = require_student(db, institution, member, student_id)
    st = stats_for(db, [student_id])[student_id]
    counts = dict(attendance_counts(db, [student_id]).get(student_id, {}))
    absences = [d.isoformat() for (d,) in db.query(CampusAttendance.day).filter(
        CampusAttendance.member_id == student_id, CampusAttendance.status == "absent").order_by(CampusAttendance.day.desc()).limit(8)]
    recent = [{"title": r["title"], "score": r["score"], "max": r["max"], "pct": r["pct"], "date": r["when"].date().isoformat() if r["when"].year > 1 else None}
              for r in reversed(score_events(db, [student_id]).get(student_id, [])[-8:])]
    rec = db.query(StudentProfileRecord).filter_by(institution_id=institution.id, student_member_id=student_id).first()
    guardian = {"name": rec.guardian_name, "relation": rec.guardian_relation, "phone": rec.guardian_phone,
                "verified": bool(rec.guardian_verified)} if rec and (rec.guardian_name or rec.guardian_phone) else None
    notes = db.query(CampusIntervention).filter_by(institution_id=institution.id, student_member_id=student_id).order_by(CampusIntervention.id.desc()).limit(10).all()
    batch = db.get(InstitutionBatch, bid)
    return {"member_id": student_id, "name": names(db, [student_id]).get(student_id, ""), "roll_number": roll_number(bid, student_id),
            "batch_name": batch.name if batch else "", **st, "attendance_counts": counts, "recent_absences": absences,
            "recent_marks": recent, "guardian": guardian, "mentor_notes": [intervention_dict(n, {}) for n in notes]}


# ---------------------------------------------------------------- analytics


def bucket_counts(pcts: List[float]) -> List[dict]:
    out = [{"label": label, "count": 0} for label, _, _ in BUCKETS]
    for p in pcts:
        for slot, (_, lo, hi) in zip(out, BUCKETS):
            if lo <= p < hi:
                slot["count"] += 1
                break
    return out


def analytics(db: Session, institution_id: int, user, batch_id: Optional[int] = None) -> dict:
    institution, member = scope(db, institution_id, user)
    allowed = batch_ids_for(db, institution, member)
    if batch_id is not None:
        require_batch(db, institution, member, batch_id)
        allowed = [batch_id]
    roster_map = students_by_batch(db, allowed)
    ids = list(roster_map)
    st, nm, sc = stats_for(db, ids), names(db, ids), score_events(db, ids)
    averages = [v["average"] for v in st.values() if v["average"] is not None]
    per_batch = defaultdict(lambda: {"att": [], "avg": []})
    for mid, bid in roster_map.items():
        if st[mid]["attendance_pct"] is not None:
            per_batch[bid]["att"].append(st[mid]["attendance_pct"])
        if st[mid]["average"] is not None:
            per_batch[bid]["avg"].append(st[mid]["average"])
    bnames = {b.id: b.name for b in db.query(InstitutionBatch).filter(InstitutionBatch.id.in_(allowed))} if allowed else {}
    trend = [{"label": bnames.get(bid, f"Batch {bid}"),
              "attendance": round(sum(v["att"]) / len(v["att"]), 1) if v["att"] else None,
              "performance": round(sum(v["avg"]) / len(v["avg"]), 1) if v["avg"] else None} for bid, v in sorted(per_batch.items())]
    monthly = defaultdict(list)
    for mid in ids:
        for r in sc.get(mid, []):
            if r["pct"] is not None and r["when"].year > 1:
                monthly[r["when"].strftime("%Y-%m")].append(r["pct"])
    term = [{"label": k, "average": round(sum(v) / len(v), 1)} for k, v in sorted(monthly.items())]
    flagged = [{"member_id": m, "name": nm.get(m, ""), "roll_number": roll_number(roster_map[m], m), "batch_name": bnames.get(roster_map[m], ""), **st[m]}
               for m in ids if st[m]["at_risk"]]
    open_iv = {r[0] for r in db.query(CampusIntervention.student_member_id).filter(
        CampusIntervention.institution_id == institution.id, CampusIntervention.status != "resolved")}
    for row in flagged:
        row["has_open_intervention"] = row["member_id"] in open_iv
    passed = sum(1 for a in averages if a >= AT_RISK_AVERAGE)
    return {"student_count": len(ids), "scored_count": len(averages), "distribution": bucket_counts(averages),
            "pass_fail": {"pass": passed, "fail": len(averages) - passed, "threshold": AT_RISK_AVERAGE}, "batch_trend": trend,
            "term_trend": term, "at_risk": sorted(flagged, key=lambda r: (r["attendance_pct"] if r["attendance_pct"] is not None else 101))}


# ---------------------------------------------------------------- interventions


def intervention_dict(row: CampusIntervention, nm: Dict[int, str]) -> dict:
    return {"id": row.id, "student_member_id": row.student_member_id, "student_name": nm.get(row.student_member_id, ""),
            "trigger_reason": row.trigger_reason, "notes": row.notes, "action_plan": row.action_plan,
            "follow_up_on": row.follow_up_on.isoformat() if row.follow_up_on else None, "status": row.status,
            "created_at": row.created_at.isoformat() if row.created_at else None}


def list_interventions(db: Session, institution_id: int, user, status: Optional[str] = None) -> List[dict]:
    institution, member = scope(db, institution_id, user)
    q = db.query(CampusIntervention).filter(CampusIntervention.institution_id == institution.id)
    if member.role == "teacher":
        q = q.filter(CampusIntervention.mentor_member_id == member.id)
    if status:
        q = q.filter(CampusIntervention.status == status)
    rows = q.order_by(CampusIntervention.id.desc()).limit(200).all()
    nm = names(db, {r.student_member_id for r in rows})
    return [intervention_dict(r, nm) for r in rows]


def create_intervention(db: Session, institution_id: int, user, data: dict) -> dict:
    institution, member = scope(db, institution_id, user)
    institution_svc.require_staff_record(member)  # the mentor of record
    bid = require_student(db, institution, member, data["student_member_id"])
    row = CampusIntervention(institution_id=institution.id, student_member_id=data["student_member_id"], mentor_member_id=member.id,
                             batch_id=bid, trigger_reason=data["trigger_reason"].strip(), notes=data["notes"].strip(),
                             action_plan=data["action_plan"].strip(), follow_up_on=data.get("follow_up_on"), status="open")
    db.add(row)
    institution_svc.save(db)
    return intervention_dict(row, names(db, [row.student_member_id]))


FLOW = {"open": ("in_progress", "resolved"), "in_progress": ("open", "resolved"), "resolved": ("open",)}


def update_intervention(db: Session, institution_id: int, user, iv_id: int, data: dict) -> dict:
    institution, member = scope(db, institution_id, user)
    row = db.get(CampusIntervention, iv_id)
    if not row or row.institution_id != institution.id or (member.role == "teacher" and row.mentor_member_id != member.id):
        raise HTTPException(404, "Intervention not found.")
    new = data.get("status")
    if new and new != row.status:
        if new not in FLOW[row.status]:
            raise HTTPException(409, f"An intervention cannot go from {row.status} to {new}.")
        row.status = new
    for key in ("notes", "action_plan"):
        if data.get(key) is not None:
            setattr(row, key, data[key].strip())
    if "follow_up_on" in data:
        row.follow_up_on = data["follow_up_on"]
    institution_svc.save(db)
    return intervention_dict(row, names(db, [row.student_member_id]))
