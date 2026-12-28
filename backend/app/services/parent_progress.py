"""Exam readiness and mentoring for one linked child."""
from app.models.campus_student import ExamCycle, StudentProgressSnapshot
from app.models.campus_teacher_ops import CampusIntervention
from app.services import campus_finance, campus_student, parent_fees
from app.services.campus_teacher_roster import names
from app.services.parent_academics import attendance, local_now

MINIMUM = 75


def readiness(db, child):
    """The official dual gate for the current exam cycle. With no cycle yet, the same two checks on their own."""
    iid, today = child.institution.id, local_now(child).date()
    # The gate looks at invoices only; tuition accounts can still owe money, so report everything owed beside it.
    owed = parent_fees.totals(parent_fees.accounts(db, child), parent_fees.invoices(db, child))["balance"] if child.enabled("FINANCE") else 0
    cycles = db.query(ExamCycle).filter_by(institution_id=iid)
    cycle = (cycles.filter(ExamCycle.ends_on >= today).order_by(ExamCycle.starts_on).first()
             or cycles.order_by(ExamCycle.ends_on.desc()).first())
    if cycle:
        gate = campus_student.compute_hall_ticket_status(db, iid, child.member.id, cycle.id)
        return {"cycle": cycle.name, "attendance_pct": gate["attendance_pct"], "attendance_cleared": gate["attendance_cleared"],
                "finance_cleared": gate["finance_cleared"], "balance_due": gate["finance_balance_due"], "eligible": gate["is_eligible"], "total_owed": float(owed),
                "reasons": gate["block_reasons"]}
    seen = attendance(db, child)
    due = campus_finance.get_student_clearance(db, iid, child.member.id)["total_due"]
    attended = not seen["recorded"] or seen["percent"] >= MINIMUM
    return {"cycle": None, "attendance_pct": seen["percent"], "attendance_cleared": attended, "finance_cleared": due == 0,
            "balance_due": due, "eligible": attended and due == 0, "total_owed": float(owed), "reasons": []}


def mentoring(db, child):
    iid, member = child.institution.id, child.member.id
    rows = (db.query(CampusIntervention).filter_by(institution_id=iid, student_member_id=member)
            .order_by(CampusIntervention.id.desc()).limit(20).all())
    mentors = names(db, [r.mentor_member_id for r in rows])
    snap = db.query(StudentProgressSnapshot).filter_by(institution_id=iid, student_member_id=member).first()
    return {"at_risk": bool(snap and snap.at_risk_flag) or any(r.status != "resolved" for r in rows),
            "plan": (snap.intervention_plan if snap else None) or "",
            "entries": [{"id": r.id, "date": r.created_at.date().isoformat() if r.created_at else None,
                         "mentor": mentors.get(r.mentor_member_id, "Mentor"), "reason": r.trigger_reason, "notes": r.notes or "",
                         "action_plan": r.action_plan or "", "follow_up_on": r.follow_up_on.isoformat() if r.follow_up_on else None,
                         "status": r.status} for r in rows]}
