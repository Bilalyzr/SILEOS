"""Phase 8: every export is audited, role-filtered, and agrees with the dashboard."""
from datetime import date, timedelta

from app.models.institution import InstitutionAudit
from tests.test_campus_dashboards import ROOT, _get, _tiles, school  # noqa: F401  (fixture)


def _lines(response):
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/csv")
    return response.content.decode("utf-8-sig").strip().splitlines()


def _audit_actions(db, iid):
    db.expire_all()
    return [a.action for a in db.query(InstitutionAudit).filter_by(institution_id=iid).order_by(InstitutionAudit.id)]


def test_attendance_report_total_equals_the_dashboard_figure(school, client, as_user):
    iid = school["iid"]
    tiles = _tiles(_get(client, as_user, school, "owner").json())
    as_user(school["u"]["owner"])
    lines = _lines(client.get(f"{ROOT}/{iid}/attendance.csv"))
    assert lines[0] == "Batch,Student,Present,Late,Absent,Excused,Marked,Attendance %"
    assert len(lines) == 4  # two students and the total
    assert lines[-1].startswith("All batches") and lines[-1].endswith(",8,75")
    assert tiles["attendance"]["value"] == "75%"
    by_student = {line.split(",")[1]: line.split(",")[-1] for line in lines[1:-1]}
    assert sorted(by_student.values()) == ["100", "50"]
    # One batch, and the range filters.
    one = _lines(client.get(f"{ROOT}/{iid}/attendance.csv?batch_id={school['batch']}"))
    assert one == lines
    old = (date.today() - timedelta(days=200)).isoformat()
    empty = _lines(client.get(f"{ROOT}/{iid}/attendance.csv?start={old}&end={old}"))
    assert len(empty) == 2 and empty[-1].endswith(",0,")


def test_attendance_report_roles_and_limits(school, client, as_user, make_user, db):
    iid = school["iid"]
    base = f"{ROOT}/{iid}/attendance.csv"
    as_user(school["u"]["teacher"])
    assert len(_lines(client.get(base))) == 4  # their own batch
    for who in ("student", "parent", "lonely_parent"):
        as_user(school["u"][who])
        assert client.get(base).status_code == 403, who
    from tests.test_campus_dashboards import _member

    stray = make_user(email="dash-stray-teacher@example.org")
    _member(db, stray, iid, "teacher")
    as_user(stray)
    assert len(_lines(client.get(base))) == 2  # no batches: only the total row
    assert client.get(f"{base}?batch_id={school['batch']}").status_code == 404
    as_user(school["u"]["owner"])
    assert client.get(f"{base}?start=2026-12-05&end=2026-12-01").status_code == 422
    assert client.get(f"{base}?start=2020-01-01&end=2026-12-01").status_code == 422
    assert client.get(f"{base}?batch_id=999999").status_code == 404
    as_user(make_user(email="dash-outsider@example.org"))
    assert client.get(base).status_code == 404


def test_discount_and_waiver_report(school, client, as_user):
    iid = school["iid"]
    as_user(school["u"]["owner"])
    assignment_id = _assignment_id(client, school)
    for key, kind, amount, reason in (("disc-0001", "discount", "200.00", "=SUM(1,1) sibling"), ("waiv-0001", "waiver", "100.00", "Hardship")):
        posted = client.post(
            f"{ROOT}/{iid}/fees/assignments/{assignment_id}/adjustments",
            json={"kind": kind, "amount": amount, "reason": reason},
            headers={"Idempotency-Key": key},
        )
        assert posted.status_code == 201, posted.text
    lines = _lines(client.get(f"{ROOT}/{iid}/fees/discounts.csv"))
    assert lines[0].startswith("Date,Student,Plan,Kind,Amount")
    assert len([l for l in lines if ",discount," in l or ",waiver," in l]) == 2
    assert any("'=SUM(1,1) sibling" in l for l in lines)
    assert any(l.startswith("Total posted discount") and "200.00" in l for l in lines)
    assert any(l.startswith("Total posted waiver") and "100.00" in l for l in lines)
    for who in ("teacher", "student", "parent"):
        as_user(school["u"][who])
        assert client.get(f"{ROOT}/{iid}/fees/discounts.csv").status_code == 403, who


def test_every_export_is_audited_and_a_refusal_is_not(school, client, as_user, db):
    iid = school["iid"]
    base = f"{ROOT}/{iid}"
    as_user(school["u"]["owner"])
    assert client.post(f"{base}/fees/assignments/{_assignment_id(client, school)}/payments",
                       json={"amount": "50.00", "method": "cash", "reference": "=cmd|' /C calc'!A0", "received_by_member_id": school["m"]["owner"].id},
                       headers={"Idempotency-Key": "audit-pay-1"}).status_code == 201
    before = len(_audit_actions(db, iid))
    as_user(school["u"]["teacher"])
    assert client.get(f"{base}/fees/collection.csv").status_code == 403
    assert len(_audit_actions(db, iid)) == before  # refused, so nothing logged

    as_user(school["u"]["owner"])
    for path in (
        "/fees/collection.csv", "/fees/aging.csv", "/fees/discounts.csv", "/fees/cash/csv",
        "/attendance.csv", "/report.csv", "/hostel/occupancy.csv", "/hostel/passes.csv",
        "/hostel/visitors.csv", "/transport/occupancy.csv", "/staff/leave/report?format=csv",
    ):
        assert client.get(f"{base}{path}").status_code == 200, path
    assignment = _assignment_id(client, school)
    assert client.get(f"{base}/fees/assignments/{assignment}/statement.pdf").status_code == 200
    actions = _audit_actions(db, iid)[before:]
    assert actions == [
        "export.collection", "export.aging", "export.discounts", "export.cash_desk",
        "export.attendance", "export.progress", "export.hostel_occupancy", "export.hostel_passes",
        "export.hostel_visitors", "export.transport_occupancy", "export.leave", "export.fee_statement",
    ]
    detail = db.query(InstitutionAudit).filter_by(institution_id=iid, action="export.collection").one().detail
    assert " to " in detail
    # The cash desk file defuses the formula typed into the reference.
    desk = _lines(client.get(f"{base}/fees/cash/csv"))
    assert any("'=cmd" in line for line in desk)


def _assignment_id(client, school):
    rows = client.get(f"{ROOT}/{school['iid']}/fees/assignments?student_member_id={school['m']['student'].id}").json()
    rows = rows.get("items", rows) if isinstance(rows, dict) else rows
    return rows[0]["id"]
