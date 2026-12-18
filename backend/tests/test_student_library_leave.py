"""Library reservations, book issue and leave/OD proof upload."""
import types
from datetime import date, timedelta

import pytest

from app.models.campus_student import StudentLibraryBorrow
from app.models.institution import Institution, InstitutionMember
from app.services import campus_student_proofs as proofs

ROOT = "/api/v1/institutions"
PDF = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n" + b"x" * 200
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


@pytest.fixture
def world(db, make_user, tmp_path, monkeypatch):
    monkeypatch.setattr(proofs, "get_settings", lambda: types.SimpleNamespace(UPLOAD_DIR=str(tmp_path)))
    inst = Institution(name=f"Lib College {date.today().toordinal()}", slug=f"lib-{date.today().toordinal()}", academic_year="2026-27")
    db.add(inst)
    db.flush()
    users = {}
    for key, role, mrole in (
        ("admin", "camp_admin", "admin"), ("teacher", "camp_teacher", "teacher"), ("finance", "camp_finance", "finance"),
        ("a", "camp_student", "student"), ("b", "camp_student", "student"),
    ):
        u = make_user(role=role, email=f"lib-{key}@example.com")
        m = InstitutionMember(institution_id=inst.id, user_id=u.id, role=mrole, status="active", department="")
        db.add(m)
        db.flush()
        users[key] = (u, m)
    db.commit()
    return {"inst": inst, "u": users}


def H(client, user):
    r = client.post("/api/v1/auth/login", json={"email": user.user_email, "password": "Test@123"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


U = lambda w, k: w["u"][k][0]  # noqa: E731
M = lambda w, k: w["u"][k][1]  # noqa: E731
url = lambda w, p: f"{ROOT}/{w['inst'].id}{p}"  # noqa: E731


def test_reservation_flow_and_issue(client, db, world):
    w = world
    path = url(w, "/student/library/reservations")
    r = client.post(path, headers=H(client, U(w, "a")), json={"book_title": "Engineering Mathematics", "author": "K. Stroud"})
    assert r.status_code == 201, r.text
    rid = r.json()["id"]
    assert r.json()["status"] == "PENDING"
    # duplicate open reservation is refused; another student does not see it
    assert client.post(path, headers=H(client, U(w, "a")), json={"book_title": "engineering mathematics"}).status_code == 409
    assert client.get(path, headers=H(client, U(w, "b"))).json() == []
    assert [x["id"] for x in client.get(path, headers=H(client, U(w, "a"))).json()] == [rid]
    # the desk (owner/admin) sees all and marks it ready; teachers, finance and students may not
    assert client.get(path + "/all", headers=H(client, U(w, "a"))).status_code == 403
    assert client.get(path + "/all", headers=H(client, U(w, "teacher"))).status_code == 403
    assert len(client.get(path + "/all", headers=H(client, U(w, "admin"))).json()) == 1
    review = path + f"/{rid}/review"
    assert client.post(review, headers=H(client, U(w, "a")), json={"status": "READY"}).status_code == 403
    assert client.post(review, headers=H(client, U(w, "admin")), json={"status": "FULFILLED"}).status_code == 422
    assert client.post(review, headers=H(client, U(w, "admin")), json={"status": "READY", "staff_note": "Collect at desk"}).json()["status"] == "READY"
    # issuing the book fulfils the reservation and creates a loan the student then sees
    issue = url(w, "/student/library/issue")
    body = {"student_member_id": M(w, "a").id, "book_title": "Engineering Mathematics", "due_days": 10, "reservation_id": rid}
    assert client.post(issue, headers=H(client, U(w, "a")), json=body).status_code == 403
    done = client.post(issue, headers=H(client, U(w, "admin")), json=body)
    assert done.status_code == 201, done.text
    assert done.json()["due_at"] == (date.today() + timedelta(days=10)).isoformat()
    assert client.get(path, headers=H(client, U(w, "a"))).json()[0]["status"] == "FULFILLED"
    loans = client.get(url(w, "/student/library"), headers=H(client, U(w, "a"))).json()
    assert [b["book_title"] for b in loans] == ["Engineering Mathematics"]
    # a book already on loan cannot be reserved again
    assert client.post(path, headers=H(client, U(w, "a")), json={"book_title": "Engineering Mathematics"}).status_code == 409


def test_reservation_cancel_and_limits(client, world):
    w = world
    path = url(w, "/student/library/reservations")
    ids = []
    for i in range(5):
        r = client.post(path, headers=H(client, U(w, "a")), json={"book_title": f"Book number {i}"})
        assert r.status_code == 201
        ids.append(r.json()["id"])
    assert client.post(path, headers=H(client, U(w, "a")), json={"book_title": "One too many"}).status_code == 409
    assert client.post(path + f"/{ids[0]}/cancel", headers=H(client, U(w, "b"))).status_code == 404  # not theirs
    assert client.post(path + f"/{ids[0]}/cancel", headers=H(client, U(w, "a"))).json()["status"] == "CANCELLED"
    assert client.post(path + f"/{ids[0]}/cancel", headers=H(client, U(w, "a"))).status_code == 409
    assert client.post(path, headers=H(client, U(w, "a")), json={"book_title": "One too many"}).status_code == 201


def test_issue_rejects_non_students_and_foreign_reservations(client, world):
    w = world
    issue = url(w, "/student/library/issue")
    assert client.post(issue, headers=H(client, U(w, "admin")), json={"student_member_id": M(w, "teacher").id, "book_title": "Any book"}).status_code == 404
    r = client.post(url(w, "/student/library/reservations"), headers=H(client, U(w, "a")), json={"book_title": "Physics Vol 1"})
    rid = r.json()["id"]
    wrong = {"student_member_id": M(w, "b").id, "book_title": "Physics Vol 1", "reservation_id": rid}
    assert client.post(issue, headers=H(client, U(w, "admin")), json=wrong).status_code == 404


def _upload(client, w, who, data, name="proof.pdf", ctype="application/pdf"):
    return client.post(url(w, "/student/leave/proof"), headers=H(client, U(w, who)), files={"file": (name, data, ctype)})


def test_proof_upload_validates_type_size_and_owner(client, world):
    w = world
    assert _upload(client, w, "teacher", PDF).status_code == 403
    bad = _upload(client, w, "a", b"MZ" + b"\x00" * 100, "evil.pdf")  # an executable renamed .pdf
    assert bad.status_code == 415
    assert _upload(client, w, "a", b"").status_code == 422
    assert _upload(client, w, "a", PDF + b"x" * (5 * 1024 * 1024)).status_code == 413
    ok = _upload(client, w, "a", PNG, "scan.pdf")  # the real type wins over the name
    assert ok.status_code == 201, ok.text
    assert ok.json()["name"].endswith(".png") and ok.json()["proof"].startswith("proof:")


def test_leave_request_with_proof_is_private_and_staff_readable(client, world):
    w = world
    up = _upload(client, w, "a", PDF).json()
    leave = {"leave_type": "MEDICAL", "from_date": date.today().isoformat(), "to_date": (date.today() + timedelta(days=1)).isoformat(), "reason": "fever", "attachment_url": up["proof"]}
    created = client.post(url(w, "/student/leave"), headers=H(client, U(w, "a")), json=leave)
    assert created.status_code == 201, created.text
    mine = client.get(url(w, "/student/leave"), headers=H(client, U(w, "a"))).json()[0]
    assert mine["proof_file"] == up["name"] and mine["attachment_url"] is None
    file_url = url(w, f"/student/leave/proof/{up['name']}")
    got = client.get(file_url, headers=H(client, U(w, "a")))
    assert got.status_code == 200 and got.content == PDF and got.headers["content-type"] == "application/pdf"
    assert got.headers["cache-control"] == "private, no-store"
    # another student cannot read it; staff can; finance cannot
    assert client.get(file_url, headers=H(client, U(w, "b"))).status_code == 404
    assert client.get(file_url, headers=H(client, U(w, "teacher"))).status_code == 200
    assert client.get(file_url, headers=H(client, U(w, "finance"))).status_code == 403
    # path tricks never resolve
    assert client.get(url(w, "/student/leave/proof/..%2F..%2Fetc%2Fpasswd"), headers=H(client, U(w, "teacher"))).status_code == 404
    # staff list shows the student and the proof; students cannot use it
    listing = client.get(url(w, "/student/leave/all"), headers=H(client, U(w, "teacher")))
    assert listing.status_code == 200 and listing.json()[0]["proof_file"] == up["name"] and listing.json()[0]["student_name"]
    assert client.get(url(w, "/student/leave/all"), headers=H(client, U(w, "a"))).status_code == 403


def test_leave_attachment_rules(client, world):
    w = world
    base = {"leave_type": "PERSONAL", "from_date": date.today().isoformat(), "to_date": date.today().isoformat(), "reason": "x"}
    post = lambda att: client.post(url(w, "/student/leave"), headers=H(client, U(w, "a")), json={**base, "attachment_url": att})  # noqa: E731
    assert post("https://drive.example.test/file").status_code == 201
    assert post(None).status_code == 201
    assert post("javascript:alert(1)").status_code == 422
    assert post("http://insecure.test/x").status_code == 422
    assert post("proof:1-" + "0" * 32 + ".pdf").status_code == 422  # not an uploaded file
    stolen = _upload(client, w, "b", PDF).json()["proof"]
    assert post(stolen).status_code == 422  # another student's proof cannot be attached
    back = {**base, "from_date": date.today().isoformat(), "to_date": (date.today() - timedelta(days=1)).isoformat()}
    assert client.post(url(w, "/student/leave"), headers=H(client, U(w, "a")), json=back).status_code == 422
