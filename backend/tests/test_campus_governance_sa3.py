"""Phase SA3: module flags for members, daily activity, academic period locks, rollover and invoices."""
from datetime import date, timedelta

from app.core import maintenance
from app.models.campus_operations import CampusTerm
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)

A = "/api/v1/administration"


def _boss(client, w):
    return _h(client, w["users"]["super"])


def test_switched_off_module_reaches_members_but_not_the_superadmin(client, world):
    w, h = world, _boss(client, world)
    q = {"institutionId": w["inst"].id}
    assert client.put(f"{A}/feature-flags/HOSTEL", headers=h, params=q, json={"enabled": False}).status_code == 200
    mine = lambda who: client.get("/api/v1/access/my-permissions", headers=_h(client, w["users"][who])).json()["disabledModules"]
    assert mine("teacher") == ["HOSTEL"] and mine("super") == []
    assert client.put(f"{A}/feature-flags/HOSTEL", headers=h, params=q, json={"enabled": True}).status_code == 200
    assert mine("teacher") == []


def test_online_payments_off_blocks_new_orders_only(client, world):
    w, h = world, _boss(client, world)
    iid = w["inst"].id
    client.put(f"{A}/feature-flags/ONLINE_PAYMENTS", headers=h, params={"institutionId": iid}, json={"enabled": False})
    student = _h(client, w["users"]["student"])
    r = client.post(f"/api/v1/institutions/{iid}/fees/assignments/1/online-orders", headers=student, json={})
    assert r.status_code == 403 and "switched off" in r.json()["detail"], r.text
    assert client.get(f"/api/v1/institutions/{iid}/fees/online/status", headers=student).json() == {"ready": False}


def test_activity_counts_signed_in_requests(client, world):
    w, h = world, _boss(client, world)
    maintenance.reset_cache()
    teacher = _h(client, w["users"]["teacher"])
    client.get("/api/v1/access/my-permissions", headers=teacher)
    data = client.get(f"{A}/activity", headers=h, params={"institutionId": w["inst"].id}).json()
    assert len(data["days"]) == 30 and data["since"]
    assert data["days"][-1]["activeUsers"] >= 1 and data["days"][-1]["apiRequests"] >= 1


def test_lock_stops_edits_and_rollover_needs_typed_name(client, db, world):
    w, h = world, _boss(client, world)
    q = {"institutionId": w["inst"].id}
    old = CampusTerm(institution_id=w["inst"].id, name="Old term", starts_on=date.today() - timedelta(days=200),
                     ends_on=date.today() - timedelta(days=100))
    now = CampusTerm(institution_id=w["inst"].id, name="Now", starts_on=date.today() - timedelta(days=10),
                     ends_on=date.today() + timedelta(days=80))
    db.add_all([old, now])
    db.commit()
    assert client.put(f"{A}/academic-periods/term/{now.id}/lock", headers=h, params=q).status_code == 409
    r = client.put(f"{A}/academic-periods/term/{old.id}/lock", headers=h, params=q)
    assert r.status_code == 200, r.text
    assert next(t for t in r.json()["terms"] if t["id"] == old.id)["locked"] is True
    edit = client.put(f"/api/v1/institutions/{w['inst'].id}/admin/terms/{old.id}", headers=_h(client, w["users"]["admin"]),
                      json={"name": "Renamed", "starts_on": str(old.starts_on), "ends_on": str(old.ends_on)})
    assert edit.status_code == 409, edit.text
    assert client.delete(f"{A}/academic-periods/term/{old.id}/lock", headers=h, params=q).status_code == 200

    body = {"label": "2030-31", "startDate": "2030-06-01", "endDate": "2031-05-31", "confirm": "wrong"}
    assert client.post(f"{A}/rollover", headers=h, params=q, json=body).status_code == 422
    r = client.post(f"{A}/rollover", headers=h, params=q, json={**body, "confirm": "2030-31"})
    assert r.status_code == 201, r.text
    assert [y["name"] for y in r.json()["years"] if y["active"]] == ["2030-31"]


def test_invoices_are_empty_without_a_subscription(client, world):
    w, h = world, _boss(client, world)
    r = client.get(f"{A}/billing-history", headers=h, params={"institutionId": w["inst"].id})
    assert r.json() == {"available": True, "items": []}
    assert client.get(f"{A}/billing-history", headers=_h(client, w["users"]["admin"])).status_code == 200  # their own campus
    assert client.get(f"{A}/billing-history", headers=_h(client, w["users"]["teacher"])).status_code == 403


def test_locked_term_refuses_exams_and_attendance(client, db, world):
    import pytest
    from fastapi import HTTPException

    from app.models.campus_exams import CampusExam
    from app.models.campus_operations import CampusAttendance
    from app.models.institution import InstitutionBatch, InstitutionMember

    w, h = world, _boss(client, world)
    iid = w["inst"].id
    day = date.today() - timedelta(days=150)
    old = CampusTerm(institution_id=iid, name="Closed", starts_on=day - timedelta(days=30), ends_on=day + timedelta(days=30))
    batch = InstitutionBatch(institution_id=iid, name="B", department="", academic_year="2025")
    db.add_all([old, batch])
    db.commit()
    assert client.put(f"{A}/academic-periods/term/{old.id}/lock", headers=h, params={"institutionId": iid}).status_code == 200
    teacher = db.query(InstitutionMember).filter_by(user_id=w["users"]["teacher"].id).one()
    by = w["users"]["teacher"].id
    for row in (CampusExam(institution_id=iid, term_id=old.id, name="Late exam", created_by=by),
                CampusAttendance(batch_id=batch.id, member_id=teacher.id, day=day, status="present", recorded_by=by)):
        db.add(row)
        with pytest.raises(HTTPException) as refused:
            db.flush()
        assert refused.value.status_code == 409
        db.rollback()
