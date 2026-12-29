"""One read for the parent home page. Numbers are always numbers: nothing recorded shows as 0, never null."""
from datetime import date, datetime, timedelta, timezone

from app.models.campus_hostel import CampusHostelPass
from app.models.campus_parent import PtmSlot
from app.models.institution import InstitutionBatchMember
from app.services import institution_service as institution_svc, parent_academics as academics, parent_family, parent_fees, parent_services, parent_circle
from app.services.parent_guard import child_of, linked_children

LOW_ATTENDANCE = 75
TOP = 5


def children(db, parent):
    out = []
    for c in linked_children(db, parent):
        out.append({"student_id": c.student.id, "name": c.student.display_name, "institution_id": c.institution.id,
                    "institution_name": c.institution.name, "relation": c.link.relation, "is_primary_contact": bool(c.link.is_primary_contact),
                    "can_approve_gate_pass": bool(c.link.can_approve_gate_pass), "can_pay_fees": bool(c.link.can_pay_fees), "suspended": c.suspended,
                    "modules": {m.lower(): c.enabled(m) for m in ("FINANCE", "HOSTEL", "TRANSPORT", "EXAMS", "NOTICES")},
                    "batches": [b.name for b in academics.batches(db, c)], "program": c.member.department or "",
                    "blood_group": parent_circle.blood_group(db, c), "other_guardians": parent_circle.other_guardians(db, c),
                    "mentor": parent_circle.mentor(db, c), "hosteller": bool(parent_circle.room(db, c)), "rides_bus": parent_circle.rides(db, c),
                    "roll_no": next((r for (r,) in db.query(InstitutionBatchMember.roll_no).filter_by(member_id=c.member.id) if r), "")})
    return out


def waiting_passes(db, child):
    """Passes this guardian may still answer. Without the campus's grant there is nothing to ask them for."""
    if not child.enabled("HOSTEL") or not child.link.can_approve_gate_pass:
        return []
    rows = (db.query(CampusHostelPass).filter(CampusHostelPass.member_id == child.member.id, CampusHostelPass.status.in_(("pending", "approved")),
                                               CampusHostelPass.guardian_verified.is_(False), CampusHostelPass.guardian_decision == "")
            .order_by(CampusHostelPass.leaves_at))
    now = datetime.now(timezone.utc)
    return [r for r in rows if institution_svc.utc(r.returns_at) > now]


def _upcoming_ptm(db, child):
    today = academics.local_now(child).date()
    return (db.query(PtmSlot).filter(PtmSlot.institution_id == child.institution.id, PtmSlot.booked_by_parent_id == child.parent.id,
                                     PtmSlot.student_user_id == child.student.id, PtmSlot.status == "BOOKED", PtmSlot.day >= today)
            .order_by(PtmSlot.day, PtmSlot.start_time).all())


def _action(kind, title, detail, ref=0):
    return {"type": kind, "title": title, "detail": detail, "ref_id": ref}


def _today(db, child):
    now = academics.local_now(child)
    items = [{"type": "CLASS", "title": s["course_name"], "time": f"{s['start_time']}-{s['end_time']}",
              "detail": " · ".join(filter(None, (s["faculty_name"], s["room_no"], s["status"] if s["status"] != "REGULAR" else "")))}
             for s in academics.timetable(db, child, now.weekday())]
    items += [{"type": "ASSIGNMENT_DUE", "title": a["title"], "time": "", "detail": "Due today"}
              for a in academics.upcoming_assignments(db, child, days=1)]
    return items[:TOP]


def _attendance(db, child, period):
    """The period moves the register figure only. Subject totals are running totals with no dates to cut by."""
    if period == "week":
        today = academics.local_now(child).date()
        return academics.attendance(db, child, today - timedelta(days=today.weekday()), use_totals=False)
    return academics.attendance(db, child, date.min if period == "all" else None)


def _dues(tuition, bills):
    """Unpaid instalments and bills that are not yet overdue, soonest first."""
    due = [(r["due_on"], r["name"], r["balance"], r["id"]) for a in tuition if a["status"] != "cancelled"
           for r in a["installments"] if r["balance"] > 0 and r["status"] != "overdue"]
    due += [(i["due_on"], i["term"] or i["number"], i["balance"], i["id"]) for i in bills if i["balance"] > 0 and not i["overdue"]]
    return [_action("FEES_DUE", f"{name} due", f"INR {balance:,.0f} by {on}", ref) for on, name, balance, ref in sorted(due, key=lambda d: str(d[0]))[:2]]


def _recent(db, child, mark, delays, notices):
    out = [_action("ATTENDANCE", "Today's attendance", mark.replace("_", " ").title() if mark else "Not marked yet")]
    if child.enabled("HOSTEL") and parent_circle.room(db, child):
        calls = parent_services.hostel(db, child)["roll_calls"]
        if calls:
            out.append(_action("ROLL_CALL", "Hostel roll call", f"{calls[0]['status'].replace('_', ' ').lower()} · {calls[0]['date']}"))
    if child.enabled("TRANSPORT") and parent_circle.rides(db, child):
        out.append(_action("BUS", "School bus", "Delay or cancellation reported" if delays else "No delay reported"))
    graded = [a for a in academics.assignments(db, child) if (a["submission"] or {}).get("marks_obtained") is not None]
    if graded:
        last = max(graded, key=lambda a: a["submission"]["submitted_at"] or a["due_at"])
        out.append(_action("GRADE", last["title"], f"{last['submission']['marks_obtained']:g} / {last['max_marks']:g}", last["id"]))
    out += [_action("NOTICE", n["title"], (n["published_at"] or "")[:10], n["id"]) for n in notices]
    return out[:TOP]


def dashboard(db, parent, student_user_id=None, institution_id=None, period="term"):
    listed = children(db, parent)
    empty = {"children": listed, "selected_student_id": 0, "institution_id": 0,
             "kpis": {"attendance_percent": 0, "attendance_recorded": False, "latest_score": {"value": 0, "kind": "NONE"},
                      "pending_fee_balance": 0, "urgent_alerts": 0, "today_status": "", "score_delta": None, "fee_overdue": 0,
                      "finance_enabled": False, "can_pay_fees": False, "action_needed": 0,
                      "actions": {"absent": 0, "gate_passes": 0, "bus_delays": 0, "unread_notices": 0}},
             "academic_year": "", "period": period, "recent": [],
             "alerts": [], "subject_attendance": [], "term_performance": [], "pending_actions": [], "today": []}
    if student_user_id is None:
        first = next((c for c in listed if not c["suspended"]), None)
        if not first:
            return empty
        student_user_id, institution_id = first["student_id"], first["institution_id"]
    child = child_of(db, parent, student_user_id, institution_id)
    attendance = _attendance(db, child, period)
    today = academics.local_now(child).date().isoformat()
    mark = next((r["status"] for r in attendance["records"] if r["day"] == today), "")
    score, terms = academics.performance(db, child)
    key = "cgpa" if score["kind"] == "CGPA" else "percent"
    delta = round(terms[-1][key] - terms[-2][key], 2) if len(terms) > 1 else None
    money, tuition, bills = {"balance": 0, "overdue": 0}, [], []
    if child.enabled("FINANCE"):
        tuition, bills = parent_fees.accounts(db, child), parent_fees.invoices(db, child)
        money = parent_fees.totals(tuition, bills)
    passes = waiting_passes(db, child)
    circulars = parent_family.notices(db, child) if child.enabled("NOTICES") else []
    unread = [n for n in circulars if not n["acknowledged_at"]]
    urgent = [n for n in unread if n["priority"] == "URGENT"]
    delays = parent_services.transport(db, child)["incidents"] if child.enabled("TRANSPORT") else []

    alerts, actions = [], []
    absent = 1 if mark == "absent" else 0
    if absent:
        alerts.append({"type": "ABSENT", "message": f"{child.student.display_name} is marked absent today."})
    for p in passes:
        alerts.append({"type": "GATE_PASS", "message": "A gate pass is waiting for your consent."})
        actions.append(_action("GATE_PASS", "Gate pass needs your consent", f"{p.kind.replace('_', ' ')} · {p.destination or p.reason}", p.id))
    if money["overdue"] > 0:
        alerts.append({"type": "FEES_OVERDUE", "message": f"INR {money['overdue']:,.2f} is overdue."})
        actions.append(_action("FEES_OVERDUE", "Fees overdue", f"INR {money['overdue']:,.2f}"))
    for n in urgent:
        alerts.append({"type": "URGENT_NOTICE", "message": n["title"]})
        actions.append(_action("URGENT_NOTICE", n["title"], "Please read and acknowledge", n["id"]))
    actions += _dues(tuition, bills)
    actions += [_action("PTM", f"Meeting with {s.teacher_name}", f"{s.day.isoformat()} {s.start_time}", s.id) for s in _upcoming_ptm(db, child)]
    if attendance["recorded"] and attendance["percent"] < LOW_ATTENDANCE:
        alerts.append({"type": "LOW_ATTENDANCE", "message": f"Attendance is {attendance['percent']}%."})
    alerts += [{"type": "BUS_DELAY", "message": f"Bus route {d['type'].replace('_', ' ').lower()} reported."} for d in delays]

    return {**empty, "selected_student_id": child.student.id, "institution_id": child.institution.id,
            "kpis": {"attendance_percent": attendance["percent"], "attendance_recorded": attendance["recorded"], "latest_score": score,
                     "pending_fee_balance": money["balance"], "urgent_alerts": len(alerts), "today_status": mark, "score_delta": delta,
                     "fee_overdue": money["overdue"], "finance_enabled": child.enabled("FINANCE"), "can_pay_fees": bool(child.link.can_pay_fees),
                     "action_needed": absent + len(passes) + len(delays) + len(unread),
                     "actions": {"absent": absent, "gate_passes": len(passes), "bus_delays": len(delays), "unread_notices": len(unread)}},
            "academic_year": getattr(academics.active_year(db, child), "label", "") or child.institution.academic_year or "",
            "recent": _recent(db, child, mark, delays, circulars[:2]),
            "alerts": alerts, "subject_attendance": attendance["subjects"], "term_performance": terms,
            "pending_actions": actions[:TOP], "today": _today(db, child)}
