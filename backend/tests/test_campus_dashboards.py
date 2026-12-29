"""Phase 6: the owner, admin, teacher, student and parent dashboards (the three
service roles are covered in test_campus_service_roles.py)."""
from datetime import date, timedelta

import pytest

from app.models.institution import InstitutionBatchMember
from app.models.campus_operations import ParentStudent
from app.models.institution import InstitutionMember

ROOT = "/api/v1/institutions"


def _member(db, user, iid, role):
    row = InstitutionMember(institution_id=iid, user_id=user.id, role=role, status="active", department="")
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@pytest.fixture
def school(client, as_user, make_user, db):
    owner = make_user(role="instructor", email="dash-owner@example.org")
    as_user(owner)
    iid = client.post(ROOT, json={"name": "Dash College", "academic_year": "2026-27", "timezone": "Asia/Kolkata"}).json()["id"]
    users = {
        "owner": owner,
        "admin": make_user(email="dash-admin@example.org"),
        "teacher": make_user(email="dash-teacher@example.org"),
        "student": make_user(email="dash-student@example.org"),
        "student2": make_user(email="dash-student2@example.org"),
        "parent": make_user(role="camp_parent", email="dash-parent@example.org"),
        "lonely_parent": make_user(role="camp_parent", email="dash-parent2@example.org"),
    }
    members = {"owner": db.query(InstitutionMember).filter_by(institution_id=iid, user_id=owner.id).one()}
    for key, role in (("admin", "admin"), ("teacher", "teacher"), ("student", "student"), ("student2", "student"), ("parent", "parent"), ("lonely_parent", "parent")):
        members[key] = _member(db, users[key], iid, role)
    db.add(ParentStudent(parent_user_id=users["parent"].id, student_user_id=users["student"].id))
    db.commit()

    batch = client.post(f"{ROOT}/{iid}/batches", json={"name": "Year One", "academic_year": "2026-27"}).json()["id"]
    client.post(f"{ROOT}/{iid}/batches/{batch}/members", json={"member_ids": [members[k].id for k in ("student", "student2")]})
    # The teacher is put on Year One (teachers record only for their own batches).
    db.add(InstitutionBatchMember(batch_id=batch, member_id=members["teacher"].id))
    db.commit()
    as_user(users["teacher"])
    # Four marked days: student attends 2 of 4 (50%), student2 4 of 4, so the batch is at 75%.
    for offset, first in ((1, "present"), (2, "present"), (3, "absent"), (4, "absent")):
        day = (date.today() - timedelta(days=offset)).isoformat()
        assert client.put(f"{ROOT}/{iid}/attendance", json={"batch_id": batch, "day": day, "entries": [
            {"member_id": members["student"].id, "status": first}, {"member_id": members["student2"].id, "status": "present"}]}).status_code == 200
    quiz = client.post(f"{ROOT}/{iid}/assessments", json={"batch_id": batch, "title": "Quiz", "max_score": 50}).json()["id"]
    assert client.put(f"{ROOT}/{iid}/assessments/{quiz}/scores", json={"entries": [{"member_id": members["student"].id, "score": 40}]}).status_code == 200

    as_user(owner)
    plan = client.post(f"{ROOT}/{iid}/fees/plans", json={
        "name": "Tuition", "academic_year": "2026-27", "currency": "INR", "description": "",
        "components": [{"code": "T", "name": "Tuition", "amount": "3000.00"}],
        "installments": [{"name": "Term 1", "due_on": (date.today() + timedelta(days=30)).isoformat(), "amount": "3000.00"}]}).json()["id"]
    client.post(f"{ROOT}/{iid}/fees/plans/{plan}/publish")
    assignment = client.post(f"{ROOT}/{iid}/fees/assignments", json={"student_member_id": members["student"].id, "plan_id": plan}).json()["id"]
    assert client.post(f"{ROOT}/{iid}/fees/assignments/{assignment}/payments",
                       json={"amount": "500.00", "method": "card", "reference": "C-1"}, headers={"Idempotency-Key": "school-pay-1"}).status_code == 201
    return {"iid": iid, "u": users, "m": members, "batch": batch, "quiz": quiz}


def _get(client, as_user, school, who, query=""):
    as_user(school["u"][who])
    return client.get(f"{ROOT}/{school['iid']}/dashboard{query}")


def _tiles(body):
    return {t["key"]: t for t in body["tiles"]}


def test_owner_dashboard_matches_the_pages_it_summarises(school, client, as_user):
    response = _get(client, as_user, school, "owner")
    assert response.status_code == 200, response.text
    body = response.json()
    tiles = _tiles(body)
    assert body["role"] == "manager" and body["preview"] is False
    assert tiles["members"]["value"] == "7"
    assert tiles["attendance"]["value"] == "75%"
    assert tiles["collection_rate"]["value"] == "17%" and tiles["collection_rate"]["progress"] == 17
    assert tiles["marks"]["value"] == "0%" and tiles["marks"]["detail"] == "0 of 1 assessments"
    assert tiles["pending_leave"]["value"] == "0"
    assert tiles["plan_usage"]["progress"] == 7  # 7 of 100 on the starter plan
    # The same numbers the fee summary route gives.
    summary = client.get(f"{ROOT}/{school['iid']}/fees/summary").json()
    assert summary["totals"]["outstanding"] == 2500 and "2,500" in tiles["outstanding"]["value"]
    assert body["funnels"][0]["steps"][0] == {"label": "Applications", "value": 0}
    assert sum(point["value"] for point in body["trends"][0]["points"]) == 500
    assert len(body["trends"][0]["points"]) == 30
    lowest = body["bars"][1]["items"][0]
    assert lowest == {"label": "Year One", "value": 75, "max": 100, "mine": False}


def test_admin_sees_the_campus_dashboard_without_plan_usage(school, client, as_user):
    body = _get(client, as_user, school, "admin").json()
    assert body["role"] == "manager" and "plan_usage" not in _tiles(body)
    assert _get(client, as_user, school, "admin", "?role=finance").json()["preview"] is True


def test_completing_the_marks_moves_the_marks_figure(school, client, as_user):
    as_user(school["u"]["owner"])
    assert client.put(f"{ROOT}/{school['iid']}/assessments/{school['quiz']}/scores",
                      json={"entries": [{"member_id": school["m"]["student2"].id, "score": 45}]}).status_code == 200
    assert _tiles(_get(client, as_user, school, "owner").json())["marks"]["value"] == "100%"


def test_period_controls_the_trend_and_is_validated(school, client, as_user):
    assert len(_get(client, as_user, school, "owner", "?days=7").json()["trends"][0]["points"]) == 7
    assert len(_get(client, as_user, school, "owner", "?days=90").json()["trends"][0]["points"]) == 13  # weekly
    assert _get(client, as_user, school, "owner", "?days=15").status_code == 422
    assert _get(client, as_user, school, "owner", "?days=3").status_code == 422


def test_teacher_dashboard_is_limited_to_their_own_batches(school, client, as_user, make_user, db):
    body = _get(client, as_user, school, "teacher").json()
    tiles = _tiles(body)
    assert body["role"] == "teacher"
    assert tiles["batches"]["value"] == "1" and tiles["attendance"]["value"] == "75%"
    assert tiles["follow_up"]["value"] == "1"
    assert body["tables"][0]["rows"][0][1:] == ["Year One", "50%", "4"]
    assert "leave" in tiles and tiles["leave"]["value"].endswith("days")
    assert "collection_rate" not in tiles  # no money on a teacher's dashboard
    assert _get(client, as_user, school, "teacher", "?role=finance").status_code == 403

    # A teacher in no batch sees nothing of the batch's attendance.
    stray = make_user(email="dash-stray-teacher@example.org")
    _member(db, stray, school["iid"], "teacher")
    school["u"]["stray"] = stray
    stray_tiles = _tiles(_get(client, as_user, school, "stray").json())
    assert stray_tiles["batches"]["value"] == "0" and stray_tiles["attendance"]["value"] == "—"


def test_student_dashboard_holds_only_their_own_data(school, client, as_user):
    body = _get(client, as_user, school, "student").json()
    tiles = _tiles(body)
    assert body["role"] == "student"
    assert "2,500" in tiles["fees_due"]["value"] and tiles["fees_paid"]["progress"] == 17
    assert tiles["attendance"]["value"] == "50%"
    assert tiles["bus"]["value"] == "—" and tiles["room"]["value"] == "—"
    # The other student has no fee account and a different attendance record.
    other = _tiles(_get(client, as_user, school, "student2").json())
    assert other["fees_due"]["value"] == "—" and other["attendance"]["value"] == "100%"
    # Asking for someone else's dashboard finds nothing; asking for your own is fine.
    other_id = school["u"]["student2"].id
    assert _get(client, as_user, school, "student", f"?student_user_id={other_id}").status_code == 404
    assert _get(client, as_user, school, "student", f"?student_user_id={school['u']['student'].id}").status_code == 200


def test_parent_dashboard_shows_linked_children_only(school, client, as_user):
    body = _get(client, as_user, school, "parent").json()
    assert body["role"] == "parent"
    assert body["children"] == [{"user_id": school["u"]["student"].id, "name": body["children"][0]["name"]}]
    assert body["child"] == school["u"]["student"].id
    tiles = _tiles(body)
    assert tiles["attendance"]["value"] == "50%" and "2,500" in tiles["fees_due"]["value"]
    # An unlinked student is not reachable, and a parent with no link gets a plain message.
    other_id = school["u"]["student2"].id
    assert _get(client, as_user, school, "parent", f"?student_user_id={other_id}").status_code == 404
    empty = _get(client, as_user, school, "lonely_parent").json()
    assert empty["children"] == [] and empty["tiles"] == [] and "linked" in empty["empty"]


def test_no_dashboard_leaks_money_or_people_across_roles(school, client, as_user):
    for who in ("teacher", "student", "parent"):
        body = _get(client, as_user, school, who).json()
        keys = {t["key"] for t in body["tiles"]}
        assert not keys & {"collection_rate", "outstanding", "members", "plan_usage", "signed_in"}, who
