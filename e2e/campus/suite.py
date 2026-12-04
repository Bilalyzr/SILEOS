"""Campus end-to-end suite: a provisioned campus adds Camp-Admin / Camp-Teacher / Camp-Parent /
Camp-Student IDs and every role is checked in a real browser against the live dev site.

The Campus superadmin is the only account that may create institutions
(2026-12-03 role structure), so setup.py provisions the institution through the
service as a throwaway superadmin and hands this suite an existing campus.

Every step is recorded PASS / FAIL / SKIP with evidence (screenshots on failure) and the run keeps going, so one
failure does not hide the next. Results: report.json in the CAMPUS_DIR folder. Uses 5 sign-ins (the site allows
5 per address per 5 minutes), so leave a good gap between runs.
"""
import json, os, re, sys, urllib.request, urllib.error
from playwright.sync_api import sync_playwright

DIR = os.environ.get("CAMPUS_DIR", "/w/campus")  # manifest.json is read from, report.json and shots/ written to, this folder
M = json.load(open(f"{DIR}/manifest.json"))
BASE = os.environ.get("CAMPUS_BASE", "https://sileos.sashainfinity.com")
API = os.environ.get("CAMPUS_API", "http://127.0.0.1:8100/api/v1")
STAMP = M["stamp"]
NAME = M["institution"]["name"]  # the cleanup script removes institutions named 'Campus flow check %'
BATCH = f"Grade 10 A {STAMP}"
ALL = ["overview", "today", "daily", "admissions", "finance", "people", "students", "batches", "courses", "reports",
       "academics", "exams", "staff", "transport", "hostel", "resources", "plan", "settings", "trust"]
MANAGER_ONLY = {"admissions", "plan", "settings", "trust"}
TABS = {"overview": "Overview", "today": "Today", "daily": "Daily campus", "admissions": "Admissions", "finance": "Finance",
        "people": "People", "students": "My students", "batches": "Batches", "courses": "Courses", "reports": "Progress",
        "academics": "Academics", "exams": "Exams", "staff": "Staff", "transport": "Transport", "hostel": "Hostel",
        "resources": "Resources", "plan": "Plan & usage", "settings": "Settings", "trust": "Trust & integrations"}
EXPECT = {"admin": [s for s in ALL if s != "students"],  # managers use People, not My students
          "teacher": [s for s in ALL if s not in MANAGER_ONLY],
          "student": [s for s in ALL if s not in MANAGER_ONLY | {"people", "staff", "students"}]}
LABEL = {"admin": "Camp-Admin", "teacher": "Camp-Teacher", "parent": "Camp-Parent", "student": "Camp-Student"}
EMAIL = {r: f"{r}-{STAMP}@example.com" for r in LABEL}
FULL = {"admin": "Meena Admin", "teacher": "Asha Teacher", "parent": "Kiran Parent", "student": "Ravi Student"}

report = {"institution": NAME, "steps": []}
state = {"iid": str(M["institution"]["id"]), "creds": {}}
os.makedirs(f"{DIR}/shots", exist_ok=True)


def api_get(path):
    req = urllib.request.Request(f"{API}{path}", headers={"Authorization": f"Bearer {M['owner']['token']}"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def api_post(path, body):
    req = urllib.request.Request(
        f"{API}{path}", data=json.dumps(body).encode(), method="POST",
        headers={"Authorization": f"Bearer {M['owner']['token']}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


def step(sid, name, fn, needs=None, page=None):
    if needs and not all(any(s["id"] == n and s["status"] == "PASS" for s in report["steps"]) for n in needs):
        report["steps"].append({"id": sid, "name": name, "status": "SKIP", "detail": f"blocked by {needs}"})
        print(f"SKIP {sid} {name}", flush=True)
        return False
    try:
        detail = fn()
        report["steps"].append({"id": sid, "name": name, "status": "PASS", "detail": detail or ""})
        print(f"PASS {sid} {name}", flush=True)
        return True
    except Exception as error:
        message = " | ".join(l.strip() for l in str(error).splitlines()[:4])[:600] or type(error).__name__
        evidence = {}
        if page is not None:
            try:
                page.screenshot(path=f"{DIR}/shots/{sid}.png")
                evidence = {"url": page.url.replace(BASE, ""), "text": re.sub(r"\s+", " ", page.locator("body").inner_text())[:300]}
            except Exception:
                pass
        report["steps"].append({"id": sid, "name": name, "status": "FAIL", "detail": message, "evidence": evidence})
        print(f"FAIL {sid} {name} :: {message}", flush=True)
        return False


def sign_in(page, email, password):
    page.goto(f"{BASE}/campus/login", wait_until="networkidle")
    page.locator('input[type="email"]').first.fill(email)
    page.locator('input[type="password"]').first.fill(password)
    page.locator('button[type="submit"]').first.click()
    page.wait_for_timeout(4500)


def tabs(page):
    return [t.strip() for t in page.locator("nav.campus-tabs a").all_inner_texts()]


def open_section(page, section):
    page.goto(f"{BASE}/institutions/{state['iid']}/{section}", wait_until="networkidle")
    page.wait_for_timeout(1500)


def create_id(page, role, email=None, expect_error=False):
    page.get_by_role("button", name="Create Camp IDs").click()
    form = page.locator('form[aria-label="Create a Camp ID"]')
    form.locator('input[name="full_name"]').fill(FULL[role])
    form.locator('input[name="email"]').fill(email or EMAIL[role])
    form.locator('select[name="role"]').select_option(role)
    form.get_by_role("button", name="Create ID").click()
    if expect_error:
        page.locator('[role="alert"].campus-error').first.wait_for(timeout=15000)
        text = page.locator('[role="alert"].campus-error').first.inner_text()
        page.get_by_role("button", name="Cancel").click()
        return text
    page.get_by_test_id("camp-credentials").wait_for(timeout=20000)
    vals = page.get_by_test_id("camp-credentials").locator("input").evaluate_all("els => els.map(e => e.value)")
    page.get_by_role("button", name="Done").click()
    page.wait_for_timeout(800)
    return {"email": vals[0], "password": vals[1], "label": vals[2]}


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        ctx = lambda: browser.new_context(viewport={"width": 1400, "height": 1000})
        op = ctx().new_page(); op.set_default_timeout(20000)

        # ---- 1. OWNER OPENS THE PROVISIONED CAMPUS ------------------------
        def c01():
            sign_in(op, M["owner"]["email"], M["owner"]["password"])
            assert op.url.rstrip("/").endswith("/institutions"), f"landed on {op.url.replace(BASE, '')}"
            assert "Campus dashboard" in op.locator("body").inner_text(), "the landing page is not called Campus dashboard"
            return "signed in at /campus/login, landed on the Campus dashboard"
        step("C01", "Owner signs in at /campus/login and lands on the Campus dashboard", c01, page=op)

        def c02():
            # The campus was provisioned by the throwaway camp_superadmin in
            # setup.py (only the superadmin may create institutions now).
            op.goto(f"{BASE}/institutions/{state['iid']}/overview", wait_until="networkidle")
            op.wait_for_timeout(1500)
            assert NAME in op.locator("body").inner_text(), "the provisioned institution did not open"
            return f"institution {state['iid']}"
        step("C02", "Owner opens the provisioned institution", c02, needs=["C01"], page=op)

        def c03():
            data = api_get(f"/institutions/{state['iid']}")
            assert data["institution"]["name"] == NAME and data["institution"]["role"] == "owner", data["institution"]
            return "server confirms the institution and the owner role"
        step("C03", "Server has the institution and the owner role", c03, needs=["C02"])

        def c04():
            open_section(op, "overview")
            got = tabs(op)
            assert got == [TABS[s] for s in EXPECT["admin"]], f"{len(got)} tabs: {got}"
            return "18 section tabs (managers use People, not My students)"
        step("C04", "Owner sees all 18 sections", c04, needs=["C02"], page=op)

        # ---- 2. OWNER ADDS CAMP IDS ---------------------------------------
        def add(role):
            def run():
                open_section(op, "people")
                got = create_id(op, role)
                assert got["label"] == LABEL[role], got["label"]
                assert got["email"] == EMAIL[role] and len(got["password"]) >= 10, "credentials not shown properly"
                state["creds"][role] = got
                return f"{LABEL[role]} ID created, password shown once"
            return run
        step("C05", "Owner creates a Camp-Teacher ID", add("teacher"), needs=["C02"], page=op)
        step("C06", "Owner creates a Camp-Student ID", add("student"), needs=["C02"], page=op)
        step("C07", "Owner creates a Camp-Admin ID", add("admin"), needs=["C02"], page=op)
        step("C07P", "Owner creates a Camp-Parent ID", add("parent"), needs=["C02"], page=op)

        def c08():
            open_section(op, "people")
            text = create_id(op, "teacher", expect_error=True)
            assert "already exists" in text, text
            return text
        step("C08", "The same email cannot be used twice", c08, needs=["C05"], page=op)

        def c09():
            open_section(op, "people")
            rows = re.sub(r"\s+", " ", op.locator("table.campus-table").inner_text())
            for role in LABEL:
                assert FULL[role] in rows and LABEL[role] in rows, f"{LABEL[role]} missing from People: {rows[:200]}"
            assert rows.count("active") >= 5, rows[:260]
            return "People lists all four IDs with Camp- labels, all active"
        step("C09", "People shows the four IDs with Camp-Admin/Teacher/Parent/Student labels", c09, needs=["C05", "C06", "C07", "C07P"], page=op)

        # ---- 3. BATCH AND STUDENT ------------------------------------------
        def c10():
            open_section(op, "batches")
            op.get_by_role("button", name=re.compile("Create (your first )?batch")).first.click()
            form = op.locator("form.campus-form")
            form.locator('input[name="name"]').fill(BATCH)
            form.locator('input[name="department"]').fill("Science")
            form.get_by_role("button", name="Create batch").click()
            op.get_by_text(BATCH).first.wait_for(timeout=20000)
            return "batch created"
        step("C10", "Owner creates a batch", c10, needs=["C02"], page=op)

        def c11():
            open_section(op, "batches")
            op.get_by_role("button", name=re.compile("Add students")).first.click()
            op.get_by_label(re.compile(FULL["student"])).check()
            op.get_by_role("button", name="Add selected students").click()
            op.get_by_text(re.compile(r"1 students")).first.wait_for(timeout=20000)
            return "Camp-Student added to the batch"
        step("C11", "Owner adds the Camp-Student to the batch", c11, needs=["C06", "C10"], page=op)

        def c12():
            data = api_get(f"/institutions/{state['iid']}")
            roles = {m["email"]: (m["role"], m["status"]) for m in data["members"]}
            for role in LABEL:
                assert roles.get(EMAIL[role]) == (role, "active"), f"{EMAIL[role]} -> {roles.get(EMAIL[role])}"
            batch = next(b for b in data["batches"] if b["name"] == BATCH)
            student_id = next(m["id"] for m in data["members"] if m["email"] == EMAIL["student"])
            assert batch["student_count"] == 1 and student_id in batch["member_ids"], batch
            return "server: 4 active members with the right institution roles; the student is in the batch"
        step("C12", "Server truth: members, roles and batch membership", c12, needs=["C09", "C11"])

        # ---- 4. EACH ROLE SIGNS IN -------------------------------------------
        for role, label in (("teacher", "C13"), ("student", "C16"), ("admin", "C19")):
            ctxp = ctx().new_page(); ctxp.set_default_timeout(20000)
            pages = state.setdefault("pages", {}); pages[role] = ctxp

        def signed_in(role):
            def run():
                pg = state["pages"][role]
                creds = state["creds"][role]
                sign_in(pg, creds["email"], creds["password"])
                assert "/institutions" in pg.url and "/login" not in pg.url, f"landed on {pg.url.replace(BASE, '')}"
                open_section(pg, "overview")
                got = tabs(pg)
                want = [TABS[s] for s in EXPECT[role]]
                assert got == want, f"{len(got)} tabs {got}; expected {len(want)}"
                body = pg.locator("body").inner_text()
                assert LABEL[role] in body, f"role label {LABEL[role]} not shown"
                assert "My LMS dashboard" not in body, "an LMS dashboard link is shown to a Camp account"
                return f"{LABEL[role]}: {len(got)} tabs, role label shown, no LMS link"
            return run
        step("C13", "Camp-Teacher signs in and sees exactly the teacher sections", signed_in("teacher"), needs=["C05"], page=state["pages"]["teacher"])

        def restricted(role):
            def run():
                pg = state["pages"][role]
                shut = [s for s in ALL if s not in EXPECT[role]]
                for s in shut:
                    open_section(pg, s)
                    text = pg.locator("body").inner_text()
                    assert "isn’t available" in text or "isn't available" in text, f"/{s} opened for a {LABEL[role]}"
                    assert pg.locator("nav.campus-tabs a.campus-tab-active").count() == 0, f"/{s} is shown as an active tab"
                return f"closed for {LABEL[role]}: {', '.join(shut)}"
            return run
        step("C14", "Camp-Teacher cannot open manager-only sections", restricted("teacher"), needs=["C13"], page=state["pages"]["teacher"])

        def teacher_view():
            pg = state["pages"]["teacher"]
            open_section(pg, "batches")
            assert BATCH in pg.locator("body").inner_text(), "the teacher does not see the batch"
            open_section(pg, "students")
            assert "My students" in pg.locator("body").inner_text(), "the teacher has no student management page"
            open_section(pg, "people")
            pg.get_by_role("button", name="Create Camp IDs").click()
            form = pg.locator('form[aria-label="Create a Camp ID"]')
            opts = form.locator("select option").all_inner_texts()
            assert opts == ["Camp-Student"], f"a Camp-Teacher may mint students only: {opts}"
            form.locator('input[name="full_name"]').fill(f"Extra Learner {STAMP}")
            form.locator('input[name="email"]').fill(f"extra-{STAMP}@example.com")
            form.get_by_role("button", name="Create ID").click()
            pg.get_by_test_id("camp-credentials").wait_for(timeout=20000)
            pg.get_by_role("button", name="Done").click()
            state["extra_student"] = f"extra-{STAMP}@example.com"
            return "teacher minted a student ID from the restricted dialog"
        step("C15", "Camp-Teacher mints a student ID (students only)", teacher_view, needs=["C13", "C10"], page=state["pages"]["teacher"])

        step("C16", "Camp-Student signs in and sees exactly the student sections", signed_in("student"), needs=["C06"], page=state["pages"]["student"])
        step("C17", "Camp-Student cannot open staff or manager sections", restricted("student"), needs=["C16"], page=state["pages"]["student"])

        def student_view():
            pg = state["pages"]["student"]
            open_section(pg, "batches")
            assert BATCH in pg.locator("body").inner_text(), "the student does not see their batch"
            return "student sees their batch"
        step("C18", "Camp-Student sees the batch they were added to", student_view, needs=["C16", "C11"], page=state["pages"]["student"])

        def lms_redirect(role):
            def run():
                pg = state["pages"][role]
                pg.goto(f"{BASE}/dashboard", wait_until="networkidle")
                pg.wait_for_timeout(2500)
                assert "/institutions" in pg.url, f"LMS /dashboard left the {LABEL[role]} on {pg.url.replace(BASE, '')}"
                return "LMS /dashboard redirects to Campus"
            return run
        step("C19", "Camp-Student is kept out of the LMS dashboard", lms_redirect("student"), needs=["C16"], page=state["pages"]["student"])

        def other_campus():
            pg = state["pages"]["student"]
            pg.goto(f"{BASE}/institutions/1/overview", wait_until="networkidle")
            pg.wait_for_timeout(2500)
            body = pg.locator("body").inner_text()
            assert "couldn’t open this institution" in body or "couldn't open this institution" in body, body[:200]
            assert pg.locator("nav.campus-tabs").count() == 0, "another institution's workspace opened"
            return "another campus is refused"
        step("C20", "Camp-Student cannot open another institution", other_campus, needs=["C16"], page=state["pages"]["student"])

        step("C21", "Camp-Admin signs in and manages the whole campus (18 tabs)", signed_in("admin"), needs=["C07"], page=state["pages"]["admin"])

        def admin_rules():
            pg = state["pages"]["admin"]
            open_section(pg, "people")
            pg.get_by_role("button", name="Create Camp IDs").click()
            opts = pg.locator('form[aria-label="Create a Camp ID"] select option').all_inner_texts()
            assert "Camp-Admin" not in opts and "Camp-Teacher" in opts and "Camp-Parent" in opts and "Camp-Student" in opts, str(opts)
            pg.get_by_role("button", name="Cancel").click()
            return "a Camp-Admin can create teachers, parents and students, not another Camp-Admin"
        step("C22", "Camp-Admin cannot create another Camp-Admin", admin_rules, needs=["C21"], page=state["pages"]["admin"])

        def admin_no_new_campus():
            pg = state["pages"]["admin"]
            pg.goto(f"{BASE}/institutions", wait_until="networkidle")
            assert pg.get_by_role("button", name="Create institution").count() == 0, "a Camp-Admin is offered institution creation"
            status, body = api_post("/institutions", {"name": f"Campus flow check blocked {STAMP}", "kind": "school", "academic_year": "2026-2027"})
            assert status == 403 and "Only the Campus superadmin" in body.get("detail", ""), (status, body)
            return "no Create button and the server answers 403 to a Camp-Admin"
        step("C23", "A Camp-Admin cannot create institutions", admin_no_new_campus, needs=["C21"], page=state["pages"]["admin"])

        # ---- 6. CAMP-PARENT ------------------------------------------------
        def parent_signs_in():
            pg = ctx().new_page(); pg.set_default_timeout(20000)
            state["pages"]["parent"] = pg
            creds = state["creds"]["parent"]
            sign_in(pg, creds["email"], creds["password"])
            assert "/institutions" in pg.url and "/login" not in pg.url, f"landed on {pg.url.replace(BASE, '')}"
            open_section(pg, "overview")
            got = tabs(pg)
            assert got == ["Overview", "My children"], f"{len(got)} tabs {got}"
            body = pg.locator("body").inner_text()
            assert "Camp-Parent" in body, "role label Camp-Parent not shown"
            return "Camp-Parent: only Overview + My children, role label shown"
        step("C25", "Camp-Parent signs in and sees only Overview + My children", parent_signs_in, needs=["C07P"], page=state["pages"]["parent"])

        def parent_blocked():
            pg = state["pages"]["parent"]
            open_section(pg, "batches")
            text = pg.locator("body").inner_text()
            assert "isn’t available" in text or "isn't available" in text, f"/batches opened for a Camp-Parent"
            assert pg.locator("nav.campus-tabs a.campus-tab-active").count() == 0, "/batches shown as an active tab"
            return "campus-life pages are closed for the parent"
        step("C26", "Camp-Parent cannot open campus-life sections", parent_blocked, needs=["C25"], page=state["pages"]["parent"])

        def parent_manages_child():
            pg = state["pages"]["parent"]
            iid = state["iid"]
            # Owner links the Camp-Parent to the Camp-Student (manager-only API).
            data = api_get(f"/institutions/{iid}")
            members = {m["role"]: m["id"] for m in data["members"] if m["email"] in (EMAIL["parent"], EMAIL["student"])}
            status, body = api_post(f"/institutions/{iid}/parents/{members['parent']}/children",
                                    {"student_member_id": members["student"]})
            assert status == 201, (status, body)
            open_section(pg, "students")
            assert FULL["student"] in pg.locator("body").inner_text(), "the linked child is not listed for the parent"
            pg.get_by_role("button", name="Reset password").first.click()
            pg.get_by_test_id("issued-password").wait_for(timeout=20000)
            assert EMAIL["student"] in pg.get_by_test_id("issued-password").inner_text(), "reset notice missing the student email"
            return "parent sees the linked child and reset its password (one-time notice shown)"
        step("C27", "Camp-Parent manages only its linked child", parent_manages_child, needs=["C25", "C12"], page=state["pages"]["parent"])

        def counts():
            data = api_get(f"/institutions/{state['iid']}")
            assert data["usage"]["members"] == 6, data["usage"] if "usage" in data else data.keys()
            return "6 active members: owner + four Camp IDs + the teacher's student"
        step("C24", "Server counts six members (owner + four Camp IDs + teacher's student)", counts, needs=["C12"])

        browser.close()
    passed = sum(1 for s in report["steps"] if s["status"] == "PASS")
    failed = sum(1 for s in report["steps"] if s["status"] == "FAIL")
    skipped = sum(1 for s in report["steps"] if s["status"] == "SKIP")
    json.dump(report, open(f"{DIR}/report.json", "w"), indent=1)
    print(f"RESULT pass={passed} fail={failed} skip={skipped} institution={state['iid']}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
