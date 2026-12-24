"""Phase SA6 leftovers. The Superadmin's step-in to operational workspaces was removed in SA7 (see test_campus_subscription_sa7)."""
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)


def test_audit_export_as_json_and_csv(client, world):
    w = world
    h = _h(client, w["users"]["super"])
    as_json = client.get("/api/v1/superadmin/audit-logs/export", headers=h, params={"format": "json"})
    assert as_json.status_code == 200 and isinstance(as_json.json(), list)
    assert client.get("/api/v1/superadmin/audit-logs/export", headers=h).text.startswith("createdAt,")
    assert client.get("/api/v1/superadmin/audit-logs/export", headers=_h(client, w["users"]["admin"]), params={"format": "json"}).status_code == 403
