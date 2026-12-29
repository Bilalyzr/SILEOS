"""The campus side a parent depends on, and the blueprint items added with it."""
from datetime import datetime, timedelta, timezone

from app.models.campus_hostel import CampusHostelAllocation, CampusHostelBlock, CampusHostelRoom
from app.models.campus_operations import CampusAttendance, ParentStudent
from app.models.campus_pilot import CampusAnnouncement
from app.models.campus_student import CampusNotice, StudentLeaveRequest, StudentProfileRecord
from app.models.institution import InstitutionBatchMember
from app.models.user import UserProfile
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)
from tests.test_parent_guardian_api import P, _join, family  # noqa: F401  (family is a fixture)


def _url(f, path, child="a"):
    return f"{P}/students/{f[child]}/{path}"


def _desk(f, path):
    return f"/api/v1/institutions/{f['inst'].id}/{path}"


def test_the_office_grants_guardian_rights_and_sees_contacts_and_pickup_people(client, db, family):
    admin = _h(client, family["users"]["admin"])
    links = client.get(_desk(family, "parent-links"), headers=admin).json()
    link = next(r for r in links if r["student_member_id"] == family["members"]["student"].id)
    assert link["parent_email"] and link["pickup_persons"] == [], link
    body = {"relation": "MOTHER", "is_primary_contact": True, "can_approve_gate_pass": True, "can_pay_fees": False}
    url = _desk(family, f"parent-links/{link['parent_member_id']}/{link['student_member_id']}")
    assert client.put(url, headers=admin, json=body).status_code == 200
    person = {"full_name": "Ravi K", "relation": "Uncle", "phone": "9000000001", "id_proof_type": "PASSPORT", "id_proof_last4": "4321"}
    assert client.post(_url(family, "pickup-persons"), headers=family["h"], json=person).status_code == 201
    again = client.get(_desk(family, "parent-links"), headers=admin).json()
    seen = next(r for r in again if r["student_member_id"] == link["student_member_id"])
    assert seen["can_approve_gate_pass"] is True and seen["pickup_persons"][0]["full_name"] == "Ravi K", seen
    teacher = _h(client, family["users"]["teacher"])
    assert client.get(_desk(family, "parent-links"), headers=teacher).status_code == 403
    assert client.put(url, headers=teacher, json=body).status_code == 403


def test_slot_teachers_are_everyone_for_the_office_and_only_oneself_for_a_teacher(client, db, family):
    all_of_them = client.get(_desk(family, "ptm-teachers"), headers=_h(client, family["users"]["admin"])).json()
    mine = client.get(_desk(family, "ptm-teachers"), headers=_h(client, family["users"]["teacher"])).json()
    assert {t["user_id"] for t in all_of_them} >= {family["users"]["teacher"].id, family["users"]["teacher2"].id}
    assert [t["user_id"] for t in mine] == [family["users"]["teacher"].id]
    assert client.get(_desk(family, "ptm-teachers"), headers=family["h"]).status_code in (403, 404)


def test_the_transport_manager_is_reachable_and_answers(client, db, family, make_user):
    from app.models.campus_transport import CampusTransportAssignment, CampusTransportRoute, CampusTransportStop

    inst, member = family["inst"], family["members"]["student"]
    boss, _ = _join(db, make_user, inst, "tmanager", "camp_manager", "manager")
    route = CampusTransportRoute(institution_id=inst.id, name="R1", created_by=boss.id)
    db.add(route)
    db.flush()
    stop = CampusTransportStop(route_id=route.id, name="Gate", sequence=1)
    db.add(stop)
    db.flush()
    db.add(CampusTransportAssignment(institution_id=inst.id, route_id=route.id, stop_id=stop.id, member_id=member.id, status="active",
                                     started_on=datetime.now(timezone.utc).date(), created_by=boss.id))
    db.commit()
    contacts = client.get(_url(family, "contacts"), headers=family["h"]).json()
    assert boss.id in [c["user_id"] for c in contacts if c["role"] == "TRANSPORT"], contacts
    body = {"recipient_user_id": boss.id, "recipient_role": "TRANSPORT", "subject": "Stop", "body": "Where does it halt?"}
    tid = client.post(_url(family, "threads"), headers=family["h"], json=body).json()["id"]
    h = _h(client, boss)
    assert [t["id"] for t in client.get(_desk(family, "parent-threads"), headers=h).json()] == [tid]
    assert client.post(_desk(family, f"parent-threads/{tid}/messages"), headers=h, json={"body": "At the gate."}).status_code == 201
    assert client.get(_desk(family, "parent-links"), headers=h).status_code == 403


def test_a_leave_proof_reaches_the_teacher_and_no_other_child(client, db, family):
    files = {"file": ("note.pdf", b"%PDF-1.4 doctor", "application/pdf")}
    up = client.post(_url(family, "leaves/proof"), headers=family["h"], files=files)
    assert up.status_code == 201, up.text
    name = up.json()["name"]
    day = (datetime.now(timezone.utc) + timedelta(days=2)).date().isoformat()
    body = {"leave_type": "MEDICAL", "from_date": day, "to_date": day, "reason": "Fever and rest", "attachment_url": up.json()["proof"]}
    assert client.post(_url(family, "leaves", "b"), headers=family["h"], json=body).status_code == 422, "another child's file"
    made = client.post(_url(family, "leaves"), headers=family["h"], json=body)
    assert made.status_code == 201 and made.json()["proof_file"] == name, made.text
    assert db.query(StudentLeaveRequest).one().attachment_url == f"proof:{name}"
    assert client.get(_url(family, f"leaves/proof/{name}"), headers=family["h"]).content.startswith(b"%PDF")
    assert client.get(_url(family, f"leaves/proof/{name}", "b"), headers=family["h"]).status_code == 404
    staff = client.get(_desk(family, f"student/leave/proof/{name}"), headers=_h(client, family["users"]["teacher"]))
    assert staff.status_code == 200, staff.text
    bad = {"file": ("x.pdf", b"MZ not a pdf", "application/pdf")}
    assert client.post(_url(family, "leaves/proof"), headers=family["h"], files=bad).status_code == 415


def test_the_warden_phone_blood_group_and_second_guardian_are_shown(client, db, family, make_user):
    inst, member = family["inst"], family["members"]["student"]
    warden, warden_member = _join(db, make_user, inst, "warden1", "camp_warden", "warden")
    father, _ = _join(db, make_user, inst, "father", "camp_parent", "parent")
    db.add_all([UserProfile(user_id=warden.id, phone="9444400000"), UserProfile(user_id=father.id, phone="9555500000"),
                StudentProfileRecord(institution_id=inst.id, student_member_id=member.id, blood_group="B+"),
                ParentStudent(parent_user_id=father.id, student_user_id=family["a"], relation="FATHER")])
    block = CampusHostelBlock(institution_id=inst.id, name="A", warden_member_id=warden_member.id, created_by=warden.id)
    db.add(block)
    db.flush()
    room = CampusHostelRoom(block_id=block.id, number="101", capacity=2)
    db.add(room)
    db.flush()
    db.add(CampusHostelAllocation(institution_id=inst.id, room_id=room.id, member_id=member.id, status="active",
                                  checked_in_on=datetime.now(timezone.utc).date(), created_by=warden.id))
    db.commit()
    got = client.get(_url(family, "hostel"), headers=family["h"])
    assert got.status_code == 200 and got.json()["details"]["warden"]["phone"] == "9444400000", got.text
    child = next(c for c in client.get(f"{P}/children", headers=family["h"]).json() if c["student_id"] == family["a"])
    assert child["blood_group"] == "B+", child
    assert child["other_guardians"] == [{"name": father.display_name, "relation": "FATHER", "phone": "9555500000"}], child


def test_class_notices_cover_the_childs_batch_only_and_skip_campus_copies(client, db, family):
    batch, teacher = family["batch"], family["users"]["teacher"]
    db.query(InstitutionBatchMember).filter_by(batch_id=batch.id).delete()
    db.add(InstitutionBatchMember(batch_id=batch.id, member_id=family["members"]["student"].id))
    own = CampusAnnouncement(institution_id=family["inst"].id, batch_id=batch.id, title="Bring records", body="Lab tomorrow.", created_by=teacher.id)
    copy = CampusAnnouncement(institution_id=family["inst"].id, batch_id=batch.id, title="Copy", body="x", created_by=teacher.id)
    everyone = CampusAnnouncement(institution_id=family["inst"].id, batch_id=None, title="Staff only", body="x", created_by=teacher.id)
    db.add_all([own, copy, everyone])
    db.flush()
    db.add(CampusNotice(institution_id=family["inst"].id, title="Copy", body="x", mirror_ids=[copy.id]))
    db.commit()
    assert [n["title"] for n in client.get(_url(family, "class-notices"), headers=family["h"]).json()] == ["Bring records"]
    assert client.get(_url(family, "class-notices", "b"), headers=family["h"]).json() == []


def test_an_absence_today_is_an_alert(client, db, family):
    from zoneinfo import ZoneInfo

    today = datetime.now(ZoneInfo(family["inst"].timezone)).date()
    db.add(CampusAttendance(batch_id=family["batch"].id, member_id=family["members"]["student"].id,
                            day=today, status="absent", recorded_by=family["users"]["teacher"].id))
    db.commit()
    data = client.get(f"{P}/dashboard", headers=family["h"], params={"studentId": family["a"]}).json()
    assert data["kpis"]["actions"]["absent"] == 1 and "ABSENT" in [a["type"] for a in data["alerts"]], data["kpis"]


def test_an_exam_paper_shows_the_seat_and_hall_the_desk_allotted():
    from datetime import date
    from types import SimpleNamespace as S

    from app.services.parent_academics import _seat

    paper = {"subject": "Maths", "starts_at": "2027-01-10T04:30:00+00:00", "room": "R1"}
    row = S(exam_id=1, course_name="Maths", date=date(2027, 1, 10), seat_no="7", hall_no="Hall B")
    assert _seat([row], 1, paper) == ("7", "Hall B")
    assert _seat([row], 2, paper) == ("", "R1")
