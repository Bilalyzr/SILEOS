"""Phase SA5: command dashboard figures and 7-role isolation of the governance API."""
from datetime import date

import pytest

from app.models.campus_finance import ExpenseRecord, PaymentReceipt
from app.models.campus_governance import GovIntegration
from tests.test_campus_admin_a1 import _h, world  # noqa: F401  (world is a fixture)

S = "/api/v1/superadmin"


@pytest.mark.parametrize("period,points", [("24h", 2), ("7d", 7), ("30d", 30), ("fy", None)])
def test_dashboard_periods(client, db, world, period, points):
    w = world
    admin, member = w["users"]["admin"], w["members"]["student"]
    db.add_all([
        PaymentReceipt(institution_id=w["inst"].id, receipt_number="D-1", student_member_id=member.id, total_amount=900, collected_by=admin.id),
        ExpenseRecord(institution_id=w["inst"].id, voucher_no="V-1", expense_date=date.today(), amount=250, approval_status="PAID", created_by=admin.id),
        ExpenseRecord(institution_id=w["inst"].id, voucher_no="V-2", expense_date=date.today(), amount=999, approval_status="PENDING", created_by=admin.id),
        GovIntegration(institution_id=w["inst"].id, provider_type="SMTP_EMAIL", provider_name="Mail", is_enabled=True,
                       public_config={}, last_test_status="FAILED"),
    ])
    db.commit()
    r = client.get(f"{S}/dashboard", headers=_h(client, w["users"]["super"]), params={"range": period})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["range"] == period and (points is None or len(d["trend"]) == points)
    money = d["kpis"]["collection"]
    assert (money["collected"], money["expense"], money["net"]) == (900, 250, 650)
    assert sum(p["revenue"] for p in d["trend"]) == 900
    assert d["kpis"]["users"]["active"] == sum(s["value"] for s in d["capacity"]["slices"][:2])
    assert d["kpis"]["queue"]["integrations"] == 1 and any("Mail" in a["title"] for a in d["alerts"])


def test_unknown_period_is_refused(client, world):
    h = _h(client, world["users"]["super"])
    assert client.get(f"{S}/dashboard", headers=h, params={"range": "1y"}).status_code == 422


GOVERNANCE = [f"{S}/dashboard", f"{S}/overrides", f"{S}/audit-logs", f"{S}/sessions", "/api/v1/administration/plan",
              "/api/v1/administration/integrations", "/api/v1/administration/backups", "/api/v1/administration/security-policy"]


@pytest.mark.parametrize("who", ["admin", "teacher", "student", "finance", "warden", "manager"])
def test_every_other_role_gets_403(client, world, make_user, who):
    users = world["users"]
    user = users.get(who) or make_user(role={"finance": "camp_finance", "warden": "camp_warden", "manager": "camp_manager"}[who],
                                       email=f"sa5-{who}@example.com")
    h = _h(client, user)
    for path in GOVERNANCE:
        # the campus admin reads their own campus's plan and integrations, nothing platform-wide
        want = 200 if who == "admin" and path.rsplit("/", 1)[1] in ("plan", "integrations") else 403
        assert client.get(path, headers=h).status_code == want, f"{who} {path}"
