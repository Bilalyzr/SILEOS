"""Hostel domain (H1): beds, gender policy, transfers, clearance, gate passes, roll call, mess, complaints."""
import importlib.util
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine, inspect, text

from app.models.campus_operations import ParentLinkRequest
from app.models.institution import InstitutionMember

ROOT = "/api/v1/institutions"


def _load(name, filename):
    versions = Path(__file__).parents[1] / "alembic/versions"
    spec = importlib.util.spec_from_file_location(name, versions / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_migration_0057_backfills_beds_for_a_database_that_already_has_allocations():
    m42, m57 = _load("m42", "0042_campus_hostel.py"), _load("m57", "0057_hostel_domain.py")
    engine = create_engine("sqlite://")
    with engine.begin() as c:
        for name in ("institutions", "users", "tuition_fee_plans", "tuition_fee_assignments"):
            c.exec_driver_sql(f"CREATE TABLE {name} (id INTEGER PRIMARY KEY)")
        c.exec_driver_sql("CREATE TABLE institution_members (id INTEGER PRIMARY KEY)")
        m42.op = Operations(MigrationContext.configure(c))
        m42.upgrade()
        c.exec_driver_sql("INSERT INTO institutions (id) VALUES (1)")
        c.exec_driver_sql("INSERT INTO users (id) VALUES (1)")
        for member in (1, 2, 3):
            c.exec_driver_sql(f"INSERT INTO institution_members (id) VALUES ({member})")
        c.exec_driver_sql("INSERT INTO campus_hostel_blocks (id, institution_id, name, created_by) VALUES (1, 1, 'A', 1)")
        c.exec_driver_sql("INSERT INTO campus_hostel_rooms (id, block_id, number, capacity) VALUES (1, 1, '101', 2), (2, 1, '102', 1)")
        c.exec_driver_sql(
            "INSERT INTO campus_hostel_allocations (id, institution_id, room_id, member_id, status, checked_in_on, created_by)"
            " VALUES (1, 1, 1, 1, 'active', '2026-01-01', 1), (2, 1, 1, 2, 'active', '2026-01-01', 1), (3, 1, 2, 3, 'ended', '2026-01-01', 1)"
        )
        m57.op = Operations(MigrationContext.configure(c))
        m57.upgrade()
        beds = c.execute(text("SELECT room_id, bed_code, status, current_member_id FROM campus_hostel_beds ORDER BY id")).fetchall()
        assert [(b[0], b[1]) for b in beds] == [(1, "B1"), (1, "B2"), (2, "B1")]
        assert [b[2] for b in beds] == ["occupied", "occupied", "available"]
        attached = c.execute(text("SELECT id, bed_id FROM campus_hostel_allocations ORDER BY id")).fetchall()
        assert attached[0][1] and attached[1][1] and attached[0][1] != attached[1][1] and attached[2][1] is None
        # the database itself refuses a second active allocation on one bed
        with pytest.raises(Exception):
            c.exec_driver_sql(
                "INSERT INTO campus_hostel_allocations (institution_id, room_id, member_id, status, checked_in_on, created_by, bed_id)"
                f" VALUES (1, 1, 3, 'active', '2026-01-02', 1, {attached[0][1]})"
            )


# ------------------------------------------------------------------ fixtures

from app.models.campus_hostel import (  # noqa: E402
    CampusHostelAllocation,
    CampusHostelBed,
    CampusHostelPass,
    CampusHostelTransfer,
)
from sqlalchemy.exc import IntegrityError  # noqa: E402


@pytest.fixture
def campus(client, as_user, make_user, db):
    owner = make_user(role="instructor", email="h1-owner@example.org")
    as_user(owner)
    iid = client.post(ROOT, json={"name": "H1 College", "academic_year": "2026-27", "timezone": "Asia/Kolkata"}).json()["id"]
    people = {"warden": make_user(role="instructor", email="h1-warden@example.org"), "finance": make_user(role="instructor", email="h1-finance@example.org"), "other_warden": make_user(role="instructor", email="h1-warden2@example.org")}
    students = [make_user(email=f"h1-student-{n}@example.org") for n in range(5)]
    parent = make_user(role="parent", email="h1-parent@example.org")
    members = {}
    for account, role in [(people["warden"], "warden"), (people["finance"], "finance"), (people["other_warden"], "warden")] + [(s, "student") for s in students]:
        member = InstitutionMember(institution_id=iid, user_id=account.id, role=role, status="active", department="")
        db.add(member)
        db.flush()
        members[account.id] = member
    db.add(ParentLinkRequest(parent_user_id=parent.id, student_user_id=students[0].id, status="approved"))
    db.commit()
    return SimpleNamespace(
        owner=owner, warden=people["warden"], finance=people["finance"], other_warden=people["other_warden"], students=students, parent=parent, iid=iid,
        warden_member=members[people["warden"].id], other_warden_member=members[people["other_warden"].id], finance_member=members[people["finance"].id],
        sm=[members[s.id] for s in students], base=f"{ROOT}/{iid}/hostel",
    )


def make_block(client, c, name="Block A", gender="any", fee="24000.00", rooms=None, warden=True):
    rooms = rooms or [{"number": "101", "floor": "1", "room_type": "double", "capacity": 2}, {"number": "102", "floor": "1", "room_type": "single", "capacity": 1}]
    out = client.post(f"{c.base}/blocks", json={"name": name, "gender": gender, "fee_amount": fee, "warden_member_id": c.warden_member.id if warden else None, "rooms": rooms, "curfew_time": "21:30", "total_floors": 3})
    assert out.status_code == 201, out.text
    return out.json()


def put(client, c, room, student_index, **extra):
    return client.post(f"{c.base}/rooms/{room}/allocations", json={"member_id": c.sm[student_index].id, **extra})


def future(hours=2, length=6):
    start = datetime.now(timezone.utc) + timedelta(hours=hours)
    return start.isoformat(), (start + timedelta(hours=length)).isoformat()


# -------------------------------------------------------- beds and allocation


def test_a_block_comes_with_beds_and_the_new_fields(client, campus):
    block = make_block(client, campus, rooms=[{"number": "101", "capacity": 3, "ac_type": "ac", "amenities": ["wifi", "fan"]}])
    room = block["rooms"][0]
    assert [b["bed_code"] for b in room["beds"]] == ["B1", "B2", "B3"] and {b["status"] for b in room["beds"]} == {"available"}
    assert room["ac_type"] == "ac" and room["amenities"] == ["wifi", "fan"]
    assert block["gender_type"] == "COED" and block["curfew_time"] == "21:30" and block["total_floors"] == 3
    assert client.post(f"{campus.base}/blocks", json={"name": "Bad", "curfew_time": "25:99"}).status_code == 422


def test_a_bed_cannot_be_double_booked_in_the_app_or_the_database(client, campus, db):
    block = make_block(client, campus)
    room = block["rooms"][0]
    first = put(client, campus, room["id"], 0)
    assert first.status_code == 201 and first.json()["bed_code"] == "B1" and first.json()["status"] == "active"
    bed_id = first.json()["bed_id"]
    taken = put(client, campus, room["id"], 1, bed_id=bed_id)
    assert taken.status_code == 409 and "not available" in taken.json()["detail"]
    assert put(client, campus, room["id"], 0).status_code == 409  # one bed per student
    second = put(client, campus, room["id"], 1)
    assert second.json()["bed_code"] == "B2"
    # Even a writer that skips the service cannot create a second active allocation on the bed.
    db.add(CampusHostelAllocation(institution_id=campus.iid, room_id=room["id"], bed_id=bed_id, member_id=campus.sm[2].id, status="active", checked_in_on=date.today(), created_by=campus.owner.id))
    with pytest.raises(IntegrityError):
        db.flush()
    db.rollback()


def test_shrinking_and_growing_a_room_keeps_beds_in_step(client, campus):
    block = make_block(client, campus, rooms=[{"number": "101", "capacity": 3}])
    room = block["rooms"][0]
    put(client, campus, room["id"], 0)
    grown = client.put(f"{campus.base}/blocks/{block['id']}/rooms", json={"rooms": [{"number": "101", "capacity": 4}]}).json()
    assert len(grown["rooms"][0]["beds"]) == 4
    shrunk = client.put(f"{campus.base}/blocks/{block['id']}/rooms", json={"rooms": [{"number": "101", "capacity": 1}]}).json()
    beds = shrunk["rooms"][0]["beds"]
    assert len(beds) == 1 and beds[0]["status"] == "occupied"  # the occupied bed is the one that stays


# ------------------------------------------------------------- gender policy


def test_block_gender_policy(client, campus):
    boys = make_block(client, campus, "Boys", gender="male")["rooms"][0]["id"]
    girls = make_block(client, campus, "Girls", gender="female")["rooms"][0]["id"]
    staff = make_block(client, campus, "Staff", gender="staff")["rooms"][0]["id"]
    coed = make_block(client, campus, "Coed", gender="any")["rooms"][0]["id"]
    unknown = put(client, campus, boys, 0)
    assert unknown.status_code == 422 and "gender" in unknown.json()["detail"]  # unknown is refused, never silently allowed
    assert put(client, campus, boys, 0, gender="female").status_code == 409  # does not match, and the refused attempt records nothing
    assert put(client, campus, girls, 0).status_code == 422  # still unknown
    assert client.put(f"{campus.base}/residents/{campus.sm[0].id}/gender", json={"gender": "female"}).json()["gender"] == "female"
    assert put(client, campus, girls, 0).status_code == 201
    assert put(client, campus, boys, 1, gender="male").status_code == 201
    assert put(client, campus, staff, 2, gender="male").status_code == 409
    assert put(client, campus, coed, 2).status_code == 201  # coed needs no gender on file
    assert client.put(f"{campus.base}/residents/{campus.sm[3].id}/gender", json={"gender": "male"}).json()["gender"] == "male"


def test_changing_a_block_policy_cannot_strand_current_residents(client, campus):
    block = make_block(client, campus, "Mixed", gender="any")
    put(client, campus, block["rooms"][0]["id"], 0, gender="female")
    wrong = client.patch(f"{campus.base}/blocks/{block['id']}", json={"gender": "male"})
    assert wrong.status_code == 409
    assert client.patch(f"{campus.base}/blocks/{block['id']}", json={"gender": "female"}).status_code == 200


# ------------------------------------------------------------------ transfer


def test_transfer_is_atomic_and_logged(client, campus, db):
    a = make_block(client, campus, "A", rooms=[{"number": "101", "capacity": 1}])
    b = make_block(client, campus, "B", rooms=[{"number": "201", "capacity": 1}])
    allocation = put(client, campus, a["rooms"][0]["id"], 0).json()
    other = put(client, campus, b["rooms"][0]["id"], 1)
    assert other.status_code == 201
    # The target is full: nothing changes.
    refused = client.post(f"{campus.base}/allocations/{allocation['id']}/transfer", json={"room_id": b["rooms"][0]["id"], "reason": "noise"})
    assert refused.status_code == 409
    assert db.get(CampusHostelAllocation, allocation["id"]).status == "active"
    assert db.query(CampusHostelBed).filter_by(id=allocation["bed_id"]).one().status == "occupied"
    # Free the target and move.
    client.put(f"{campus.base}/blocks/{b['id']}/rooms", json={"rooms": [{"number": "201", "capacity": 2}]})
    moved = client.post(f"{campus.base}/allocations/{allocation['id']}/transfer", json={"room_id": b["rooms"][0]["id"], "reason": "Closer to lab"})
    assert moved.status_code == 200, moved.text
    new = moved.json()
    assert new["block_name"] == "B" and new["status"] == "active" and new["fee_assignment_id"] == allocation["fee_assignment_id"]
    db.expire_all()
    assert db.get(CampusHostelAllocation, allocation["id"]).status == "transferred"
    assert db.get(CampusHostelBed, allocation["bed_id"]).status == "available" and db.get(CampusHostelBed, allocation["bed_id"]).current_member_id is None
    assert db.get(CampusHostelBed, new["bed_id"]).status == "occupied"
    history = client.get(f"{campus.base}/transfers", params={"member_id": campus.sm[0].id}).json()
    assert len(history) == 1 and history[0]["reason"] == "Closer to lab" and history[0]["from_allocation_id"] == allocation["id"] and history[0]["to_allocation_id"] == new["id"]
    assert db.query(CampusHostelAllocation).filter_by(member_id=campus.sm[0].id, status="active").count() == 1
    assert client.post(f"{campus.base}/allocations/{allocation['id']}/transfer", json={"room_id": b["rooms"][0]["id"]}).status_code == 409  # already transferred


def test_transfer_respects_gender_policy(client, campus):
    coed = make_block(client, campus, "Coed", rooms=[{"number": "1", "capacity": 1}])
    girls = make_block(client, campus, "Girls", gender="female", rooms=[{"number": "2", "capacity": 1}])
    allocation = put(client, campus, coed["rooms"][0]["id"], 0, gender="male").json()
    refused = client.post(f"{campus.base}/allocations/{allocation['id']}/transfer", json={"room_id": girls["rooms"][0]["id"]})
    assert refused.status_code == 409


# --------------------------------------------------------- clearance, vacate


def test_checkout_needs_the_checklist_and_finance_clearance(client, campus, db, monkeypatch):
    from app.services import campus_hostel as hostel

    block = make_block(client, campus)
    allocation = put(client, campus, block["rooms"][0]["id"], 0).json()
    out = f"{campus.base}/allocations/{allocation['id']}"
    blocked = client.post(f"{out}/checkout")
    assert blocked.status_code == 409 and "key" in blocked.json()["detail"] and "inspected" in blocked.json()["detail"]
    assert "due" in blocked.json()["detail"]  # the 24000 hostel fee is unpaid: Finance says so, computed on the server
    saved = client.put(f"{out}/clearance", json={"key_returned": True, "room_inspected": True, "damage_charges": "500", "damage_settled": False, "finance_dues_cleared": True}) 
    assert saved.status_code == 422  # the client cannot assert dues are cleared: unknown field
    saved = client.put(f"{out}/clearance", json={"key_returned": True, "room_inspected": True, "damage_charges": "500"}).json()
    assert saved["ready"] is False and saved["finance_dues_cleared"] is False and saved["dues_balance"] == 24000.0
    assert any("Damage" in b for b in saved["blockers"]) and any("Finance" in b for b in saved["blockers"])
    # Finance reads, nothing is written to the ledger.
    from app.models.tuition import TuitionLedgerEntry

    ledger_before = db.query(TuitionLedgerEntry).count()
    monkeypatch.setattr(hostel, "fee_dues", lambda *a, **k: hostel.ZERO)  # Finance now shows nothing due
    cleared = client.put(f"{out}/clearance", json={"key_returned": True, "room_inspected": True, "damage_charges": "500", "damage_settled": True}).json()
    assert cleared["ready"] is True and cleared["finance_dues_cleared"] is True
    done = client.post(f"{out}/checkout")
    assert done.status_code == 200 and done.json()["status"] == "vacated" and done.json()["checked_out_on"]
    assert db.query(TuitionLedgerEntry).count() == ledger_before
    db.expire_all()
    assert db.get(CampusHostelBed, allocation["bed_id"]).status == "available"
    assert client.get(f"{out}/clearance").json()["vacated_at"]
    assert client.post(f"{out}/checkout").status_code == 409
    # The bed can be given to someone else.
    assert put(client, campus, block["rooms"][0]["id"], 1).json()["bed_code"] == "B1"


def test_a_student_out_on_a_gate_pass_cannot_be_vacated(client, campus, as_user, monkeypatch):
    from app.services import campus_hostel as hostel

    monkeypatch.setattr(hostel, "fee_dues", lambda *a, **k: hostel.ZERO)
    block = make_block(client, campus)
    allocation = put(client, campus, block["rooms"][0]["id"], 0).json()
    leaves, returns = future()
    as_user(campus.students[0])
    pass_id = client.post(f"{campus.base}/passes", json={"reason": "Home", "kind": "day_outing", "leaves_at": leaves, "returns_at": returns}).json()["id"]
    as_user(campus.owner)
    client.post(f"{campus.base}/passes/{pass_id}/approve", json={})
    client.post(f"{campus.base}/passes/{pass_id}/check-out")
    client.put(f"{campus.base}/allocations/{allocation['id']}/clearance", json={"key_returned": True, "room_inspected": True})
    refused = client.post(f"{campus.base}/allocations/{allocation['id']}/checkout")
    assert refused.status_code == 409 and "gate pass" in refused.json()["detail"]
    client.post(f"{campus.base}/passes/{pass_id}/check-in")
    assert client.post(f"{campus.base}/allocations/{allocation['id']}/checkout").status_code == 200


# ------------------------------------------------------------------ gate pass


def test_gate_pass_lifecycle_overdue_is_derived(client, campus, as_user, db):
    block = make_block(client, campus)
    put(client, campus, block["rooms"][0]["id"], 0)
    leaves, returns = future()
    as_user(campus.students[0])
    created = client.post(f"{campus.base}/passes", json={"reason": "Family function", "kind": "home_leave", "destination": "Madurai", "leaves_at": leaves, "returns_at": returns})
    assert created.status_code == 201 and created.json()["destination"] == "Madurai" and created.json()["guardian_verified"] is False
    pass_id = created.json()["id"]
    as_user(campus.owner)
    assert client.post(f"{campus.base}/passes/{pass_id}/check-out").status_code == 409  # not approved yet
    client.post(f"{campus.base}/passes/{pass_id}/approve", json={})
    gate = client.post(f"{campus.base}/passes/{pass_id}/check-out")
    assert gate.status_code == 409 and "guardian" in gate.json()["detail"].lower()  # home leave needs the guardian first
    assert client.post(f"{campus.base}/passes/{pass_id}/verify-guardian").json()["guardian_verified"] is True
    out = client.post(f"{campus.base}/passes/{pass_id}/check-out").json()
    assert out["status"] == "checked_out" and out["actual_out_at"] and out["is_overdue"] is False and out["approved_by"] == campus.owner.id
    assert client.post(f"{campus.base}/passes/{pass_id}/check-out").status_code == 409
    # Time passes: the stored status is still checked_out, the reported one is overdue.
    row = db.get(CampusHostelPass, pass_id)
    row.returns_at = datetime.now(timezone.utc) - timedelta(minutes=5)
    db.commit()
    listed = client.get(f"{campus.base}/passes", params={"status": "overdue"}).json()
    assert [p["id"] for p in listed] == [pass_id] and listed[0]["status"] == "overdue" and listed[0]["is_overdue"] is True
    assert client.get(f"{campus.base}/passes", params={"status": "checked_out"}).json() == []
    db.expire_all()
    assert db.get(CampusHostelPass, pass_id).status == "checked_out"
    back = client.post(f"{campus.base}/passes/{pass_id}/check-in").json()
    assert back["status"] == "checked_in" and back["actual_in_at"] and back["is_overdue"] is False
    assert client.post(f"{campus.base}/passes/{pass_id}/check-in").status_code == 409


def test_the_old_return_endpoint_still_works(client, campus, as_user):
    block = make_block(client, campus)
    put(client, campus, block["rooms"][0]["id"], 0)
    leaves, returns = future()
    as_user(campus.students[0])
    pass_id = client.post(f"{campus.base}/passes", json={"reason": "Errand", "leaves_at": leaves, "returns_at": returns}).json()["id"]
    as_user(campus.owner)
    client.post(f"{campus.base}/passes/{pass_id}/approve", json={})
    assert client.post(f"{campus.base}/passes/{pass_id}/return").json()["status"] == "returned"


# ------------------------------------------------------------------- roll call


def _approve_and_send_out(client, campus, as_user, student_index, kind="day_outing"):
    leaves, returns = future()
    as_user(campus.students[student_index])
    pass_id = client.post(f"{campus.base}/passes", json={"reason": "Outing", "kind": kind, "leaves_at": leaves, "returns_at": returns}).json()["id"]
    as_user(campus.owner)
    client.post(f"{campus.base}/passes/{pass_id}/approve", json={})
    return pass_id


def test_roll_call_marks_students_out_on_a_pass_as_on_leave(client, campus, as_user):
    block = make_block(client, campus, rooms=[{"number": "101", "capacity": 3}])
    for i in range(3):
        put(client, campus, block["rooms"][0]["id"], i)
    pass_id = _approve_and_send_out(client, campus, as_user, 0)
    session = client.post(f"{campus.base}/roll-calls", json={"block_id": block["id"], "session_type": "evening"})
    assert session.status_code == 201
    call = session.json()
    assert call["unmarked"] == 3
    # Sent out after the session is open: the sync still reaches it.
    client.post(f"{campus.base}/passes/{pass_id}/check-out")
    call = client.get(f"{campus.base}/roll-calls/{call['id']}").json()
    away = next(e for e in call["entries"] if e["member_id"] == campus.sm[0].id)
    assert away["status"] == "on_leave" and away["auto"] is True and call["unmarked"] == 2
    # The warden cannot mark a student who is out as present.
    clash = client.put(f"{campus.base}/roll-calls/{call['id']}/entries", json={"entries": [{"member_id": campus.sm[0].id, "status": "present"}]})
    assert clash.status_code == 409 and "gate pass" in clash.json()["detail"]
    assert client.post(f"{campus.base}/roll-calls/{call['id']}/lock").status_code == 409  # two still unmarked
    marked = client.put(f"{campus.base}/roll-calls/{call['id']}/entries", json={"entries": [{"member_id": campus.sm[1].id, "status": "present"}, {"member_id": campus.sm[2].id, "status": "late", "remarks": "Bus"}]})
    assert marked.status_code == 200 and marked.json()["unmarked"] == 0
    locked = client.post(f"{campus.base}/roll-calls/{call['id']}/lock").json()
    assert locked["locked"] is True and locked["locked_by"] == campus.owner.id
    assert client.put(f"{campus.base}/roll-calls/{call['id']}/entries", json={"entries": [{"member_id": campus.sm[1].id, "status": "absent"}]}).status_code == 409
    again = client.post(f"{campus.base}/roll-calls", json={"block_id": block["id"], "session_type": "evening"}).json()
    assert again["id"] == call["id"]  # one session per block, day and type
    assert client.post(f"{campus.base}/roll-calls", json={"block_id": block["id"], "session_type": "morning", "call_date": "2999-01-01"}).status_code == 422


def test_a_warden_takes_roll_only_for_its_own_block(client, campus, as_user):
    mine = make_block(client, campus, "Mine")
    other = make_block(client, campus, "Other", warden=False)
    as_user(campus.warden)
    assert client.post(f"{campus.base}/roll-calls", json={"block_id": mine["id"], "session_type": "morning"}).status_code == 201
    as_user(campus.other_warden)
    assert client.post(f"{campus.base}/roll-calls", json={"block_id": mine["id"], "session_type": "night_curfew"}).status_code == 403
    assert client.post(f"{campus.base}/roll-calls", json={"block_id": other["id"], "session_type": "night_curfew"}).status_code == 201  # no warden set: open


# ------------------------------------------------------------------------ mess


def test_mess_headcount_subtracts_students_out_and_adds_guests(client, campus, as_user, db):
    block = make_block(client, campus, rooms=[{"number": "101", "capacity": 4}])
    for i in range(4):
        put(client, campus, block["rooms"][0]["id"], i)
    for index, diet in enumerate(["veg", "veg", "non_veg"]):  # the fourth resident has no plan
        assert client.put(f"{campus.base}/mess/plans/{campus.sm[index].id}", json={"diet_type": diet}).status_code == 200
    assert client.put(f"{campus.base}/mess/plans/{campus.sm[4].id}", json={"diet_type": "veg"}).status_code == 409  # not a resident
    base = client.get(f"{campus.base}/mess/headcount").json()
    assert base["on_plan"] == 3 and base["no_plan"] == 1 and base["away"] == 0
    assert base["meals"]["lunch"]["veg"] == 2 and base["meals"]["lunch"]["non_veg"] == 1 and base["meals"]["lunch"]["total"] == 3
    pass_id = _approve_and_send_out(client, campus, as_user, 0)
    client.post(f"{campus.base}/passes/{pass_id}/check-out")
    assert client.post(f"{campus.base}/mess/guests", json={"meal": "dinner", "guests": 4, "note": "Parents' day"}).status_code == 201
    after = client.get(f"{campus.base}/mess/headcount").json()
    assert after["away"] == 1 and after["meals"]["lunch"]["veg"] == 1 and after["meals"]["lunch"]["total"] == 2
    assert after["meals"]["dinner"]["guests"] == 4 and after["meals"]["dinner"]["total"] == 6 and after["basis"] == "checked_out"
    # An overdue student is still away.
    row = db.get(CampusHostelPass, pass_id)
    row.returns_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    db.commit()
    assert client.get(f"{campus.base}/mess/headcount").json()["away"] == 1
    as_user(campus.students[1])
    assert client.get(f"{campus.base}/mess/headcount").status_code == 403


def test_menu_plan_and_rebates_are_scoped(client, campus, as_user):
    block = make_block(client, campus)
    put(client, campus, block["rooms"][0]["id"], 0)
    put(client, campus, block["rooms"][0]["id"], 1)
    days = [{"day_of_week": d, "breakfast": "Idli", "lunch": "Meals", "snacks": "Tea", "dinner": "Chapati"} for d in range(7)]
    assert client.put(f"{campus.base}/mess/menu", json={"days": days}).status_code == 200
    as_user(campus.students[0])
    menu = client.get(f"{campus.base}/mess/menu").json()
    assert len(menu) == 7 and menu[0]["lunch"] == "Meals"
    assert client.put(f"{campus.base}/mess/menu", json={"days": days}).status_code == 403
    rebate = client.post(f"{campus.base}/mess/rebates", json={"from_date": "2026-12-20", "to_date": "2026-12-25", "reason": "Home"})
    assert rebate.status_code == 201 and rebate.json()["status"] == "pending"
    assert client.post(f"{campus.base}/mess/rebates", json={"from_date": "2026-12-22", "to_date": "2026-12-23"}).status_code == 409
    assert client.post(f"{campus.base}/mess/rebates", json={"from_date": "2026-12-25", "to_date": "2026-12-20"}).status_code == 422
    assert len(client.get(f"{campus.base}/mess/rebates").json()) == 1
    assert client.get(f"{campus.base}/mess/me").json()["rebates"][0]["id"] == rebate.json()["id"]
    as_user(campus.students[1])
    assert client.get(f"{campus.base}/mess/rebates").json() == []  # another resident sees none of it
    as_user(campus.finance)
    assert len(client.get(f"{campus.base}/mess/rebates").json()) == 1  # Finance reads it
    assert client.post(f"{campus.base}/mess/rebates/{rebate.json()['id']}/approve", json={}).status_code == 403  # and cannot decide it
    as_user(campus.owner)
    client.put(f"{campus.base}/mess/rate", json={"mess_rate_per_day": "100.00"})  # rebates are priced, so approval needs a rate
    as_user(campus.warden)
    assert client.post(f"{campus.base}/mess/rebates/{rebate.json()['id']}/reject", json={}).status_code == 422
    assert client.post(f"{campus.base}/mess/rebates/{rebate.json()['id']}/approve", json={"note": "ok"}).json()["status"] == "approved"
    assert client.post(f"{campus.base}/mess/rebates/{rebate.json()['id']}/approve", json={}).status_code == 409


# ------------------------------------------------------------------ complaints


def test_complaints_sla_assignment_and_bed_maintenance(client, campus, as_user, db):
    block = make_block(client, campus, rooms=[{"number": "101", "capacity": 2}])
    room = block["rooms"][0]
    allocation = put(client, campus, room["id"], 0).json()
    as_user(campus.students[0])
    raised = client.post(f"{campus.base}/complaints", json={"category": "plumbing", "title": "Tap leaks", "priority": "critical", "room_id": 99999})
    assert raised.status_code == 201, raised.text
    complaint = raised.json()
    assert complaint["room_id"] == room["id"] and complaint["status"] == "open" and complaint["sla_breached"] is False  # room is theirs, not the one they typed
    hours = (datetime.fromisoformat(complaint["sla_due_at"]) - datetime.now(timezone.utc)).total_seconds() / 3600
    assert 3.9 < hours <= 4.0  # critical: 4 hours
    assert client.post(f"{campus.base}/complaints", json={"category": "other", "title": "Bed broken", "blocks_bed": True, "bed_id": allocation["bed_id"]}).status_code == 403
    as_user(campus.students[1])
    assert client.get(f"{campus.base}/complaints").json() == []  # another resident sees none of it
    as_user(campus.warden)
    assert len(client.get(f"{campus.base}/complaints").json()) == 1
    assert client.post(f"{campus.base}/complaints/{complaint['id']}/status", json={"status": "in_progress"}).status_code == 409  # assign first
    assert client.post(f"{campus.base}/complaints/{complaint['id']}/assign", json={"member_id": campus.sm[0].id}).status_code == 422  # a student cannot be assigned
    as_user(campus.owner)
    assigned = client.post(f"{campus.base}/complaints/{complaint['id']}/assign", json={"member_id": campus.warden_member.id}).json()
    assert assigned["status"] == "assigned" and assigned["assigned_to"] == campus.warden_member.id
    as_user(campus.other_warden)
    assert client.post(f"{campus.base}/complaints/{complaint['id']}/status", json={"status": "in_progress"}).status_code == 403
    as_user(campus.warden)
    assert client.post(f"{campus.base}/complaints/{complaint['id']}/status", json={"status": "in_progress"}).json()["status"] == "in_progress"
    assert client.post(f"{campus.base}/complaints/{complaint['id']}/status", json={"status": "resolved"}).status_code == 422  # needs a note
    done = client.post(f"{campus.base}/complaints/{complaint['id']}/status", json={"status": "resolved", "note": "Washer replaced"}).json()
    assert done["status"] == "resolved" and done["resolved_at"]
    assert client.post(f"{campus.base}/complaints/{complaint['id']}/status", json={"status": "closed"}).json()["status"] == "closed"
    # SLA breach is derived from the clock.
    from app.models.campus_hostel import CampusHostelComplaint

    late = client.post(f"{campus.base}/complaints", json={"category": "electrical", "title": "Fan dead", "priority": "high", "room_id": room["id"]}).json()
    row = db.get(CampusHostelComplaint, late["id"])
    row.sla_due_at = datetime.now(timezone.utc) - timedelta(hours=1)
    db.commit()
    assert client.get(f"{campus.base}/complaints", params={"status": "overdue"}).json()[0]["sla_breached"] is True
    # A maintenance ticket takes a free bed out of service until it is resolved.
    free_bed = next(b for b in client.get(f"{campus.base}/blocks").json()[0]["rooms"][0]["beds"] if b["status"] == "available")
    held = client.post(f"{campus.base}/complaints", json={"category": "maintenance", "title": "Broken frame", "room_id": room["id"], "bed_id": free_bed["id"], "blocks_bed": True}).json()
    db.expire_all()
    assert db.get(CampusHostelBed, free_bed["id"]).status == "maintenance" and db.get(CampusHostelBed, free_bed["id"]).maintenance_complaint_id == held["id"]
    assert put(client, campus, room["id"], 1).status_code == 409  # no usable bed left
    occupied = client.post(f"{campus.base}/complaints", json={"category": "maintenance", "title": "Bed check", "room_id": room["id"], "bed_id": allocation["bed_id"], "blocks_bed": True})
    assert occupied.status_code == 409
    client.post(f"{campus.base}/complaints/{held['id']}/assign", json={"member_id": campus.warden_member.id})
    client.post(f"{campus.base}/complaints/{held['id']}/status", json={"status": "in_progress"})
    client.post(f"{campus.base}/complaints/{held['id']}/status", json={"status": "resolved", "note": "Frame fixed"})
    db.expire_all()
    assert db.get(CampusHostelBed, free_bed["id"]).status == "available"
    assert put(client, campus, room["id"], 1).status_code == 201


# ------------------------------------------------------------------------ RBAC


def test_roles_are_scoped(client, campus, as_user):
    block = make_block(client, campus)
    allocation = put(client, campus, block["rooms"][0]["id"], 0).json()
    mine = f"{campus.base}/allocations/{allocation['id']}"
    staff_only = [
        ("post", f"{mine}/transfer", {"room_id": block["rooms"][1]["id"]}),
        ("put", f"{mine}/clearance", {}),
        ("get", f"{mine}/clearance", None),
        ("get", f"{campus.base}/transfers", None),
        ("post", f"{campus.base}/roll-calls", {"block_id": block["id"], "session_type": "morning"}),
        ("get", f"{campus.base}/mess/headcount", None),
        ("put", f"{campus.base}/mess/plans/{campus.sm[0].id}", {}),
        ("put", f"{campus.base}/residents/{campus.sm[0].id}/gender", {"gender": "male"}),
    ]
    for actor in (campus.students[0], campus.finance, campus.parent):
        as_user(actor)
        for method, url, body in staff_only:
            if actor is campus.finance and method == "get" and url.endswith("/clearance"):
                continue  # finance reads clearance on purpose: it settles the dues side of a checkout
            response = getattr(client, method)(url, **({"json": body} if body is not None else {}))
            assert response.status_code in (403, 404), (actor.user_email, method, url, response.status_code)
    as_user(campus.finance)
    assert client.get(f"{campus.base}/blocks").status_code == 200  # read-only block and fee view
    assert client.post(f"{campus.base}/rooms/{block['rooms'][1]['id']}/allocations", json={"member_id": campus.sm[1].id}).status_code == 403
    as_user(campus.parent)
    assert client.get(f"{campus.base}/mess/menu").status_code == 200
    as_user(campus.students[0])
    me = client.get(f"{campus.base}/me").json()
    assert me["resident"] is True and me["allocation"]["bed_code"] == "B1"


# --------------------------------------------------- H2 screens: directory reads


def test_clearance_shows_live_dues_before_anything_is_saved(client, campus):
    block = make_block(client, campus)
    allocation = put(client, campus, block["rooms"][0]["id"], 0).json()
    fresh = client.get(f"{campus.base}/allocations/{allocation['id']}/clearance").json()
    assert fresh["dues_balance"] == 24000.0 and fresh["finance_dues_cleared"] is False and fresh["ready"] is False
    assert any("Finance" in b for b in fresh["blockers"])


def test_candidates_exclude_housed_students_and_carry_gender(client, campus, as_user):
    block = make_block(client, campus, rooms=[{"number": "1", "capacity": 2}])
    put(client, campus, block["rooms"][0]["id"], 0, gender="male")
    as_user(campus.warden)
    names = client.get(f"{campus.base}/candidates").json()
    assert campus.sm[0].id not in [c["member_id"] for c in names] and len(names) == 4
    as_user(campus.owner)
    client.put(f"{campus.base}/residents/{campus.sm[1].id}/gender", json={"gender": "female"})
    as_user(campus.warden)
    assert next(c for c in client.get(f"{campus.base}/candidates").json() if c["member_id"] == campus.sm[1].id)["gender"] == "female"
    for actor in (campus.students[0], campus.finance, campus.parent):
        as_user(actor)
        assert client.get(f"{campus.base}/candidates").status_code in (403, 404)


def test_residents_directory_scopes_wardens_and_reports_fee_and_guardians(client, campus, as_user, db):
    mine = make_block(client, campus, "Mine")
    other = make_block(client, campus, "Other", warden=False)
    put(client, campus, mine["rooms"][0]["id"], 0)
    put(client, campus, other["rooms"][0]["id"], 1)
    client.put(f"{campus.base}/mess/plans/{campus.sm[0].id}", json={"diet_type": "non_veg"})
    everyone = client.get(f"{campus.base}/residents").json()
    assert {r["block_name"] for r in everyone} == {"Mine", "Other"}
    row = next(r for r in everyone if r["member_id"] == campus.sm[0].id)
    assert row["fee_status"] == "due" and row["fee_balance"] == 24000.0 and row["diet_type"] == "non_veg"
    assert row["bed_code"] == "B1" and row["floor"] == "1" and row["guardians"][0]["verified"] is True
    assert next(r for r in everyone if r["member_id"] == campus.sm[1].id)["guardians"] == []
    as_user(campus.warden)
    assert {r["block_name"] for r in client.get(f"{campus.base}/residents").json()} == {"Mine", "Other"}  # Other has no warden: open
    as_user(campus.other_warden)
    assert {r["block_name"] for r in client.get(f"{campus.base}/residents").json()} == {"Other"}  # not Mine: that is the first warden's
    for actor in (campus.students[0], campus.parent):
        as_user(actor)
        assert client.get(f"{campus.base}/residents").status_code in (403, 404)
    as_user(campus.finance)  # read-only fee sync is by design (see the permission map)
    assert client.get(f"{campus.base}/residents").status_code == 200


def test_archive_and_transfer_labels(client, campus, monkeypatch):
    from app.services import campus_hostel as hostel

    a = make_block(client, campus, "A", rooms=[{"number": "101", "capacity": 1}])
    b = make_block(client, campus, "B", rooms=[{"number": "201", "capacity": 1}])
    first = put(client, campus, a["rooms"][0]["id"], 0).json()
    moved = client.post(f"{campus.base}/allocations/{first['id']}/transfer", json={"room_id": b["rooms"][0]["id"], "reason": "Swap"}).json()
    history = client.get(f"{campus.base}/transfers").json()
    assert history[0]["from_label"] == "A / 101 / B1" and history[0]["to_label"] == "B / 201 / B1"
    monkeypatch.setattr(hostel, "fee_dues", lambda *a, **k: hostel.ZERO)
    client.put(f"{campus.base}/allocations/{moved['id']}/clearance", json={"key_returned": True, "room_inspected": True, "note": "Clean"})
    client.post(f"{campus.base}/allocations/{moved['id']}/checkout")
    archived = client.get(f"{campus.base}/archive").json()
    assert [r["id"] for r in archived] == [moved["id"]] and archived[0]["status"] == "vacated"
    assert archived[0]["clearance"]["key_returned"] is True and archived[0]["clearance"]["vacated_at"] and archived[0]["clearance"]["note"] == "Clean"


# ------------------------------------------------------------------- H3: roll call and gate pass screens


def test_roll_call_entries_carry_floor_and_expected_return(client, campus, as_user):
    block = make_block(client, campus, rooms=[{"number": "201", "floor": "2", "capacity": 2}])
    for i in range(2):
        put(client, campus, block["rooms"][0]["id"], i)
    pass_id = _approve_and_send_out(client, campus, as_user, 0)
    out = client.post(f"{campus.base}/passes/{pass_id}/check-out").json()
    call = client.post(f"{campus.base}/roll-calls", json={"block_id": block["id"], "session_type": "night_curfew"}).json()
    away = next(e for e in call["entries"] if e["member_id"] == campus.sm[0].id)
    home = next(e for e in call["entries"] if e["member_id"] == campus.sm[1].id)
    assert away["floor"] == "2" and away["status"] == "on_leave" and away["pass_id"] == pass_id
    assert away["expected_return_at"][:16] == out["returns_at"][:16]
    assert home["expected_return_at"] is None and home["status"] is None


def test_manual_pass_is_approved_scoped_and_needs_guardian_for_home_leave(client, campus, as_user):
    block = make_block(client, campus, rooms=[{"number": "101", "capacity": 2}])
    put(client, campus, block["rooms"][0]["id"], 0)
    leaves, returns = future()
    body = {"member_id": campus.sm[0].id, "kind": "medical", "reason": "Hospital visit", "destination": "City hospital", "leaves_at": leaves, "returns_at": returns}
    as_user(campus.warden)
    made = client.post(f"{campus.base}/passes/manual", json=body)
    assert made.status_code == 201, made.text
    row = made.json()
    assert row["status"] == "approved" and row["decision_note"] == "Issued by staff"
    assert client.post(f"{campus.base}/passes/manual", json=body).status_code == 409  # overlaps the first
    not_housed = client.post(f"{campus.base}/passes/manual", json={**body, "member_id": campus.sm[3].id})
    assert not_housed.status_code == 409
    assert client.post(f"{campus.base}/passes/{row['id']}/check-out").status_code == 200
    # a student cannot issue passes, and another warden cannot issue for this block
    as_user(campus.students[0])
    assert client.post(f"{campus.base}/passes/manual", json=body).status_code == 403
    as_user(campus.other_warden)
    assert client.post(f"{campus.base}/passes/manual", json={**body, "kind": "home_leave"}).status_code == 403
    as_user(campus.warden)
    home = client.post(f"{campus.base}/passes/manual", json={**body, "kind": "home_leave", "leaves_at": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat(), "returns_at": (datetime.now(timezone.utc) + timedelta(days=5)).isoformat()}).json()
    blocked = client.post(f"{campus.base}/passes/{home['id']}/check-out")
    assert blocked.status_code == 409 and "guardian" in blocked.json()["detail"].lower()


def test_pass_slip_and_late_return_flag(client, campus, as_user, db):
    from app.models.campus_hostel import CampusHostelPass

    block = make_block(client, campus, rooms=[{"number": "101", "floor": "1", "capacity": 2}])
    put(client, campus, block["rooms"][0]["id"], 0)
    pass_id = _approve_and_send_out(client, campus, as_user, 0)
    as_user(campus.warden)
    slip = client.get(f"{campus.base}/passes/{pass_id}/slip").json()
    assert slip["pass_code"] == f"HP-{campus.iid}-{pass_id:06d}" and slip["room_number"] == "101" and slip["block_name"] == "Block A"
    assert slip["qr"].startswith("data:image/svg+xml;base64,") and slip["institution_name"] == "H1 College"
    assert slip["guardian_name"] and "returned_late" in slip
    as_user(campus.students[0])  # the resident prints their own approved pass
    assert client.get(f"{campus.base}/passes/{pass_id}/slip").status_code == 200
    as_user(campus.students[1])  # but nobody else's
    assert client.get(f"{campus.base}/passes/{pass_id}/slip").status_code == 403
    as_user(campus.warden)
    client.post(f"{campus.base}/passes/{pass_id}/check-out")
    row = db.get(CampusHostelPass, pass_id)
    row.returns_at = datetime.now(timezone.utc) - timedelta(hours=1)
    db.commit()
    listed = next(p for p in client.get(f"{campus.base}/passes?status=overdue").json() if p["id"] == pass_id)
    assert listed["is_overdue"] and listed["status"] == "overdue" and listed["returned_late"] is False
    back = client.post(f"{campus.base}/passes/{pass_id}/check-in").json()
    assert back["status"] == "checked_in" and back["returned_late"] is True


def test_history_absences_and_dashboard_alert(client, campus, as_user):
    block = make_block(client, campus, rooms=[{"number": "101", "capacity": 3}])
    for i in range(3):
        put(client, campus, block["rooms"][0]["id"], i)
    as_user(campus.warden)
    dash = f"{ROOT}/{campus.iid}/dashboard"
    assert [a["key"] for a in client.get(dash).json()["alerts"]] == []
    call = client.post(f"{campus.base}/roll-calls", json={"block_id": block["id"], "session_type": "morning"}).json()
    marks = [(0, "present", ""), (1, "absent", "Not in room"), (2, "late", "Bus")]
    client.put(f"{campus.base}/roll-calls/{call['id']}/entries", json={"entries": [{"member_id": campus.sm[i].id, "status": s, "remarks": r} for i, s, r in marks]})
    # Open (unlocked) sessions do not raise the alert; locking does.
    assert [a["key"] for a in client.get(dash).json()["alerts"]] == []
    assert client.post(f"{campus.base}/roll-calls/{call['id']}/lock").status_code == 200
    body = client.get(dash).json()
    assert ("absent_unexcused", "red") in [(a["key"], a["tone"]) for a in body["alerts"]]
    assert next(t for t in body["tiles"] if t["key"] == "unexcused_absences")["value"] == "1"
    today = date.today().isoformat()
    sessions = client.get(f"{campus.base}/roll-calls", params={"date_from": today, "date_to": today}).json()
    mine = next(s for s in sessions if s["id"] == call["id"])
    assert mine["counts"] == {"present": 1, "absent": 1, "late": 1} and mine["residents"] == 3 and mine["locked"] is True
    log = client.get(f"{campus.base}/roll-calls/absences", params={"date_from": today}).json()
    assert sorted((r["status"], r["remarks"]) for r in log) == [("absent", "Not in room"), ("late", "Bus")]
    one = client.get(f"{campus.base}/roll-calls/absences", params={"member_id": campus.sm[1].id}).json()
    assert [r["status"] for r in one] == ["absent"]
    as_user(campus.other_warden)
    assert client.get(f"{campus.base}/roll-calls/absences").json() == []  # another warden's block stays private
    as_user(campus.students[0])
    assert client.get(f"{campus.base}/roll-calls/absences").status_code == 403


# ------------------------------------------------------------------- H4: mess and complaints screens


def test_bed_block_toggle_on_an_existing_ticket_reaches_the_blocks_api_and_allocation(client, campus, as_user, db):
    block = make_block(client, campus, rooms=[{"number": "101", "floor": "1", "capacity": 2}])
    room = block["rooms"][0]
    taken = put(client, campus, room["id"], 0).json()
    as_user(campus.warden)
    ticket = client.post(f"{campus.base}/complaints", json={"category": "carpentry", "title": "Door hinge", "room_id": room["id"]}).json()
    assert ticket["block_name"] == "Block A" and ticket["blocks_bed"] is False and ticket["category"] == "carpentry"
    for category in ("wifi", "housekeeping", "discipline"):
        assert client.post(f"{campus.base}/complaints", json={"category": category, "title": f"{category} issue"}).status_code == 201
    free = next(b for b in client.get(f"{campus.base}/blocks").json()[0]["rooms"][0]["beds"] if b["status"] == "available")
    assert client.post(f"{campus.base}/complaints/{ticket['id']}/bed-block", json={"blocks_bed": True}).status_code == 422  # which bed?
    assert client.post(f"{campus.base}/complaints/{ticket['id']}/bed-block", json={"blocks_bed": True, "bed_id": taken["bed_id"]}).status_code == 409  # occupied
    held = client.post(f"{campus.base}/complaints/{ticket['id']}/bed-block", json={"blocks_bed": True, "bed_id": free["id"]})
    assert held.status_code == 200 and held.json()["blocks_bed"] is True and held.json()["status"] == "open"
    beds = {b["id"]: b for b in client.get(f"{campus.base}/blocks").json()[0]["rooms"][0]["beds"]}  # the matrix reads this
    assert beds[free["id"]]["status"] == "maintenance" and beds[free["id"]]["maintenance_complaint_id"] == ticket["id"]
    assert put(client, campus, room["id"], 1).status_code == 409  # nobody can be placed on it
    other = client.post(f"{campus.base}/complaints", json={"category": "maintenance", "title": "Second ticket", "room_id": room["id"]}).json()
    assert client.post(f"{campus.base}/complaints/{other['id']}/bed-block", json={"blocks_bed": True, "bed_id": free["id"]}).status_code == 409  # held by another ticket
    as_user(campus.other_warden)
    assert client.post(f"{campus.base}/complaints/{ticket['id']}/bed-block", json={"blocks_bed": False}).status_code == 403
    as_user(campus.warden)
    released = client.post(f"{campus.base}/complaints/{ticket['id']}/bed-block", json={"blocks_bed": False}).json()
    assert released["blocks_bed"] is False and released["status"] == "open"  # releasing does not close the ticket
    assert client.get(f"{campus.base}/blocks").json()[0]["rooms"][0]["beds"][1]["status"] in ("available", "occupied")
    assert client.post(f"{campus.base}/complaints/{ticket['id']}/bed-block", json={"blocks_bed": False}).status_code == 409  # nothing to release
    # Block again, then resolving the ticket frees the bed on its own.
    client.post(f"{campus.base}/complaints/{ticket['id']}/bed-block", json={"blocks_bed": True, "bed_id": free["id"]})
    client.post(f"{campus.base}/complaints/{ticket['id']}/assign", json={"member_id": campus.warden_member.id})
    client.post(f"{campus.base}/complaints/{ticket['id']}/status", json={"status": "in_progress"})
    client.post(f"{campus.base}/complaints/{ticket['id']}/status", json={"status": "resolved", "note": "Hinge replaced"})
    db.expire_all()
    assert db.get(CampusHostelBed, free["id"]).status == "available"
    assert client.post(f"{campus.base}/complaints/{ticket['id']}/bed-block", json={"blocks_bed": True, "bed_id": free["id"]}).status_code == 409  # resolved tickets cannot hold a bed
    assert put(client, campus, room["id"], 1).status_code == 201


def test_bed_block_sets_the_room_when_the_ticket_has_none(client, campus, as_user):
    block = make_block(client, campus, rooms=[{"number": "101", "capacity": 2}])
    as_user(campus.warden)
    ticket = client.post(f"{campus.base}/complaints", json={"category": "wifi", "title": "No signal"}).json()
    assert ticket["room_id"] is None and ticket["block_name"] is None
    bed = block["rooms"][0]["beds"][0]
    out = client.post(f"{campus.base}/complaints/{ticket['id']}/bed-block", json={"blocks_bed": True, "bed_id": bed["id"]}).json()
    assert out["room_id"] == block["rooms"][0]["id"] and out["block_name"] == "Block A"


def test_bulk_meal_plans_are_all_or_nothing_and_keep_notes_unless_given(client, campus, as_user):
    block = make_block(client, campus, rooms=[{"number": "101", "capacity": 3}])
    for i in range(3):
        put(client, campus, block["rooms"][0]["id"], i)
    as_user(campus.warden)
    ids = [campus.sm[0].id, campus.sm[1].id]
    client.put(f"{campus.base}/mess/plans/{ids[0]}", json={"diet_type": "veg", "note": "Peanut allergy"})
    done = client.put(f"{campus.base}/mess/plans", json={"member_ids": ids, "diet_type": "non_veg"})
    assert done.status_code == 200 and {p["diet_type"] for p in done.json()} == {"non_veg"}
    notes = {p["member_id"]: p["note"] for p in done.json()}
    assert notes[ids[0]] == "Peanut allergy" and notes[ids[1]] == ""  # note kept when not sent
    refused = client.put(f"{campus.base}/mess/plans", json={"member_ids": [campus.sm[2].id, campus.sm[4].id], "diet_type": "special"})
    assert refused.status_code == 409  # student 4 has no bed: nothing changed
    assert all(p["diet_type"] != "special" for p in client.get(f"{campus.base}/mess/plans").json())
    as_user(campus.students[0])
    assert client.put(f"{campus.base}/mess/plans", json={"member_ids": ids, "diet_type": "veg"}).status_code == 403


def test_mess_feedback_is_resident_only_one_per_meal_and_scoped_for_wardens(client, campus, as_user):
    block = make_block(client, campus, rooms=[{"number": "101", "capacity": 2}])
    put(client, campus, block["rooms"][0]["id"], 0)
    as_user(campus.students[0])
    first = client.post(f"{campus.base}/mess/feedback", json={"meal": "dinner", "rating": 2, "comment": "Cold"})
    assert first.status_code == 201, first.text
    again = client.post(f"{campus.base}/mess/feedback", json={"meal": "dinner", "rating": 4}).json()
    assert again["id"] == first.json()["id"] and again["rating"] == 4  # the same meal is updated, not duplicated
    assert client.post(f"{campus.base}/mess/feedback", json={"meal": "lunch", "rating": 6}).status_code == 422
    assert client.post(f"{campus.base}/mess/feedback", json={"meal": "lunch", "rating": 3, "meal_date": (date.today() - timedelta(days=9)).isoformat()}).status_code == 422
    as_user(campus.students[3])  # not a hostel resident
    assert client.post(f"{campus.base}/mess/feedback", json={"meal": "lunch", "rating": 3}).status_code == 409
    assert client.get(f"{campus.base}/mess/feedback").status_code == 403
    as_user(campus.warden)
    assert [(f["meal"], f["rating"], f["comment"]) for f in client.get(f"{campus.base}/mess/feedback").json()] == [("dinner", 4, "")]  # re-rating replaces the earlier comment
    assert client.post(f"{campus.base}/mess/feedback", json={"meal": "lunch", "rating": 3}).status_code == 403  # staff do not rate
    as_user(campus.other_warden)
    assert client.get(f"{campus.base}/mess/feedback").json() == []


# ------------------------------------------------------------------- H5: dashboard and student portal


def test_dashboard_reports_beds_attendance_outings_and_urgent_tickets(client, campus, as_user, db):
    from app.models.campus_hostel import CampusHostelComplaint

    block = make_block(client, campus, rooms=[{"number": "101", "floor": "1", "capacity": 3}])
    other = make_block(client, campus, name="Block B", warden=False, rooms=[{"number": "201", "capacity": 2}])
    for i in range(3):
        put(client, campus, block["rooms"][0]["id"], i)
    as_user(campus.warden)
    call = client.post(f"{campus.base}/roll-calls", json={"block_id": block["id"], "session_type": "night_curfew"}).json()
    client.put(f"{campus.base}/roll-calls/{call['id']}/entries", json={"entries": [{"member_id": campus.sm[0].id, "status": "present"}, {"member_id": campus.sm[1].id, "status": "late"}, {"member_id": campus.sm[2].id, "status": "absent"}]})
    client.post(f"{campus.base}/roll-calls/{call['id']}/lock")
    pass_id = _approve_and_send_out(client, campus, as_user, 1)  # student 1 goes out; the gate pass is overdue below
    as_user(campus.warden)
    client.post(f"{campus.base}/passes/{pass_id}/check-out")
    from app.models.campus_hostel import CampusHostelPass

    db.get(CampusHostelPass, pass_id).returns_at = datetime.now(timezone.utc) - timedelta(hours=1)
    ticket = client.post(f"{campus.base}/complaints", json={"category": "electrical", "title": "Sparking socket", "priority": "critical", "room_id": block["rooms"][0]["id"]}).json()
    client.post(f"{campus.base}/complaints", json={"category": "wifi", "title": "Slow", "priority": "low"})
    db.commit()
    data = client.get(f"{campus.base}/dashboard", params={"days": 7}).json()
    assert data["occupancy"]["beds"] == 5 and data["occupancy"]["occupied"] == 3 and data["occupancy"]["pct"] == 60.0  # both blocks are visible to this warden
    assert [b["name"] for b in data["blocks"]] == ["Block A", "Block B"]  # Block B has no warden, so this warden sees it
    assert data["roll_call"]["unexcused"] == 1 and data["roll_call"]["present_pct"] == 66.7  # 2 of 3 answerable (late counts)
    assert data["outings"] == {"out": 1, "overdue": 1, "pending": 0}
    assert data["maintenance"] == {"open": 2, "urgent": 1}
    assert data["pass_queue"][0]["queue"] == "overdue" and data["pass_queue"][0]["id"] == pass_id
    assert data["tickets"][0]["id"] == ticket["id"] and len(data["trend"]) == 7 and data["trend"][-1]["roll_call_pct"] == 66.7
    assert len(client.get(f"{campus.base}/dashboard", params={"days": 30}).json()["trend"]) == 30
    as_user(campus.other_warden)
    assert [b["name"] for b in client.get(f"{campus.base}/dashboard").json()["blocks"]] == ["Block B"]
    as_user(campus.students[0])
    assert client.get(f"{campus.base}/dashboard").status_code == 403


def test_student_sees_their_room_prints_their_own_pass_and_confirms_a_fix(client, campus, as_user):
    block = make_block(client, campus, rooms=[{"number": "101", "floor": "1", "capacity": 2}])
    put(client, campus, block["rooms"][0]["id"], 0)
    put(client, campus, block["rooms"][0]["id"], 1)
    pass_id = _approve_and_send_out(client, campus, as_user, 0)
    as_user(campus.students[0])
    me = client.get(f"{campus.base}/me").json()
    d = me["details"]
    assert d["block_name"] == "Block A" and d["floor"] == "1" and d["curfew_time"] == "21:30" and len(d["roommates"]) == 1
    assert d["warden"]["name"] and d["fee_status"] in ("due", "overdue", "paid", "none")
    assert client.get(f"{campus.base}/passes/{pass_id}/slip").json()["qr"].startswith("data:image/svg+xml")
    as_user(campus.students[1])
    assert client.get(f"{campus.base}/passes/{pass_id}/slip").status_code == 403  # not their pass
    assert client.get(f"{campus.base}/me").json()["details"]["roommates"]
    as_user(campus.students[3])
    assert client.get(f"{campus.base}/me").json() == {"resident": False, "allocation": None, "details": None, "passes": []}
    # resolution loop
    as_user(campus.students[0])
    ticket = client.post(f"{campus.base}/complaints", json={"category": "plumbing", "title": "Leaking tap"}).json()
    assert client.post(f"{campus.base}/complaints/{ticket['id']}/confirm").status_code == 409  # not resolved yet
    as_user(campus.owner)
    client.post(f"{campus.base}/complaints/{ticket['id']}/assign", json={"member_id": campus.warden_member.id})
    as_user(campus.warden)
    client.post(f"{campus.base}/complaints/{ticket['id']}/status", json={"status": "in_progress"})
    client.post(f"{campus.base}/complaints/{ticket['id']}/status", json={"status": "resolved", "note": "Washer replaced"})
    as_user(campus.students[1])
    assert client.post(f"{campus.base}/complaints/{ticket['id']}/confirm").status_code == 403  # someone else's ticket
    as_user(campus.students[0])
    assert client.post(f"{campus.base}/complaints/{ticket['id']}/reopen").json()["status"] == "in_progress"
    as_user(campus.warden)
    client.post(f"{campus.base}/complaints/{ticket['id']}/status", json={"status": "resolved", "note": "Tap replaced"})
    as_user(campus.students[0])
    assert client.post(f"{campus.base}/complaints/{ticket['id']}/confirm").json()["status"] == "closed"


# ------------------------------------------------------- H5+: priced rebates and applications


def _rebate(client, campus, as_user, index=0, start="2026-12-20", end="2026-12-25"):
    as_user(campus.students[index])
    out = client.post(f"{campus.base}/mess/rebates", json={"from_date": start, "to_date": end, "reason": "Home"})
    assert out.status_code == 201, out.text
    return out.json()["id"]


def test_rebate_is_priced_and_credited_to_the_hostel_fee(client, campus, as_user):
    block = make_block(client, campus, rooms=[{"number": "101", "floor": "1", "capacity": 2}])
    put(client, campus, block["rooms"][0]["id"], 0)
    rid = _rebate(client, campus, as_user)
    as_user(campus.warden)
    assert client.get(f"{campus.base}/mess/rate").json() == {"mess_rate_per_day": None}
    refused = client.post(f"{campus.base}/mess/rebates/{rid}/approve", json={})
    assert refused.status_code == 409 and "mess rate" in refused.json()["detail"]  # never approved unpriced
    assert client.put(f"{campus.base}/mess/rate", json={"mess_rate_per_day": "500.00"}).status_code == 403  # a warden does not set prices
    as_user(campus.owner)
    assert client.put(f"{campus.base}/mess/rate", json={"mess_rate_per_day": "500.00"}).json() == {"mess_rate_per_day": 500.0}
    assert client.put(f"{campus.base}/mess/rate", json={"mess_rate_per_day": "0"}).status_code == 422
    as_user(campus.students[0])
    before = client.get(f"{campus.base}/me").json()["details"]["fee_balance"]
    as_user(campus.warden)
    done = client.post(f"{campus.base}/mess/rebates/{rid}/approve", json={}).json()
    assert done["status"] == "approved" and done["amount"] == 3000.0 and done["credited"] == 3000.0 and done["credit_status"] == "posted"  # 6 days x 500
    assert client.post(f"{campus.base}/mess/rebates/{rid}/approve", json={}).status_code == 409  # cannot be credited twice
    as_user(campus.students[0])
    assert client.get(f"{campus.base}/me").json()["details"]["fee_balance"] == before - 3000.0


def test_rebate_credit_is_capped_at_what_is_owed_and_needs_a_fee_account(client, campus, as_user, db):
    block = make_block(client, campus, fee="1000.00", rooms=[{"number": "101", "floor": "1", "capacity": 2}])
    put(client, campus, block["rooms"][0]["id"], 0)
    put(client, campus, block["rooms"][0]["id"], 1)
    r0, r1 = _rebate(client, campus, as_user, 0), _rebate(client, campus, as_user, 1)
    as_user(campus.owner)
    client.put(f"{campus.base}/mess/rate", json={"mess_rate_per_day": "500.00"})
    db.query(CampusHostelAllocation).filter_by(member_id=campus.sm[1].id).update({"fee_assignment_id": None})
    db.commit()
    as_user(campus.warden)
    capped = client.post(f"{campus.base}/mess/rebates/{r0}/approve", json={}).json()
    assert capped["amount"] == 3000.0 and capped["credited"] == 1000.0 and capped["credit_status"] == "posted"  # only 1000 was owed
    none = client.post(f"{campus.base}/mess/rebates/{r1}/approve", json={}).json()
    assert none["status"] == "approved" and none["credited"] == 0.0 and none["credit_status"] == "no_account"


def test_hostel_application_from_apply_to_allocated_bed(client, campus, as_user):
    block = make_block(client, campus, rooms=[{"number": "101", "floor": "1", "capacity": 1}, {"number": "102", "floor": "1", "capacity": 1}])
    other = make_block(client, campus, name="Block B", warden=False, rooms=[{"number": "201", "floor": "1", "capacity": 1}])
    as_user(campus.students[0])
    assert [b["name"] for b in client.get(f"{campus.base}/applications/blocks").json()] == ["Block A", "Block B"]  # names only, no rooms or fees
    assert set(client.get(f"{campus.base}/applications/blocks").json()[0]) == {"id", "name", "gender_type"}
    sent = client.post(f"{campus.base}/applications", json={"preferred_block_id": block["id"], "room_type": "single", "reason": "Long commute"})
    assert sent.status_code == 201 and sent.json()["status"] == "pending"
    assert client.post(f"{campus.base}/applications", json={"reason": "again"}).status_code == 409  # one at a time
    assert len(client.get(f"{campus.base}/applications/me").json()) == 1
    as_user(campus.students[1])
    assert client.get(f"{campus.base}/applications").status_code == 403  # students do not browse applications
    assert client.get(f"{campus.base}/applications/me").json() == []
    as_user(campus.other_warden)
    assert client.get(f"{campus.base}/applications").json() == []  # not their block
    assert client.post(f"{campus.base}/applications/{sent.json()['id']}/approve", json={"room_id": block["rooms"][0]["id"]}).status_code == 403
    as_user(campus.warden)
    assert [a["student_name"] is not None for a in client.get(f"{campus.base}/applications").json()] == [True]
    # approval runs the allocation rules: a full room refuses and leaves the application waiting
    put(client, campus, block["rooms"][0]["id"], 2)
    assert client.post(f"{campus.base}/applications/{sent.json()['id']}/approve", json={"room_id": block["rooms"][0]["id"]}).status_code == 409
    assert client.get(f"{campus.base}/applications", params={"status": "pending"}).json()[0]["id"] == sent.json()["id"]
    ok = client.post(f"{campus.base}/applications/{sent.json()['id']}/approve", json={"room_id": block["rooms"][1]["id"], "note": "Welcome"})
    assert ok.status_code == 200 and ok.json()["status"] == "approved" and ok.json()["allocation_id"]
    as_user(campus.students[0])
    me = client.get(f"{campus.base}/me").json()
    assert me["resident"] and me["allocation"]["room_number"] == "102"
    assert client.post(f"{campus.base}/applications", json={"reason": "more"}).status_code == 409  # already has a bed
    assert other["id"]


def test_application_reject_needs_a_reason_and_withdraw_is_own_only(client, campus, as_user):
    make_block(client, campus)
    as_user(campus.students[3])
    first = client.post(f"{campus.base}/applications", json={"reason": "Distance"}).json()
    as_user(campus.students[4])
    mine = client.post(f"{campus.base}/applications", json={"reason": "Safety"}).json()
    assert client.post(f"{campus.base}/applications/{first['id']}/withdraw").status_code == 403  # not theirs
    as_user(campus.warden)
    assert client.post(f"{campus.base}/applications/{first['id']}/reject", json={"note": " "}).status_code == 422
    assert client.post(f"{campus.base}/applications/{first['id']}/reject", json={"note": "No beds this term"}).json()["status"] == "rejected"
    assert client.post(f"{campus.base}/applications/{first['id']}/reject", json={"note": "again"}).status_code == 409
    as_user(campus.students[4])
    assert client.post(f"{campus.base}/applications/{mine['id']}/withdraw").json()["status"] == "withdrawn"
    assert client.post(f"{campus.base}/applications", json={"reason": "Reapply"}).status_code == 201  # may apply again
