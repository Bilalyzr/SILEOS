"""Scheduled fee reports: only to campus members who may open fee reports, re-checked at send time."""
from datetime import datetime, timedelta, timezone

import pytest

from app.models.campus_action_center import CampusReportSchedule
from app.models.institution import Institution, InstitutionAudit, InstitutionMember
from app.services import campus_mail, campus_report_schedules as svc
from app.services.email_service import EmailService
from tests.test_campus_service_roles import ROOT, _member, service_campus  # noqa: F401  (fixture)


@pytest.fixture
def outbox(monkeypatch):
    sent = []
    monkeypatch.setattr(campus_mail, "mail_configured", lambda: True)
    monkeypatch.setattr(
        EmailService, "_send_smtp_email",
        staticmethod(lambda to, subject, body, html=None, attachments=None: sent.append({"to": to, "subject": subject, "body": body, "files": attachments}) or True),
    )
    return sent


def _url(c):
    return f"{ROOT}/{c['iid']}/report-schedules"


def _make(client, c, **over):
    body = {"report": "aging", "frequency": "weekly", "format": "xlsx", "member_ids": [c["m"]["finance"].id], **over}
    return client.post(_url(c), json=body)


def test_only_owners_and_admins_manage_schedules(service_campus, client, as_user):
    c = service_campus
    for who in ("finance", "warden", "student"):
        as_user(c[who])
        assert client.get(_url(c)).status_code == 403, who
        assert _make(client, c).status_code == 403, who
    as_user(c["owner"])
    made = _make(client, c)
    assert made.status_code == 201, made.text
    assert made.json()["when"] == "every Monday" and made.json()["recipients"][0]["role"] == "finance"


def test_recipients_must_be_campus_members_who_can_open_fee_reports(service_campus, client, as_user):
    c = service_campus
    as_user(c["owner"])
    for who in ("student", "warden", "teacher"):
        assert _make(client, c, member_ids=[c["m"][who].id]).status_code == 422, who
    assert _make(client, c, member_ids=[999999]).status_code == 422
    assert _make(client, c, member_ids=[]).status_code == 422
    assert _make(client, c, report="everything").status_code == 422
    assert client.post(_url(c), json={"report": "aging", "frequency": "weekly", "emails": ["x@evil.example"], "member_ids": [c["m"]["student"].id]}).status_code == 422
    listed = client.get(_url(c)).json()
    assert {r["role"] for r in listed["recipients"]} <= {"owner", "admin", "finance"}
    assert "student" not in {r["role"] for r in listed["recipients"]}


def test_a_campus_can_hold_five_schedules(service_campus, client, as_user):
    c = service_campus
    as_user(c["owner"])
    for _ in range(5):
        assert _make(client, c).status_code == 201
    assert _make(client, c).status_code == 409


def test_send_now_mails_each_person_alone_with_the_file_and_no_figures(service_campus, client, as_user, outbox, db):
    c = service_campus
    as_user(c["owner"])
    made = _make(client, c, member_ids=[c["m"]["finance"].id, c["m"]["owner"].id], format="xlsx").json()
    done = client.post(f"{_url(c)}/{made['id']}/send-now")
    assert done.status_code == 200, done.text
    assert done.json()["last_status"] == "ok" and done.json()["last_note"] == "Sent to 2 of 2 recipient(s)."
    assert len(outbox) == 2 and len({m["to"] for m in outbox}) == 2  # one message each, never a shared To line
    name, content, media = outbox[0]["files"][0]
    assert name.endswith(".xlsx") and content[:2] == b"PK" and "spreadsheet" in media
    assert "Service College" in outbox[0]["subject"] and "INR" not in outbox[0]["body"]
    audit = [a.action for a in db.query(InstitutionAudit).filter_by(institution_id=c["iid"])]
    assert "export.scheduled_aging" in audit and "report_schedule.create" in audit
    # A second press straight away is refused.
    assert client.post(f"{_url(c)}/{made['id']}/send-now").status_code == 429


def test_nothing_is_sent_when_mail_is_not_set_up(service_campus, client, as_user, monkeypatch):
    c = service_campus
    sent = []
    monkeypatch.setattr(campus_mail, "mail_configured", lambda: False)
    monkeypatch.setattr(EmailService, "_send_smtp_email", staticmethod(lambda *a, **k: sent.append(a) or True))
    as_user(c["owner"])
    made = _make(client, c).json()
    result = client.post(f"{_url(c)}/{made['id']}/send-now").json()
    assert sent == [] and result["last_status"] == "failed" and "not set up" in result["last_note"]


def test_access_is_checked_again_when_the_time_comes(service_campus, client, as_user, outbox, db):
    c = service_campus
    as_user(c["owner"])
    made = _make(client, c, member_ids=[c["m"]["finance"].id, c["m"]["owner"].id]).json()
    # A recipient who has left is skipped.
    db.get(InstitutionMember, c["m"]["finance"].id).status = "suspended"
    db.commit()
    done = client.post(f"{_url(c)}/{made['id']}/send-now").json()
    assert done["last_note"] == "Sent to 1 of 1 recipient(s)." and len(outbox) == 1
    # A recipient moved to a role without fee access is skipped as well.
    member = db.get(InstitutionMember, c["m"]["finance"].id)
    member.status, member.role = "active", "student"
    db.commit()
    outbox.clear()
    row = db.get(CampusReportSchedule, made["id"])
    row.last_run_at = None
    db.commit()
    again = client.post(f"{_url(c)}/{made['id']}/send-now").json()
    assert [m["to"] for m in outbox] == ["svc-owner@example.org"]  # only the one who still has fee access
    assert again["last_note"] == "Sent to 1 of 1 recipient(s)."


def test_a_schedule_pauses_when_its_author_stops_managing_the_campus(service_campus, client, as_user, outbox, db):
    c = service_campus
    as_user(c["owner"])
    made = _make(client, c).json()
    db.get(InstitutionMember, c["m"]["owner"].id).role = "teacher"
    db.commit()
    row = db.get(CampusReportSchedule, made["id"])
    svc._deliver(db, row)
    db.refresh(row)
    assert outbox == [] and row.active is False and row.last_status == "paused"


def test_run_due_sends_once_and_moves_to_the_next_slot(service_campus, client, as_user, outbox, db, TestingSessionLocal, monkeypatch):
    c = service_campus
    monkeypatch.setattr(svc, "SessionLocal", TestingSessionLocal)
    as_user(c["owner"])
    made = _make(client, c).json()
    row = db.get(CampusReportSchedule, made["id"])
    row.next_run_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    db.commit()
    svc.run_due()
    assert len(outbox) == 1
    db.expire_all()
    row = db.get(CampusReportSchedule, made["id"])
    institution = db.get(Institution, c["iid"])
    local = row.next_run_at.astimezone(svc._zone(institution))
    assert svc._utc(row.next_run_at) > datetime.now(timezone.utc) and local.weekday() == 0 and (local.hour, local.minute) == (7, 0)
    svc.run_due()
    assert len(outbox) == 1  # not due again, so nothing more is sent


def test_pausing_stops_it_and_resuming_never_sends_for_the_weeks_missed(service_campus, client, as_user, outbox, db, TestingSessionLocal, monkeypatch):
    c = service_campus
    monkeypatch.setattr(svc, "SessionLocal", TestingSessionLocal)
    as_user(c["owner"])
    made = _make(client, c).json()
    assert client.patch(f"{_url(c)}/{made['id']}", json={"active": False}).json()["active"] is False
    row = db.get(CampusReportSchedule, made["id"])
    row.next_run_at = datetime.now(timezone.utc) - timedelta(days=21)
    db.commit()
    svc.run_due()
    assert outbox == []
    resumed = client.patch(f"{_url(c)}/{made['id']}", json={"active": True}).json()
    assert svc._utc(datetime.fromisoformat(resumed["next_run_at"])) > datetime.now(timezone.utc)
    assert client.delete(f"{_url(c)}/{made['id']}").status_code == 200
    assert client.get(_url(c)).json()["schedules"] == []


def test_monthly_collection_covers_the_previous_calendar_month(service_campus, db):
    c = service_campus
    institution = db.get(Institution, c["iid"])
    run = svc.next_run(institution, "monthly", after=datetime(2026, 12, 12, tzinfo=timezone.utc))
    assert run.astimezone(svc._zone(institution)).date().isoformat() == "2027-01-01"
