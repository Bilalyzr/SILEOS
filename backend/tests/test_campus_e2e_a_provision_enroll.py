"""Lifecycle chains 1 and 2: SILEOS provisions a campus with quotas and modules; the campus admin admits and enrolls.

Everything is created through real routes, each role reads with its own login, and writes are re-read.
"""
from datetime import date, timedelta

import pytest

from tests.e2e_support import e2e, tag, PASSWORD  # noqa: F401

S = "/api/v1/superadmin"
A = "/api/v1/administration"
ROOT = "/api/v1/institutions"


def ok(r, code=200):
    assert r.status_code == code, f"{r.request.method} {r.request.url.path}: {r.status_code} {r.text[:400]}"
    return r.json()


class Campus:
    """One institution provisioned through the wizard, with its own platform owner and campus admin logins."""

    def __init__(self, e2e, quotas=None, modules=None):
        self.e2e, self.c, self.key = e2e, e2e.client, tag()
        self.boss = e2e.platform_admin()
        self.admin_email = f"admin-{self.key}@example.com"
        self.quotas = {"maxStudents": 20, "maxStaff": 10, "maxMembers": 60, "maxBatches": 6, "maxCourses": 6, **(quotas or {})}
        self.modules = {"HOSTEL": True, "TRANSPORT": True, "FINANCE": True, "EXAMS": True, **(modules or {})}
        made = ok(self.c.post(f"{S}/institutions", headers=self.boss, json={
            "name": f"E2E College {self.key}", "slug": f"e2e-{self.key}", "type": "COLLEGE", "planPreset": "CUSTOM",
            "quotas": self.quotas, "enabledModules": self.modules, "ownerMode": "INVITE_NEW",
            "owner": {"name": "Campus Admin", "email": self.admin_email, "sendInviteEmail": False, "tempPassword": PASSWORD},
        }), 201)
        self.iid = made["institution"]["id"]
        self.year = made["institution"]["academic_year"]
        self.admin = e2e.login(self.admin_email)

    def url(self, path=""):
        return f"{ROOT}/{self.iid}{path}"

    def batch(self, capacity=0, name=None):
        return ok(self.c.post(self.url("/admin/batches"), headers=self.admin, json={
            "name": name or f"B-{tag()}", "academic_year": self.year, "max_capacity": capacity}), 201)

    def batch_row(self, batch_id):
        return next(b for b in ok(self.c.get(self.url("/admin/batches"), headers=self.admin)) if b["id"] == batch_id)

    def account(self, role, email=None, headers=None):
        """A sign-in minted by the campus admin. Returns the raw response."""
        return self.c.post(self.url("/accounts"), headers=headers or self.admin, json={
            "full_name": f"E2E {role.title()}", "email": email or f"{role}-{tag()}@example.com", "role": role, "department": ""})

    def login_as(self, role):
        made = ok(self.account(role), 201)
        return self.e2e.login(made["email"], made["temporary_password"])

    def intake(self):
        program = ok(self.c.post(self.url("/admissions/programs"), headers=self.admin, json={
            "name": f"B.Tech {tag()}", "code": f"BT{tag()}", "duration_months": 48, "status": "active"}), 201)
        today = date.today()
        row = ok(self.c.post(self.url("/admissions/intakes"), headers=self.admin, json={
            "program_id": program["id"], "name": f"Intake {tag()}", "academic_year": self.year, "capacity": 50, "status": "open",
            "closes_on": str(today + timedelta(days=30)), "starts_on": str(today + timedelta(days=60))}), 201)
        return program["id"], row["id"]

    def apply(self, intake):
        email = f"applicant-{tag()}@example.com"
        app = ok(self.c.post(self.url("/admissions/applications"), headers=self.admin, json={
            "full_name": "Asha Rao", "email": email, "program_id": intake[0], "intake_id": intake[1]}), 201)
        app = ok(self.c.post(self.url(f"/admissions/applications/{app['id']}/documents"), headers=self.admin, json={
            "kind": "marksheet", "label": "Marksheet", "required": True}), 201)
        return {"id": app["id"], "email": email, "document": app["documents"][0]["id"]}

    def desk(self, app):
        return ok(self.c.get(self.url(f"/admin/applications/{app['id']}"), headers=self.admin))

    def advance(self, app, action="next"):
        return ok(self.c.post(self.url(f"/admin/applications/{app['id']}/advance"), headers=self.admin, json={"action": action}))

    def admit(self, app, fee=50000):
        """Document check, shortlist, offer and acceptance, one desk action at a time."""
        base = self.url(f"/admin/applications/{app['id']}")
        if self.desk(app)["stage"] == "INQUIRY":
            self.advance(app)
        ok(self.c.put(f"{base}/documents/{app['document']}", headers=self.admin, json={"status": "verified"}))
        assert self.desk(app)["stage"] == "DOCS_VERIFIED"
        ok(self.c.put(f"{base}/score", headers=self.admin, json={"score": 82}))
        self.advance(app)
        assert self.desk(app)["stage"] == "SHORTLISTED"
        ok(self.c.put(f"{base}/offer-fee", headers=self.admin, json={"amount": fee}))
        self.advance(app)
        assert self.desk(app)["stage"] == "OFFER_SENT"
        self.advance(app, "accept_offer")
        assert self.desk(app)["can_enroll"] is True
        return app

    def enroll(self, app, batch_id, **over):
        body = {"batch_id": batch_id, "admission_fee": 5000, **over}
        return self.c.post(self.url(f"/admin/applications/{app['id']}/enroll"), headers=self.admin, json=body)

    def invoices(self, headers):
        body = ok(self.c.get(self.url("/finance/invoices"), headers=headers))
        return body if isinstance(body, list) else body["items"]

    def cannot_log_in(self, email):
        r = self.c.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
        assert r.status_code in (400, 401, 404), f"a login exists for {email}: {r.status_code} {r.text[:200]}"
        people = ok(self.c.get(self.url("/admin/students"), headers=self.admin))
        assert email not in str(people), "a student record was left behind"


# ------------------------------------------------------------------ chain 1


def test_the_admin_reads_exactly_the_provisioned_limits_and_cannot_change_them(e2e):
    campus = Campus(e2e, quotas={"maxStudents": 7, "maxStaff": 9, "maxMembers": 40, "maxBatches": 3, "maxCourses": 4},
                    modules={"TRANSPORT": False})
    c, h, iid = campus.c, campus.admin, campus.iid

    def limits():
        return ok(c.get(f"{A}/plan", headers=h))["limits"]

    got = limits()
    assert {k: got[k] for k in campus.quotas} == campus.quotas
    seats = ok(c.get(f"{A}/seats", headers=h))
    assert seats["students"]["limit"] == 7 and seats["staff"]["limit"] == 9, seats
    assert ok(c.get(f"{A}/usage", headers=h))["institutionId"] == iid
    flags = {f["moduleKey"]: f["enabled"] for f in ok(c.get(f"{A}/feature-flags", headers=h))}
    assert {k: flags[k] for k in campus.modules} == campus.modules

    save = {"tier": "ENTERPRISE", "billingCycle": "ANNUAL", "status": "ACTIVE", "limits": {"maxStudents": 9999, "maxBatches": 999}}
    refused = {
        "read tenants": c.get(f"{S}/tenants", headers=h),
        "read subscription": c.get(f"{S}/subscriptions/{iid}", headers=h),
        "save subscription": c.put(f"{S}/subscriptions/{iid}", headers=h, json=save),
        "switch a module on": c.put(f"{S}/subscriptions/{iid}/modules/TRANSPORT", headers=h, json={"enabled": True}),
        "create institution": c.post(f"{S}/institutions", headers=h, json={"name": "Sneaky", "ownerMode": "ASSIGN_SELF"}),
        "buy a plan": c.post(campus.url("/billing/subscribe"), headers=h, json={"plan": "enterprise", "expected_plan_id": "plan_x"}),
    }
    assert {k: r.status_code for k, r in refused.items()} == {k: 403 for k in refused}, {k: r.text[:150] for k, r in refused.items()}
    for path, body in ((f"{A}/plan", {"tier": "ENTERPRISE"}), (f"{A}/feature-flags/TRANSPORT", {"enabled": True})):
        r = c.put(path, headers=h, json=body)
        assert r.status_code == 403, f"{path}: {r.status_code} {r.text[:200]}"
    after = limits()
    assert {k: after[k] for k in campus.quotas} == campus.quotas
    snap = ok(c.get(f"{S}/subscriptions/{iid}", headers=campus.boss))
    assert {m["key"]: m["enabled"] for m in snap["modules"]}["TRANSPORT"] is False


def test_an_existing_campus_admin_can_be_linked_as_owner(e2e):
    first = Campus(e2e)
    key = tag()
    made = ok(first.c.post(f"{S}/institutions", headers=first.boss, json={
        "name": f"Linked {key}", "slug": f"linked-{key}", "planPreset": "CUSTOM", "ownerMode": "LINK_EXISTING",
        "owner": {"email": first.admin_email}}), 201)
    iid = made["institution"]["id"]
    assert made["ownerAccount"]["status"] == "LINKED"
    assert {first.iid, iid} <= {w["id"] for w in ok(first.c.get(ROOT, headers=first.admin))}
    assert ok(first.c.get(f"{ROOT}/{iid}", headers=first.admin))["institution"]["id"] == iid


MODULE_GETS = {
    "HOSTEL": ["/hostel/blocks"],
    "TRANSPORT": ["/transport/routes"],
    "FINANCE": ["/finance/invoices", "/finance/receipts", "/finance/heads"],
    "EXAMS": ["/exams", "/admin/exam-cycles", "/admin/grading-scale"],
}


def test_a_module_that_is_off_refuses_its_apis(e2e):
    campus = Campus(e2e, modules={k: False for k in MODULE_GETS})
    c, h = campus.c, campus.admin

    def check(off):
        for key, paths in MODULE_GETS.items():
            for path in paths:
                r = c.get(campus.url(path), headers=h)
                if key in off:
                    assert r.status_code == 403 and r.json().get("moduleDisabled") == key, f"{key} off, {path}: {r.status_code} {r.text[:200]}"
                else:
                    assert r.status_code == 200, f"{key} on, {path}: {r.status_code} {r.text[:200]}"

    check(set(MODULE_GETS))
    for key in MODULE_GETS:
        ok(c.put(f"{S}/subscriptions/{campus.iid}/modules/{key}", headers=campus.boss, json={"enabled": True}))
    check(set())
    ok(c.put(f"{S}/subscriptions/{campus.iid}/modules/HOSTEL", headers=campus.boss, json={"enabled": False}))
    check({"HOSTEL"})


def refused_by_cap(r, word):
    assert r.status_code == 409, f"expected the {word} cap to refuse: {r.status_code} {r.text[:200]}"
    detail = r.json()["detail"].lower()
    assert "limit" in detail and word in detail, detail


def test_the_batch_and_course_caps_refuse_on_every_creation_route(e2e):
    campus = Campus(e2e, quotas={"maxBatches": 2, "maxCourses": 2})
    c, h = campus.c, campus.admin
    campus.batch()
    campus.batch()
    refused_by_cap(c.post(campus.url("/admin/batches"), headers=h, json={"name": "Third", "academic_year": campus.year}), "batches")
    refused_by_cap(c.post(campus.url("/batches"), headers=h, json={"name": "Third", "academic_year": campus.year}), "batches")
    assert len(ok(c.get(campus.url("/admin/batches"), headers=h))) == 2

    ok(c.post(campus.url("/admin/catalog"), headers=h, json={"code": "C1", "title": "Course one"}), 201)
    ok(c.post(campus.url("/learning-courses"), headers=h, json={"title": "Course two"}), 201)
    refused_by_cap(c.post(campus.url("/admin/catalog"), headers=h, json={"code": "C3", "title": "Course three"}), "courses")
    refused_by_cap(c.post(campus.url("/learning-courses"), headers=h, json={"title": "Course three"}), "courses")


def test_the_student_seat_cap_refuses_accounts_and_enrollment(e2e):
    campus = Campus(e2e, quotas={"maxStudents": 1})
    batch = campus.batch()
    intake = campus.intake()
    app = campus.admit(campus.apply(intake))
    ok(campus.account("student"), 201)
    r = campus.account("student")
    assert r.status_code == 409 and "seat limit" in r.json()["detail"].lower(), r.text
    r = campus.enroll(app, batch["id"])
    assert r.status_code == 409 and "seat limit" in r.json()["detail"].lower(), f"{r.status_code} {r.text[:300]}"
    campus.cannot_log_in(app["email"])
    assert campus.batch_row(batch["id"])["current_strength"] == 0
    assert campus.invoices(campus.admin) == []
    assert campus.desk(app)["stage"] != "ENROLLED"


# ------------------------------------------------------------------ chain 2


def test_admission_to_enrolled_student(e2e):
    campus = Campus(e2e)
    c = campus.c
    batch = campus.batch(capacity=3, name="CSE-A")
    other = campus.batch(capacity=3, name="ECE-A")
    assert campus.batch_row(batch["id"])["max_capacity"] == 3
    app = campus.apply(campus.intake())

    early = campus.enroll(app, batch["id"])
    assert early.status_code == 409, early.text
    campus.admit(app)
    made = ok(campus.enroll(app, batch["id"]), 201)
    member_id = made["student_member_id"]

    assert campus.batch_row(batch["id"])["current_strength"] == 1
    assert campus.batch_row(other["id"])["current_strength"] == 0
    assert campus.desk(app)["stage"] == "ENROLLED"
    assert app["email"] in str(ok(c.get(campus.url(f"/admin/students/{member_id}"), headers=campus.admin)))
    assert campus.enroll(app, batch["id"]).status_code == 409

    finance = campus.login_as("finance")
    mine = [i for i in campus.invoices(finance) if i.get("student_member_id") == member_id]
    assert len(mine) == 1, mine
    assert mine[0]["id"] == made["invoice"]["id"]
    assert made["invoice"]["gross_amount"] == 55000 and made["invoice"]["source_module"] == "ADMISSIONS"

    student = e2e.login(made["email"], made["temporary_password"])
    seen = ok(c.get(campus.url(), headers=student))
    assert [b["id"] for b in seen["batches"]] == [batch["id"]], seen["batches"]
    profile = ok(c.get(campus.url("/student/profile"), headers=student))
    assert profile["member_id"] == member_id and profile["name"] == "Asha Rao"
    assert profile["id_qr_payload"] == f"campus-os:student:{campus.iid}:{member_id}"
    ok(c.get(campus.url("/student/dashboard"), headers=student))
    own = ok(c.get(campus.url("/finance/my"), headers=student))
    pending = [i for i in own["invoices"] if i["id"] == made["invoice"]["id"]]
    assert pending and str(pending[0]["status"]).upper() in ("UNPAID", "PENDING", "ISSUED", "DUE"), own["invoices"]


def test_the_student_profile_api_returns_the_students_email(e2e):
    campus = Campus(e2e)
    email = f"student-{tag()}@example.com"
    made = ok(campus.account("student", email), 201)
    student = e2e.login(email, made["temporary_password"])
    assert ok(campus.c.get(campus.url("/student/profile"), headers=student))["email"] == email


def full_batch(e2e):
    """A campus whose one-seat batch was filled by a real one-click enrollment."""
    campus = Campus(e2e)
    batch = campus.batch(capacity=1)
    intake = campus.intake()
    ok(campus.enroll(campus.admit(campus.apply(intake)), batch["id"]), 201)
    assert campus.batch_row(batch["id"])["current_strength"] == 1
    return campus, batch, intake


def test_one_click_enroll_refuses_a_full_batch_and_leaves_nothing(e2e):
    campus, batch, intake = full_batch(e2e)
    app = campus.admit(campus.apply(intake))
    before = len(campus.invoices(campus.admin))
    r = campus.enroll(app, batch["id"])
    assert r.status_code == 409 and "full" in r.json()["detail"].lower(), r.text
    campus.cannot_log_in(app["email"])
    assert campus.batch_row(batch["id"])["current_strength"] == 1
    assert len(campus.invoices(campus.admin)) == before
    assert campus.desk(app)["stage"] != "ENROLLED"


def test_adding_a_batch_member_refuses_a_full_batch(e2e):
    campus, batch, _ = full_batch(e2e)
    email = f"student-{tag()}@example.com"
    ok(campus.account("student", email), 201)
    members = ok(campus.c.get(campus.url(), headers=campus.admin))["members"]
    member_id = next(m["id"] for m in members if m.get("email") == email)
    r = campus.c.post(campus.url(f"/batches/{batch['id']}/members"), headers=campus.admin, json={"member_ids": [member_id]})
    strength = campus.batch_row(batch["id"])["current_strength"]
    assert r.status_code == 409 and strength == 1, f"one-seat batch now holds {strength}: {r.status_code} {r.text[:200]}"


def test_admissions_convert_refuses_a_full_batch(e2e):
    campus, batch, intake = full_batch(e2e)
    app = campus.admit(campus.apply(intake))
    ok(campus.account("student", app["email"]), 201)
    version = campus.desk(app)["version"]
    r = campus.c.post(campus.url(f"/admissions/applications/{app['id']}/convert"), headers=campus.admin,
                      json={"batch_id": batch["id"], "expected_version": version})
    strength = campus.batch_row(batch["id"])["current_strength"]
    assert r.status_code == 409 and strength == 1, f"one-seat batch now holds {strength}: {r.status_code} {r.text[:200]}"


def test_enrollment_with_finance_off_is_observed(e2e):
    """Observation only: the module gate is by path, and enrollment is not a finance path."""
    campus = Campus(e2e, modules={"FINANCE": False})
    batch = campus.batch()
    app = campus.admit(campus.apply(campus.intake()))
    r = campus.enroll(app, batch["id"])
    print("FINANCE OFF enroll:", r.status_code, "invoice:", r.json().get("invoice", {}) and r.json()["invoice"].get("id"))
