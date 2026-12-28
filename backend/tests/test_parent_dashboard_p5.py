"""The redesigned parent dashboard: period, today's mark, what needs doing, and who may see it."""
from datetime import datetime, timedelta, timezone

from app.models.campus_operations import CampusAttendance
from app.models.campus_student import CampusNotice
from tests.test_campus_admin_a1 import world  # noqa: F401  (world is a fixture)
from tests.test_parent_guardian_api import P, family  # noqa: F401  (family is a fixture)


def _get(client, f, child="a", **params):
    return client.get(f"{P}/dashboard", headers=f["h"], params={"studentId": f[child], **params})


def test_an_empty_child_gets_zeros_and_an_unmarked_day(client, family):
    body = _get(client, family).json()
    k = body["kpis"]
    assert (k["attendance_percent"], k["pending_fee_balance"], k["today_status"], k["score_delta"], k["action_needed"]) == (0, 0, "", None, 0)
    assert body["academic_year"] and body["period"] == "term"
    assert body["recent"][0] == {"type": "ATTENDANCE", "title": "Today's attendance", "detail": "Not marked yet", "ref_id": 0}
    assert _get(client, family, period="decade").status_code == 422


def test_the_period_moves_the_register_figure_and_unread_notices_need_action(client, db, family):
    today = datetime.now(timezone.utc).date()
    member = family["members"]["student"].id
    for day, status in ((today, "present"), (today - timedelta(days=40), "absent")):
        db.add(CampusAttendance(batch_id=family["batch"].id, member_id=member, day=day, status=status, recorded_by=family["users"]["teacher"].id))
    db.add(CampusNotice(institution_id=family["inst"].id, title="Sports day", body="x"))
    db.commit()
    week, everything = _get(client, family, period="week").json(), _get(client, family, period="all").json()
    assert week["kpis"]["attendance_percent"] == 100 and everything["kpis"]["attendance_percent"] == 50
    assert week["kpis"]["today_status"] == "present"
    assert week["kpis"]["action_needed"] == 1 and week["kpis"]["actions"]["unread_notices"] == 1
    assert [r["title"] for r in week["recent"] if r["type"] == "NOTICE"] == ["Sports day"]


def test_another_familys_child_is_refused(client, family):
    assert client.get(f"{P}/dashboard", headers=family["h"], params={"studentId": family["stranger"].id, "period": "all"}).status_code == 403
