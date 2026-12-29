"""Who a guardian can reach, meeting slots, circular files, contact details: one child at a time."""
from datetime import date, datetime, timedelta, timezone

from app.models.campus_admin import CampusMasterSlot
from app.models.campus_hostel import CampusHostelAllocation, CampusHostelBlock, CampusHostelRoom
from app.models.campus_parent import PtmSlot
from app.models.campus_student import CampusNotice
from app.models.campus_transport import CampusTransportAssignment, CampusTransportRoute, CampusTransportStop
from app.models.institution import InstitutionBatchMember, InstitutionMember
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)
from tests.test_parent_guardian_api import P, _join, family  # noqa: F401  (family is a fixture)


def _url(f, path, child="a"):
    return f"{P}/students/{f[child]}/{path}"


def _batch(db, f):
    """Child A sits in the batch; `teacher` mentors it. `teacher2` teaches nothing there."""
    f["batch"].mentor_member_id = f["members"]["teacher"].id
    db.query(InstitutionBatchMember).filter_by(batch_id=f["batch"].id).delete()
    db.add(InstitutionBatchMember(batch_id=f["batch"].id, member_id=f["members"]["student"].id))
    db.commit()


def _slot(db, f, who, start="10:00"):
    row = PtmSlot(institution_id=f["inst"].id, teacher_user_id=f["users"][who].id, teacher_name=who,
                  day=(datetime.now(timezone.utc) + timedelta(days=3)).date(), start_time=start, end_time=start[:3] + "30")
    db.add(row)
    db.commit()
    return row


def test_contacts_and_slots_are_limited_to_the_childs_own_staff(client, db, family):
    _batch(db, family)
    h = family["h"]
    contacts = client.get(_url(family, "contacts"), headers=h).json()
    teachers = [(c["user_id"], c["title"]) for c in contacts if c["role"] == "TEACHER"]
    assert teachers == [(family["users"]["teacher"].id, "Class Mentor")], contacts
    assert not [c for c in contacts if c["role"] in ("HOSTEL", "TRANSPORT")], "no room and no bus"
    assert [c for c in client.get(_url(family, "contacts", "b"), headers=h).json() if c["role"] == "TEACHER"] == []
    mine, other = _slot(db, family, "teacher"), _slot(db, family, "teacher2", "11:00")
    mine.room_or_link = "Room 12"
    db.commit()
    listed = client.get(_url(family, "ptm-slots"), headers=h).json()
    assert [(s["id"], s["title"], s["room_or_link"]) for s in listed] == [(mine.id, "Class Mentor", "Room 12")], listed
    assert client.post(_url(family, f"ptm-slots/{other.id}/book"), headers=h, json={}).status_code == 403
    assert client.post(_url(family, f"ptm-slots/{mine.id}/book"), headers=h, json={"agenda": "Maths"}).status_code == 201
    assert client.post(_url(family, f"ptm-slots/{mine.id}/book"), headers=h, json={}).status_code == 409
    child = client.get(f"{P}/children", headers=h).json()[0]
    assert child["mentor"]["name"] == family["users"]["teacher"].display_name and child["hosteller"] is False and child["rides_bus"] is False, child


def test_a_timetabled_teacher_is_a_subject_teacher(client, db, family):
    from datetime import time

    _batch(db, family)
    db.add(CampusMasterSlot(institution_id=family["inst"].id, batch_id=family["batch"].id, teacher_member_id=family["members"]["teacher2"].id,
                            day_of_week=1, period_no=1, start_time=time(9), end_time=time(10)))
    db.commit()
    titles = [c["title"] for c in client.get(_url(family, "contacts"), headers=family["h"]).json() if c["role"] == "TEACHER"]
    assert titles == ["Class Mentor", "Subject Teacher"]


def test_replies_count_as_unread_until_the_thread_is_opened(client, db, family):
    _batch(db, family)
    teacher = family["users"]["teacher"]
    body = {"recipient_user_id": teacher.id, "recipient_role": "TEACHER", "subject": "Homework", "body": "Could we talk?"}
    tid = client.post(_url(family, "threads"), headers=family["h"], json=body).json()["id"]
    desk = f"/api/v1/institutions/{family['inst'].id}/parent-threads/{tid}/messages"
    assert client.post(desk, headers=_h(client, teacher), json={"body": "Friday."}).status_code == 201
    assert client.get(f"{P}/threads", headers=family["h"]).json()[0]["unread"] == 1
    client.get(f"{P}/threads/{tid}", headers=family["h"])
    assert client.get(f"{P}/threads", headers=family["h"]).json()[0]["unread"] == 0


def test_a_circular_file_is_served_only_through_a_readable_notice(client, db, family):
    from app.services.campus_teacher_profile import _notice_dir

    name = "a" * 32 + ".pdf"
    (_notice_dir(family["inst"].id) / name).write_bytes(b"%PDF-1.4 circular")
    seen = CampusNotice(institution_id=family["inst"].id, title="Fees", body="See file.", attachment_url=f"notice:{name}")
    staff = CampusNotice(institution_id=family["inst"].id, title="Staff", body="x", attachment_url=f"notice:{name}", target_roles=["teacher"])
    db.add_all([seen, staff])
    db.commit()
    listed = client.get(_url(family, "notices"), headers=family["h"]).json()
    assert [(n["id"], n["attachment_file"]) for n in listed] == [(seen.id, name)]
    got = client.get(_url(family, f"notices/{seen.id}/attachment"), headers=family["h"])
    assert got.status_code == 200 and got.content.startswith(b"%PDF"), got.text
    assert client.get(_url(family, f"notices/{staff.id}/attachment"), headers=family["h"]).status_code == 404


def test_contact_details_save_and_survive_a_preference_change(client, db, family):
    h = family["h"]
    body = {"full_name": "Meena Kumar", "phone": "9876543210", "alternate_phone": "9123456780", "address": "12 Anna Street"}
    r = client.put(f"{P}/profile", headers=h, json=body)
    assert r.status_code == 200 and r.json()["alternate_phone"] == "9123456780", r.text
    assert client.put(f"{P}/preferences", headers=h, json={"bus_delay_alert": False}).status_code == 200
    seen = client.get(f"{P}/profile", headers=h).json()
    assert (seen["full_name"], seen["alternate_phone"], seen["address"]) == ("Meena Kumar", "9123456780", "12 Anna Street"), seen
    assert client.get(f"{P}/preferences", headers=h).json()["bus_delay_alert"] is False
    assert client.put(f"{P}/profile", headers=h, json={**body, "email": "x@example.com"}).status_code == 422


def test_a_hosteller_and_bus_rider_reach_their_own_warden_and_the_transport_desk(client, db, family, make_user):
    inst, member = family["inst"], family["members"]["student"]
    warden, warden_member = _join(db, make_user, inst, "warden1", "camp_warden", "warden")
    _join(db, make_user, inst, "warden2", "camp_warden", "warden")
    driver, _ = _join(db, make_user, inst, "fleet", "camp_transport", "transport")
    block = CampusHostelBlock(institution_id=inst.id, name="A", warden_member_id=warden_member.id, created_by=warden.id)
    route = CampusTransportRoute(institution_id=inst.id, name="R1", created_by=driver.id)
    db.add_all([block, route])
    db.flush()
    room = CampusHostelRoom(block_id=block.id, number="101")
    stop = CampusTransportStop(route_id=route.id, name="Gate", sequence=1)
    db.add_all([room, stop])
    db.flush()
    db.add(CampusHostelAllocation(institution_id=inst.id, room_id=room.id, member_id=member.id, status="active", checked_in_on=date(2026, 6, 1), created_by=warden.id))
    db.add(CampusTransportAssignment(institution_id=inst.id, route_id=route.id, stop_id=stop.id, member_id=member.id,
                                     status="active", started_on=date(2026, 6, 1), created_by=driver.id))
    db.commit()
    contacts = client.get(_url(family, "contacts"), headers=family["h"]).json()
    assert [c["user_id"] for c in contacts if c["role"] == "HOSTEL"] == [warden.id], contacts
    desk = {c["user_id"] for c in contacts if c["role"] == "TRANSPORT"}
    managers = {m.user_id for m in db.query(InstitutionMember).filter_by(institution_id=inst.id, role="manager", status="active")}
    assert managers and desk == {driver.id} | managers, contacts  # the Transport Manager answers parents too
    child = next(c for c in client.get(f"{P}/children", headers=family["h"]).json() if c["student_id"] == family["a"])
    assert child["hosteller"] is True and child["rides_bus"] is True
