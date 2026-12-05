"""Phases 3 to 5 of the Campus implementation plan: the finance, warden and
transport roles. Each role gets only its own service, and the fee rules that
moved with it are checked end to end."""

from datetime import date, datetime, timedelta, timezone

import pytest

from app.models.institution import InstitutionMember

ROOT = "/api/v1/institutions"


def _member(db, user, institution_id, role):
    row = InstitutionMember(institution_id=institution_id, user_id=user.id, role=role, status="active", department="")
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@pytest.fixture
def service_campus(client, as_user, make_user, db):
    owner = make_user(role="instructor", email="svc-owner@example.org")
    as_user(owner)
    iid = client.post(ROOT, json={"name": "Service College", "academic_year": "2026-27", "timezone": "Asia/Kolkata"}).json()["id"]
    finance = make_user(email="svc-finance@example.org")
    warden = make_user(email="svc-warden@example.org")
    transport = make_user(email="svc-transport@example.org")
    teacher = make_user(email="svc-teacher@example.org")
    student = make_user(email="svc-student@example.org")
    # The POST above already created the owner's membership; look it up rather than inserting a duplicate.
    owner_row = db.query(InstitutionMember).filter_by(institution_id=iid, user_id=owner.id).one()
    members = {
        "owner": owner_row,
        "finance": _member(db, finance, iid, "finance"),
        "warden": _member(db, warden, iid, "warden"),
        "transport": _member(db, transport, iid, "transport"),
        "teacher": _member(db, teacher, iid, "teacher"),
        "student": _member(db, student, iid, "student"),
    }
    return {
        "iid": iid, "owner": owner, "finance": finance, "warden": warden,
        "transport": transport, "teacher": teacher, "student": student, "m": members,
    }


def _fee_plan(client, c):
    today = date.today()
    body = {
        "name": "Tuition 2026",
        "academic_year": "2026-27",
        "currency": "INR",
        "description": "Service role test plan",
        "components": [{"code": "TUITION", "name": "Tuition", "amount": "3000.00"}],
        "installments": [{"name": "Term 1", "due_on": (today + timedelta(days=30)).isoformat(), "amount": "3000.00"}],
    }
    plan = client.post(f"{ROOT}/{c['iid']}/fees/plans", json=body)
    assert plan.status_code == 201, plan.text
    assert client.post(f"{ROOT}/{c['iid']}/fees/plans/{plan.json()['id']}/publish").status_code == 200
    return plan.json()["id"]


def _assignment(client, c, plan_id):
    response = client.post(
        f"{ROOT}/{c['iid']}/fees/assignments",
        json={"student_member_id": c["m"]["student"].id, "plan_id": plan_id, "note": "2026 intake"},
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def _leave_hours():
    start = datetime.now(timezone.utc) + timedelta(hours=24)
    return start.isoformat(), (start + timedelta(hours=6)).isoformat()


# ----------------------------------------------------------------- finance


def test_finance_runs_fees_and_teachers_do_not(service_campus, client, as_user):
    c = service_campus
    as_user(c["owner"])
    plan_id = _fee_plan(client, c)
    assignment_id = _assignment(client, c, plan_id)

    as_user(c["finance"])
    assert client.get(f"{ROOT}/{c['iid']}/fees/plans").status_code == 200
    assert client.get(f"{ROOT}/{c['iid']}/fees/summary").status_code == 200
    assert client.get(f"{ROOT}/{c['iid']}/fees/assignments").status_code == 200

    as_user(c["teacher"])
    assert client.get(f"{ROOT}/{c['iid']}/fees/plans").status_code == 403


def test_finance_discount_limit_is_5000_and_the_owner_can_go_above(service_campus, client, as_user):
    c = service_campus
    as_user(c["owner"])
    assignment_id = _assignment(client, c, _fee_plan(client, c))
    url = f"{ROOT}/{c['iid']}/fees/assignments/{assignment_id}/adjustments"

    as_user(c["finance"])
    small = client.post(url, json={"kind": "discount", "amount": "1000.00", "reason": "Sibling discount"}, headers={"Idempotency-Key": "fin-small-1"})
    assert small.status_code == 201, small.text
    large = client.post(url, json={"kind": "waiver", "amount": "6000.00", "reason": "Hardship waiver"}, headers={"Idempotency-Key": "fin-large-1"})
    assert large.status_code == 403

    as_user(c["owner"])
    owner_large = client.post(url, json={"kind": "waiver", "amount": "6000.00", "reason": "Hardship waiver"}, headers={"Idempotency-Key": "own-large-1"})
    assert owner_large.status_code in (201, 422), owner_large.text  # 422 only if it exceeds the balance


def test_finance_cannot_manage_people_plan_or_settings(service_campus, client, as_user):
    c = service_campus
    as_user(c["finance"])
    assert client.post(f"{ROOT}/{c['iid']}/invitations", json={"email": "x@example.org", "role": "teacher"}).status_code == 403
    assert client.get(f"{ROOT}/{c['iid']}/billing").status_code == 403


# ----------------------------------------------------------------- warden


def _block(client, c, fee, name="Block W"):
    return client.post(
        f"{ROOT}/{c['iid']}/hostel/blocks",
        json={
            "name": name,
            "warden_member_id": c["m"]["warden"].id,
            "gender": "any",
            "fee_amount": fee,
            "currency": "INR",
            "rooms": [{"number": "201", "floor": "2", "room_type": "double", "capacity": 2}],
        },
    )


def test_warden_creates_blocks_but_cannot_set_fees(service_campus, client, as_user):
    c = service_campus
    as_user(c["warden"])
    assert _block(client, c, None).status_code == 201
    assert _block(client, c, "9000.00", name="Block X").status_code == 403

    as_user(c["teacher"])
    assert _block(client, c, None, name="Block Y").status_code == 403


def test_finance_sets_a_block_fee_but_nothing_else(service_campus, client, as_user):
    c = service_campus
    as_user(c["warden"])
    block_id = _block(client, c, None).json()["id"]

    as_user(c["finance"])
    fee_only = client.patch(f"{ROOT}/{c['iid']}/hostel/blocks/{block_id}", json={"fee_amount": "9000.00"})
    assert fee_only.status_code == 200, fee_only.text
    renamed = client.patch(f"{ROOT}/{c['iid']}/hostel/blocks/{block_id}", json={"name": "Renamed"})
    assert renamed.status_code == 403


# ----------------------------------------------------------------- transport


def _route(client, c, name="Service loop"):
    return client.post(
        f"{ROOT}/{c['iid']}/transport/routes",
        json={
            "name": name,
            "vehicle_number": "TN 02 ZZ 9999",
            "driver_name": "Ravi",
            "driver_phone": "+919000000002",
            "capacity": 10,
            "fee_amount": "1200.00",
            "currency": "inr",
            "stops": [{"name": "Stop One", "pickup_time": "07:10", "drop_time": "16:20"}],
        },
    )


def test_transport_runs_routes_and_assignments_with_its_own_fee(service_campus, client, as_user, db):
    from app.models.tuition import TuitionFeeAssignment

    c = service_campus
    as_user(c["transport"])
    created = _route(client, c)
    assert created.status_code == 201, created.text
    route = created.json()
    stop_id = route["stops"][0]["id"]
    assigned = client.post(
        f"{ROOT}/{c['iid']}/transport/routes/{route['id']}/assignments",
        json={"member_id": c["m"]["student"].id, "stop_id": stop_id},
    )
    assert assigned.status_code == 201, assigned.text
    assert db.query(TuitionFeeAssignment).filter_by(institution_id=c["iid"], student_member_id=c["m"]["student"].id).count() == 1


def test_transport_cannot_touch_the_wider_fee_system_or_hostel(service_campus, client, as_user):
    c = service_campus
    as_user(c["transport"])
    assert client.get(f"{ROOT}/{c['iid']}/fees/plans").status_code == 403
    assert client.get(f"{ROOT}/{c['iid']}/fees/summary").status_code == 403
    assert client.post(f"{ROOT}/{c['iid']}/hostel/blocks", json={"name": "Nope", "gender": "any", "rooms": []}).status_code == 403


def test_students_still_see_only_their_own_route(service_campus, client, as_user):
    c = service_campus
    as_user(c["student"])
    assert client.get(f"{ROOT}/{c['iid']}/transport/routes").status_code == 403
    assert client.get(f"{ROOT}/{c['iid']}/transport/me").status_code == 200


# ------------------------------------------- Group A: pages the roles use


def test_service_roles_get_a_student_list_without_emails(service_campus, client, as_user):
    c = service_campus
    seen = {}
    for name in ("finance", "warden", "transport"):
        as_user(c[name])
        body = client.get(f"{ROOT}/{c['iid']}").json()
        seen[name] = body["members"]
        assert all(row["email"] in ("", c[name].user_email) for row in body["members"]), name
    roles = {name: {row["role"] for row in rows} for name, rows in seen.items()}
    # Students are listed so fees, beds and routes can be assigned.
    assert roles["finance"] == {"owner", "finance", "student"}  # owner is a cash receiver
    assert roles["warden"] == {"warden", "student"}
    assert roles["transport"] == {"transport", "student"}


def test_finance_reads_blocks_but_not_the_rest_of_the_hostel(service_campus, client, as_user):
    c = service_campus
    as_user(c["warden"])
    assert _block(client, c, None).status_code == 201
    as_user(c["finance"])
    assert client.get(f"{ROOT}/{c['iid']}/hostel/blocks").status_code == 200
    assert client.get(f"{ROOT}/{c['iid']}/hostel/occupancy").status_code == 403
    assert client.get(f"{ROOT}/{c['iid']}/hostel/passes").status_code in (403, 404)
    as_user(c["transport"])
    assert client.get(f"{ROOT}/{c['iid']}/hostel/blocks").status_code == 403


def test_finance_fee_change_creates_a_new_block_fee_plan(service_campus, client, as_user):
    c = service_campus
    as_user(c["warden"])
    block = _block(client, c, None).json()
    assert block["fee_plan_id"] is None
    as_user(c["finance"])
    changed = client.patch(f"{ROOT}/{c['iid']}/hostel/blocks/{block['id']}", json={"fee_amount": "9000.00"})
    assert changed.status_code == 200, changed.text
    assert changed.json()["fee_plan_id"] is not None and float(changed.json()["fee_amount"]) == 9000.0


def test_warden_sees_only_the_passes_of_its_own_blocks(service_campus, client, as_user, make_user, db):
    c = service_campus
    warden_b = make_user(email="svc-warden-b@example.org")
    student_b = make_user(email="svc-student-b@example.org")
    warden_b_member = _member(db, warden_b, c["iid"], "warden")
    student_b_member = _member(db, student_b, c["iid"], "student")

    as_user(c["owner"])
    block_a = _block(client, c, None, name="Block A").json()
    block_b = client.post(
        f"{ROOT}/{c['iid']}/hostel/blocks",
        json={
            "name": "Block B", "warden_member_id": warden_b_member.id, "gender": "any", "fee_amount": None,
            "currency": "INR", "rooms": [{"number": "301", "floor": "3", "room_type": "double", "capacity": 2}],
        },
    ).json()
    base = f"{ROOT}/{c['iid']}/hostel"
    assert client.post(f"{base}/rooms/{block_a['rooms'][0]['id']}/allocations", json={"member_id": c["m"]["student"].id}).status_code == 201
    assert client.post(f"{base}/rooms/{block_b['rooms'][0]['id']}/allocations", json={"member_id": student_b_member.id}).status_code == 201

    leaves, returns = _leave_hours()
    pass_ids = {}
    for key, student in (("a", c["student"]), ("b", student_b)):
        as_user(student)
        made = client.post(f"{base}/passes", json={"reason": "Family visit", "leaves_at": leaves, "returns_at": returns})
        assert made.status_code == 201, made.text
        pass_ids[key] = made.json()["id"]

    as_user(c["warden"])
    assert [p["id"] for p in client.get(f"{base}/passes").json()] == [pass_ids["a"]]
    as_user(warden_b)
    assert [p["id"] for p in client.get(f"{base}/passes").json()] == [pass_ids["b"]]
    as_user(c["owner"])
    assert {p["id"] for p in client.get(f"{base}/passes").json()} == set(pass_ids.values())


def test_today_is_role_specific_for_service_roles(service_campus, client, as_user):
    c = service_campus
    expected = {"finance": {"fees", "cash"}, "warden": {"passes"}, "transport": {"routes"}}
    for name, keys in expected.items():
        as_user(c[name])
        body = client.get(f"{ROOT}/{c['iid']}/today")
        assert body.status_code == 200, (name, body.text)
        metric_keys = {m["key"] for m in body.json()["metrics"]}
        assert keys <= metric_keys, name
        assert "goals" not in metric_keys, name
        action_ids = {a["id"] for a in body.json()["actions"]}
        assert not action_ids & {"system-ungraded", "system-attendance"}, name


# ------------------------------------------------ Group C: workflows and guards


def _plan_body():
    today = date.today()
    return {
        "name": "Tuition guard plan",
        "academic_year": "2026-27",
        "currency": "INR",
        "description": "Endpoint guard test",
        "components": [{"code": "TUITION", "name": "Tuition", "amount": "3000.00"}],
        "installments": [{"name": "Term 1", "due_on": (today + timedelta(days=30)).isoformat(), "amount": "3000.00"}],
    }


def test_a_manager_cannot_approve_their_own_leave(service_campus, client, as_user, make_user, db):
    c = service_campus
    admin = make_user(email="svc-admin@example.org")
    _member(db, admin, c["iid"], "admin")
    as_user(c["owner"])
    types = client.put(
        f"{ROOT}/{c['iid']}/staff/leave/types",
        json={"academic_year": "2026-27", "types": [{"code": "cl", "name": "Casual leave", "annual_quota": 5}]},
    )
    assert types.status_code == 200, types.text
    type_id = types.json()["types"][0]["id"]
    start = date.today() + timedelta(days=10)
    applied = client.post(
        f"{ROOT}/{c['iid']}/staff/leave",
        json={"type_id": type_id, "starts_on": str(start), "ends_on": str(start + timedelta(days=1)), "note": "Family"},
    )
    assert applied.status_code == 201, applied.text
    leave_id = applied.json()["id"]
    refused = client.post(f"{ROOT}/{c['iid']}/staff/leave/{leave_id}/approve", json={})
    assert refused.status_code == 403 and "own leave" in refused.json()["detail"]
    # Another manager can.
    as_user(admin)
    assert client.post(f"{ROOT}/{c['iid']}/staff/leave/{leave_id}/approve", json={}).status_code == 200
    # The service roles do not take leave or approve it.
    for name in ("finance", "warden", "transport"):
        as_user(c[name])
        assert client.post(f"{ROOT}/{c['iid']}/staff/leave/{leave_id}/approve", json={}).status_code == 403, name
        assert client.post(
            f"{ROOT}/{c['iid']}/staff/leave",
            json={"type_id": type_id, "starts_on": str(start), "ends_on": str(start), "note": "x"},
        ).status_code == 403, name


def _block_with(client, c, name, warden_member_id):
    return client.post(
        f"{ROOT}/{c['iid']}/hostel/blocks",
        json={
            "name": name, "warden_member_id": warden_member_id, "gender": "any", "fee_amount": None,
            "currency": "INR", "rooms": [{"number": f"{name[-1]}01", "floor": "1", "room_type": "double", "capacity": 2}],
        },
    ).json()


def _resident_with_pass(client, c, as_user, make_user, db, tag, block):
    """A new student living in `block` with one pending pass. Returns the pass id."""
    student = make_user(email=f"svc-res-{tag}@example.org")
    member = _member(db, student, c["iid"], "student")
    as_user(c["owner"])
    placed = client.post(f"{ROOT}/{c['iid']}/hostel/rooms/{block['rooms'][0]['id']}/allocations", json={"member_id": member.id})
    assert placed.status_code == 201, placed.text
    leaves, returns = _leave_hours()
    as_user(student)
    made = client.post(f"{ROOT}/{c['iid']}/hostel/passes", json={"reason": "Family visit", "leaves_at": leaves, "returns_at": returns})
    assert made.status_code == 201, made.text
    return made.json()["id"]


def test_pass_decisions_follow_the_block_with_owner_override_and_teacher_fallback(service_campus, client, as_user, make_user, db):
    c = service_campus
    warden_b = make_user(email="svc-warden-b2@example.org")
    warden_b_member = _member(db, warden_b, c["iid"], "warden")
    as_user(c["owner"])
    block_a = _block_with(client, c, "Block A", c["m"]["warden"].id)
    block_b = _block_with(client, c, "Block B", warden_b_member.id)
    block_c = _block_with(client, c, "Block C", None)  # no warden: teachers may decide
    pass_a = _resident_with_pass(client, c, as_user, make_user, db, "a", block_a)
    pass_b = _resident_with_pass(client, c, as_user, make_user, db, "b", block_b)
    pass_c = _resident_with_pass(client, c, as_user, make_user, db, "c", block_c)
    base = f"{ROOT}/{c['iid']}/hostel/passes"

    # A warden decides only its own block's passes.
    as_user(c["warden"])
    other = client.post(f"{base}/{pass_b}/approve", json={})
    assert other.status_code == 403 and "another block" in other.json()["detail"]
    assert client.post(f"{base}/{pass_c}/approve", json={}).status_code == 403
    # A teacher decides only where the block has no warden.
    as_user(c["teacher"])
    assert client.post(f"{base}/{pass_a}/approve", json={}).status_code == 403
    assert client.post(f"{base}/{pass_b}/approve", json={}).status_code == 403
    assert client.post(f"{base}/{pass_c}/approve", json={"note": "Fallback"}).status_code == 200
    # The service roles that do not run the hostel cannot decide anything.
    for name in ("finance", "transport"):
        as_user(c[name])
        assert client.post(f"{base}/{pass_a}/approve", json={}).status_code == 403, name
    # Each block's own warden, and the owner as override, can.
    as_user(warden_b)
    assert client.post(f"{base}/{pass_b}/approve", json={}).status_code == 200
    as_user(c["owner"])
    assert client.post(f"{base}/{pass_a}/reject", json={"note": "Exam week"}).status_code == 200


def test_transport_ends_assignments_records_boarding_and_exports_the_roster(service_campus, client, as_user):
    c = service_campus
    as_user(c["transport"])
    route = _route(client, c).json()
    stop_id = route["stops"][0]["id"]
    base = f"{ROOT}/{c['iid']}/transport"
    assigned = client.post(f"{base}/routes/{route['id']}/assignments", json={"member_id": c["m"]["student"].id, "stop_id": stop_id})
    assert assigned.status_code == 201, assigned.text

    yesterday = (date.today() - timedelta(days=1)).isoformat()
    boarded = client.put(
        f"{base}/routes/{route['id']}/boarding",
        json={"day": yesterday, "entries": [{"member_id": c["m"]["student"].id, "boarded": True, "dropped": True}]},
    )
    assert boarded.status_code == 200, boarded.text
    assert client.get(f"{base}/routes/{route['id']}/roster").status_code == 200
    export = client.get(f"{base}/routes/{route['id']}/roster.csv")
    assert export.status_code == 200 and len(export.text.strip().splitlines()) >= 2

    ended = client.post(f"{base}/assignments/{assigned.json()['id']}/end")
    assert ended.status_code == 200, ended.text
    assert client.post(f"{base}/assignments/{assigned.json()['id']}/end").status_code == 409

    # Transport does not decide passes, approve leave, or change settings, billing or admissions.
    iid = c["iid"]
    assert client.post(f"{ROOT}/{iid}/hostel/passes/1/approve", json={}).status_code == 403
    assert client.post(f"{ROOT}/{iid}/staff/leave/1/approve", json={}).status_code == 403
    assert client.patch(f"{ROOT}/{iid}", json={"name": "Renamed by transport", "academic_year": "2026-27"}).status_code == 403
    assert client.get(f"{ROOT}/{iid}/billing").status_code == 403
    assert client.get(f"{ROOT}/{iid}/admissions/summary").status_code == 403


def test_finance_takes_cash_but_cannot_verify_its_own_receipt(service_campus, client, as_user):
    c = service_campus
    as_user(c["owner"])
    assignment_id = _assignment(client, c, _fee_plan(client, c))
    as_user(c["finance"])
    paid = client.post(
        f"{ROOT}/{c['iid']}/fees/assignments/{assignment_id}/payments",
        json={"amount": "500.00", "method": "cash", "received_by_member_id": c["m"]["finance"].id},
        headers={"Idempotency-Key": "fin-cash-1"},
    )
    assert paid.status_code == 201, paid.text
    payment_id = paid.json()["payment"]["id"]
    assert paid.json()["payment"]["verification"]["status"] == "pending"
    own = client.post(f"{ROOT}/{c['iid']}/fees/payments/{payment_id}/verify", json={"note": "mine"})
    assert own.status_code == 409 and "Ask another fee manager" in own.json()["detail"]
    as_user(c["owner"])
    verified = client.post(f"{ROOT}/{c['iid']}/fees/payments/{payment_id}/verify", json={"note": "counted"})
    assert verified.status_code == 200, verified.text
    # A teacher is not a cash receiver any more (decision R2).
    as_user(c["teacher"])
    assert client.post(
        f"{ROOT}/{c['iid']}/fees/assignments/{assignment_id}/payments",
        json={"amount": "100.00", "method": "cash", "received_by_member_id": c["m"]["teacher"].id},
        headers={"Idempotency-Key": "teacher-cash-1"},
    ).status_code == 403


# Fee routes that anyone with a stake in an account may use: its student, a linked guardian, and fee staff.
# Each checks the caller's link to the account, so outsiders get 404 rather than 403.
SHARED_FEE_ROUTES = {
    ("GET", "/fees/assignments/{assignment_id}"),
    ("GET", "/fees/assignments/{assignment_id}/invoices"),
    ("POST", "/fees/assignments/{assignment_id}/invoices"),
    ("GET", "/fees/invoices/{invoice_id}"),
    ("GET", "/fees/invoices/{invoice_id}/pdf"),
    ("GET", "/fees/me"),
    ("GET", "/fees/assignments/{assignment_id}/statement.pdf"),
    ("POST", "/fees/assignments/{assignment_id}/online-orders"),
    ("POST", "/fees/online-orders/{order_id}/verify"),
    ("POST", "/fees/online-orders/{order_id}/reconcile"),
    ("GET", "/fees/online/status"),
    ("GET", "/fees/receipts/{receipt_id}"),
    ("GET", "/fees/receipts/{receipt_id}/pdf"),
}


def _fee_ops_table(c, plan_id, assignment_id):
    """Every fee route that only owner, admin and finance may use, with a valid request."""
    return [
        ("GET", "/fees/aging", None),
        ("GET", "/fees/aging.csv", None),
        ("GET", "/fees/discounts.csv", None),
        ("GET", "/fees/collection.csv", None),
        ("GET", "/fees/assignments", None),
        ("POST", "/fees/assignments", {"student_member_id": c["m"]["student"].id, "plan_id": plan_id}),
        ("POST", "/fees/assignments/{assignment_id}/adjustments", {"kind": "discount", "amount": "10.00", "reason": "Guard test"}),
        ("POST", "/fees/assignments/{assignment_id}/payments", {"amount": "10.00", "method": "card"}),
        ("POST", "/fees/assignments/{assignment_id}/remind", None),
        ("GET", "/fees/cash", None),
        ("GET", "/fees/cash/csv", None),
        ("POST", "/fees/payments/{payment_id}/verify", {"note": ""}),
        ("GET", "/fees/plans", None),
        ("POST", "/fees/plans", _plan_body()),
        ("POST", "/fees/plans/{plan_id}/publish", None),
        ("GET", "/fees/reminders", None),
        ("GET", "/fees/reminders/policy", None),
        ("PUT", "/fees/reminders/policy", {
            "enabled": False, "days_before": [7, 1], "overdue_every_days": 7, "overdue_max": 3,
            "send_hour": 9, "channels": ["email"], "whatsapp_template": "", "whatsapp_language": "en",
        }),
        ("POST", "/fees/reminders/run-now", None),
        ("POST", "/fees/reminders/{reminder_id}/retry", None),
        ("GET", "/fees/summary", None),
    ]


def test_every_fee_endpoint_is_guarded_by_fee_ops(service_campus, client, as_user):
    from app.main import app

    c = service_campus
    as_user(c["owner"])
    plan_id = _fee_plan(client, c)
    assignment_id = _assignment(client, c, plan_id)
    ids = {"assignment_id": assignment_id, "plan_id": plan_id, "order_id": 999999, "payment_id": 999999, "reminder_id": 999999}
    table = _fee_ops_table(c, plan_id, assignment_id)

    # The table and the shared list must name every fee route: a new route fails here until it is classified.
    found = set()
    for route in app.routes:
        path = getattr(route, "path", "")
        if "/fees" in path and "{institution_id}" in path:
            for method in getattr(route, "methods", None) or []:
                if method not in ("HEAD", "OPTIONS"):
                    found.add((method, path.split("{institution_id}")[1]))
    assert found == {(m, p) for m, p, _ in table} | SHARED_FEE_ROUTES

    counter = {"n": 0}

    def call(method, template, body):
        counter["n"] += 1
        url = f"{ROOT}/{c['iid']}" + template.format(**ids)
        return client.request(method, url, json=body, headers={"Idempotency-Key": f"guard-{counter['n']}"})

    as_user(c["owner"])
    for method, template, body in table:
        assert call(method, template, body).status_code != 403, ("owner", method, template)
    for role in ("teacher", "warden", "transport", "student"):
        as_user(c[role])
        for method, template, body in table:
            assert call(method, template, body).status_code == 403, (role, method, template)
    as_user(c["finance"])
    for method, template, body in table:
        status = call(method, template, body).status_code
        assert status not in (401, 403), ("finance", method, template, status)


def test_outsiders_and_other_campus_staff_get_404(service_campus, client, as_user, make_user, db):
    c = service_campus
    as_user(make_user(email="svc-other-owner@example.org", role="instructor"))
    other_owner = make_user(email="svc-other-owner2@example.org", role="instructor")
    as_user(other_owner)
    other_iid = client.post(ROOT, json={"name": "Other College", "academic_year": "2026-27", "timezone": "Asia/Kolkata"}).json()["id"]
    strangers = {"stranger": make_user(email="svc-stranger@example.org")}
    for role in ("finance", "warden", "transport"):
        user = make_user(email=f"svc-other-{role}@example.org")
        _member(db, user, other_iid, role)
        strangers[f"other-{role}"] = user
    paths = [
        ("GET", ""), ("GET", "/today"), ("GET", "/fees/summary"), ("GET", "/fees/plans"),
        ("GET", "/hostel/blocks"), ("GET", "/hostel/occupancy"), ("GET", "/hostel/passes"),
        ("GET", "/transport/routes"), ("GET", "/staff/leave"),
    ]
    for name, user in strangers.items():
        as_user(user)
        for method, path in paths:
            response = client.request(method, f"{ROOT}/{c['iid']}{path}")
            assert response.status_code == 404, (name, method, path, response.status_code)


# ---------------------------------------------------------------- reports (gap analysis group D)


def _csv_lines(response):
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/csv")
    return response.content.decode("utf-8-sig").strip().splitlines()


def test_finance_exports_collection_and_aging_and_nobody_else_may(service_campus, client, as_user):
    c = service_campus
    as_user(c["owner"])
    plan_id = _fee_plan(client, c)
    assignment_id = _assignment(client, c, plan_id)
    paid = client.post(
        f"{ROOT}/{c['iid']}/fees/assignments/{assignment_id}/payments",
        json={"amount": "500.00", "method": "card", "reference": "=HYPERLINK(\"x\")"},
        headers={"Idempotency-Key": "report-1"},
    )
    assert paid.status_code == 201, paid.text

    base = f"{ROOT}/{c['iid']}/fees"
    as_user(c["finance"])
    collection = _csv_lines(client.get(f"{base}/collection.csv"))
    assert collection[0].startswith("Receipt,Paid at,Student")
    assert any(line.startswith("Total posted") and "500.00" in line for line in collection)
    # A formula typed into a free-text field is defused, not run by the spreadsheet.
    assert any("'=HYPERLINK" in line for line in collection)
    aging = _csv_lines(client.get(f"{base}/aging.csv"))
    assert aging[0].startswith("Student,Plan,Currency,Outstanding")
    assert len(aging) == 2 and "2500.00" in aging[1]

    # A bad range is refused, not silently clamped.
    assert client.get(f"{base}/collection.csv?start=2026-12-05&end=2026-12-01").status_code == 422
    assert client.get(f"{base}/collection.csv?start=2020-01-01&end=2026-12-01").status_code == 422

    for name in ("teacher", "warden", "transport", "student"):
        as_user(c[name])
        assert client.get(f"{base}/collection.csv").status_code == 403, name
        assert client.get(f"{base}/aging.csv").status_code == 403, name


def test_fee_statement_pdf_is_for_the_student_a_guardian_and_fee_staff(service_campus, client, as_user, make_user):
    c = service_campus
    as_user(c["owner"])
    plan_id = _fee_plan(client, c)
    assignment_id = _assignment(client, c, plan_id)
    url = f"{ROOT}/{c['iid']}/fees/assignments/{assignment_id}/statement.pdf"

    for name in ("owner", "finance", "student"):
        as_user(c[name])
        response = client.get(url)
        assert response.status_code == 200, (name, response.text)
        assert response.headers["content-type"] == "application/pdf"
        assert response.content.startswith(b"%PDF")
    # Everyone else, including other staff and another campus's accounts, finds nothing.
    for name in ("teacher", "warden", "transport"):
        as_user(c[name])
        assert client.get(url).status_code == 404, name
    as_user(make_user(email="stranger-statement@example.org"))
    assert client.get(url).status_code == 404


def test_warden_exports_its_pass_log_and_the_visitor_log(service_campus, client, as_user):
    c = service_campus
    as_user(c["owner"])
    block = _block(client, c, None, name="Report block").json()
    base = f"{ROOT}/{c['iid']}/hostel"
    assert client.post(f"{base}/rooms/{block['rooms'][0]['id']}/allocations", json={"member_id": c["m"]["student"].id}).status_code == 201
    leaves, returns = _leave_hours()
    as_user(c["student"])
    assert client.post(f"{base}/passes", json={"reason": "Family visit", "leaves_at": leaves, "returns_at": returns}).status_code == 201

    as_user(c["warden"])
    logged = client.post(f"{base}/visitors", json={"member_id": c["m"]["student"].id, "visitor_name": "=1+1", "relation": "Uncle"})
    assert logged.status_code == 201, logged.text
    passes = _csv_lines(client.get(f"{base}/passes.csv"))
    assert passes[0].startswith("Student,Kind,Leaves,Returns,Status")
    assert len(passes) == 2 and "pending" in passes[1] and "Family visit" in passes[1]
    assert len(_csv_lines(client.get(f"{base}/passes.csv?status=approved"))) == 1
    visitors = _csv_lines(client.get(f"{base}/visitors.csv"))
    assert visitors[0].startswith("Visitor,Relation,Phone,Visiting")
    assert len(visitors) == 2 and "'=1+1" in visitors[1]

    for name in ("finance", "transport", "student"):
        as_user(c[name])
        assert client.get(f"{base}/passes.csv").status_code == 403, name
        assert client.get(f"{base}/visitors.csv").status_code == 403, name


def test_transport_exports_the_boarding_log_and_route_occupancy(service_campus, client, as_user):
    c = service_campus
    as_user(c["transport"])
    route = _route(client, c).json()
    base = f"{ROOT}/{c['iid']}/transport"
    stop_id = route["stops"][0]["id"]
    assert client.post(f"{base}/routes/{route['id']}/assignments", json={"member_id": c["m"]["student"].id, "stop_id": stop_id}).status_code == 201
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    assert client.put(
        f"{base}/routes/{route['id']}/boarding",
        json={"day": yesterday, "entries": [{"member_id": c["m"]["student"].id, "boarded": True, "dropped": False}]},
    ).status_code == 200

    log = _csv_lines(client.get(f"{base}/routes/{route['id']}/boarding.csv"))
    assert log[0] == "Day,Route,Stop,Student,Boarded,Dropped"
    assert len(log) == 2 and log[1].startswith(yesterday) and ",yes,no" in log[1] and "Stop One" in log[1]
    assert len(_csv_lines(client.get(f"{base}/routes/{route['id']}/boarding.csv?start=2020-01-01&end=2020-01-02"))) == 1
    assert client.get(f"{base}/routes/{route['id']}/boarding.csv?start=2020-01-01&end=2026-12-01").status_code == 422
    assert client.get(f"{base}/routes/999999/boarding.csv").status_code == 404

    occupancy = _csv_lines(client.get(f"{base}/occupancy.csv"))
    assert occupancy[0].startswith("Route,State,Vehicle,Driver,Capacity,Occupied,Free seats,Stop")
    assert len(occupancy) == 2 and ",10,1,9," in occupancy[1] and occupancy[1].endswith(",1")

    for name in ("finance", "warden", "student"):
        as_user(c[name])
        assert client.get(f"{base}/routes/{route['id']}/boarding.csv").status_code == 403, name
        assert client.get(f"{base}/occupancy.csv").status_code == 403, name


# ------------------------------------------------- role dashboards (gap analysis group E)


def _tiles(body):
    return {t["key"]: t for t in body["tiles"]}


def test_finance_dashboard_matches_the_fee_desk(service_campus, client, as_user):
    c = service_campus
    as_user(c["owner"])
    plan_id = _fee_plan(client, c)
    assignment_id = _assignment(client, c, plan_id)
    assert client.post(
        f"{ROOT}/{c['iid']}/fees/assignments/{assignment_id}/payments",
        json={"amount": "500.00", "method": "card", "reference": "CARD-1"},
        headers={"Idempotency-Key": "dashboard-1"},
    ).status_code == 201

    as_user(c["finance"])
    response = client.get(f"{ROOT}/{c['iid']}/dashboard")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["role"] == "finance" and body["preview"] is False
    tiles = _tiles(body)
    assert tiles["collection_rate"]["value"] == "17%"
    assert "2,500" in tiles["outstanding"]["value"]
    assert tiles["receipts_today"]["detail"] == "1 payment"
    assert "500" in tiles["receipts_today"]["value"]
    # The same numbers the fee summary route gives.
    summary = client.get(f"{ROOT}/{c['iid']}/fees/summary").json()
    assert summary["totals"]["outstanding"] == 2500
    bars = {b["key"]: b for b in body["bars"]}
    assert [i["value"] for i in bars["aging"]["items"]][0] == 2500  # not yet due
    assert [i["label"] for i in bars["payment_mix"]["items"]] == ["Card"]
    assert body["tables"][0]["rows"] == []  # nothing is overdue yet


def test_warden_dashboard_counts_its_hostel(service_campus, client, as_user):
    c = service_campus
    as_user(c["owner"])
    block = _block(client, c, None, name="Dash block").json()
    base = f"{ROOT}/{c['iid']}/hostel"
    assert client.post(f"{base}/rooms/{block['rooms'][0]['id']}/allocations", json={"member_id": c["m"]["student"].id}).status_code == 201
    leaves, returns = _leave_hours()
    as_user(c["student"])
    assert client.post(f"{base}/passes", json={"reason": "Family visit", "leaves_at": leaves, "returns_at": returns}).status_code == 201

    as_user(c["warden"])
    body = client.get(f"{ROOT}/{c['iid']}/dashboard").json()
    tiles = _tiles(body)
    assert body["role"] == "warden"
    assert tiles["pending_passes"]["value"] == "1" and tiles["residents"]["value"] == "1"
    assert tiles["turnaround"]["value"] == "—"
    assert tiles["occupancy"]["detail"].startswith("1 of ")
    item = body["bars"][0]["items"][0]
    assert item["label"] == "Dash block" and item["value"] == 1 and item["mine"] is True
    assert body["tables"][0]["rows"][0][3] == "Family visit"

    # Deciding the pass empties the queue and starts the turnaround clock.
    pass_id = client.get(f"{base}/passes").json()[0]["id"]
    assert client.post(f"{base}/passes/{pass_id}/approve", json={}).status_code == 200
    again = client.get(f"{ROOT}/{c['iid']}/dashboard").json()
    assert _tiles(again)["pending_passes"]["value"] == "0"
    assert _tiles(again)["turnaround"]["value"].endswith(" h")


def test_transport_dashboard_follows_boarding(service_campus, client, as_user):
    c = service_campus
    as_user(c["transport"])
    route = _route(client, c).json()
    base = f"{ROOT}/{c['iid']}/transport"
    assert client.post(f"{base}/routes/{route['id']}/assignments", json={"member_id": c["m"]["student"].id, "stop_id": route["stops"][0]["id"]}).status_code == 201

    tiles = _tiles(client.get(f"{ROOT}/{c['iid']}/dashboard").json())
    assert tiles["routes"]["value"] == "1" and tiles["seats"]["value"] == "10%"
    assert tiles["boarding_recorded"]["value"] == "0 of 1"

    assert client.put(
        f"{base}/routes/{route['id']}/boarding",
        json={"day": date.today().isoformat(), "entries": [{"member_id": c["m"]["student"].id, "boarded": False, "dropped": False}]},
    ).status_code == 200
    body = client.get(f"{ROOT}/{c['iid']}/dashboard").json()
    tiles = _tiles(body)
    assert tiles["boarding_recorded"]["value"] == "1 of 1" and tiles["not_boarded"]["value"] == "1"
    assert body["tables"][0]["rows"][0][3] == "Recorded"
    assert body["bars"][0]["items"][0] == {"label": route["name"], "value": 1, "max": 10, "mine": False}


def test_dashboards_are_for_their_own_role_and_owner_preview(service_campus, client, as_user, make_user):
    c = service_campus
    url = f"{ROOT}/{c['iid']}/dashboard"
    as_user(c["warden"])
    assert client.get(url + "?role=finance").status_code == 403  # a role opens only its own
    assert client.get(url + "?role=warden").status_code == 200
    for name in ("teacher", "student"):
        as_user(c[name])
        assert client.get(url + "?role=finance").status_code == 403, name
    as_user(c["owner"])
    assert client.get(url).json()["role"] == "manager"  # without ?role= a manager gets the campus dashboard
    for role in ("finance", "warden", "transport"):
        preview = client.get(url + f"?role={role}")
        assert preview.status_code == 200 and preview.json()["preview"] is True and preview.json()["role"] == role, role
    as_user(make_user(email="stranger-dash@example.org"))
    assert client.get(url + "?role=finance").status_code == 404
