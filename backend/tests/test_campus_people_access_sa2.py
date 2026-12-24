"""Phase SA2: accounts, role changes, suspension, forced sign-out, role limits and invitations."""
from app.models.campus_governance import GovAuditLog
from app.models.institution import InstitutionMember
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)

PA = "/api/v1/administration/people-access"


def _boss(client, w):
    return _h(client, w["users"]["super"])


def test_accounts_list_every_campus_role(client, world):
    rows = client.get(f"{PA}/accounts", headers=_boss(client, world)).json()
    assert {r["role"] for r in rows} == {"superadmin", "admin", "camp_teacher", "camp_student", "finance", "hostel", "manager"}
    teacher = next(r for r in rows if r["userId"] == world["users"]["teacher"].id)
    assert teacher["memberships"][0]["memberRole"] == "teacher" and teacher["status"] == "active"


def test_role_change_updates_account_and_membership_and_is_audited(client, db, world):
    w, h = world, _boss(client, world)
    uid = w["users"]["teacher"].id
    r = client.post(f"{PA}/accounts/{uid}/role", headers=h, json={"role": "finance"})
    assert r.status_code == 200, r.text
    assert r.json()["role"] == "finance" and r.json()["memberships"][0]["memberRole"] == "finance"
    log = db.query(GovAuditLog).filter_by(action="role.changed").one()
    assert "camp_teacher" in log.before_summary and "finance" in log.after_summary
    assert any(a["action"] == "role.changed" for a in client.get(f"{PA}/audit", headers=h).json())
    assert client.post(f"{PA}/accounts/{uid}/role", headers=h, json={"role": "finance"}).status_code == 409


def test_last_superadmin_and_self_are_protected(client, world, make_user):
    w, h = world, _boss(client, world)
    me = w["users"]["super"].id
    r = client.post(f"{PA}/accounts/{me}/role", headers=h, json={"role": "admin", "institutionId": w["inst"].id})
    assert r.status_code == 409 and "last active Superadmin" in r.json()["detail"]
    r = client.post(f"{PA}/accounts/{me}/status", headers=h, json={"status": "suspended"})
    assert r.status_code == 409 and "last active Superadmin" in r.json()["detail"]
    make_user(role="camp_superadmin", email="sa2-second@example.com")
    r = client.post(f"{PA}/accounts/{me}/status", headers=h, json={"status": "suspended"})
    assert r.status_code == 409 and "your own" in r.json()["detail"]
    assert client.post(f"{PA}/accounts/{me}/logout", headers=h).status_code == 409


def test_suspend_blocks_sign_in_and_restore_allows_it(client, db, world):
    w, h = world, _boss(client, world)
    student = w["users"]["student"]
    email = student.user_email
    assert client.post(f"{PA}/accounts/{student.id}/status", headers=h, json={"status": "suspended"}).json()["status"] == "suspended"
    assert client.post("/api/v1/auth/login", json={"email": email, "password": "Test@123"}).status_code != 200
    db.expire_all()
    assert db.query(InstitutionMember).filter_by(user_id=student.id).one().status == "suspended"
    assert client.post(f"{PA}/accounts/{student.id}/status", headers=h, json={"status": "active"}).status_code == 200
    db.expire_all()
    assert db.query(InstitutionMember).filter_by(user_id=student.id).one().status == "active"
    assert client.post("/api/v1/auth/login", json={"email": email, "password": "Test@123"}).status_code == 200


def test_force_logout_one_and_all(client, world):
    w, h = world, _boss(client, world)
    assert client.post(f"{PA}/accounts/{w['users']['admin'].id}/logout", headers=h).status_code == 200
    r = client.post("/api/v1/superadmin/sessions/revoke-all", headers=h)
    assert r.status_code == 200 and r.json()["accounts"] >= 8
    assert client.get(f"{PA}/accounts", headers=h).status_code == 200  # the Superadmin stays signed in


def test_role_limits_are_saved_protected_and_served_to_the_role(client, world):
    w, h = world, _boss(client, world)
    url = f"{PA}/permissions/admin"
    r = client.put(url, headers=h, json={"revoked": ["people.members.edit"]})
    assert r.status_code == 200, r.text
    mine = client.get("/api/v1/access/my-permissions", headers=_h(client, w["users"]["admin"])).json()
    assert mine == {"role": "admin", "revoked": ["people.members.edit"], "disabledModules": [], "subscriptionStatus": "ACTIVE"}
    assert client.get("/api/v1/access/my-permissions", headers=_h(client, w["users"]["teacher"])).json()["revoked"] == []
    assert client.put(f"{PA}/permissions/superadmin", headers=h, json={"revoked": []}).status_code == 409
    assert client.put(url, headers=h, json={"revoked": ["not a key"]}).status_code == 422
    assert client.delete(url, headers=h).json()["revoked"] == []
    assert client.get("/api/v1/access/my-permissions").status_code in (401, 403)


def test_provision_invite_resend_revoke(client, world):
    w, h = world, _boss(client, world)
    body = {"fullName": "New Teacher", "email": "sa2-new@example.com", "role": "teacher", "institutionId": w["inst"].id}
    made = client.post(f"{PA}/accounts", headers=h, json=body)
    assert made.status_code == 201, made.text
    assert made.json()["temporaryPassword"]
    invited = client.post(f"{PA}/accounts", headers=h, json={**body, "email": "sa2-invited@example.com", "mode": "INVITE"})
    assert invited.status_code == 201, invited.text
    row = client.get(f"{PA}/invitations", headers=h).json()[0]
    assert row["email"] == "sa2-invited@example.com" and row["expired"] is False
    assert client.post(f"{PA}/invitations/{row['id']}/resend", headers=h).status_code == 200
    assert client.delete(f"{PA}/invitations/{row['id']}", headers=h).status_code == 200
    assert client.get(f"{PA}/invitations", headers=h).json() == []
    actions = [a["action"] for a in client.get(f"{PA}/audit", headers=h).json()]
    assert {"member.account_created", "member.invited", "invitation.resent", "invitation.revoked"} <= set(actions)
    assert "temporaryPassword" not in str(actions)


def test_restore_leaves_separately_suspended_membership_off(client, db, world):
    w, h = world, _boss(client, world)
    uid = w["users"]["teacher"].id
    db.query(InstitutionMember).filter_by(user_id=uid).one().status = "suspended"
    db.commit()
    for status in ("suspended", "active"):
        assert client.post(f"{PA}/accounts/{uid}/status", headers=h, json={"status": status}).status_code == 200
    db.expire_all()
    assert db.query(InstitutionMember).filter_by(user_id=uid).one().status == "suspended"


def test_new_admin_membership_respects_the_delegate_cap(client, db, world, make_user):
    w, h = world, _boss(client, world)
    second = make_user(role="camp_superadmin", email="sa2-cap@example.com")
    r = client.post(f"{PA}/accounts/{second.id}/role", headers=h, json={"role": "admin", "institutionId": w["inst"].id})
    assert r.status_code == 409 and "delegate" in r.json()["detail"], r.text
    db.expire_all()
    assert db.query(InstitutionMember).filter_by(user_id=second.id).count() == 0


def test_restore_reactivates_a_campus_level_suspension(client, db, world):
    w, h = world, _boss(client, world)
    uid = w["users"]["teacher"].id
    db.query(InstitutionMember).filter_by(user_id=uid).one().status = "suspended"
    db.commit()
    assert client.post(f"{PA}/accounts/{uid}/status", headers=h, json={"status": "active"}).json()["status"] == "active"
