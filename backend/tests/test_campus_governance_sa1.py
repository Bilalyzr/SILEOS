"""Phase SA1: Superadmin-only governance, last-Superadmin lockout, audit redaction and immutability, maintenance mode."""
import re

import pytest
from fastapi import HTTPException

from app.core import maintenance
from app.models.campus_governance import GovAuditLog, GovIntegration, GovOverrideLog
from app.services.governance_audit import record_audit_event
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)

SUPER = "/api/v1/superadmin"
ADMIN = "/api/v1/administration"
OTHERS = ["admin", "owner", "teacher", "student", "finance", "warden", "manager"]


@pytest.fixture(autouse=True)
def _fresh_state():
    maintenance.reset_cache()
    yield
    maintenance.reset_cache()


def _routes():
    from app.main import app

    out = []
    for r in app.routes:
        path = getattr(r, "path", "")
        if path.startswith((SUPER, ADMIN)):
            for method in r.methods - {"HEAD", "OPTIONS"}:
                url = path.replace("{module_key}", "FINANCE")
                for name in ("target_user_id", "integration_id", "key_id", "webhook_id", "session_id", "user_id", "invite_id", "role", "kind", "period_id", "snapshot_id"):
                    url = url.replace("{%s}" % name, "1")
                out.append((method, url))
    return out


def test_every_governance_route_refuses_every_other_role(client, world):
    routes = _routes()
    assert len(routes) > 30
    # The campus admin runs their own campus's /administration routes (scoping is covered in the SA7 tests).
    from app.routers import governance_campus, governance_records

    shared = [r.path for router in (governance_campus.campus, governance_records.campus) for r in router.routes]
    for who in OTHERS:
        headers = _h(client, world["users"][who])
        for method, url in routes:
            if who in ("admin", "owner") and any(re.fullmatch(re.sub(r"\{[^}]+\}", "[^/]+", ADMIN + path), re.sub(r"\{[^}]+\}", "1", url)) for path in shared):
                continue
            r = client.request(method, url, headers=headers, json={} if method in ("POST", "PUT") else None)
            # 422 would mean the body was looked at before the role: the guard must answer first
            assert r.status_code == 403, (who, method, url, r.status_code, r.text[:120])
    for method, url in routes:
        assert client.request(method, url).status_code in (401, 403), url


def test_superadmin_reads_everything_and_dashboard_is_numeric(client, world):
    h = _h(client, world["users"]["super"])
    for path in ("/dashboard", "/overrides", "/audit-logs", "/sessions"):
        assert client.get(SUPER + path, headers=h).status_code == 200, path
    for path in ("/plan", "/usage", "/feature-flags", "/integrations", "/api-keys", "/webhooks", "/security-policy", "/institution-profile", "/backups"):
        assert client.get(ADMIN + path, headers=h).status_code == 200, path
    d = client.get(f"{SUPER}/dashboard", headers=h).json()

    def numbers(node):
        if isinstance(node, dict):
            for k, v in node.items():
                if k in ("alerts", "events"):
                    continue
                assert v is not None, k
                numbers(v)
        elif isinstance(node, list):
            for v in node:
                numbers(v)

    numbers(d)
    assert len(d["trend"]) == 30 and len(d["moduleActivity"]) == 6 and len(d["capacity"]["slices"]) == 3
    assert d["kpis"]["collection"]["collectionRatePct"] == 0.0
    assert client.post(f"{ADMIN}/backups", headers=h).status_code == 501  # never a fake snapshot


def test_secrets_are_masked_encrypted_and_redacted(client, db, world, monkeypatch):
    h = _h(client, world["users"]["super"])
    body = {"providerType": "SMTP_EMAIL", "providerName": "Mail", "isEnabled": True, "publicConfigJson": {"host": "smtp.x"}, "secret": "sup3r-s3cret-1234"}
    r = client.post(f"{ADMIN}/integrations", headers=h, json=body)
    assert r.status_code == 201, r.text
    assert r.json()["maskedSecretPreview"] == "••••1234" and "sup3r" not in r.text
    assert "sup3r" not in client.get(f"{ADMIN}/integrations", headers=h).text
    assert "sup3r" not in db.query(GovIntegration).one().secret_encrypted
    assert "sup3r" not in client.get(f"{SUPER}/audit-logs", headers=h).text
    bad = client.post(f"{ADMIN}/integrations", headers=h, json={**body, "publicConfigJson": {"apiToken": "abc"}})
    assert bad.status_code == 422
    from app.services import governance_outbound

    monkeypatch.setattr(governance_outbound, "check", lambda *_a: None)  # no network in tests
    tested = client.post(f"{ADMIN}/integrations/{r.json()['id']}/test", headers=h).json()
    assert tested["lastTestStatus"] == "UNTESTED"  # never HEALTHY without calling the provider

    record_audit_event(db, module="SYSTEM", action="x", before={"password": "hunter2", "nested": [{"apiKey": "k-123"}]},
                       after="token=abc123 ok", reason="authorization: Bearer-zzz", commit=True)
    row = db.query(GovAuditLog).filter_by(action="x").one()
    stored = f"{row.before_summary}{row.after_summary}{row.reason}"
    assert "[REDACTED]" in stored
    for secret in ("hunter2", "k-123", "abc123", "Bearer-zzz"):
        assert secret not in stored


def test_audit_log_is_append_only(db, world):
    record_audit_event(db, module="SYSTEM", action="keep", commit=True)
    row = db.query(GovAuditLog).filter_by(action="keep").one()
    row.action = "changed"
    with pytest.raises(RuntimeError):
        db.commit()
    db.rollback()
    with pytest.raises(RuntimeError):
        db.query(GovAuditLog).delete()
    db.rollback()
    from app.main import app
    assert not [r for r in app.routes if "audit-logs" in getattr(r, "path", "") and r.path.startswith(SUPER) and r.methods - {"GET", "HEAD"}]


def test_last_superadmin_cannot_be_locked_out(db, world, make_user):
    boss = world["users"]["super"]
    for change in ({"is_active": False}, {"role": "camp_admin"}):
        for key, value in change.items():
            setattr(boss, key, value)
        with pytest.raises(HTTPException) as err:
            db.commit()
        assert err.value.status_code == 409
        db.rollback()
    db.delete(boss)
    with pytest.raises(HTTPException):
        db.commit()
    db.rollback()
    make_user(role="camp_superadmin", email="second-super@example.com")
    boss = db.merge(boss)
    boss.is_active = False
    db.commit()  # allowed: another one is active


def test_maintenance_blocks_everyone_but_the_superadmin(client, db, world):
    boss, admin = _h(client, world["users"]["super"]), _h(client, world["users"]["admin"])
    inst = world["inst"].id
    on = client.put(f"{SUPER}/maintenance", headers=boss, json={"enabled": True, "message": "Upgrading", "reason": "Schema upgrade"})
    assert on.status_code == 200 and on.json()["maintenanceMode"]["enabled"] is True
    blocked = client.get(f"/api/v1/institutions/{inst}/admin/settings", headers=admin)
    assert blocked.status_code == 503 and blocked.json()["maintenance"] is True and blocked.json()["message"] == "Upgrading"
    assert client.get("/api/v1/institutions", headers=boss).status_code == 200
    assert client.get(f"{ADMIN}/plan", headers=boss).status_code == 200
    health = client.get("/api/health")
    assert health.status_code == 200 and health.json() == {"status": "maintenance"}
    assert client.get("/health").status_code == 200
    # sign-in stays open, so the Superadmin can always get back in
    assert _h(client, world["users"]["super"])
    off = client.put(f"{SUPER}/maintenance", headers=boss, json={"enabled": False, "reason": "Upgrade finished"})
    assert off.status_code == 200
    assert client.get(f"/api/v1/institutions/{inst}/admin/settings", headers=admin).status_code == 200
    assert client.get("/api/health").json() == {"status": "ok"}
    actions = [a.action for a in db.query(GovAuditLog).filter_by(severity="CRITICAL")]
    assert actions == ["maintenance.enabled", "maintenance.disabled"]


def test_failed_sign_in_and_overrides_are_recorded(client, db, world):
    boss = _h(client, world["users"]["super"])
    client.post("/api/v1/auth/login", json={"email": world["users"]["admin"].user_email, "password": "Wrong-pass-9"})
    assert client.get(f"{SUPER}/dashboard", headers=boss, params={"range": "24h"}).json()["kpis"]["security"]["failedLogins"] == 1
    assert "Wrong-pass-9" not in client.get(f"{SUPER}/audit-logs", headers=boss).text
    r = client.post(f"{SUPER}/overrides", headers=boss, json={"overrideType": "RECEIPT_REVERSAL", "targetId": 999, "reason": "duplicate entry"})
    assert r.status_code == 404
    assert db.query(GovOverrideLog).one().status == "FAILED"
    ok = client.post(f"{SUPER}/overrides", headers=boss, json={"overrideType": "MAINTENANCE_TOGGLE", "targetId": 0, "enabled": False, "reason": "make sure it is off"})
    assert ok.status_code == 201 and ok.json()["status"] == "EXECUTED", ok.text
    short = client.post(f"{SUPER}/overrides", headers=boss, json={"overrideType": "MAINTENANCE_TOGGLE", "targetId": 0, "enabled": True, "reason": "x"})
    assert short.status_code == 422


def test_plan_flags_profile_keys_and_sessions(client, db, world):
    boss = _h(client, world["users"]["super"])
    plan = client.put(f"{ADMIN}/plan", headers=boss, json={"planName": "Growth", "tier": "GROWTH", "billingCycle": "ANNUAL", "status": "ACTIVE", "limits": {"maxStudents": 500}})
    assert plan.status_code == 200 and plan.json()["tier"] == "GROWTH" and plan.json()["limits"]["maxStudents"] == 500
    flag = client.put(f"{ADMIN}/feature-flags/HOSTEL", headers=boss, json={"enabled": False})
    assert flag.status_code == 200 and flag.json()["enabled"] is False and flag.json()["updatedBy"]
    profile = client.put(f"{ADMIN}/institution-profile", headers=boss, json={"name": "Demo College", "campuses": [{"code": "MAIN", "name": "Main campus"}]})
    assert profile.status_code == 200 and profile.json()["campuses"][0]["id"] == 1
    key = client.post(f"{ADMIN}/api-keys", headers=boss, json={"name": "ERP", "scopes": ["read"]}).json()
    assert key["key"].startswith("sk_campus_") and key["key"] not in client.get(f"{ADMIN}/api-keys", headers=boss).text
    _h(client, world["users"]["teacher"])
    client.get("/api/v1/institutions", headers=_h(client, world["users"]["teacher"]))
    sessions = client.get(f"{SUPER}/sessions", headers=boss).json()
    assert any(s["isCurrent"] for s in sessions) and any(s["userId"] == world["users"]["teacher"].id for s in sessions)
