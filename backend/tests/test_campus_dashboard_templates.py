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
    assert _tiles(body)["pending_leave"]["value"] == "1" and _tiles(body)["pending_leave"]["href"] == "staff"
    assert body["alerts"] == []  # waiting, but not for long: the tile already says it

    fresh.created_at = datetime.now(timezone.utc) - timedelta(days=4)
    db.commit()
    body = client.get(dash).json()
    assert [(a["key"], a["href"]) for a in body["alerts"]] == [("old_leave", "staff")]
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
