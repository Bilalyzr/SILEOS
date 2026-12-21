"""Phase A4: approvals hub (detail, remarks, sync to source modules), oversight, rooms and bookings, library desk,
notice publisher, campus settings and the admin profile."""
from datetime import date, datetime, timedelta, timezone

from app.models.campus_admin import CampusAcademicYear
from app.models.campus_finance import ConcessionRequest
from app.models.campus_staff import CampusLeaveRequest, CampusLeaveType
from app.models.campus_student import StudentLibraryBorrow, StudentLibraryReservation
from app.models.campus_teacher_ops import CampusRoom, CampusRoomBooking
from app.models.institution import InstitutionBatchMember
from tests.test_campus_admin_a1 import ROOT, _h, _url, world  # noqa: F401  (world is a fixture)


def _adm(client, w):
    return _h(client, w["users"]["admin"])


def _seat(db, w, *keys):
    for k in keys:
        db.add(InstitutionBatchMember(batch_id=w["batch"].id, member_id=w["members"][k].id))
    db.commit()


# ---------------------------------------------------------------- approvals
def _pending_world(client, db, w):
    fin, iid, student = _h(client, w["users"]["finance"]), w["inst"].id, w["members"]["student"]
    client.post(f"{ROOT}/{iid}/finance/concessions", headers=fin, json={"student_member_id": student.id, "request_type": "SCHOLARSHIP", "amount": 900, "reason": "Merit"})
    client.post(f"{ROOT}/{iid}/finance/expenses", headers=fin, json={"expense_date": date.today().isoformat(), "description": "Lab kit", "amount": 20000})
    client.post(f"{ROOT}/{iid}/finance/expenses", headers=fin, json={"expense_date": date.today().isoformat(), "description": "Stationery", "amount": 500})
    ltype = CampusLeaveType(institution_id=iid, academic_year="2026-27", code="CL", name="Casual", annual_quota=12, created_by=w["users"]["admin"].id)
    db.add(ltype)
    db.flush()
    leave = CampusLeaveRequest(institution_id=iid, member_id=w["members"]["teacher"].id, type_id=ltype.id, starts_on=date.today() + timedelta(days=9), ends_on=date.today() + timedelta(days=9), days=1, status="pending")
    room = CampusRoom(institution_id=iid, name="Seminar Hall", kind="SEMINAR_HALL", capacity=80, needs_approval=True)
    db.add_all([leave, room])
    db.flush()
    start = datetime.now(timezone.utc) + timedelta(days=3)
    b1 = CampusRoomBooking(institution_id=iid, room_id=room.id, member_id=w["members"]["teacher"].id, purpose="Guest lecture", starts_at=start, ends_at=start + timedelta(hours=2), status="pending")
    b2 = CampusRoomBooking(institution_id=iid, room_id=room.id, member_id=w["members"]["teacher2"].id, purpose="Workshop", starts_at=start + timedelta(hours=1), ends_at=start + timedelta(hours=3), status="pending")
    db.add_all([b1, b2])
    db.commit()
    return leave, room, b1, b2


def test_items_carry_module_category_and_high_value_flag(client, db, world):
    w, h = world, _adm(client, world)
    _pending_world(client, db, w)
    inbox = client.get(_url(w, "/approvals"), headers=h).json()
    assert inbox["expense_limit"] == 10000.0
    by = {i["kind"]: i for i in inbox["items"]}
    assert by["expense"]["high_value"] is True and by["concession"]["high_value"] is False  # only expenses can be high value
    assert {i["module"] for i in inbox["items"]} == {"Finance", "Faculty", "Resources"}
    assert {i["category"] for i in inbox["items"]} == {"finance", "expense", "leave", "facility"}
    db.add(CampusAcademicYear(institution_id=w["inst"].id, label="2026-27", start_date=date(2026, 6, 1), end_date=date(2027, 5, 31), is_active=True, approval_expense_limit=50000))
    db.commit()
    again = client.get(_url(w, "/approvals"), headers=h).json()
    assert again["expense_limit"] == 50000.0 and not any(i["high_value"] for i in again["items"])  # the limit follows the settings


def test_detail_shows_figures_impact_and_booking_conflict(client, db, world):
    w, h = world, _adm(client, world)
    leave, room, b1, b2 = _pending_world(client, db, w)
    d = client.get(_url(w, f"/approvals/facility_booking/{b1.id}"), headers=h).json()
    assert d["conflict"] and "other booking" in d["conflict"] and {f["label"] for f in d["facts"]} >= {"Room", "From", "To"} and d["notes"] == "Guest lecture"
    lv = client.get(_url(w, f"/approvals/leave/{leave.id}"), headers=h).json()
    assert {"Leave type", "Days"} <= {f["label"] for f in lv["facts"]} and lv["impact"]
    conc = db.query(ConcessionRequest).one()
    c = client.get(_url(w, f"/approvals/concession/{conc.id}"), headers=h).json()
    assert c["item"]["requested_by"] and c["notes"] == "Merit"
    assert client.get(_url(w, "/approvals/leave/99999"), headers=h).status_code == 404
    assert client.get(_url(w, "/approvals/bogus/1"), headers=h).status_code == 422
    assert client.get(_url(w, f"/approvals/leave/{leave.id}"), headers=_h(client, w["users"]["teacher"])).status_code == 403


def test_rejecting_needs_a_remark_and_approving_updates_the_source(client, db, world):
    w, h = world, _adm(client, world)
    leave, room, b1, b2 = _pending_world(client, db, w)
    conc = db.query(ConcessionRequest).one()
    for kind, rid in (("concession", conc.id), ("leave", leave.id), ("facility_booking", b1.id)):
        assert client.post(_url(w, f"/approvals/{kind}/{rid}/reject"), headers=h, json={}).status_code == 422
        assert client.post(_url(w, f"/approvals/{kind}/{rid}/reject"), headers=h, json={"note": "  "}).status_code == 422
    assert client.post(_url(w, f"/approvals/concession/{conc.id}/approve"), headers=h, json={}).status_code == 200
    assert client.post(_url(w, f"/approvals/leave/{leave.id}/approve"), headers=h, json={}).status_code == 200
    assert client.post(_url(w, f"/approvals/facility_booking/{b2.id}/reject"), headers=h, json={"note": "Room already booked"}).status_code == 200
    assert client.post(_url(w, f"/approvals/facility_booking/{b1.id}/approve"), headers=h, json={}).status_code == 200
    db.expire_all()
    assert db.get(ConcessionRequest, conc.id).status == "APPROVED"
    assert db.get(CampusLeaveRequest, leave.id).status == "approved"
    assert db.get(CampusRoomBooking, b1.id).status == "approved"
    # the teacher's own bookings page reads the same row
    mine = client.get(f"{ROOT}/{w['inst'].id}/teacher/room-bookings", headers=_h(client, w["users"]["teacher"])).json()
    assert [b["status"] for b in mine] == ["approved"]
    assert db.get(CampusRoomBooking, b2.id).decision_note == "Room already booked"
    # a late request that overlaps the approved booking is refused on approval
    late = CampusRoomBooking(institution_id=w["inst"].id, room_id=room.id, member_id=w["members"]["teacher2"].id, purpose="Clash", starts_at=b1.starts_at, ends_at=b1.ends_at, status="pending")
    db.add(late)
    db.commit()
    assert client.post(_url(w, f"/approvals/facility_booking/{late.id}/approve"), headers=h, json={}).status_code == 409


# ---------------------------------------------------------------- oversight
def test_oversight_cards_and_guard(client, world):
    w, h = world, _adm(client, world)
    body = client.get(_url(w, "/oversight"), headers=h).json()
    assert [c["key"] for c in body["cards"]] == ["finance", "hostel", "transport"]
    assert [c["href"] for c in body["cards"]] == ["/finance/dashboard", "/hostel/dashboard", "/transport/dashboard"]
    assert all(len(c["stats"]) == 3 and isinstance(c["alerts"], list) for c in body["cards"])
    assert client.get(_url(w, "/oversight"), headers=_h(client, w["users"]["finance"])).status_code == 403


# ------------------------------------------------------------- rooms
def test_rooms_crud_and_the_teacher_sees_them(client, db, world):
    w, h = world, _adm(client, world)
    made = client.post(_url(w, "/rooms"), headers=h, json={"name": "Lab 1", "kind": "LAB", "capacity": 40})
    assert made.status_code == 201 and made.json()["active"] is True
    assert client.post(_url(w, "/rooms"), headers=h, json={"name": "lab 1", "kind": "LAB"}).status_code == 409
    assert client.post(_url(w, "/rooms"), headers=h, json={"name": "X", "kind": "GYM"}).status_code == 422
    t = _h(client, w["users"]["teacher"])
    assert [r["name"] for r in client.get(f"{ROOT}/{w['inst'].id}/teacher/rooms", headers=t).json()] == ["Lab 1"]
    upd = client.put(_url(w, f"/rooms/{made.json()['id']}"), headers=h, json={"name": "Lab 1", "kind": "LAB", "capacity": 40, "active": False})
    assert upd.status_code == 200
    assert client.get(f"{ROOT}/{w['inst'].id}/teacher/rooms", headers=t).json() == []  # inactive rooms leave the teacher's list
    assert [r["name"] for r in client.get(_url(w, "/rooms"), headers=h).json()] == ["Lab 1"]
    assert client.get(_url(w, "/timetable/rooms"), headers=h).json() == []


def test_bookings_list_flags_conflicts(client, db, world):
    w, h = world, _adm(client, world)
    _pending_world(client, db, w)
    rows = client.get(_url(w, "/room-bookings?status=pending"), headers=h).json()
    assert len(rows) == 2 and all(r["conflict"] for r in rows) and {r["room_name"] for r in rows} == {"Seminar Hall"}


# ------------------------------------------------------------- library
def _book(client, w, h, **o):
    r = client.post(_url(w, "/library/books"), headers=h, json={"title": "Algorithms", "author": "CLRS", "isbn": "9780262046305", "category": "CS", "total_copies": 2, **o})
    assert r.status_code == 201, r.text
    return r.json()


def test_catalog_crud_rules(client, db, world):
    w, h = world, _adm(client, world)
    b = _book(client, w, h)
    assert client.post(_url(w, "/library/books"), headers=h, json={"title": "Dup", "isbn": "9780262046305"}).status_code == 409
    client.post(_url(w, "/library/issue"), headers=h, json={"book_id": b["id"], "borrower_member_id": w["members"]["student"].id})
    body = {"title": "Algorithms 4e", "author": "CLRS", "isbn": "9780262046305", "category": "CS", "shelf_code": "A1"}
    assert client.put(_url(w, f"/library/books/{b['id']}"), headers=h, json={**body, "total_copies": 0}).status_code == 422
    ok = client.put(_url(w, f"/library/books/{b['id']}"), headers=h, json={**body, "total_copies": 5}).json()
    assert ok["total_copies"] == 5 and ok["available_copies"] == 4 and ok["on_loan"] == 1
    assert client.delete(_url(w, f"/library/books/{b['id']}"), headers=h).status_code == 409  # it has a loan history
    free = _book(client, w, h, title="Spare", isbn="")
    assert client.delete(_url(w, f"/library/books/{free['id']}"), headers=h).status_code == 200


def test_issue_reaches_the_borrowers_own_library_and_teachers_catalog(client, db, world):
    w, h = world, _adm(client, world)
    b = _book(client, w, h)
    iid = w["inst"].id
    db.add(StudentLibraryReservation(institution_id=iid, student_member_id=w["members"]["student"].id, book_title="algorithms", status="PENDING"))
    db.commit()
    issued = client.post(_url(w, "/library/issue"), headers=h, json={"book_id": b["id"], "borrower_member_id": w["members"]["student"].id, "days": 7})
    assert issued.status_code == 201 and issued.json()["book_title"] == "Algorithms"
    mine = client.get(f"{ROOT}/{iid}/student/library", headers=_h(client, w["users"]["student"])).json()
    assert [x["book_title"] for x in mine] == ["Algorithms"]
    assert db.query(StudentLibraryReservation).one().status == "FULFILLED"  # the reservation is closed by the issue
    assert client.post(_url(w, "/library/issue"), headers=h, json={"book_id": b["id"], "borrower_member_id": w["members"]["student"].id}).status_code == 409  # already has it
    assert client.post(_url(w, "/library/issue"), headers=h, json={"book_id": b["id"], "borrower_member_id": w["members"]["finance"].id}).status_code == 404  # not a student or teacher
    client.post(_url(w, "/library/issue"), headers=h, json={"book_id": b["id"], "borrower_member_id": w["members"]["teacher"].id})
    t = _h(client, w["users"]["teacher"])
    assert [x["book_title"] for x in client.get(f"{ROOT}/{iid}/teacher/library", headers=t).json()["loans"]] == ["Algorithms"]
    cat = client.get(f"{ROOT}/{iid}/teacher/library/catalog?q=algor", headers=t).json()
    assert cat[0]["book_title"] == "Algorithms" and cat[0]["available_copies"] == 0


def test_return_computes_the_fine_and_raises_a_finance_invoice(client, db, world):
    from app.models.campus_admin import CampusLibraryTxn
    from app.models.campus_finance import StudentInvoice

    w, h = world, _adm(client, world)
    b = _book(client, w, h, total_copies=1)
    s, t = w["members"]["student"], w["members"]["teacher"]
    sid = client.post(_url(w, "/library/issue"), headers=h, json={"book_id": b["id"], "borrower_member_id": s.id, "days": 7}).json()["id"]
    txn = db.get(CampusLibraryTxn, sid)
    db.get(StudentLibraryBorrow, txn.borrow_id).due_at = date.today() - timedelta(days=5)
    db.commit()
    listed = client.get(_url(w, "/library/transactions?status=OVERDUE"), headers=h).json()
    assert listed[0]["days_overdue"] == 5 and listed[0]["fine_amount"] == 10.0 and listed[0]["borrower"]
    back = client.post(_url(w, f"/library/transactions/{sid}/return"), headers=h).json()
    assert back["status"] == "RETURNED" and back["fine_amount"] == 10.0 and back["fine_invoiced"] is True
    inv = db.query(StudentInvoice).filter_by(student_member_id=s.id, source_module="LIBRARY").one()
    assert float(inv.net_payable) == 10.0
    db.expire_all()
    assert db.get(StudentLibraryBorrow, txn.borrow_id).status == "RETURNED"  # the student's own view closes too
    assert client.post(_url(w, f"/library/transactions/{sid}/return"), headers=h).status_code == 409
    # a teacher's late return is recorded but never invoiced
    tid = client.post(_url(w, "/library/issue"), headers=h, json={"book_id": b["id"], "borrower_member_id": t.id}).json()["id"]
    tx = db.get(CampusLibraryTxn, tid)
    db.get(StudentLibraryBorrow, tx.borrow_id).due_at = date.today() - timedelta(days=3)
    db.commit()
    late = client.post(_url(w, f"/library/transactions/{tid}/return"), headers=h).json()
    assert late["fine_amount"] == 6.0 and late["fine_invoiced"] is False
    assert db.query(StudentInvoice).filter_by(source_module="LIBRARY").count() == 1


# ------------------------------------------------------------- notices
def _publish(client, w, h, **o):
    r = client.post(_url(w, "/notices"), headers=h, json={"title": "Holiday", "body": "Closed Friday", **o})
    assert r.status_code == 201, r.text
    return r.json()


def test_notice_audience_reaches_the_right_students_and_teachers(client, db, world):
    w, h = world, _adm(client, world)
    _seat(db, w, "student")  # student2 is in no batch
    iid = w["inst"].id
    s1, s2 = _h(client, w["users"]["student"]), _h(client, w["users"]["student2"])
    feed = lambda hh: [n["title"] for n in client.get(f"{ROOT}/{iid}/student/notices", headers=hh).json()]
    _publish(client, w, h, title="All campus")
    _publish(client, w, h, title="CSE only", target_batch_ids=[w["batch"].id])
    _publish(client, w, h, title="Teachers only", target_roles=["teacher"])
    _publish(client, w, h, title="Students only", target_roles=["student"], priority="URGENT")
    assert sorted(feed(s1)) == ["All campus", "CSE only", "Students only"]
    assert sorted(feed(s2)) == ["All campus", "Students only"]
    from app.models.campus_pilot import CampusAnnouncement

    ann = sorted(a.title for a in db.query(CampusAnnouncement).filter_by(institution_id=iid))  # what teachers' dashboards read
    assert ann == ["All campus", "CSE only", "Teachers only"]


def test_pin_unpublish_and_expiry(client, db, world):
    from app.models.campus_pilot import CampusAnnouncement
    from app.models.campus_student import CampusNotice

    w, h = world, _adm(client, world)
    iid = w["inst"].id
    s1 = _h(client, w["users"]["student"])
    a, b = _publish(client, w, h, title="First"), _publish(client, w, h, title="Second")
    pinned = client.post(_url(w, f"/notices/{a['id']}/pin"), headers=h)
    assert pinned.status_code == 200 and pinned.json()["pinned"] is True
    assert [n["title"] for n in client.get(f"{ROOT}/{iid}/student/notices", headers=s1).json()][0] == "First"  # pinned floats up
    assert [n["title"] for n in client.get(_url(w, "/notices"), headers=h).json()][0] == "First"
    assert db.query(CampusAnnouncement).count() == 2
    gone = client.post(_url(w, f"/notices/{b['id']}/unpublish"), headers=h).json()
    assert gone["state"] == "ARCHIVED"
    assert [n["title"] for n in client.get(f"{ROOT}/{iid}/student/notices", headers=s1).json()] == ["First"]
    assert db.query(CampusAnnouncement).count() == 1  # the teacher's copy is withdrawn too
    assert client.post(_url(w, f"/notices/{b['id']}/unpublish"), headers=h).status_code == 409
    assert client.post(_url(w, f"/notices/{b['id']}/pin"), headers=h).status_code == 409
    # a notice must expire in the future; once it lapses it archives itself and leaves every feed
    assert client.post(_url(w, "/notices"), headers=h, json={"title": "Old", "body": "x", "expires_at": "2020-01-01T00:00:00Z"}).status_code == 422
    c = _publish(client, w, h, title="Short", expires_at=(datetime.now(timezone.utc) + timedelta(days=1)).isoformat())
    db.get(CampusNotice, c["id"]).expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    db.commit()
    assert "Short" not in [n["title"] for n in client.get(f"{ROOT}/{iid}/student/notices", headers=s1).json()]
    states = {n["title"]: n["state"] for n in client.get(_url(w, "/notices"), headers=h).json()}
    assert states["Short"] == "ARCHIVED" and states["First"] == "ACTIVE"
    assert db.query(CampusAnnouncement).count() == 1


# ------------------------------------------------------------- settings and profile
def test_settings_profile_policies_and_boundaries(client, db, world):
    w, h = world, _adm(client, world)
    got = client.get(_url(w, "/settings"), headers=h).json()
    assert got["institution"]["name"].startswith("Admin College") and got["policies"]["editable"] is False
    body = {"name": "Admin College", "code": "adc", "address": "1 Main Rd", "contact_phone": "+91 98765 43210", "contact_email": "info@adc.edu", "logo_url": "https://adc.edu/logo.png"}
    saved = client.put(_url(w, "/settings/institution"), headers=h, json=body)
    assert saved.status_code == 200 and saved.json()["code"] == "ADC"
    for bad in ({"contact_email": "nope"}, {"contact_phone": "abc"}, {"logo_url": "javascript:alert(1)"}):
        assert client.put(_url(w, "/settings/institution"), headers=h, json={**body, **bad}).status_code == 422
    assert client.put(_url(w, "/settings/policies"), headers=h, json={"min_attendance_pct": 80, "approval_expense_limit": 5000}).status_code == 409  # no active year yet
    db.add(CampusAcademicYear(institution_id=w["inst"].id, label="2026-27", start_date=date(2026, 6, 1), end_date=date(2027, 5, 31), is_active=True))
    db.commit()
    pol = client.put(_url(w, "/settings/policies"), headers=h, json={"min_attendance_pct": 80, "approval_expense_limit": 5000}).json()
    assert pol["min_attendance_pct"] == 80 and pol["approval_expense_limit"] == 5000 and pol["editable"] is True
    assert client.put(_url(w, "/settings/policies"), headers=h, json={"min_attendance_pct": 120, "approval_expense_limit": 5000}).status_code == 422
    for role in ("teacher", "finance", "student"):
        hh = _h(client, w["users"][role])
        assert client.get(_url(w, "/settings"), headers=hh).status_code == 403
        assert client.put(_url(w, "/settings/institution"), headers=hh, json=body).status_code == 403
    sup = _h(client, w["users"]["super"])
    assert client.get(_url(w, "/settings"), headers=sup).status_code == 200  # Superadmin may open campus settings
    assert client.get(_url(w, "/plan-usage"), headers=h).status_code == 403  # but the platform pages stay Superadmin-only for admins
    assert client.get(_url(w, "/role-matrix"), headers=h).status_code == 403


def test_admin_profile_and_superadmin_profile(client, world):
    w, h = world, _adm(client, world)
    p = client.get(_url(w, "/profile"), headers=h).json()
    assert p["role_label"] == "Campus Admin" and p["superadmin"] is False and p["email"] == "a1-admin@example.com" and p["notifications"]["email"] is True
    assert client.get(_url(w, "/profile"), headers=_h(client, w["users"]["owner"])).json()["role_label"] == "Campus Owner"
    up = client.patch(_url(w, "/profile"), headers=h, json={"phone": "+91 99999 11111", "notify_digest": True, "display_name": "Asha Rao"}).json()
    assert up["phone"] == "+91 99999 11111" and up["notifications"]["digest"] is True and up["name"] == "Asha Rao"
    assert client.patch(_url(w, "/profile"), headers=h, json={"phone": "abc"}).status_code == 422
    sup = _h(client, w["users"]["super"])
    sp = client.get(_url(w, "/profile"), headers=sup).json()
    assert sp["role_label"] == "Superadmin" and sp["jurisdiction"] == "All campuses" and sp["notifications"] is None
    assert client.patch(_url(w, "/profile"), headers=sup, json={"display_name": "Platform Root"}).json()["name"] == "Platform Root"
    assert client.patch(_url(w, "/profile"), headers=sup, json={"notify_email": False}).status_code == 409
    assert client.get(_url(w, "/profile"), headers=_h(client, w["users"]["teacher"])).status_code == 403
