"""Campus OS lifecycle chains 5 (finance), 6 (hostel) and 7 (transport), end to end through the real API.

Every record after the platform account is created through a route, each role reads with its own login, and writes
are re-read. Setup steps assert at once; the requirements under test are collected with `Checks`, so one broken rule
does not hide the rules after it.
"""
import time
from datetime import date, datetime, timedelta, timezone

from tests.e2e_support import PASSWORD, e2e, tag  # noqa: F401

ROOT = "/api/v1/institutions"


class Checks:
    def __init__(self):
        self.broken = []

    def __call__(self, ok, what, evidence=""):
        if not ok:
            self.broken.append(f"{what} :: {str(evidence)[:300]}")

    def done(self):
        assert not self.broken, "\n".join(["Broken requirements:"] + self.broken)


def ok(response, status=(200, 201)):
    assert response.status_code in status, f"{response.request.method} {response.request.url}: {response.status_code} {response.text[:400]}"
    return response.json()


class Campus:
    """One provisioned institution and its signed-in people."""

    def __init__(self, e2e, students=3):
        self.api = e2e.client
        key = tag()
        boss = e2e.platform_admin()
        owner_email = f"owner-{key}@example.com"
        made = ok(self.api.post("/api/v1/superadmin/institutions", headers=boss, json={
            "name": f"E2E College {key}", "type": "COLLEGE", "slug": f"e2e-{key}", "planPreset": "ENTERPRISE",
            "subscription": {"priceAmount": 90000}, "owner": {"name": "Owner Person", "email": owner_email},
        }))
        self.iid = made["institution"]["id"]
        self.base = f"{ROOT}/{self.iid}"
        token = made["ownerAccount"]["inviteUrl"].split("token=")[1].split("&")[0]
        ok(self.api.post("/api/v1/auth/reset-password", json={"token": token, "new_password": PASSWORD}))
        time.sleep(1.1)  # a password reset revokes every token issued in that same second (by design)
        owner = e2e.login(owner_email)
        self.h, emails = {"owner": owner}, {}
        people = [("admin", "admin"), ("finance", "finance"), ("warden", "warden"), ("transport", "transport")]
        people += [(f"s{n}", "student") for n in range(students)]
        for name, role in people:
            emails[name] = f"{name}-{key}@example.com"
            account = ok(self.api.post(f"{self.base}/accounts", headers=owner,
                                       json={"full_name": f"{name.title()} {key}", "email": emails[name], "role": role}))
            self.h[name] = e2e.login(emails[name], account["temporary_password"])
        rows = ok(self.api.get(self.base, headers=owner))["members"]
        by_email = {r["email"]: r.get("id", r.get("member_id")) for r in rows}
        self.m = {name: by_email[email] for name, email in emails.items()}

    def get(self, who, path, **kw):
        return self.api.get(f"{self.base}{path}", headers=self.h[who], **kw)

    def post(self, who, path, body=None, **kw):
        return self.api.post(f"{self.base}{path}", headers=self.h[who], json=body, **kw)

    def put(self, who, path, body):
        return self.api.put(f"{self.base}{path}", headers=self.h[who], json=body)

    # ledger helpers
    def invoice(self, student, amount, source="ACADEMICS"):
        return ok(self.post("finance", "/finance/invoices", {
            "student_member_id": self.m[student], "academic_year": "2026-27", "term_label": "Term 1",
            "line_items": [{"feeHeadId": 1, "description": "Fee", "amount": amount}],
            "due_date": (date.today() + timedelta(days=20)).isoformat(), "source_module": source}))

    def pay(self, student, invoice_id, amount, mode="CASH", cheque=None):
        return self.post("finance", "/finance/payments", {
            "student_member_id": self.m[student], "invoice_allocations": [{"invoiceId": invoice_id, "amount": amount}],
            "payment_mode": mode, "cheque_meta": cheque})

    def my_invoice(self, student, invoice_id):
        return next(i for i in ok(self.get(student, "/finance/my"))["invoices"] if i["id"] == invoice_id)

    def pay_tuition(self, assignment_id, amount):
        return ok(self.api.post(
            f"{self.base}/fees/assignments/{assignment_id}/payments",
            headers={**self.h["finance"], "Idempotency-Key": f"e2e-{tag()}"},
            json={"amount": str(amount), "method": "cash", "received_by_member_id": self.m["finance"]}))


# ------------------------------------------------------------------ chain 5: finance


def test_chain5_finance_collection(e2e):
    c, check = Campus(e2e), Checks()

    # issued -> partially paid -> paid, with sequential receipts
    inv = c.invoice("s0", 10000)
    assert c.my_invoice("s0", inv["id"])["status"] == "ISSUED"
    first = ok(c.pay("s0", inv["id"], 4000))
    row = c.my_invoice("s0", inv["id"])
    check((row["status"], row["balance_due"]) == ("PARTIALLY_PAID", 6000), "partial payment", row)
    second = ok(c.pay("s0", inv["id"], 6000))
    row = c.my_invoice("s0", inv["id"])
    check((row["status"], row["balance_due"]) == ("PAID", 0), "full payment", row)
    numbers = [r["receipt_number"] for r in (first, second)]
    check(int(numbers[1].rsplit("-", 1)[1]) == int(numbers[0].rsplit("-", 1)[1]) + 1, "receipts are sequential", numbers)

    # cheque: nothing credited until cleared; a bounce leaves the balance owed
    inv = c.invoice("s0", 5000)
    cheque = ok(c.pay("s0", inv["id"], 5000, "CHEQUE_DD", {"chequeNo": "000111", "bankName": "SBI"}))
    check(cheque["status"] == "PENDING_CLEARANCE" and c.my_invoice("s0", inv["id"])["balance_due"] == 5000,
          "cheque pending clearance does not credit", cheque)
    ok(c.post("finance", f"/finance/payments/{cheque['id']}/clear"))
    row = c.my_invoice("s0", inv["id"])
    check((row["status"], row["balance_due"]) == ("PAID", 0), "cleared cheque credits", row)
    inv = c.invoice("s0", 3000)
    bad = ok(c.pay("s0", inv["id"], 3000, "CHEQUE_DD", {"chequeNo": "000222", "bankName": "SBI"}))
    bounced = ok(c.post("finance", f"/finance/payments/{bad['id']}/bounce"))
    row = c.my_invoice("s0", inv["id"])
    check(bounced["status"] == "REVERSED" and row["balance_due"] == 3000 and row["status"] != "PAID",
          "bounced cheque restores the balance", row)
    check(c.post("finance", f"/finance/payments/{bad['id']}/clear").status_code == 409, "a bounced cheque cannot be cleared")

    # one student's payment must not settle another student's invoice
    other = c.invoice("s1", 2000)
    crossed = c.pay("s0", other["id"], 2000)
    check(crossed.status_code in (403, 404, 409, 422) and c.my_invoice("s1", other["id"])["balance_due"] == 2000,
          "payment for student A must not be allocated to student B's invoice",
          f"{crossed.status_code} B balance={c.my_invoice('s1', other['id'])['balance_due']}")

    # daily counter close: cash total of this cashier's receipts for the day they were taken
    day = first["collected_at"][:10]
    receipts = ok(c.get("finance", "/finance/receipts"))
    cash = sum(r["total_amount"] for r in receipts
               if r["payment_mode"] == "CASH" and r["status"] == "POSTED" and r["collected_at"][:10] == day)
    close = ok(c.post("finance", "/finance/counter-close", {"closing_date": day, "physical_cash_counted": cash}))
    check(close["variance"] == 0 and close["system_totals"].get("CASH") == cash, "counter close reconciles", close)
    batches = ok(c.get("finance", "/finance/counter-batches"))
    check(any(b["id"] == close["id"] for b in batches), "counter close persists", batches)

    # waiver drafted by finance, approved by camp_admin, visible on the student's own view
    inv = c.invoice("s2", 8000)
    waiver = ok(c.post("finance", "/finance/concessions", {
        "student_member_id": c.m["s2"], "invoice_id": inv["id"], "request_type": "SCHOLARSHIP", "amount": 3000, "reason": "Merit"}))
    check(c.post("finance", f"/finance/concessions/{waiver['id']}/approve").status_code == 403, "finance cannot self-approve a waiver")
    ok(c.post("admin", f"/finance/concessions/{waiver['id']}/approve"))
    mine = ok(c.get("s2", "/finance/my"))
    check(c.my_invoice("s2", inv["id"])["balance_due"] == 5000 and mine["clearance"]["total_due"] == 5000,
          "approved waiver reduces the student's balance", mine["clearance"])
    check([x["status"] for x in mine["concessions"]] == ["APPROVED"], "student sees the approved waiver", mine["concessions"])

    # the request form allows no invoice: an approved waiver must still reduce what is owed
    loose = ok(c.post("finance", "/finance/concessions", {
        "student_member_id": c.m["s2"], "request_type": "WAIVER", "amount": 1000, "reason": "Hardship"}))
    approved = c.post("admin", f"/finance/concessions/{loose['id']}/approve")
    due = ok(c.get("s2", "/finance/my"))["clearance"]["total_due"]
    check(approved.status_code in (409, 422) or due == 4000,
          "a waiver approved without an invoice must reduce the balance (or be refused)", f"{approved.status_code} total_due={due}")

    refund = ok(c.post("finance", "/finance/refunds", {"student_member_id": c.m["s0"], "amount": 500}))
    check(c.post("finance", f"/finance/refunds/{refund['id']}/approve").status_code == 403, "finance cannot self-approve a refund")
    ok(c.post("admin", f"/finance/refunds/{refund['id']}/approve"))
    ok(c.post("finance", f"/finance/refunds/{refund['id']}/pay"))
    seen = ok(c.get("s0", "/finance/my"))["refunds"]
    check([x["status"] for x in seen] == ["PAID"], "student sees the paid refund", seen)

    # posted receipts and invoices cannot be hard-deleted
    for who in ("finance", "admin", "owner"):
        for path in (f"/finance/invoices/{inv['id']}", f"/finance/payments/{first['id']}", f"/finance/receipts/{first['id']}"):
            status = c.api.delete(f"{c.base}{path}", headers=c.h[who]).status_code
            check(status in (403, 404, 405), f"hard delete refused: {who} {path}", status)
    check(any(r["id"] == first["id"] and r["status"] == "POSTED" for r in ok(c.get("finance", "/finance/receipts"))), "receipt survives")
    check(any(i["id"] == inv["id"] for i in ok(c.get("finance", "/finance/invoices"))), "invoice survives")
    check.done()


# ------------------------------------------------------------------ chain 6: hostel


def test_chain6_hostel(e2e):
    c, check = Campus(e2e), Checks()

    block = ok(c.post("admin", "/hostel/blocks", {
        "name": "Boys A", "gender": "male", "fee_amount": "24000.00", "warden_member_id": c.m["warden"],
        "rooms": [{"number": "101", "capacity": 3, "room_type": "triple"}]}))
    room = block["rooms"][0]
    beds = [b["id"] for b in room["beds"]]
    alloc_path = f"/hostel/rooms/{room['id']}/allocations"

    wrong = c.post("warden", alloc_path, {"member_id": c.m["s2"], "gender": "female"})
    check(wrong.status_code in (409, 422), "wrong gender refused", wrong.text)
    a0 = ok(c.post("warden", alloc_path, {"member_id": c.m["s0"], "gender": "male", "bed_id": beds[0]}))
    taken = c.post("warden", alloc_path, {"member_id": c.m["s1"], "gender": "male", "bed_id": beds[0]})
    check(taken.status_code == 409, "occupied bed refused", taken.text)
    twice = c.post("warden", alloc_path, {"member_id": c.m["s0"], "bed_id": beds[1]})
    check(twice.status_code == 409, "second bed for one student refused", twice.text)
    ok(c.post("warden", alloc_path, {"member_id": c.m["s1"], "gender": "male", "bed_id": beds[1]}))
    for name in ("s0", "s1"):
        ok(c.put("warden", f"/hostel/mess/plans/{c.m[name]}", {"diet_type": "veg"}))

    def dinner():
        return ok(c.get("warden", "/hostel/mess/headcount"))["meals"]["dinner"]["total"]

    assert dinner() == 2

    # gate pass: student requests, warden approves and checks out. Expected return is a few seconds away.
    now = datetime.now(timezone.utc)
    back_by = now + timedelta(seconds=12)
    pass_ = ok(c.post("s0", "/hostel/passes", {
        "kind": "outpass", "reason": "Family visit", "destination": "Town",
        "leaves_at": (now - timedelta(minutes=30)).isoformat(), "returns_at": back_by.isoformat()}))
    assert pass_["status"] == "pending"
    ok(c.post("warden", f"/hostel/passes/{pass_['id']}/approve", {"note": "ok"}))
    out = ok(c.post("warden", f"/hostel/passes/{pass_['id']}/check-out"))
    check(out["status"] in ("checked_out", "overdue"), "pass marked checked out", out["status"])

    call = ok(c.post("warden", "/hostel/roll-calls", {"block_id": block["id"], "session_type": "night_curfew"}))
    entry = next(e for e in call["entries"] if e["member_id"] == c.m["s0"])
    check(entry["status"] == "on_leave", "night roll call pre-tags the student on leave", entry)
    reread = ok(c.get("warden", f"/hostel/roll-calls/{call['id']}"))
    check(next(e for e in reread["entries"] if e["member_id"] == c.m["s0"])["status"] == "on_leave", "on-leave tag persists")
    check(dinner() == 1, "mess headcount subtracts the student who is out", dinner())

    time.sleep(max(0, (back_by - datetime.now(timezone.utc)).total_seconds()) + 1)
    board = ok(c.get("warden", "/hostel/dashboard"))
    check(board["outings"]["overdue"] == 1 and any(p["id"] == pass_["id"] and p["queue"] == "overdue" for p in board["pass_queue"]),
          "past the expected return the pass is overdue on the dashboard", board["outings"])
    mine = next(p for p in ok(c.get("s0", "/hostel/passes")) if p["id"] == pass_["id"])
    check(mine["status"] == "overdue", "student sees the pass overdue", mine["status"])
    ok(c.post("warden", f"/hostel/passes/{pass_['id']}/check-in"))
    check(dinner() == 2, "headcount restored on return", dinner())

    # maintenance complaint takes the free bed out of service
    ticket = ok(c.post("s0", "/hostel/complaints", {"category": "maintenance", "title": "Broken cot", "description": "Bed 3"}))
    ok(c.post("warden", f"/hostel/complaints/{ticket['id']}/bed-block", {"blocks_bed": True, "bed_id": beds[2]}))

    def bed_status(bed_id):
        blocks = ok(c.get("warden", "/hostel/blocks"))
        return next(b["status"] for blk in blocks for r in blk["rooms"] for b in r["beds"] if b["id"] == bed_id)

    check(bed_status(beds[2]) == "maintenance", "complaint puts the bed under maintenance", bed_status(beds[2]))
    refused = c.post("warden", alloc_path, {"member_id": c.m["s2"], "gender": "male", "bed_id": beds[2]})
    check(refused.status_code == 409, "bed under maintenance cannot be allocated", refused.text)

    # vacate: key, inspection and finance dues
    vacate = f"/hostel/allocations/{a0['id']}"
    check(c.post("warden", f"{vacate}/checkout").status_code == 409, "vacate refused with no checklist")
    saved = ok(c.put("warden", f"{vacate}/clearance", {"key_returned": False, "room_inspected": False}))
    text = " ".join(saved["blockers"])
    check("key" in text and "inspected" in text and "due" in text, "clearance lists key, inspection and dues", saved["blockers"])
    saved = ok(c.put("warden", f"{vacate}/clearance", {"key_returned": True, "room_inspected": True}))
    check(c.post("warden", f"{vacate}/checkout").status_code == 409, "vacate refused while the hostel fee is unpaid")
    check(bed_status(beds[0]) == "occupied", "bed stays occupied while blocked")

    cross = ok(c.get("finance", f"/finance/clearance/{c.m['s0']}"))
    check(cross["hostel_due"] > 0 and cross["hostel_cleared"] is False,
          "finance clearance reports the unpaid hostel fee", f"{cross} while warden blockers={saved['blockers']}")

    accounts = ok(c.get("s0", "/fees/me"))["assignments"]
    fee = next(a for a in accounts if float(a.get("balance", 0)) > 0)
    c.pay_tuition(fee.get("id", fee.get("assignment_id")), fee["balance"])
    ready = ok(c.get("warden", f"{vacate}/clearance"))
    check(ready["ready"] is True, "clearance ready once paid", ready["blockers"])

    # a hostel charge raised in the Finance ledger is also a hostel due
    extra = c.invoice("s0", 750, source="HOSTEL")
    early = c.post("warden", f"{vacate}/checkout")
    check(early.status_code == 409, "vacate refused while a HOSTEL invoice in finance is unpaid", f"{early.status_code} {early.text}")
    if early.status_code == 409:
        ok(c.pay("s0", extra["id"], 750))
        ok(c.post("warden", f"{vacate}/checkout"))
    check(bed_status(beds[0]) == "available", "bed available after vacate", bed_status(beds[0]))
    ok(c.post("warden", alloc_path, {"member_id": c.m["s2"], "gender": "male", "bed_id": beds[0]}))
    check.done()


# ------------------------------------------------------------------ chain 7: transport


def test_chain7_transport(e2e):
    c, check = Campus(e2e), Checks()
    key = tag()

    def vehicle(reg, seats):
        return ok(c.post("transport", "/transport/fleet/vehicles", {
            "reg_number": reg, "seating_capacity": seats, "current_odometer_km": 10000}))

    bus = vehicle(f"TN-{key}-1", 1)
    zone = ok(c.post("transport", "/transport/fleet/fee-zones", {"name": "Zone A", "monthly_fee": 800}))
    stops = [{"name": "Gate", "pickup_time": "07:10", "drop_time": "16:20", "fee_zone_id": zone["id"], "monthly_fee": "800"},
             {"name": "Market", "pickup_time": "07:30", "drop_time": "16:00", "fee_zone_id": zone["id"], "monthly_fee": "800"}]
    route = ok(c.post("transport", "/transport/routes", {
        "name": "North", "assigned_vehicle_id": bus["id"], "fee_amount": "1500.00", "stops": stops}))
    assert [(s["sequence"], s["name"], s["fee_zone_id"]) for s in route["stops"]] == [(1, "Gate", zone["id"]), (2, "Market", zone["id"])]

    def assign(route_, student):
        return c.post("transport", f"/transport/routes/{route_['id']}/assignments",
                      {"member_id": c.m[student], "stop_id": route_["stops"][0]["id"]})

    seat = ok(assign(route, "s0"))
    second = assign(route, "s1")
    check(second.status_code == 409, "vehicle seat capacity enforced on allocation",
          f"1-seat vehicle, route.capacity={route['capacity']}: second allocation -> {second.status_code}")
    if second.status_code == 201:
        ok(c.post("transport", f"/transport/assignments/{second.json()['id']}/end"))

    view = ok(c.get("s0", "/transport/my-route"))
    check(view["allocated"] and view["pass"]["pass_number"] and view["pass"]["monthly_fee"] == 800, "student bus pass", view["pass"])

    # billing reaches finance
    accounts = ok(c.get("finance", "/fees/assignments"))
    rows = accounts.get("items", accounts.get("assignments", accounts.get("accounts", []))) if isinstance(accounts, dict) else accounts
    check(bool(seat["fee_assignment_id"]) and any(seat["fee_assignment_id"] in (r.get("id"), r.get("assignment_id")) for r in rows),
          "finance sees the transport fee account", str(accounts)[:300])
    cross = ok(c.get("finance", f"/finance/clearance/{c.m['s0']}"))
    check(cross["transport_due"] > 0, "finance clearance reports the unpaid transport fee", cross)

    zoned = ok(c.post("transport", "/transport/routes", {"name": "Zoned", "stops": stops}))
    billed = ok(assign(zoned, "s2"))
    mine = ok(c.get("s2", "/fees/me"))["assignments"]
    check(bool(billed["fee_assignment_id"]) and sum(float(a.get("balance", 0)) for a in mine) == 800,
          "a stop's fee zone is billed to the student", f"fee_assignment_id={billed['fee_assignment_id']} balances={[a.get('balance') for a in mine]}")

    # fuel log
    fuel = f"/transport/vehicles/{bus['id']}/fuel"
    entry = {"fueled_on": date.today().isoformat(), "rate_per_liter": 90, "total_cost": 900}
    ok(c.post("transport", fuel, {**entry, "odometer_km": 10100, "liters": 10}))
    back = c.post("transport", fuel, {**entry, "odometer_km": 10050, "liters": 10})
    check(back.status_code in (409, 422), "backward odometer rejected", back.text)
    fill = ok(c.post("transport", fuel, {**entry, "odometer_km": 10600, "liters": 50}))
    check(fill["km_per_liter"] == 10, "km/L computed", fill)
    log = ok(c.get("transport", fuel))
    check("10600" in str(log) and "10050" not in str(log), "fuel log persists", log)

    # garage: vehicle grounded, the route's trips flagged for a substitute
    today, later = date.today() + timedelta(days=1), date.today() + timedelta(days=2)
    ok(c.post("transport", "/transport/trips/generate", {"trip_date": today.isoformat()}))

    def trip(day):
        return [t for t in ok(c.get("transport", "/transport/trips", params={"trip_date": day.isoformat(), "date": day.isoformat()}))
                if t["route_id"] == route["id"] and t["trip_date"] == day.isoformat()]

    assert trip(today) and not trip(today)[0]["needs_substitute_vehicle"]
    ticket = ok(c.post("transport", "/transport/maintenance", {"vehicle_id": bus["id"], "title": "Brakes", "ticket_type": "BREAKDOWN_REPAIR"}))
    ok(c.api.patch(f"{c.base}/transport/maintenance/{ticket['id']}", headers=c.h["transport"], json={"status": "IN_GARAGE"}))

    def vehicle_status():
        return next(v["status"] for v in ok(c.get("transport", "/transport/fleet/vehicles")) if v["id"] == bus["id"])

    check(vehicle_status() == "UNDER_MAINTENANCE", "vehicle goes under maintenance", vehicle_status())
    check(bool(trip(today)) and trip(today)[0]["needs_substitute_vehicle"] is True, "existing trip flagged for a substitute", trip(today))
    ok(c.post("transport", "/transport/trips/generate", {"trip_date": later.isoformat()}))
    check(bool(trip(later)) and trip(later)[0]["needs_substitute_vehicle"] is True,
          "trips generated while the bus is in the garage appear on trip logs flagged for a substitute", trip(later))

    # delay shows to the student at once, next to the pass
    ok(c.post("transport", "/transport/incidents", {
        "route_id": route["id"], "incident_type": "BREAKDOWN", "severity": "HIGH", "description": f"Delay {key}"}))
    view = ok(c.get("s0", "/transport/my-route"))
    check(view["pass"]["pass_number"] == seat["pass_number"] and any(n["description"] == f"Delay {key}" for n in view["notices"]),
          "student sees the delay with the bus pass", view["notices"])
    check.done()
