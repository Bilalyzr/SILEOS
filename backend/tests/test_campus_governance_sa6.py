"""Phase SA6: the Superadmin steps into operational workspaces without being staff on any campus."""
from datetime import date, timedelta

import pytest

from app.models.campus_operations import CampusLearningCourse, CampusLesson
from app.models.campus_pilot import CampusAnnouncement
from app.models.campus_staff import CampusLeaveType
from app.models.campus_teacher_ops import CampusRoom
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)

COMPLAINT = {"category": "other", "title": "Broken tap", "description": "Leaking badly", "priority": "medium"}


def _base(w):
    return f"/api/v1/institutions/{w['inst'].id}"


def test_superadmin_raises_and_lists_a_hostel_complaint(client, world):
    h = _h(client, world["users"]["super"])
    r = client.post(f"{_base(world)}/hostel/complaints", headers=h, json=COMPLAINT)
    assert r.status_code == 201, r.text
    assert r.json()["raised_by"] is None and r.json()["raised_by_name"] == "Superadmin"
    listed = client.get(f"{_base(world)}/hostel/complaints", headers=h)
    assert listed.status_code == 200 and "Broken tap" in listed.text


def test_superadmin_can_open_a_notice(client, db, world):
    note = CampusAnnouncement(institution_id=world["inst"].id, title="Hi", body="Body", created_by=world["users"]["admin"].id)
    db.add(note)
    db.commit()
    r = client.post(f"{_base(world)}/pilot/announcements/{note.id}/read", headers=_h(client, world["users"]["super"]))
    assert r.status_code == 200, r.text


@pytest.mark.parametrize("action", ["profile", "leave", "room", "intervention", "lesson"])
def test_own_record_actions_are_refused_clearly(client, db, world, action):
    w = world
    room = CampusRoom(institution_id=w["inst"].id, name="Hall", kind="seminar", capacity=10, needs_approval=False)
    kind = CampusLeaveType(institution_id=w["inst"].id, code="CL", name="Casual", annual_quota=12, academic_year="2026-27", created_by=w["users"]["admin"].id)
    course = CampusLearningCourse(institution_id=w["inst"].id, title="Maths", published=True, created_by=w["users"]["admin"].id)
    db.add_all([room, kind, course])
    db.flush()
    lesson = CampusLesson(course_id=course.id, title="One", body="Text", position=1)
    db.add(lesson)
    db.commit()
    h, base, day = _h(client, w["users"]["super"]), _base(w), date.today() + timedelta(days=3)
    r = {
        "profile": lambda: client.get(f"{base}/teacher/profile", headers=h),
        "leave": lambda: client.post(f"{base}/staff/leave", headers=h, json={"type_id": kind.id, "starts_on": str(day), "ends_on": str(day), "note": "x"}),
        "room": lambda: client.post(f"{base}/teacher/room-bookings", headers=h,
                                    json={"room_id": room.id, "starts_at": f"{day}T10:00:00+05:30", "ends_at": f"{day}T11:00:00+05:30", "purpose": "Meet"}),
        "intervention": lambda: client.post(f"{base}/teacher/interventions", headers=h,
                                            json={"student_member_id": w["members"]["student"].id, "trigger_reason": "Low attendance",
                                                  "notes": "Spoke to student", "action_plan": "Weekly review"}),
        "lesson": lambda: client.put(f"{base}/learning-courses/{course.id}/lessons/{lesson.id}/complete", headers=h),
    }[action]()
    assert r.status_code == 403 and "staff member" in r.json()["detail"], r.text


def test_audit_export_as_json_and_csv(client, world):
    w = world
    h = _h(client, w["users"]["super"])
    as_json = client.get("/api/v1/superadmin/audit-logs/export", headers=h, params={"format": "json"})
    assert as_json.status_code == 200 and isinstance(as_json.json(), list)
    assert client.get("/api/v1/superadmin/audit-logs/export", headers=h).text.startswith("createdAt,")
    assert client.get("/api/v1/superadmin/audit-logs/export", headers=_h(client, w["users"]["admin"]), params={"format": "json"}).status_code == 403
