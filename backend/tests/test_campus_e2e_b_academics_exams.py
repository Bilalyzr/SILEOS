"""Lifecycle chains 3 (timetable, attendance, syllabus, OD) and 4 (assignments, exams, hall ticket, marks, results).

Everything is created through the real API and read back with each role's own login. The single exception is
`_seed_enrolment`: no route creates a campus_enrolled_courses row, so it is inserted directly, and only after the
API journey has been checked without it.
"""
import time
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from zoneinfo import ZoneInfo

from tests.e2e_support import PASSWORD, e2e, tag  # noqa: F401

API = "/api/v1/institutions"


def _today():
    return datetime.now(timezone.utc).astimezone(ZoneInfo("Asia/Kolkata")).date()


def _ok(r, *codes):
    assert r.status_code in (codes or (200, 201)), f"{r.request.method} {r.request.url.path}: {r.status_code} {r.text[:400]}"
    return r.json()


class Soft(list):
    """Collects every broken requirement of one chain, so the first one does not hide the rest."""

    def check(self, condition, message):
        if not condition:
            self.append(message)
        return condition

    def done(self):
        assert not self, "\n" + "\n".join(f"- {m}" for m in self)


def _campus(e2e):
    """Superadmin provisions a campus; its admin adds two batches, two teachers, finance, three students, two courses."""
    c, key = e2e.client, tag()
    boss = e2e.platform_admin()
    made = _ok(c.post("/api/v1/superadmin/institutions", headers=boss, json={
        "name": f"E2E College {key}", "type": "COLLEGE", "slug": f"e2e-{key}", "planPreset": "STARTER",
        "quotas": {"maxMembers": 500, "maxStudents": 400, "maxStaff": 60, "maxBatches": 25, "maxCourses": 60},
        "subscription": {"priceAmount": 90000}, "owner": {"name": "Owner Admin", "email": f"owner-{key}@example.com"},
        "seedOptions": {"seedFeeHeads": True, "seedSampleTerm": True}}))
    token = made["ownerAccount"]["inviteUrl"].split("token=")[1].split("&")[0]
    _ok(c.post("/api/v1/auth/reset-password", json={"token": token, "new_password": PASSWORD}))
    time.sleep(1.1)  # a token minted in the same second as a password reset counts as revoked (core/security.py:75)
    w = SimpleNamespace(c=c, key=key, iid=made["institution"]["id"], session=e2e.session)
    w.base = f"{API}/{w.iid}"
    w.admin = e2e.login(f"owner-{key}@example.com")
    adm = w.adm = f"{w.base}/admin"

    w.batch = _ok(c.post(f"{adm}/batches", headers=w.admin, json={"name": f"CSE-A {key}", "academic_year": "2026-27"}))["id"]
    w.other_batch = _ok(c.post(f"{adm}/batches", headers=w.admin, json={"name": f"ECE-A {key}", "academic_year": "2026-27"}))["id"]

    for who, role in (("teacher", "teacher"), ("teacher2", "teacher"), ("finance", "finance")):
        email = f"{who}-{key}@example.com"
        staff = _ok(c.post(f"{adm}/staff", headers=w.admin, json={
            "full_name": f"{who} {key}", "email": email, "role": role,
            "profile": {"staff_type": "TEACHING" if role == "teacher" else "NON_TEACHING"}}))
        setattr(w, who, e2e.login(email, staff["temporary_password"]))
    rows = _ok(c.get(f"{adm}/workload", headers=w.admin))
    w.teacher_id = next(r["member_id"] for r in rows if r["name"] == f"teacher {key}")
    w.teacher2_id = next(r["member_id"] for r in rows if r["name"] == f"teacher2 {key}")

    batches = {w.batch: f"CSE-A {key}", w.other_batch: f"ECE-A {key}"}
    imported = _ok(c.post(f"{adm}/students/import", headers=w.admin, json={"dry_run": False, "rows": [
        {"full_name": f"Asha {key}", "email": f"asha-{key}@example.com", "batch": batches[w.batch]},
        {"full_name": f"Bala {key}", "email": f"bala-{key}@example.com", "batch": batches[w.batch]},
        {"full_name": f"Chitra {key}", "email": f"chitra-{key}@example.com", "batch": batches[w.other_batch]}]}))
    assert len(imported["created"]) == 3, imported
    accounts = {row["email"].split("-")[0]: row for row in imported["created"]}
    for who, row in accounts.items():
        setattr(w, who, e2e.login(row["email"], row["temporary_password"]))
        setattr(w, f"{who}_id", row["member_id"])

    # Courses carry their batch here; the admin catalog form cannot set one (see the catalog test).
    for attr, title, batch in (("course", f"Data Structures {key}", w.batch), ("other_course", f"Signals {key}", w.other_batch)):
        row = _ok(c.post(f"{w.base}/learning-courses", headers=w.admin, json={"title": title, "batch_id": batch}))
        _ok(c.post(f"{w.base}/learning-courses/{row['id']}/lessons", headers=w.admin, json={"title": "Intro", "body": "Welcome"}))
        _ok(c.put(f"{w.base}/learning-courses/{row['id']}/publish", headers=w.admin, json={"published": True}))
        setattr(w, attr, row["id"])
        setattr(w, f"{attr}_title", title)
    for member, batch, course in ((w.teacher_id, w.batch, w.course), (w.teacher2_id, w.other_batch, w.other_course)):
        _ok(c.put(f"{adm}/workload/{member}", headers=w.admin, json={"batch_ids": [batch], "course_ids": [course]}))
    return w


def _slot(w, day, **over):
    body = {"batch_id": w.batch, "course_id": w.course, "teacher_member_id": w.teacher_id, "room_no": f"R1-{w.key}",
            "day_of_week": day, "period_no": 1, "start_time": "09:00", "end_time": "09:50"}
    body.update(over)
    return body


def _timetable(w, batch_over=None):
    """One slot on every weekday, published from two weeks ago to this Sunday: returns the past class events, oldest first."""
    for day in range(1, 8):
        _ok(w.c.post(f"{w.adm}/timetable", headers=w.admin, json=_slot(w, day, **(batch_over or {}))))
    start, end = _today() - timedelta(days=13), _today() + timedelta(days=6 - _today().weekday())
    _ok(w.c.post(f"{w.adm}/timetable/publish", headers=w.admin, json={"starts_on": start.isoformat(), "ends_on": end.isoformat()}))
    events = _ok(w.c.get(f"{w.base}/pilot/events", headers=w.teacher, params={
        "starts_after": f"{start - timedelta(days=1)}T00:00:00+00:00", "starts_before": f"{end + timedelta(days=1)}T00:00:00+00:00"}))
    mine = sorted((e for e in events if e["kind"] == "class"), key=lambda e: e["starts_at"])
    for e in mine:
        e["day"] = datetime.fromisoformat(e["starts_at"].replace("Z", "+00:00")).replace(tzinfo=timezone.utc).astimezone(ZoneInfo("Asia/Kolkata")).date()
    past = [e for e in mine if e["day"] <= _today()]
    assert len(past) == 14, f"teacher should see 14 published past classes, got {len(past)}"
    return past


def _mark(w, event, asha, bala="PRESENT"):
    return w.c.post(f"{w.base}/teacher/attendance/submit", headers=w.teacher, json={"session_id": event["id"], "entries": [
        {"student_id": w.asha_id, "status": asha}, {"student_id": w.bala_id, "status": bala}]})


def _attendance(w, asha_present, total=10):
    """The teacher fills `total` registers; Asha attends the first `asha_present`, Bala all of them."""
    events = _timetable(w)
    for n, event in enumerate(events[:total]):
        _ok(_mark(w, event, "PRESENT" if n < asha_present else "ABSENT"))
    return events


def _seed_enrolment(w, *members):
    """NOT through the API: nothing in the app creates this row."""
    from app.models.campus_student import EnrolledCourse

    db = w.session()
    try:
        for member in members:
            if not db.query(EnrolledCourse).filter_by(student_member_id=member, course_id=w.course).first():
                db.add(EnrolledCourse(institution_id=w.iid, student_member_id=member, course_id=w.course, course_code="DS101",
                                      title=w.course_title, credits=4, faculty_name="Teacher", status="ACTIVE",
                                      enrollment_date=_today()))
        db.commit()
    finally:
        db.close()


# --------------------------------------------------------------------------- chain 3


def test_timetable_rejects_double_booking_and_reaches_teacher_and_student(e2e):
    w, soft = _campus(e2e), Soft()
    c = w.c
    _timetable(w)
    other = dict(batch_id=w.other_batch, course_id=w.other_course)
    same_teacher = c.post(f"{w.adm}/timetable", headers=w.admin, json=_slot(w, 1, room_no="R8", **other))
    soft.check(same_teacher.status_code == 409, f"teacher double-booked in the same period: {same_teacher.status_code}")
    same_room = c.post(f"{w.adm}/timetable", headers=w.admin, json=_slot(w, 1, teacher_member_id=w.teacher2_id, **other))
    soft.check(same_room.status_code == 409, f"room double-booked in the same period: {same_room.status_code}")
    teacher_clash = c.post(f"{w.adm}/timetable", headers=w.admin, json=_slot(w, 1, room_no="R9", period_no=5, start_time="09:30", end_time="10:20", **other))
    soft.check(teacher_clash.status_code == 409, f"teacher double-booked at overlapping time: {teacher_clash.status_code}")
    room_clash = c.post(f"{w.adm}/timetable", headers=w.admin, json=_slot(w, 2, teacher_member_id=w.teacher2_id, period_no=5, start_time="09:30", end_time="10:20", **other))
    soft.check(room_clash.status_code == 409, f"room double-booked at overlapping time: {room_clash.status_code}")
    stored = _ok(c.get(f"{w.adm}/timetable", headers=w.admin))
    soft.check(len(stored) == 7, f"rejected slots must not be saved, found {len(stored)} slots")

    week = _ok(c.get(f"{w.base}/teacher/timetable", headers=w.teacher))
    soft.check(week and {s["batch_id"] for s in week} == {w.batch}, "teacher week view is missing the published classes")
    soft.check({s["course_id"] for s in week} == {w.course}, "teacher week view names the wrong course")
    soft.check({s["day_of_week"] for s in week} >= set(range(1, 7)), f"teacher week view lacks a weekday: {[s['day_of_week'] for s in week]}")
    mine = [e for e in _ok(c.get(f"{w.base}/pilot/events", headers=w.asha)) if e["kind"] == "class"]
    soft.check(mine and all(e["title"] == w.course_title for e in mine), "student timetable (/pilot/events) lacks the classes")
    theirs = [e for e in _ok(c.get(f"{w.base}/pilot/events", headers=w.chitra)) if e["kind"] == "class"]
    soft.check(not theirs, "a student of another batch sees these classes")
    soft.done()


def test_catalog_course_allocated_to_a_teacher_appears_in_their_courses(e2e):
    w = _campus(e2e)
    made = _ok(w.c.post(f"{w.adm}/catalog", headers=w.admin, json={"code": f"C{w.key}"[:20], "title": f"Algorithms {w.key}", "credits": 3, "total_units": 4}))
    _ok(w.c.put(f"{w.adm}/workload/{w.teacher_id}", headers=w.admin, json={"batch_ids": [w.batch], "course_ids": [w.course, made["id"]]}))
    row = next(r for r in _ok(w.c.get(f"{w.adm}/workload", headers=w.admin)) if r["member_id"] == w.teacher_id)
    assert made["id"] in row["course_ids"]  # the admin sees the allocation as saved
    seen = [x["course_id"] for x in _ok(w.c.get(f"{w.base}/teacher/courses", headers=w.teacher))]
    assert made["id"] in seen, "admin allocated a catalog course to the teacher, but /teacher/courses does not list it"


def test_register_reaches_student_percentage_and_classes_needed(e2e):
    w, soft = _campus(e2e), Soft()
    events = _attendance(w, asha_present=6)  # Asha 6/10 = 60%: needs 3*10 - 4*6 = 6 classes in a row to reach 75%
    session = _ok(w.c.get(f"{w.base}/teacher/attendance/session", headers=w.teacher, params={"slot_id": events[9]["id"], "date": events[9]["day"].isoformat()}))
    saved = {e["student_id"]: e["status"] for e in session["entries"]}
    assert saved == {w.asha_id: "ABSENT", w.bala_id: "PRESENT"}, saved

    rows = _ok(w.c.get(f"{w.base}/student/attendance", headers=w.asha))
    if soft.check(rows, "GET /student/attendance is empty after 10 saved registers (nothing feeds the student's summary)"):
        assert [r["course_code"] for r in rows] == ["OVERALL"], rows  # registers are per batch per day, not per subject

    # the only recalculation route, run by the admin, to see whether it can ever give the right answer
    r = w.c.post(f"{w.base}/student/attendance/recalculate", headers=w.admin, json={"student_member_id": w.asha_id})
    if soft.check(r.status_code == 200, f"recalculate fails: {r.status_code} {r.text[:150]}"):
        got = r.json()
        soft.check(got["percentage"] == 60.0, f"recalculate says {got['percentage']}% for 6 of 10 present")
        soft.check(got["classes_needed_to_recover"] == 6, f"classes needed to reach 75% is {got['classes_needed_to_recover']}, should be 6")
        soft.check(got["status"] == "AT_RISK", f"60% status {got['status']}")
        after = _ok(w.c.get(f"{w.base}/student/attendance", headers=w.asha))
        soft.check(after and after[0]["percentage"] == 60.0, f"student reads {[x['percentage'] for x in after]} after recalculation")
    soft.done()


def test_lecture_log_completes_unit_and_student_sees_syllabus_and_material(e2e):
    w, soft = _campus(e2e), Soft()
    c, t = w.c, f"{w.base}/teacher"
    units = [_ok(c.post(f"{t}/courses/{w.course}/syllabus-units", headers=w.teacher, json={"title": f"Unit {n}"}))["id"] for n in (1, 2)]
    material = _ok(c.post(f"{t}/materials", headers=w.teacher, json={"course_id": w.course, "unit_id": units[0], "title": "Notes",
                                                                    "material_type": "LINK", "file_url": "https://example.com/n.pdf"}))
    log = _ok(c.post(f"{t}/lecture-logs", headers=w.teacher, json={"course_id": w.course, "batch_id": w.batch, "date": _today().isoformat(),
                                                                   "unit_id": units[0], "topic_covered": "Arrays", "mark_unit_completed": True}))
    assert log["unit_completed"] and [x["id"] for x in _ok(c.get(f"{t}/lecture-logs", headers=w.teacher))] == [log["id"]]
    mine = next(x for x in _ok(c.get(f"{t}/courses", headers=w.teacher)) if x["course_id"] == w.course)
    assert mine["syllabus_pct"] == 50

    courses = _ok(c.get(f"{w.base}/student/courses", headers=w.asha))
    row = next((x for x in courses if x["course_id"] == w.course), None)
    if not soft.check(row, "GET /student/courses does not list the batch course: nothing ever enrols a student"):
        r = c.get(f"{w.base}/student/courses/{w.course}/materials", headers=w.asha)
        soft.check(r.status_code == 200, f"student cannot open published material: {r.status_code}")
        _seed_enrolment(w, w.asha_id)
        row = next(x for x in _ok(c.get(f"{w.base}/student/courses", headers=w.asha)) if x["course_id"] == w.course)
        # touch the unit again so the counters are pushed to the (now present) enrolment
        _ok(c.post(f"{t}/syllabus-units/{units[0]}/complete", headers=w.teacher, json={"completed": True}))
        row = next(x for x in _ok(c.get(f"{w.base}/student/courses", headers=w.asha)) if x["course_id"] == w.course)
    assert row["syllabus_pct"] == 50.0, row
    got = _ok(c.get(f"{w.base}/student/courses/{w.course}/materials", headers=w.asha))
    assert [m["id"] for m in got] == [material["id"]]
    soft.done()


def test_od_approved_by_teacher_pre_tags_the_register(e2e):
    w = _campus(e2e)
    events = _timetable(w)
    target = events[-1]
    req = _ok(w.c.post(f"{w.base}/student/leave", headers=w.asha, json={"leave_type": "ON_DUTY_EVENT", "from_date": target["day"].isoformat(),
                                                                       "to_date": target["day"].isoformat(), "reason": "Symposium"}))
    queue = _ok(w.c.get(f"{w.base}/teacher/od-requests", headers=w.teacher))
    assert any(q["id"] == req["id"] and q["status"] == "PENDING" for q in queue), queue
    _ok(w.c.post(f"{w.base}/teacher/od-requests/{req['id']}/approve", headers=w.teacher, json={}))
    assert _ok(w.c.get(f"{w.base}/student/leave", headers=w.asha))[0]["status"] == "APPROVED"
    roster = _ok(w.c.get(f"{w.base}/teacher/students/batch/{w.batch}", headers=w.teacher, params={"date": target["day"].isoformat()}))
    tags = {r["student_id"]: r["pre_tagged_od"] for r in roster}
    assert tags == {w.asha_id: True, w.bala_id: False}, tags
    _ok(_mark(w, target, "OD"))
    saved = _ok(w.c.get(f"{w.base}/teacher/attendance/session", headers=w.teacher, params={"slot_id": target["id"], "date": target["day"].isoformat()}))
    assert {e["student_id"]: e["status"] for e in saved["entries"]}[w.asha_id] == "OD"


# --------------------------------------------------------------------------- chain 4


def test_assignment_submit_grade_and_score(e2e):
    w, soft = _campus(e2e), Soft()
    c, t = w.c, f"{w.base}/teacher"
    a = _ok(c.post(f"{t}/assignments", headers=w.teacher, json={"course_id": w.course, "title": "Lab 1", "max_marks": 20,
                                                                "due_at": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()}))
    assert any(x["id"] == a["id"] for x in _ok(c.get(f"{w.base}/student/assignments", headers=w.asha)))
    submit = f"{w.base}/student/assignments/{a['id']}/submit"
    first = c.post(submit, headers=w.asha, json={"student_note": "done"})
    if not soft.check(first.status_code == 201, f"student cannot submit an assignment of their own batch: {first.status_code} {first.text[:150]}"):
        _seed_enrolment(w, w.asha_id)
        _ok(c.post(submit, headers=w.asha, json={"student_note": "done"}))
    grade = f"{t}/assignments/{a['id']}/submissions/{w.asha_id}/grade"
    for bad in (-1, 20.5):
        r = c.post(grade, headers=w.teacher, json={"marks_obtained": bad})
        assert r.status_code == 422, f"marks {bad} accepted: {r.status_code}"
    _ok(c.post(grade, headers=w.teacher, json={"marks_obtained": 17, "feedback": "Good"}))
    row = next(x for x in _ok(c.get(f"{w.base}/student/assignments", headers=w.asha)) if x["id"] == a["id"])
    assert row["submission"]["status"] == "GRADED" and row["submission"]["marks_obtained"] == 17, row
    soft.done()


def _exam_setup(w):
    """Cycle, one paper for each batch and an invigilation duty, all by the admin."""
    c, day = w.c, _today() + timedelta(days=7)
    cycle = _ok(c.post(f"{w.adm}/exam-cycles", headers=w.admin, json={"name": f"End Sem {w.key}", "academic_year": "2026-27",
        "starts_on": (_today() + timedelta(days=5)).isoformat(), "ends_on": (_today() + timedelta(days=20)).isoformat(), "status": "SCHEDULED"}))["id"]
    paper = _ok(c.post(f"{w.adm}/exam-papers", headers=w.admin, json={"exam_cycle_id": cycle, "course_id": w.course, "batch_id": w.batch,
        "exam_date": day.isoformat(), "start_time": "10:00", "end_time": "12:00", "hall": f"H1-{w.key}", "max_marks": 100, "pass_marks": 40}))
    _ok(c.post(f"{w.adm}/exam-papers/{paper['id']}/invigilators", headers=w.admin, json={"member_id": w.teacher_id}))
    return cycle, paper, day


def test_exam_slot_invigilation_and_student_schedule(e2e):
    w = _campus(e2e)
    cycle, paper, day = _exam_setup(w)
    duty = _ok(w.c.get(f"{w.base}/teacher/invigilation", headers=w.teacher))
    assert len(duty) == 1 and duty[0]["hall"] == f"H1-{w.key}", duty
    assert _ok(w.c.get(f"{w.base}/teacher/invigilation", headers=w.teacher2)) == []
    slot = {"exam_cycle_id": cycle, "course_id": w.course, "batch_id": w.batch, "exam_date": day.isoformat(), "start_time": "14:00",
            "end_time": "16:00", "hall_no": "H9", "invigilator_member_id": w.teacher_id}
    _ok(w.c.post(f"{w.adm}/exam-slots", headers=w.admin, json=slot))
    assert w.c.post(f"{w.adm}/exam-slots", headers=w.admin, json={**slot, "batch_id": w.other_batch}).status_code == 409
    mine = _ok(w.c.get(f"{w.base}/student/exams", headers=w.asha))
    assert [(m["date"], m["start_time"], m["hall_no"]) for m in mine] == [(day.isoformat(), "10:00", f"H1-{w.key}")], mine


def test_hall_ticket_is_gated_by_attendance_and_dues(e2e):
    w, soft = _campus(e2e), Soft()
    c = w.c
    _attendance(w, asha_present=6)
    cycle, paper, _day = _exam_setup(w)
    invoice = _ok(c.post(f"{w.base}/finance/invoices/adhoc", headers=w.finance, json={"student_member_id": w.asha_id, "academic_year": "2026-27",
        "line_items": [{"name": "Exam fee", "amount": 500}], "due_date": (_today() + timedelta(days=10)).isoformat()}))
    invoice_id = invoice.get("id") or invoice.get("invoice_id")
    ticket = f"{w.base}/student/hall-ticket/{cycle}"
    pdf = f"{w.base}/exams/{paper['exam_id']}/hall-tickets/me/pdf"  # the button on /student/exams downloads this

    got = _ok(c.get(ticket, headers=w.asha))
    assert got["is_eligible"] is False and got["finance_balance_due"] == 500, got
    reasons = " | ".join(got["block_reasons"])
    assert "60" in reasons and "500" in reasons, reasons
    r = c.get(pdf, headers=w.asha)
    soft.check(r.status_code in (403, 409), f"BLOCKED student (60% attendance, 500 due) still downloads the hall ticket PDF: {r.status_code}")

    _ok(c.post(f"{w.adm}/condonations", headers=w.admin, json={"student_member_id": w.asha_id, "exam_cycle_id": cycle,
                                                              "reason_type": "MEDICAL", "reason": "Certificate on file"}))
    got = _ok(c.get(ticket, headers=w.asha))
    assert got["is_eligible"] is False and len(got["block_reasons"]) == 1 and "dues" in got["block_reasons"][0], got

    receipt = _ok(c.post(f"{w.base}/finance/payments", headers=w.finance, json={"student_member_id": w.asha_id, "payment_mode": "CASH",
                                                                               "invoice_allocations": [{"invoiceId": invoice_id, "amount": 500}]}))
    assert receipt, receipt
    got = _ok(c.get(ticket, headers=w.asha))
    assert got["is_eligible"] is True and got["block_reasons"] == [], got
    r = c.get(pdf, headers=w.asha)
    soft.check(r.status_code == 200 and r.content[:4] == b"%PDF", f"cleared student cannot download the hall ticket: {r.status_code} {r.text[:200]}")
    soft.done()


def test_marks_lock_moderation_publish_results_and_reevaluation(e2e):
    w, soft = _campus(e2e), Soft()
    c, t = w.c, f"{w.base}/teacher"
    cycle, paper, _day = _exam_setup(w)
    if not _ok(c.get(f"{w.adm}/grading-scale", headers=w.admin)):
        raise AssertionError("provisioning left no grading scale")
    sheet = f"{t}/exam-papers/{paper['id']}/sheet"
    legacy = f"{w.base}/exams/{paper['exam_id']}/papers/{paper['id']}/marks"
    entries = [{"member_id": w.asha_id, "marks": 82}, {"member_id": w.bala_id, "marks": 30}]

    assert c.put(sheet, headers=w.teacher, json={"entries": [{"member_id": w.asha_id, "marks": 101}]}).status_code == 422
    _ok(c.put(sheet, headers=w.teacher, json={"entries": entries[:1], "submit": False}))
    draft = {r["member_id"]: r["marks"] for r in _ok(c.get(sheet, headers=w.teacher))["rows"]}
    assert draft == {w.asha_id: 82, w.bala_id: None}, draft
    assert _ok(c.put(sheet, headers=w.teacher, json={"entries": entries, "submit": True}))["paper"]["locked"] is True
    assert c.put(sheet, headers=w.teacher, json={"entries": entries}).status_code == 409
    assert c.put(legacy, headers=w.teacher, json={"entries": entries}).status_code == 409
    assert c.post(f"{t}/exam-papers/{paper['id']}/unlock", headers=w.teacher).status_code == 403
    assert c.post(f"{w.adm}/marks-sheets/{paper['id']}/unlock", headers=w.teacher, json={"reason": "please reopen"}).status_code == 403

    _ok(c.post(f"{w.adm}/marks-sheets/{paper['id']}/unlock", headers=w.admin, json={"reason": "Totalling error"}))
    _ok(c.put(sheet, headers=w.teacher, json={"entries": entries, "submit": True}))
    _ok(c.post(f"{w.adm}/marks-sheets/{paper['id']}/approve", headers=w.admin))
    assert _ok(c.get(f"{w.base}/student/results", headers=w.asha)) == [], "results visible before publish"
    assert c.get(f"{w.base}/exams/{paper['exam_id']}/results/me", headers=w.asha).status_code == 404
    _ok(c.post(f"{w.adm}/exam-cycles/{cycle}/publish", headers=w.admin))

    def result():
        rows = _ok(c.get(f"{w.base}/student/results", headers=w.asha))
        assert len(rows) == 1, rows
        return rows[0]

    before = result()
    subject = before["subjects"][0]
    assert subject["marks"] == 82 and subject["grade"] and subject["passed"], subject
    assert before["sgpa"] == subject["grade_point"] > 0 and before["cgpa"] == before["sgpa"], before
    mine = _ok(c.get(f"{w.base}/exams/{paper['exam_id']}/results/me", headers=w.asha))
    assert "82" in str(mine), mine
    card = _ok(c.get(f"{w.base}/pilot/report-cards/{w.asha_id}", headers=w.asha))
    soft.check(any(w.course_title in row["subject"] and row["score"] == 82 for row in card["rows"]), f"report card lacks the exam row: {card['rows']}")
    soft.check(c.get(f"{w.base}/pilot/report-cards/{w.asha_id}", headers=w.bala).status_code == 404, "another student reads the report card")

    ask = _ok(c.post(f"{w.base}/student/reevaluation-requests", headers=w.asha, json={"exam_id": paper["exam_id"], "subject": w.course_title, "reason": "Question 4 unmarked"}))
    queue = _ok(c.get(f"{t}/reevaluations", headers=w.teacher))
    assert any(q["id"] == ask["id"] and q["original_marks"] == 82 for q in queue), queue
    assert c.post(f"{t}/reevaluations/{ask['id']}/review", headers=w.teacher2, json={"outcome": "revise", "revised_marks": 99, "remark": "x"}).status_code == 404
    _ok(c.post(f"{t}/reevaluations/{ask['id']}/review", headers=w.teacher, json={"outcome": "revise", "revised_marks": 92, "remark": "Q4 added"}))
    _ok(c.post(f"{w.adm}/reevaluations/{ask['id']}/finalize", headers=w.admin, json={}))
    soft.check(result()["subjects"][0]["marks"] == 92, "finalised re-evaluation did not reach the student's result")
    seen = _ok(c.get(f"{w.base}/student/reevaluation-requests", headers=w.asha))
    soft.check(seen and seen[0]["status"] == "COMPLETED", f"student request status: {seen}")
    soft.done()


# --------------------------------------------------------------------------- isolation


def test_teacher_of_another_batch_cannot_mark_attendance_or_enter_marks(e2e):
    w, soft = _campus(e2e), Soft()
    c, t, x = w.c, f"{w.base}/teacher", w.teacher2  # x teaches only the other batch
    events = _timetable(w)
    _cycle, paper, _day = _exam_setup(w)
    a = _ok(c.post(f"{t}/assignments", headers=w.teacher, json={"course_id": w.course, "title": "Lab 2", "max_marks": 10,
                                                                "due_at": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()}))
    _seed_enrolment(w, w.asha_id)
    _ok(c.post(f"{w.base}/student/assignments/{a['id']}/submit", headers=w.asha, json={"student_note": "mine"}))
    leave = _ok(c.post(f"{w.base}/student/leave", headers=w.asha, json={"leave_type": "ON_DUTY_EVENT", "from_date": _today().isoformat(),
                                                                       "to_date": _today().isoformat(), "reason": "Meet"}))
    term = _ok(c.get(f"{w.base}/academics", headers=w.admin, params={"batch_id": w.batch, "day": _today().isoformat()}))["terms"][0]["id"]
    assessment = _ok(c.post(f"{w.base}/assessments", headers=w.teacher, json={"batch_id": w.batch, "term_id": term, "title": "Quiz", "max_score": 10}))

    one = [{"member_id": w.asha_id, "marks": 1}]
    due = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    attempts = [
        ("teacher register", "post", f"{t}/attendance/submit", {"session_id": events[0]["id"], "entries": [{"student_id": w.asha_id, "status": "ABSENT"}, {"student_id": w.bala_id, "status": "ABSENT"}]}),
        ("PUT /attendance", "put", f"{w.base}/attendance", {"batch_id": w.batch, "day": _today().isoformat(), "entries": [{"member_id": w.asha_id, "status": "absent"}]}),
        ("teacher marks sheet", "put", f"{t}/exam-papers/{paper['id']}/sheet", {"entries": one}),
        ("exam paper marks", "put", f"{w.base}/exams/{paper['exam_id']}/papers/{paper['id']}/marks", {"entries": one}),
        ("assessment scores", "put", f"{w.base}/assessments/{assessment['id']}/scores", {"entries": [{"member_id": w.asha_id, "score": 1}]}),
        ("teacher assignment grade", "post", f"{t}/assignments/{a['id']}/submissions/{w.asha_id}/grade", {"marks_obtained": 1}),
        ("student-router assignment grade", "post", f"{w.base}/student/assignments/{a['id']}/grade?student_member_id={w.asha_id}", {"marks_obtained": 1}),
        ("teacher OD approve", "post", f"{t}/od-requests/{leave['id']}/approve", {}),
        ("student-router leave review", "post", f"{w.base}/student/leave/{leave['id']}/review", {"status": "REJECTED", "review_remark": "not mine"}),
        ("campus-assignments", "post", f"{w.base}/campus-assignments", {"course_id": w.course, "title": "Foreign", "due_at": due, "max_marks": 10}),
    ]
    for name, method, url, body in attempts:
        r = getattr(c, method)(url, headers=x, json=body)
        soft.check(r.status_code in (403, 404), f"unassigned teacher allowed: {name} -> {r.status_code} {r.text[:100]}")
    soft.done()
