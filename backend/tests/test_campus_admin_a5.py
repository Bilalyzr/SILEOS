"""Phase A5: executive dashboard period windows and extra figures, plus the 7-role boundary around /admin."""
from datetime import date, timedelta

import pytest

from app.models.campus_admin import CampusAcademicYear
from app.models.campus_operations import CampusAttendance
from tests.test_campus_admin_a1 import ROOT, _h, _url, world  # noqa: F401  (world is a fixture)


def _dash(client, w, query="", who="admin"):
    return client.get(_url(w, f"/dashboard{query}"), headers=_h(client, w["users"][who]))


def _finite(node):
    if isinstance(node, dict):
        for v in node.values():
            _finite(v)
    elif isinstance(node, list):
        for v in node:
            _finite(v)
    elif isinstance(node, float):
        assert node == node and abs(node) != float("inf")


def test_named_periods_set_the_window(client, db, world):
    w = world
    for period, days in (("today", 1), ("7d", 7), ("30d", 30)):
        r = _dash(client, w, f"?period={period}")
        assert r.status_code == 200, r.text
        o = r.json()["overview"]
        assert o["period"] == period and o["window"]["days"] == days and r.json()["days"] == days
        assert len(r.json()["charts"]["attendance_trend"]) == days
    assert _dash(client, w, "?period=fortnight").status_code == 422
    assert _dash(client, w, "?days=5").status_code == 422  # the old numeric period still validates
    # term runs from the active academic year's start
    db.add(CampusAcademicYear(institution_id=w["inst"].id, label="2026-27", start_date=date.today() - timedelta(days=40), end_date=date.today() + timedelta(days=200), is_active=True, min_attendance_pct=80))
    db.commit()
    o = _dash(client, w, "?period=term").json()["overview"]
    assert o["window"]["days"] == 41 and o["academic_year"] == "2026-27" and o["attendance_floor"] == 80.0


def test_overview_is_zero_safe_and_complete(client, world):
    o = _dash(client, world).json()["overview"]
    assert o["academic_year"] is None and o["attendance_floor"] == 75.0 and o["enrollment_yoy_pct"] is None  # nobody a year ago: no growth figure
    assert o["registers_today"] == {"batches_marked": 0, "batches_total": 1}
    assert len(o["monthly"]) == 6 and all(set(m) == {"label", "collected", "admissions"} and m["collected"] == 0 and m["admissions"] == 0 for m in o["monthly"])
    assert [c["key"] for c in o["capacity"]] == ["academic", "hostel", "transport"]
    academic = o["capacity"][0]
    assert academic["total"] == 2 and academic["used"] == 2 and academic["pct"] == 100.0  # 2 students in a 2-seat batch
    assert all(c["pct"] == 0.0 for c in o["capacity"][1:])
    _finite(_dash(client, world).json())


def test_registers_today_counts_marked_batches(client, db, world):
    w = world
    db.add(CampusAttendance(batch_id=w["batch"].id, member_id=w["members"]["student"].id, day=date.today(), status="present", recorded_by=w["users"]["admin"].id))
    db.commit()
    body = _dash(client, w, "?period=today").json()
    assert body["overview"]["registers_today"] == {"batches_marked": 1, "batches_total": 1}
    assert body["kpis"]["campus_attendance_pct"] == 100.0


# ------------------------------------------------------------- 7-role boundary
ROLES = ("super", "admin", "teacher", "student", "finance", "warden", "manager")
ADMIN_READS = ["/dashboard", "/approvals", "/settings", "/oversight", "/profile"]
SUPERADMIN_ONLY = ["/plan-usage", "/role-matrix", "/system-audit"]


@pytest.mark.parametrize("role", ROLES)
def test_admin_namespace_is_closed_to_everyone_but_admin_and_superadmin(client, world, role):
    w = world
    h = _h(client, w["users"][role])
    expect = 200 if role == "admin" else 403
    for path in ADMIN_READS:
        # the platform owner keeps only their own profile here; daily campus work is the admin's
        want = 200 if role == "super" and path == "/profile" else expect
        assert client.get(_url(w, path), headers=h).status_code == want, (role, path)
    # retired platform pages: replaced by the subscription workspace and /administration
    for path in SUPERADMIN_ONLY:
        assert client.get(_url(w, path), headers=h).status_code == 403, (role, path)


def test_owner_is_treated_as_an_admin_not_a_superadmin(client, world):
    w = world
    h = _h(client, w["users"]["owner"])
    assert client.get(_url(w, "/dashboard"), headers=h).status_code == 200
    assert client.get(_url(w, "/plan-usage"), headers=h).status_code == 403


def test_each_role_still_reaches_its_own_workspace(client, world):
    w = world
    iid = w["inst"].id
    assert client.get(f"{ROOT}/{iid}/student/exams", headers=_h(client, w["users"]["student"])).status_code == 200
    assert client.get(f"{ROOT}/{iid}/teacher/rooms", headers=_h(client, w["users"]["teacher"])).status_code == 200
    # and the dashboards of other roles are refused to them
    assert client.get(f"{ROOT}/{iid}/student/exams", headers=_h(client, w["users"]["teacher"])).status_code == 403
    assert client.get(f"{ROOT}/{iid}/teacher/rooms", headers=_h(client, w["users"]["student"])).status_code == 403
