"""Phase A3: master timetable checks and publishing, course catalog, attendance and condonation, calendar,
exam schedule, invigilation, moderation, publish and re-evaluation finalization."""
import json
from datetime import date, datetime, time, timedelta, timezone

from app.models.campus_admin import CampusMasterSlot
from app.models.campus_exams import CampusExam, CampusExamMark, CampusExamPaper
from app.models.campus_operations import CampusAttendance, CampusLearningCourse, CampusTerm
from app.models.campus_pilot import CampusEvent
from app.models.campus_student import ExamCycle, ExamReevalRequest, StudentResult
from app.models.institution import InstitutionBatch, InstitutionBatchMember
from tests.test_campus_admin_a1 import ROOT, SCALE, _h, _slot, _url, world  # noqa: F401  (world is a fixture)


def _admin(client, w):
    return _h(client, w["users"]["admin"])


def _course(db, w, title="Maths", code="MA101"):
    c = CampusLearningCourse(institution_id=w["inst"].id, title=title, summary="", code=code, created_by=w["users"]["admin"].id)
    db.add(c)
    db.commit()
    return c


def _seat(db, w, *keys):
    for k in keys:
        db.add(InstitutionBatchMember(batch_id=w["batch"].id, member_id=w["members"][k].id))
    db.commit()


# ------------------------------------------------------------------ timetable
def test_live_clash_check_names_the_clash_and_writes_nothing(client, db, world):
    w, h = world, _admin(client, world)
    other = InstitutionBatch(institution_id=w["inst"].id, name="ECE-A", academic_year="2026-27")
    db.add(other)
    db.commit()
    assert client.post(_url(w, "/timetable"), headers=h, json=_slot(w)).status_code == 201
    probe = _slot(w, batch_id=other.id, room_no="R101")  # same teacher AND same room, another batch
    res = client.post(_url(w, "/timetable/check"), headers=h, json=probe).json()
    kinds = {c["kind"] for c in res["clashes"]}
    assert res["ok"] is False and kinds == {"teacher", "room"} and "CSE-A" in res["clashes"][0]["message"]
    assert client.post(_url(w, "/timetable/check"), headers=h, json=_slot(w, batch_id=other.id, room_no="R9", teacher_member_id=w["members"]["teacher2"].id)).json()["ok"] is True
    assert db.query(CampusMasterSlot).count() == 1  # checking never writes
    # the real save refuses what the check reported
    assert client.post(_url(w, "/timetable"), headers=h, json=probe).status_code == 409
    assert client.post(_url(w, "/timetable/check"), headers=h, json=_slot(w, end_time="09:00")).json()["ok"] is False


def test_teacher_and_room_views_see_every_batch(client, db, world):
    w, h = world, _admin(client, world)
    other = InstitutionBatch(institution_id=w["inst"].id, name="ECE-A", academic_year="2026-27")
    db.add(other)
    db.commit()
    client.post(_url(w, "/timetable"), headers=h, json=_slot(w, period_no=1, room_no="Lab 1"))
    client.post(_url(w, "/timetable"), headers=h, json=_slot(w, batch_id=other.id, period_no=2, start_time="11:00", end_time="11:50", room_no="Lab 1"))
    by_teacher = client.get(_url(w, f"/timetable?teacher_member_id={w['members']['teacher'].id}"), headers=h).json()
    assert len(by_teacher) == 2 and {s["batch_id"] for s in by_teacher} == {w["batch"].id, other.id}
    assert len(client.get(_url(w, "/timetable?room_no=lab 1"), headers=h).json()) == 2  # case-insensitive
    assert client.get(_url(w, "/timetable/rooms"), headers=h).json() == ["Lab 1"]


def test_publish_makes_weekly_class_events_and_skips_holidays(client, db, world):
    w, h = world, _admin(client, world)
    course = _course(db, w)
    client.post(_url(w, "/timetable"), headers=h, json=_slot(w, course_id=course.id, day_of_week=1))
    monday = date.today() + timedelta(days=(7 - date.today().weekday()) % 7 or 7)
    client.post(_url(w, "/calendar"), headers=h, json={"title": "Founders Day", "kind": "holiday", "starts_on": (monday + timedelta(days=7)).isoformat(), "ends_on": (monday + timedelta(days=7)).isoformat()})
    body = {"starts_on": monday.isoformat(), "ends_on": (monday + timedelta(days=20)).isoformat()}  # three Mondays, one a holiday
    first = client.post(_url(w, "/timetable/publish"), headers=h, json=body).json()
    assert first["created"] == 2 and first["skipped_holidays"] == 1
    events = db.query(CampusEvent).filter(CampusEvent.kind == "class").all()
    assert len(events) == 2 and {e.title for e in events} == {"Maths"} and {e.teacher_id for e in events} == {w["members"]["teacher"].id}
    again = client.post(_url(w, "/timetable/publish"), headers=h, json=body).json()
    assert again["created"] == 2 and again["replaced"] == 2
    assert db.query(CampusEvent).filter(CampusEvent.kind == "class").count() == 2  # republishing does not double
    cal = client.get(f"{ROOT}/{w['inst'].id}/pilot/events", headers=_h(client, w["users"]["student"]), params={"from": monday.isoformat(), "to": (monday + timedelta(days=21)).isoformat()})
    assert cal.status_code == 200


# -------------------------------------------------------------------- catalog
def test_catalog_crud_unique_code_and_syllabus_progress(client, db, world):
    from app.models.campus_student import CampusSyllabusUnit

    w, h = world, _admin(client, world)
    dep = client.post(_url(w, "/departments"), headers=h, json={"code": "CS", "name": "Computer Science"}).json()
    made = client.post(_url(w, "/catalog"), headers=h, json={"code": "cs101", "title": "Intro to Programming", "credits": 4, "department_id": dep["id"], "total_units": 5})
    assert made.status_code == 201 and made.json()["code"] == "CS101"
    assert client.post(_url(w, "/catalog"), headers=h, json={"code": "CS101", "title": "Other"}).status_code == 409
    assert client.post(_url(w, "/catalog"), headers=h, json={"title": "X", "department_id": 99999}).status_code == 422
    cid = made.json()["id"]
    for n, done in ((1, True), (2, True), (3, False)):
        db.add(CampusSyllabusUnit(institution_id=w["inst"].id, course_id=cid, unit_no=n, title=f"U{n}", completed_at=datetime.now(timezone.utc) if done else None))
    db.commit()
    t = w["members"]["teacher"]
    assert client.put(_url(w, f"/workload/{t.id}"), headers=h, json={"batch_ids": [], "course_ids": [cid]}).status_code == 200
    row = next(r for r in client.get(_url(w, "/syllabus-progress"), headers=h).json() if r["course_id"] == cid)
    assert (row["units_planned"], row["units_completed"], row["completion_pct"]) == (5, 2, 40.0) and len(row["faculty"]) == 1
    assert client.put(_url(w, f"/catalog/{cid}"), headers=h, json={"code": "CS101", "title": "Intro to Programming II", "credits": 3, "total_units": 4}).json()["credits"] == 3


# ------------------------------------------------- attendance and condonation
def _attend(db, w, member_key, present, total):
    for i in range(total):
        db.add(CampusAttendance(batch_id=w["batch"].id, member_id=w["members"][member_key].id, day=date.today() - timedelta(days=i), status="present" if i < present else "absent", recorded_by=w["users"]["admin"].id))
    db.commit()


def test_attendance_monitor_flags_below_threshold_and_filters(client, db, world):
    w, h = world, _admin(client, world)
    _seat(db, w, "student", "student2")
    _attend(db, w, "student", 9, 10)
    _attend(db, w, "student2", 5, 10)
    mon = client.get(_url(w, "/attendance-monitor"), headers=h).json()
    assert mon["threshold"] == 75 and mon["students"] == 2 and mon["below"] == 1
    assert mon["rows"][0]["below"] is True and mon["rows"][0]["pct"] == 50.0  # below-threshold students come first
    assert client.get(_url(w, "/attendance-monitor?batch_id=999"), headers=h).json()["students"] == 0


def test_condonation_unblocks_the_hall_ticket_and_is_logged(client, db, world):
    w, h = world, _admin(client, world)
    _seat(db, w, "student")
    _attend(db, w, "student", 5, 10)  # 50%
    cycle = ExamCycle(institution_id=w["inst"].id, name="Mid Sem", academic_year="2026-27", starts_on=date(2026, 11, 1), ends_on=date(2026, 11, 20), status="SCHEDULED")
    db.add(cycle)
    db.commit()
    student_h = _h(client, w["users"]["student"])
    ticket = lambda: client.get(f"{ROOT}/{w['inst'].id}/student/hall-ticket/{cycle.id}", headers=student_h).json()
    blocked = ticket()
    assert blocked["is_eligible"] is False and blocked["attendance_pct"] == 50.0 and any("50" in r and "below minimum" in r for r in blocked["block_reasons"])
    made = client.post(_url(w, "/condonations"), headers=h, json={"student_member_id": w["members"]["student"].id, "exam_cycle_id": cycle.id, "current_attendance_pct": 99, "reason_type": "MEDICAL", "reason": "Hospitalised, certificate on file"})
    assert made.status_code == 201 and made.json()["current_attendance_pct"] == 50.0  # the record, not the form
    cleared = ticket()
    assert cleared["is_eligible"] is True and cleared["has_condonation"] is True
    hist = client.get(_url(w, "/condonation-history"), headers=h).json()
    assert hist[0]["student"] and hist[0]["cycle"] == "Mid Sem" and hist[0]["reason"].startswith("MEDICAL:") and hist[0]["approved_by"]
    client.post(_url(w, f"/condonations/{made.json()['id']}/revoke"), headers=h)
    assert ticket()["is_eligible"] is False  # revoking puts the block back


def test_good_attendance_clears_the_hall_ticket(client, db, world):
    w = world
    _seat(db, w, "student")
    _attend(db, w, "student", 9, 10)
    cycle = ExamCycle(institution_id=w["inst"].id, name="C", academic_year="2026-27", starts_on=date(2026, 11, 1), ends_on=date(2026, 11, 20), status="SCHEDULED")
    db.add(cycle)
    db.commit()
    got = client.get(f"{ROOT}/{w['inst'].id}/student/hall-ticket/{cycle.id}", headers=_h(client, w["users"]["student"])).json()
    assert got["attendance_cleared"] is True and got["attendance_pct"] == 90.0  # lower-case statuses used to count as nobody present


# ------------------------------------------------------------- calendar, terms
def test_calendar_entries_and_terms(client, db, world):
    w, h = world, _admin(client, world)
    add = lambda **k: client.post(_url(w, "/calendar"), headers=h, json={"title": "Diwali", "kind": "holiday", "starts_on": "2026-11-08", "ends_on": "2026-11-10", **k})
    made = add()
    assert made.status_code == 201 and made.json()["ends_on"] == "2026-11-10"
    assert add(ends_on="2026-11-01").status_code == 422
    cal = client.get(_url(w, "/calendar"), headers=h).json()
    assert [e["title"] for e in cal["entries"]] == ["Diwali"]
    assert db.query(CampusEvent).filter_by(kind="holiday").one().batch_id is None  # all-campus, so teachers and students read it
    assert client.delete(_url(w, f"/calendar/{made.json()['id']}"), headers=h).status_code == 200
    assert client.get(_url(w, "/calendar"), headers=h).json()["entries"] == []
    t1 = client.post(_url(w, "/terms"), headers=h, json={"name": "Term 1", "starts_on": "2026-06-01", "ends_on": "2026-11-30"})
    assert t1.status_code == 201
    assert client.post(_url(w, "/terms"), headers=h, json={"name": "Term 2", "starts_on": "2026-11-15", "ends_on": "2027-03-31"}).status_code == 409  # overlaps
    assert client.post(_url(w, "/terms"), headers=h, json={"name": "Term 1", "starts_on": "2027-01-01", "ends_on": "2027-03-31"}).status_code == 409  # same name
    assert client.put(_url(w, f"/terms/{t1.json()['id']}"), headers=h, json={"name": "Term 1", "starts_on": "2026-06-01", "ends_on": "2026-10-31"}).status_code == 200


# ---------------------------------------------------------------- exam desk
def _cycle_via_api(client, w, h, status="SCHEDULED"):
    r = client.post(_url(w, "/exam-cycles"), headers=h, json={"name": "Mid Sem", "academic_year": "2026-27", "term_label": "Sem 1", "starts_on": "2026-11-01", "ends_on": "2026-11-20", "status": "DRAFT"})
    assert r.status_code == 201, r.text
    return r.json()


def _paper_body(cycle, course, w, **o):
    return {"exam_cycle_id": cycle["id"], "course_id": course.id, "batch_id": w["batch"].id, "exam_date": "2026-11-05", "start_time": "09:00", "end_time": "12:00", "hall": "H1", "seating_capacity": 60, **o}


def _term(db, w):
    db.add(CampusTerm(institution_id=w["inst"].id, name="Sem 1", starts_on=date(2026, 6, 1), ends_on=date(2026, 12, 1)))
    db.commit()


def test_schedule_reaches_students_and_teachers_and_checks_halls(client, db, world):
    w, h = world, _admin(client, world)
    _term(db, w)
    _seat(db, w, "student", "student2")
    course = _course(db, w)
    cycle = _cycle_via_api(client, w, h)
    body = _paper_body(cycle, course, w)
    made = client.post(_url(w, "/exam-papers"), headers=h, json=body)
    assert made.status_code == 201, made.text
    assert made.json()["students"] == 2 and made.json()["start_time"] == "09:00" and made.json()["hall"] == "H1"
    mine = client.get(f"{ROOT}/{w['inst'].id}/student/exams", headers=_h(client, w["users"]["student"])).json()
    assert len(mine) == 1 and mine[0]["hall_no"] == "H1" and mine[0]["course_code"] == "MA101" and mine[0]["start_time"] == "09:00"
    assert db.query(CampusEvent).filter_by(kind="exam").count() == 1  # on the shared calendar too
    assert len(client.get(_url(w, f"/exam-cycles/{cycle['id']}/schedule"), headers=h).json()) == 1
    # one paper per course and batch; a hall holds one session at a time; capacity must cover the batch
    assert client.post(_url(w, "/exam-papers"), headers=h, json=body).status_code == 409
    other = InstitutionBatch(institution_id=w["inst"].id, name="ECE-A", academic_year="2026-27")
    c2 = _course(db, w, "Physics", "PH101")
    db.add(other)
    db.commit()
    assert client.post(_url(w, "/exam-papers"), headers=h, json=_paper_body(cycle, c2, w, batch_id=other.id, start_time="10:00", end_time="11:00")).status_code == 409  # H1 busy
    assert client.post(_url(w, "/exam-papers"), headers=h, json=_paper_body(cycle, c2, w, start_time="11:00", end_time="13:00", hall="H2")).status_code == 409  # batch busy
    assert client.post(_url(w, "/exam-papers"), headers=h, json=_paper_body(cycle, c2, w, hall="H2", exam_date="2026-11-06", seating_capacity=1)).status_code == 409  # 2 students, 1 seat
    assert client.post(_url(w, "/exam-papers"), headers=h, json=_paper_body(cycle, c2, w, hall="H2", exam_date="2027-02-01")).status_code == 422  # outside the cycle
    ok = client.post(_url(w, "/exam-papers"), headers=h, json=_paper_body(cycle, c2, w, hall="H2", exam_date="2026-11-06"))
    assert ok.status_code == 201
    # removing a paper takes it off the student's schedule
    assert client.delete(_url(w, f"/exam-papers/{ok.json()['id']}"), headers=h).status_code == 200
    assert len(client.get(f"{ROOT}/{w['inst'].id}/student/exams", headers=_h(client, w["users"]["student"])).json()) == 1


def test_invigilator_clash_detection_and_teacher_feed(client, db, world):
    w, h = world, _admin(client, world)
    _term(db, w)
    _seat(db, w, "student")
    cycle = _cycle_via_api(client, w, h)
    other = InstitutionBatch(institution_id=w["inst"].id, name="ECE-A", academic_year="2026-27")
    db.add(other)
    db.commit()
    p1 = client.post(_url(w, "/exam-papers"), headers=h, json=_paper_body(cycle, _course(db, w), w)).json()
    p2 = client.post(_url(w, "/exam-papers"), headers=h, json=_paper_body(cycle, _course(db, w, "Physics", "PH101"), w, batch_id=other.id, hall="H2", start_time="11:00", end_time="14:00")).json()  # overlaps p1
    p3 = client.post(_url(w, "/exam-papers"), headers=h, json=_paper_body(cycle, _course(db, w, "Chem", "CH101"), w, batch_id=other.id, hall="H3", exam_date="2026-11-07")).json()
    t = w["members"]["teacher"].id
    assert client.post(_url(w, f"/exam-papers/{p1['id']}/invigilators"), headers=h, json={"member_id": t}).status_code == 201
    clash = client.post(_url(w, f"/exam-papers/{p2['id']}/invigilators"), headers=h, json={"member_id": t})
    assert clash.status_code == 409 and "already invigilating" in clash.json()["detail"]
    picker = {x["member_id"]: x for x in client.get(_url(w, f"/exam-papers/{p2['id']}/teachers"), headers=h).json()}
    assert picker[t]["free"] is False and picker[t]["busy_with"] and picker[w["members"]["teacher2"].id]["free"] is True
    assert client.post(_url(w, f"/exam-papers/{p3['id']}/invigilators"), headers=h, json={"member_id": t}).status_code == 201  # another day is fine
    assert client.post(_url(w, f"/exam-papers/{p1['id']}/invigilators"), headers=h, json={"member_id": t}).status_code == 409  # already on it
    assert client.post(_url(w, f"/exam-papers/{p1['id']}/invigilators"), headers=h, json={"member_id": w["members"]["student"].id}).status_code == 404  # a student is not a teacher
    duty = client.get(f"{ROOT}/{w['inst'].id}/teacher/invigilation", headers=_h(client, w["users"]["teacher"])).json()
    assert len(duty) == 2 and {d["hall"] for d in duty} == {"H1", "H3"}  # feeds /teacher/exams
    inv_id = client.get(_url(w, f"/exam-cycles/{cycle['id']}/schedule"), headers=h).json()[0]["invigilators"][0]["id"]
    assert client.delete(_url(w, f"/invigilators/{inv_id}"), headers=h).status_code == 200


def _published_world(client, db, w, h):
    _term(db, w)
    _seat(db, w, "student", "student2")
    cycle = _cycle_via_api(client, w, h)
    client.put(_url(w, "/grading-scale"), headers=h, json=SCALE)
    paper = client.post(_url(w, "/exam-papers"), headers=h, json=_paper_body(cycle, _course(db, w), w)).json()
    admin = w["users"]["admin"]
    db.add(CampusExamMark(paper_id=paper["id"], member_id=w["members"]["student"].id, marks=55, absent=False, graded_by=admin.id))
    db.add(CampusExamMark(paper_id=paper["id"], member_id=w["members"]["student2"].id, marks=92, absent=False, graded_by=admin.id))
    db.commit()
    return cycle, paper


def test_moderation_states_stats_approval_and_publish_gate(client, db, world):
    w, h = world, _admin(client, world)
    cycle, paper = _published_world(client, db, w, h)
    pid, cid = paper["id"], cycle["id"]
    state = lambda: client.get(_url(w, f"/exam-cycles/{cid}/moderation"), headers=h).json()["sheets"][0]["state"]
    assert state() == "DRAFT"
    assert client.post(_url(w, f"/marks-sheets/{pid}/approve"), headers=h).status_code == 409  # not locked yet
    db.get(CampusExamPaper, pid).locked_at = datetime.now(timezone.utc)
    db.commit()
    assert state() == "SUBMITTED_LOCKED"
    detail = client.get(_url(w, f"/marks-sheets/{pid}"), headers=h).json()
    assert detail["stats"]["average"] == 73.5 and detail["stats"]["pass_pct"] == 100.0 and detail["stats"]["highest"] == 92.0
    assert [b["count"] for b in detail["stats"]["distribution"]][5] == 1 and detail["stats"]["distribution"][9]["count"] == 1
    # not approved: the preview names the blocker and publishing is refused
    pre = client.get(_url(w, f"/exam-cycles/{cid}/publish-preview"), headers=h).json()
    assert pre["can_publish"] is False and any("not approved" in b for b in pre["blockers"])
    assert client.post(_url(w, f"/exam-cycles/{cid}/publish"), headers=h).status_code == 409
    assert client.post(_url(w, f"/marks-sheets/{pid}/approve"), headers=h).status_code == 200
    assert client.post(_url(w, f"/marks-sheets/{pid}/approve"), headers=h).status_code == 409
    mod = client.get(_url(w, f"/exam-cycles/{cid}/moderation"), headers=h).json()
    assert mod["all_approved"] is True and state() == "APPROVED"
    # unlocking for revision withdraws the approval
    assert client.post(_url(w, f"/marks-sheets/{pid}/unlock"), headers=h, json={"reason": "Q3 was mis-keyed"}).status_code == 200
    assert state() == "DRAFT" and client.get(_url(w, f"/exam-cycles/{cid}/moderation"), headers=h).json()["all_approved"] is False
    db.get(CampusExamPaper, pid).locked_at = datetime.now(timezone.utc)
    db.commit()
    client.post(_url(w, f"/marks-sheets/{pid}/approve"), headers=h)
    pre = client.get(_url(w, f"/exam-cycles/{cid}/publish-preview"), headers=h).json()
    assert pre["can_publish"] is True and pre["students"] == 2 and pre["approved"] == 1
    done = client.post(_url(w, f"/exam-cycles/{cid}/publish"), headers=h)
    assert done.status_code == 200 and done.json()["cycle"]["status"] == "PUBLISHED"
    mine = client.get(f"{ROOT}/{w['inst'].id}/student/results", headers=_h(client, w["users"]["student"])).json()
    assert mine and mine[0]["term_label"] == "Sem 1" and mine[0]["sgpa"] == 6.0  # 55% -> B (6)


def test_cycle_status_moves_one_step_and_never_to_published_directly(client, world):
    w, h = world, _admin(client, world)
    c = client.post(_url(w, "/exam-cycles"), headers=h, json={"name": "Final", "academic_year": "2026-27", "starts_on": "2026-12-01", "ends_on": "2026-12-20"}).json()
    body = lambda s: {"name": "Final", "academic_year": "2026-27", "starts_on": "2026-12-01", "ends_on": "2026-12-20", "status": s}
    assert client.put(_url(w, f"/exam-cycles/{c['id']}"), headers=h, json=body("MODERATION")).status_code == 409  # skips two steps
    assert client.put(_url(w, f"/exam-cycles/{c['id']}"), headers=h, json=body("SCHEDULED")).status_code == 200
    assert client.put(_url(w, f"/exam-cycles/{c['id']}"), headers=h, json=body("MARKS_COLLECTING")).status_code == 200
    assert client.put(_url(w, f"/exam-cycles/{c['id']}"), headers=h, json=body("SCHEDULED")).status_code == 200  # stepping back is allowed
    assert client.put(_url(w, f"/exam-cycles/{c['id']}"), headers=h, json=body("PUBLISHED")).status_code == 422  # only Publish Exam Results does that


def test_reevaluation_finalization_updates_the_official_result(client, db, world):
    w, h = world, _admin(client, world)
    cycle, paper = _published_world(client, db, w, h)
    db.get(CampusExamPaper, paper["id"]).locked_at = datetime.now(timezone.utc)
    db.commit()
    client.post(_url(w, f"/marks-sheets/{paper['id']}/approve"), headers=h)
    client.post(_url(w, f"/exam-cycles/{cycle['id']}/publish"), headers=h)
    s1 = w["members"]["student"]
    exam_id = db.query(CampusExam).filter_by(cycle_id=cycle["id"]).one().id
    # the student's mentor teacher must see them: seat the teacher in the batch
    _seat(db, w, "teacher")
    r = ExamReevalRequest(institution_id=w["inst"].id, student_member_id=s1.id, exam_id=exam_id, subject="Maths", reason="Q4 not marked", status="PENDING")
    db.add(r)
    db.commit()
    assert client.get(_url(w, "/reevaluations"), headers=h).json()[0]["can_finalize"] is False
    assert client.post(_url(w, f"/reevaluations/{r.id}/finalize"), headers=h, json={}).status_code == 409  # teacher has not evaluated
    review = client.post(f"{ROOT}/{w['inst'].id}/teacher/reevaluations/{r.id}/review", headers=_h(client, w["users"]["teacher"]), json={"outcome": "revise", "revised_marks": 91, "remark": "Q4 had 36 marks of working"})
    assert review.status_code == 200, review.text
    row = client.get(_url(w, "/reevaluations"), headers=h).json()[0]
    assert (row["original_marks"], row["revised_marks"], row["max_marks"], row["can_finalize"]) == (55.0, 91.0, 100.0, True)
    done = client.post(_url(w, f"/reevaluations/{r.id}/finalize"), headers=h, json={})
    assert done.status_code == 200, done.text
    assert done.json()["result"]["before"][0] == 6.0 and done.json()["result"]["after"][0] == 10.0  # B (6) becomes O (10)
    db.expire_all()
    res = db.query(StudentResult).filter_by(student_member_id=s1.id, term_label="Sem 1").one()
    assert res.sgpa == 10.0 and json.loads(res.subjects)[0]["grade"] == "O"
    assert client.post(_url(w, f"/reevaluations/{r.id}/finalize"), headers=h, json={}).status_code == 409  # already final
    assert client.get(_url(w, "/reevaluations"), headers=h).json()[0]["finalized"] is True


def test_rejecting_a_revision_restores_the_original_mark(client, db, world):
    w, h = world, _admin(client, world)
    cycle, paper = _published_world(client, db, w, h)
    s1 = w["members"]["student"]
    exam_id = db.query(CampusExam).filter_by(cycle_id=cycle["id"]).one().id
    _seat(db, w, "teacher")
    r = ExamReevalRequest(institution_id=w["inst"].id, student_member_id=s1.id, exam_id=exam_id, subject="Maths", reason="x", status="PENDING")
    db.add(r)
    db.commit()
    client.post(f"{ROOT}/{w['inst'].id}/teacher/reevaluations/{r.id}/review", headers=_h(client, w["users"]["teacher"]), json={"outcome": "revise", "revised_marks": 99, "remark": "ok"})
    assert client.post(_url(w, f"/reevaluations/{r.id}/finalize"), headers=h, json={"reject": True}).status_code == 422  # needs a remark
    out = client.post(_url(w, f"/reevaluations/{r.id}/finalize"), headers=h, json={"reject": True, "remark": "Revision not supported by the script"})
    assert out.status_code == 200 and out.json()["reeval"]["status"] == "REJECTED"
    assert db.query(CampusExamMark).filter_by(paper_id=paper["id"], member_id=s1.id).one().marks == 55


# ------------------------------------------------------------------ guards
def test_new_routes_are_admin_only(client, world):
    w = world
    reads = ["/timetable/rooms", "/catalog", "/syllabus-progress", "/attendance-monitor", "/condonation-history", "/calendar", "/reevaluations"]
    for role in ("teacher", "student", "finance"):
        h = _h(client, w["users"][role])
        for path in reads:
            assert client.get(_url(w, path), headers=h).status_code == 403, (role, path)
        assert client.post(_url(w, "/exam-papers"), headers=h, json={}).status_code in (403, 422)
        assert client.post(_url(w, "/terms"), headers=h, json={"name": "T", "starts_on": "2026-01-01", "ends_on": "2026-02-01"}).status_code == 403
        assert client.post(_url(w, "/marks-sheets/1/approve"), headers=h).status_code == 403
