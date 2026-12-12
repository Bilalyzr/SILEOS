"""Dashboard alerts and the new warden and transport figures.

Each new figure is compared with the page it summarises, and every alert is something the tiles
do not already say.
"""
from datetime import datetime, timedelta, timezone

from app.models.campus_hostel import CampusHostelPass
from tests.test_campus_service_roles import ROOT, _block, _leave_hours, _member, _route, _tiles, service_campus  # noqa: F401  (fixture)

SECTIONS = {"people", "finance", "academics", "staff", "admissions", "hostel", "transport", "exams", "reports", "overview"}


def _section(href):
    return href.split("?", 1)[0]


def _warden_pass(client, c, as_user, db):
    as_user(c["owner"])
    block = _block(client, c, None, name="Late block").json()
    base = f"{ROOT}/{c['iid']}/hostel"
    assert client.post(f"{base}/rooms/{block['rooms'][0]['id']}/allocations", json={"member_id": c["m"]["student"].id}).status_code == 201
    leaves, returns = _leave_hours()
    as_user(c["student"])
    created = client.post(f"{base}/passes", json={"reason": "Family visit", "leaves_at": leaves, "returns_at": returns})
    assert created.status_code == 201, created.text
    as_user(c["warden"])
    assert client.post(f"{base}/passes/{created.json()['id']}/approve", json={}).status_code == 200
    return base, created.json()["id"]


def test_warden_sees_who_is_out_and_who_is_late(service_campus, client, as_user, db):
    c = service_campus
    base, pass_id = _warden_pass(client, c, as_user, db)
    dash = f"{ROOT}/{c['iid']}/dashboard"
    body = client.get(dash).json()
    tiles = _tiles(body)
    # Approved, but the pass has not begun yet: nobody is out.
    assert tiles["out_now"]["value"] == "0" and tiles["overdue_returns"]["value"] == "0"
    assert body["alerts"] == []

    # Move the pass into the past: it began two days ago and was due back yesterday.
    now = datetime.now(timezone.utc)
    row = db.get(CampusHostelPass, pass_id)
    row.leaves_at, row.returns_at = now - timedelta(days=2), now - timedelta(days=1)
    db.commit()
    body = client.get(dash).json()
    tiles = _tiles(body)
    assert tiles["out_now"]["value"] == "1" and tiles["overdue_returns"]["value"] == "1"
    assert tiles["overdue_returns"]["tone"] == "red"
    approved = client.get(f"{base}/passes?status=approved").json()
    assert len([p for p in approved if not p["returned_at"]]) == 1  # the Out-passes list agrees
    assert [(a["key"], a["tone"], a["href"]) for a in body["alerts"]] == [("late_returns", "red", "hostel?tab=passes&status=approved")]
    assert "1 student" in body["alerts"][0]["text"]

    # Marking the student back clears both.
    assert client.post(f"{base}/passes/{pass_id}/return", json={}).status_code == 200
    body = client.get(dash).json()
    assert _tiles(body)["out_now"]["value"] == "0" and body["alerts"] == []


def test_transport_counts_full_routes_and_routes_without_a_driver(service_campus, client, as_user):
    c = service_campus
    as_user(c["transport"])
    base = f"{ROOT}/{c['iid']}/transport"
    first = _route(client, c, "Has driver").json()
    nameless = client.post(
        f"{base}/routes",
        json={"name": "No driver", "vehicle_number": "TN 01", "driver_name": "", "driver_phone": "", "capacity": 1,
              "stops": [{"name": "Only stop", "pickup_time": "07:00", "drop_time": "16:00"}]},
    )
    assert nameless.status_code == 201, nameless.text
    route = nameless.json()
    assert client.post(f"{base}/routes/{route['id']}/assignments", json={"member_id": c["m"]["student"].id, "stop_id": route["stops"][0]["id"]}).status_code == 201

    body = client.get(f"{ROOT}/{c['iid']}/dashboard").json()
    tiles = _tiles(body)
    routes = client.get(f"{base}/routes").json()
    assert tiles["full_routes"]["value"] == str(sum(1 for r in routes if r["occupied"] >= r["capacity"])) == "1"
    assert tiles["no_driver"]["value"] == str(sum(1 for r in routes if not r["driver_name"].strip())) == "1"
    assert tiles["full_routes"]["href"] == "transport?seats=full"
    assert [(a["key"], a["href"]) for a in body["alerts"]] == [("no_driver", "transport")]
    assert first["driver_name"] == "Ravi"
    assert tiles["routes"]["value"] == "2"  # the figures that were already there are untouched


def test_the_transport_manager_gets_no_fee_figures(service_campus, client, as_user, make_user, db):
    c = service_campus
    manager = make_user(email="svc-transport-manager@example.org")
    _member(db, manager, c["iid"], "manager")
    as_user(manager)
    body = client.get(f"{ROOT}/{c['iid']}/dashboard").json()
    assert body["role"] == "transport"
    assert not {"fees", "collection_rate", "outstanding", "overdue", "cash_to_verify"} & set(_tiles(body))
    assert all("finance" not in (t.get("href") or "") for t in body["tiles"])
    assert all("finance" not in a["href"] and "₹" not in a["text"] and "INR" not in a["text"] for a in body["alerts"])
    assert client.get(f"{ROOT}/{c['iid']}/fees/summary").status_code == 403  # the page they would link to is closed too


def test_every_alert_and_link_is_well_formed_for_every_role(service_campus, client, as_user, make_user, db):
    c = service_campus
    manager = make_user(email="svc-links-manager@example.org")
    _member(db, manager, c["iid"], "manager")
    for who in ("owner", "finance", "warden", "transport", "teacher", "student"):
        as_user(c[who])
        body = client.get(f"{ROOT}/{c['iid']}/dashboard").json()
        assert isinstance(body["alerts"], list), who
        assert len(body["alerts"]) <= 3, who
        for alert in body["alerts"]:
            assert set(alert) == {"key", "tone", "text", "href"} and alert["tone"] in ("amber", "red"), (who, alert)
            assert _section(alert["href"]) in SECTIONS, (who, alert)
        for tile in body["tiles"]:
            if tile.get("href"):
                assert _section(tile["href"]) in SECTIONS, (who, tile)


def test_owner_is_told_about_leave_that_has_waited_more_than_three_days(service_campus, client, as_user, db):
    from datetime import date

    from app.models.campus_staff import CampusLeaveRequest, CampusLeaveType

    c = service_campus
    kind = CampusLeaveType(institution_id=c["iid"], academic_year="2026-27", code="CL", name="Casual", annual_quota=10, created_by=c["owner"].id)
    db.add(kind)
    db.flush()
    fresh = CampusLeaveRequest(institution_id=c["iid"], member_id=c["m"]["teacher"].id, type_id=kind.id, starts_on=date.today(), ends_on=date.today(), days=1)
    db.add(fresh)
    db.commit()
    as_user(c["owner"])
    dash = f"{ROOT}/{c['iid']}/dashboard"
    body = client.get(dash).json()
    assert _tiles(body)["pending_leave"]["value"] == "1" and _tiles(body)["pending_leave"]["href"] == "staff?tab=approvals&lstatus=pending"
    assert body["alerts"] == []  # waiting, but not for long: the tile already says it

    fresh.created_at = datetime.now(timezone.utc) - timedelta(days=4)
    db.commit()
    body = client.get(dash).json()
    assert [(a["key"], a["href"]) for a in body["alerts"]] == [("old_leave", "staff?tab=approvals&lstatus=pending")]
    assert body["alerts"][0]["text"] == "1 leave request waiting more than 3 days"


def test_compare_adds_the_previous_period_and_changes_nothing_else(service_campus, client, as_user):
    c = service_campus
    as_user(c["owner"])
    dash = f"{ROOT}/{c['iid']}/dashboard"
    plain = client.get(dash + "?days=30").json()
    both = client.get(dash + "?days=30&compare=true").json()
    assert plain["compare"] is False and both["compare"] is True
    assert "previous" not in plain["trends"][0] and "delta" not in str(plain["tiles"])
    trend = both["trends"][0]
    assert len(trend["previous"]) == len(trend["points"])  # the two periods line up point for point
    assert trend["total"] == sum(p["value"] for p in trend["points"]) and trend["previous_total"] == 0
    # Every figure the plain dashboard showed is unchanged.
    assert [(t["key"], t["value"]) for t in plain["tiles"]] == [(t["key"], t["value"]) for t in both["tiles"]]
    # Roles without a trend are unaffected rather than refused.
    as_user(c["warden"])
    assert client.get(dash + "?compare=true").status_code == 200
    as_user(c["student"])
    assert client.get(dash + "?compare=true").status_code == 200


def test_a_custom_range_moves_every_figure_together(service_campus, client, as_user):
    from datetime import date, timedelta

    c = service_campus
    today = date.today()
    dash = f"{ROOT}/{c['iid']}/dashboard"
    as_user(c["finance"])
    start, end = today - timedelta(days=9), today - timedelta(days=3)
    body = client.get(f"{dash}?start={start}&end={end}").json()
    assert body["custom"] is True and body["days"] == 7 and (body["start"], body["end"]) == (start.isoformat(), end.isoformat())
    assert body["trends"][0]["title"] == f"Fees collected, {start.strftime('%d %b')} to {end.strftime('%d %b')}"
    assert len(body["trends"][0]["points"]) == 7  # one point a day across exactly that range
    assert body["bars"][1]["title"].startswith("Payments by method, ") and "last" not in body["bars"][1]["title"]
    # The ordinary period is untouched.
    plain = client.get(f"{dash}?days=30").json()
    assert "custom" not in plain and plain["trends"][0]["title"] == "Fees collected, last 30 days"


def test_a_custom_range_is_checked(service_campus, client, as_user):
    from datetime import date, timedelta

    c = service_campus
    today = date.today()
    dash = f"{ROOT}/{c['iid']}/dashboard"
    as_user(c["owner"])
    assert client.get(f"{dash}?start={today}").status_code == 422  # one end only
    assert client.get(f"{dash}?start={today}&end={today - timedelta(days=1)}").status_code == 422
    assert client.get(f"{dash}?start={today}&end={today + timedelta(days=1)}").status_code == 422
    assert client.get(f"{dash}?start={today - timedelta(days=366)}&end={today}").status_code == 422  # 367 days
    assert client.get(f"{dash}?start={today - timedelta(days=365)}&end={today}").status_code == 200  # 366 days
    assert client.get(f"{dash}?start={today}&end={today}&compare=true").status_code == 200
    # Every role accepts it, and one request never leaks its window into the next.
    for who in ("finance", "warden", "transport", "teacher", "student"):
        as_user(c[who])
        assert client.get(f"{dash}?start={today - timedelta(days=13)}&end={today}").status_code == 200, who
    after = client.get(f"{dash}?days=30").json()
    assert "custom" not in after and after["days"] == 30


def _class(db, c):
    from app.models.institution import InstitutionBatch, InstitutionBatchMember

    batch = InstitutionBatch(institution_id=c["iid"], name="Grade 9A", academic_year="2026-27")
    db.add(batch)
    db.flush()
    db.add(InstitutionBatchMember(batch_id=batch.id, member_id=c["m"]["student"].id))
    db.commit()
    return batch


def test_student_sees_their_average_mark_as_the_mean_of_percentages(service_campus, client, as_user, db):
    from app.models.campus_operations import CampusAssessment, CampusScore

    c = service_campus
    batch = _class(db, c)
    as_user(c["student"])
    tiles = _tiles(client.get(f"{ROOT}/{c['iid']}/dashboard").json())
    assert tiles["average_mark"]["value"] == "—" and tiles["average_mark"]["detail"] == "No marks recorded yet"
    # 18 of 20 is 90%, 30 of 50 is 60%: the mean of the two percentages is 75, not 48 of 70.
    for title, top, got in (("Quiz", 20, 18), ("Unit test", 50, 30)):
        test = CampusAssessment(batch_id=batch.id, title=title, max_score=top, created_by=c["teacher"].id)
        db.add(test)
        db.flush()
        db.add(CampusScore(assessment_id=test.id, member_id=c["m"]["student"].id, score=got, graded_by=c["teacher"].id))
    db.commit()
    tiles = _tiles(client.get(f"{ROOT}/{c['iid']}/dashboard").json())
    assert tiles["average_mark"]["value"] == "75%" and tiles["average_mark"]["progress"] == 75
    assert tiles["average_mark"]["detail"] == "Across 2 assessments"


def test_teacher_is_told_when_a_normally_marked_batch_has_no_attendance_today(service_campus, client, as_user, db):
    from datetime import date

    from app.models.campus_operations import CampusAttendance

    c = service_campus
    batch = _class(db, c)
    today = date.today()
    as_user(c["teacher"])
    dash = f"{ROOT}/{c['iid']}/dashboard"
    for back in (1, 2, 3):
        db.add(CampusAttendance(batch_id=batch.id, member_id=c["m"]["student"].id, day=today - timedelta(days=back), status="present", recorded_by=c["teacher"].id))
    db.commit()
    alerts = client.get(dash).json()["alerts"]
    assert [(a["key"], a["href"], a["text"]) for a in alerts] == [("attendance_today", "academics", "Attendance not marked today for Grade 9A")]
    db.add(CampusAttendance(batch_id=batch.id, member_id=c["m"]["student"].id, day=today, status="present", recorded_by=c["teacher"].id))
    db.commit()
    assert client.get(dash).json()["alerts"] == []


def test_a_batch_that_is_rarely_marked_raises_no_alert(service_campus, client, as_user, db):
    from datetime import date

    from app.models.campus_operations import CampusAttendance

    c = service_campus
    batch = _class(db, c)
    db.add(CampusAttendance(batch_id=batch.id, member_id=c["m"]["student"].id, day=date.today() - timedelta(days=2), status="present", recorded_by=c["teacher"].id))
    db.commit()
    as_user(c["teacher"])
    assert client.get(f"{ROOT}/{c['iid']}/dashboard").json()["alerts"] == []


def test_platform_rollup_reports_activity_plan_requests_and_campuses_near_their_limit(service_campus, client, as_user, make_user, db):
    from app.models.institution import Institution, InstitutionPlanRequest

    c = service_campus
    root = "/api/v1/institutions/platform/rollup"
    super_user = make_user(role="camp_superadmin", email="platform-root@example.org")
    as_user(c["owner"])
    assert client.get(root).status_code == 403
    as_user(super_user)
    base = client.get(root).json()
    assert base["near_limit"] == [] and base["plan_requests"] == 0 and base["pending_invites"] == 0  # keys that were there still are
    # Six members sign in this week; one a month ago does not count.
    for who in ("owner", "finance", "warden", "transport", "teacher", "student"):
        c[who].last_login = datetime.now(timezone.utc) - timedelta(days=1)
    db.commit()
    assert client.get(root).json()["active_7d"] == 6
    c["student"].last_login = datetime.now(timezone.utc) - timedelta(days=30)
    db.commit()
    assert client.get(root).json()["active_7d"] == 5
    # A starter campus holds 100 members: at 90 it is flagged, at 89 it is not.
    campus = db.get(Institution, c["iid"])
    campus.plan = "starter"
    for i in range(83):  # 6 members already, so 89 in all
        _member(db, make_user(email=f"filler-{i}@example.org"), c["iid"], "student")
    assert client.get(root).json()["near_limit"] == []
    _member(db, make_user(email="filler-last@example.org"), c["iid"], "student")
    near = client.get(root).json()
    assert near["near_limit_count"] == 1
    assert (near["near_limit"][0]["id"], near["near_limit"][0]["members"], near["near_limit"][0]["limit"], near["near_limit"][0]["rate"]) == (c["iid"], 90, 100, 90)
    db.add(InstitutionPlanRequest(institution_id=c["iid"], requested_by=c["owner"].id, plan="campus"))
    db.commit()
    assert client.get(root).json()["plan_requests"] == 1
