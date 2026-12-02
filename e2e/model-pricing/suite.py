"""3D model pricing end-to-end suite: two students in real browsers against the live dev site.

Student A is a plain learner. Student B is a member of a throwaway campus. Four library models are in four
states (buyable, given to A by an admin, off sale, free), each used by a lesson in the test course. Every step is
recorded PASS / FAIL / SKIP with evidence and the run keeps going after a failure. Results: report.json in PRICING_DIR.
Uses 2 sign-ins (the site allows 5 per address per 5 minutes).

Not covered here: the admin pricing screen (admin sign-in needs two-factor) and completing a card payment in
Razorpay's window (see the README); both are checked by hand.
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright

DIR = os.environ.get("PRICING_DIR", "/w/pricing")
M = json.load(open(f"{DIR}/manifest.json"))
BASE = os.environ.get("PRICING_BASE", "https://sileos.sashainfinity.com")
report = {"stamp": M["stamp"], "gateway": M["gateway_mode"], "steps": []}
os.makedirs(f"{DIR}/shots", exist_ok=True)


def lesson(key):
    return f"{BASE}/courses/{M['course']}/lessons/{M['lessons'][key]}"


def text(page):
    return re.sub(r"\s+", " ", page.locator("body").inner_text())


def step(sid, name, fn, needs=None, page=None):
    if needs and not all(any(s["id"] == n and s["status"] == "PASS" for s in report["steps"]) for n in needs):
        report["steps"].append({"id": sid, "name": name, "status": "SKIP", "detail": f"blocked by {needs}"})
        print(f"SKIP {sid} {name}", flush=True)
        return False
    try:
        detail = fn()
        status = "SKIP" if isinstance(detail, str) and detail.startswith("SKIP:") else "PASS"
        report["steps"].append({"id": sid, "name": name, "status": status, "detail": (detail or "").removeprefix("SKIP:").strip()})
        print(f"{status} {sid} {name}", flush=True)
        return status == "PASS"
    except Exception as error:
        message = " | ".join(l.strip() for l in str(error).splitlines()[:4])[:500] or type(error).__name__
        evidence = {}
        if page is not None:
            try:
                page.screenshot(path=f"{DIR}/shots/{sid}.png")
                evidence = {"url": page.url.replace(BASE, ""), "text": text(page)[:300]}
            except Exception:
                pass
        report["steps"].append({"id": sid, "name": name, "status": "FAIL", "detail": message, "evidence": evidence})
        print(f"FAIL {sid} {name}: {message}", flush=True)
        return False


def sign_in(page, email):
    page.goto(f"{BASE}/login", wait_until="domcontentloaded")
    page.locator('input[type="email"]').first.fill(email)
    page.locator('input[type="password"]').first.fill(M["password"])
    page.locator('button[type="submit"]').first.click()
    page.wait_for_timeout(4000)


def token(page):
    return page.evaluate("() => JSON.parse(localStorage.getItem('auth-storage') || '{}').state?.accessToken || ''")


def api(page, path):
    response = page.request.get(f"{BASE}/api/v1{path}", headers={"Authorization": f"Bearer {token(page)}"})
    try:
        body = response.json()
    except Exception:
        body = None
    return response.status, body


def open_lesson(page, key, wait_for):
    """Open a lesson. If the site shows its own "Update installed, reload" screen (a new build was just
    released, or a page chunk was stale), reload once like a person would."""
    page.goto(lesson(key), wait_until="domcontentloaded")
    page.wait_for_timeout(3000)
    if page.get_by_text("Update installed").count():
        page.get_by_role("button", name="Reload page").click()
        page.wait_for_timeout(3000)
    page.get_by_test_id(wait_for).wait_for(timeout=40000) if wait_for else page.wait_for_timeout(9000)


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
        make = lambda: browser.new_context(viewport={"width": 1300, "height": 900}).new_page()
        pa, pb = make(), make()
        sign_in(pa, M["users"]["a"])
        sign_in(pb, M["users"]["b"])

        def p01():
            open_lesson(pa, "buyable", "model-purchase-card")
            t = re.sub(r"\s+", " ", pa.get_by_test_id("model-purchase-card").inner_text())
            for needle in ("paid 3D model", "₹399", "was ₹499", "GST included"):
                assert needle in t, f"missing {needle!r}: {t[:200]}"
            assert pa.get_by_role("button", name=re.compile(r"^Buy · ₹399")).count() == 1, "no Buy button at the discounted price"
            return "locked card with price, old price and Buy"
        step("P01", "A locked paid model shows its price and a Buy button", p01, page=pa)

        def p02():
            assert pa.get_by_test_id("model-campus-note").count() == 0, "a non-campus student sees the campus price"
            return "no campus price for a student outside a campus"
        step("P02", "The campus price is hidden from a student outside any campus", p02, needs=["P01"], page=pa)

        def p03():
            open_lesson(pb, "buyable", "model-purchase-card")
            note = pb.get_by_test_id("model-campus-note")
            note.wait_for(timeout=15000)
            t = re.sub(r"\s+", " ", note.inner_text())
            assert M["campus_name"] in t and "₹4,999" in t and "campus administrator" in t, t
            return t[:120]
        step("P03", "A campus member is told what a campus licence costs", p03, page=pb)

        def p04():
            open_lesson(pa, "offsale", "model-purchase-card")
            pa.get_by_test_id("model-not-on-sale").wait_for(timeout=10000)
            assert pa.get_by_role("button", name=re.compile(r"^Buy")).count() == 0, "a Buy button on a model that is not on sale"
            return "not on sale, no Buy button"
        step("P04", "A model that is off sale cannot be bought", p04, page=pa)

        def opens(key):
            open_lesson(pa, key, None)
            assert pa.get_by_test_id("model-purchase-card").count() == 0, "the purchase card is showing"
            assert pa.locator("canvas").count() > 0, "no 3D canvas"
            return "model opens, no purchase card"
        step("P05", "A free model opens without a card", lambda: opens("free"), page=pa)
        step("P06", "A model an admin gave the student opens without a card", lambda: opens("granted"), page=pa)

        def p07():
            pa.goto(f"{BASE}/my-3d-models", wait_until="domcontentloaded")
            note = pa.get_by_test_id(f"purchase-note-{M['models']['granted']}")
            note.wait_for(timeout=20000)
            assert "Given by an administrator" in note.inner_text(), note.inner_text()
            assert pa.get_by_test_id(f"purchase-{M['models']['buyable']}").count() == 0, "an unbought model is listed"
            return "lists only the model that was given"
        step("P07", "My 3D models lists the given model and nothing else", p07, page=pa)

        def p08():
            pb.goto(f"{BASE}/my-3d-models", wait_until="domcontentloaded")
            pb.get_by_test_id("no-models").wait_for(timeout=20000)
            return "empty for a student who has nothing"
        step("P08", "My 3D models is empty for a student with no models", p08, page=pb)

        def p09():
            m = M["models"]
            checks = []
            for who, page, key, want in (("A", pa, "buyable", 403), ("A", pa, "offsale", 403), ("A", pa, "granted", 200), ("A", pa, "free", 200), ("B", pb, "buyable", 403)):
                status, _ = api(page, f"/three-d/models/{m[key]}/file")
                checks.append((who, key, status, want))
            bad = [c for c in checks if c[2] != c[3]]
            assert not bad, f"file access (student, model, got, want): {bad}"
            status, offer = api(pb, f"/three-d/models/{m['buyable']}/offer")
            assert status == 200 and offer["campus_price_inr"] == 4999 and offer["campuses"] == [M["campus_name"]] and offer["can_buy_now"] is True, offer
            status, offer = api(pa, f"/three-d/models/{m['buyable']}/offer")
            assert status == 200 and offer["campus_price_inr"] is None and offer["campuses"] == [] and offer["effective_price_inr"] == 399, offer
            status, purchases = api(pa, "/three-d/purchases")
            assert status == 200 and [x["model_id"] for x in purchases["purchases"]] == [m["granted"]], purchases
            return "the server agrees with what the pages showed"
        step("P09", "The server refuses the files the pages locked and agrees with the offers", p09, page=pa)

        def p10():
            open_lesson(pa, "buyable", "model-purchase-card")
            pa.get_by_role("button", name=re.compile(r"^Buy")).click()
            if M["gateway_keys"]:
                pa.locator("iframe.razorpay-checkout-frame, .razorpay-container").first.wait_for(timeout=30000)
                return f"payment window opened (gateway {M['gateway_mode']})"
            alert = pa.get_by_test_id("model-purchase-card").get_by_role("alert")
            alert.wait_for(timeout=15000)
            t = alert.inner_text()
            assert "payment service is not available" in t and "Nothing was charged" in t and "Cloudflare" not in t, t
            assert pa.get_by_test_id("model-purchase-card").count() == 1, "the model unlocked without a payment"
            return "SKIP: no payment keys on this server, so the card showed its clear error and stayed locked"
        step("P10", "Buy opens the payment window, or says clearly it cannot", p10, needs=["P01"], page=pa)

        browser.close()
    json.dump(report, open(f"{DIR}/report.json", "w"), indent=1)
    failed = [s for s in report["steps"] if s["status"] == "FAIL"]
    skipped = [s for s in report["steps"] if s["status"] == "SKIP"]
    print(f"\n{len(report['steps']) - len(failed) - len(skipped)} passed, {len(failed)} failed, {len(skipped)} skipped", flush=True)
    return 1 if failed else 0


sys.exit(main())
