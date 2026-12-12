"""Fee reports mailed on a timer to named campus members.

The rules that keep this from becoming a way to send campus data to the wrong people:
  * only owners and admins set one up, and only for the two fee reports below;
  * a recipient is a campus member allowed to open fee reports (owner, admin, finance), never an
    address typed in, so there is no way to mail a report outside the campus;
  * everything is checked again at send time: the person who set it up must still be an owner or
    admin (otherwise the schedule pauses), and recipients who have lost access are skipped;
  * each person gets their own message, so nobody sees another's address; the message holds no
    figures, only the attachment;
  * every send writes an audit line, as a download does.
"""
import logging
from datetime import datetime, time, timedelta, timezone

from fastapi import HTTPException

from app.core.database import SessionLocal
from app.models.campus_action_center import CampusReportSchedule
from app.models.institution import Institution, InstitutionMember
from app.models.user import User
from app.services import campus_export, institution_service, tuition_collection, tuition_service
from app.services.campus_permissions import FEE_OPS, MANAGERS
from app.services.email_service import EmailService

logger = logging.getLogger(__name__)

REPORTS = {"aging": "Outstanding fees by age", "collection": "Fees collected"}
FREQUENCIES = {"weekly": "every Monday", "monthly": "on the 1st"}
FORMATS = ("csv", "xlsx", "pdf")
MAX_RECIPIENTS = 5
MAX_SCHEDULES = 5
MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024
SEND_HOUR = 7  # campus local time
TEST_COOLDOWN = timedelta(minutes=10)


def _utc(value):
    """SQLite hands back naive datetimes; treat them as UTC like the rest of the campus code."""
    return value if value is None or value.tzinfo else value.replace(tzinfo=timezone.utc)


def _zone(institution):
    return tuition_service._zone(institution)


def next_run(institution, frequency, after=None):
    """The next Monday (weekly) or 1st (monthly) at 07:00 campus time, strictly after `after`."""
    zone = _zone(institution)
    now = (after or datetime.now(timezone.utc)).astimezone(zone)
    day = now.date()
    while True:
        day += timedelta(days=1)
        if (frequency == "weekly" and day.weekday() == 0) or (frequency == "monthly" and day.day == 1):
            break
    return datetime.combine(day, time(SEND_HOUR), tzinfo=zone).astimezone(timezone.utc)


def _recipients(db, institution_id, ids):
    """Active fee-capable members with an email, in the order stored. Anyone else is dropped."""
    wanted = [int(i) for i in (ids or "").split(",") if i.strip().isdigit()]
    rows = {
        m.id: (m, u)
        for m, u in db.query(InstitutionMember, User)
        .join(User, User.id == InstitutionMember.user_id)
        .filter(InstitutionMember.institution_id == institution_id, InstitutionMember.id.in_(wanted or [0]),
                InstitutionMember.status == "active", InstitutionMember.role.in_(FEE_OPS))
    }
    return [rows[i] for i in wanted if i in rows and (rows[i][1].user_email or "").strip()]


def _row(db, schedule):
    people = _recipients(db, schedule.institution_id, schedule.recipient_ids)
    return {
        "id": schedule.id, "report": schedule.report, "report_label": REPORTS[schedule.report],
        "frequency": schedule.frequency, "when": FREQUENCIES[schedule.frequency], "format": schedule.fmt,
        "recipients": [{"member_id": m.id, "name": u.display_name, "role": m.role} for m, u in people],
        "active": schedule.active,
        "next_run_at": schedule.next_run_at.isoformat() if schedule.active else None,
        "last_run_at": schedule.last_run_at.isoformat() if schedule.last_run_at else None,
        "last_status": schedule.last_status, "last_note": schedule.last_note,
    }


def _manager(db, institution_id, user):
    institution, actor = institution_service.scope(db, institution_id, user)
    if actor.role not in MANAGERS:
        raise HTTPException(403, "Only owners and admins can schedule reports.")
    return institution


def list_schedules(db, institution_id, user):
    _manager(db, institution_id, user)
    rows = db.query(CampusReportSchedule).filter_by(institution_id=institution_id).order_by(CampusReportSchedule.id).all()
    return [_row(db, r) for r in rows]


def candidates(db, institution_id, user):
    """The members a report may be sent to, for the form."""
    _manager(db, institution_id, user)
    rows = (
        db.query(InstitutionMember, User)
        .join(User, User.id == InstitutionMember.user_id)
        .filter(InstitutionMember.institution_id == institution_id, InstitutionMember.status == "active", InstitutionMember.role.in_(FEE_OPS))
        .order_by(User.display_name)
    )
    return [{"member_id": m.id, "name": u.display_name, "role": m.role} for m, u in rows if (u.user_email or "").strip()]


def create(db, institution_id, user, *, report, frequency, fmt, member_ids):
    institution = _manager(db, institution_id, user)
    if report not in REPORTS or frequency not in FREQUENCIES or fmt not in FORMATS:
        raise HTTPException(422, "Choose one of the listed reports, schedules and formats.")
    ids = list(dict.fromkeys(member_ids or []))
    if not 1 <= len(ids) <= MAX_RECIPIENTS:
        raise HTTPException(422, f"Choose between 1 and {MAX_RECIPIENTS} recipients.")
    found = _recipients(db, institution_id, ",".join(str(i) for i in ids))
    if len(found) != len(ids):
        raise HTTPException(422, "Recipients must be active owners, admins or finance staff of this campus.")
    if db.query(CampusReportSchedule).filter_by(institution_id=institution_id).count() >= MAX_SCHEDULES:
        raise HTTPException(409, f"A campus can have {MAX_SCHEDULES} scheduled reports. Delete one first.")
    schedule = CampusReportSchedule(
        institution_id=institution_id, created_by=user.id, report=report, frequency=frequency, fmt=fmt,
        recipient_ids=",".join(str(i) for i in ids), next_run_at=next_run(institution, frequency),
    )
    db.add(schedule)
    institution_service.audit(db, institution_id, user, "report_schedule.create", f"{report}; {frequency}; {fmt}; {len(ids)} recipient(s)")
    db.commit()
    db.refresh(schedule)
    return _row(db, schedule)


def _get(db, institution_id, schedule_id):
    row = db.query(CampusReportSchedule).filter_by(id=schedule_id, institution_id=institution_id).first()
    if row is None:
        raise HTTPException(404, "Schedule not found.")
    return row


def set_active(db, institution_id, user, schedule_id, active):
    institution = _manager(db, institution_id, user)
    row = _get(db, institution_id, schedule_id)
    row.active = bool(active)
    if row.active:
        row.next_run_at = next_run(institution, row.frequency)  # resuming never sends for the weeks missed
        row.last_status, row.last_note = "", ""
    institution_service.audit(db, institution_id, user, "report_schedule.resume" if row.active else "report_schedule.pause", f"{row.report}; {row.frequency}")
    db.commit()
    return _row(db, row)


def delete(db, institution_id, user, schedule_id):
    _manager(db, institution_id, user)
    row = _get(db, institution_id, schedule_id)
    institution_service.audit(db, institution_id, user, "report_schedule.delete", f"{row.report}; {row.frequency}")
    db.delete(row)
    db.commit()
    return {"deleted": schedule_id}


def send_now(db, institution_id, user, schedule_id):
    """Send it once now, to check the setup. Does not move the schedule."""
    _manager(db, institution_id, user)
    row = _get(db, institution_id, schedule_id)
    now = datetime.now(timezone.utc)
    last = _utc(row.last_run_at)
    if last and now - last < TEST_COOLDOWN:
        raise HTTPException(429, "It was sent a moment ago. Try again in a few minutes.")
    _deliver(db, row)
    return _row(db, row)


def _build(db, institution, creator, schedule):
    today = tuition_service.local_today(institution)
    if schedule.report == "aging":
        name, body = tuition_collection.aging_csv(db, institution.id, creator, None)
        return name, body, "as of today"
    if schedule.frequency == "weekly":
        start, end = today - timedelta(days=7), today - timedelta(days=1)
    else:
        end = today.replace(day=1) - timedelta(days=1)
        start = end.replace(day=1)
    name, body = tuition_collection.collection_csv(db, institution.id, creator, start, end)
    return name, body, f"{start} to {end}"


def _note(schedule, status, note):
    schedule.last_run_at = datetime.now(timezone.utc)
    schedule.last_status, schedule.last_note = status, note[:250]


def _deliver(db, schedule):
    """Build and send one schedule. Never raises: the outcome is written on the schedule."""
    try:
        institution = db.get(Institution, schedule.institution_id)
        creator = db.get(User, schedule.created_by)
        owner = db.query(InstitutionMember).filter_by(institution_id=schedule.institution_id, user_id=schedule.created_by, status="active").first()
        if not institution or not creator or not owner or owner.role not in MANAGERS:
            schedule.active = False
            _note(schedule, "paused", "Paused: the person who set this up no longer manages the campus.")
            db.commit()
            return
        from app.services.campus_mail import mail_configured

        if not mail_configured():
            _note(schedule, "failed", "Email is not set up on this server, so nothing was sent.")
            db.commit()
            return
        people = _recipients(db, schedule.institution_id, schedule.recipient_ids)
        if not people:
            _note(schedule, "failed", "None of the recipients can receive this any more. Edit the recipients.")
            db.commit()
            return
        name, body, detail = _build(db, institution, creator, schedule)
        content, media, file_name, count = campus_export.render(db, institution.id, creator, body=body, stem=name.rsplit(".", 1)[0] if "." in name else name, fmt=schedule.fmt, detail=detail)
        if len(content) > MAX_ATTACHMENT_BYTES:
            _note(schedule, "failed", "The report is too large to email. Choose CSV or download it from Campus.")
            db.commit()
            return
        title = REPORTS[schedule.report]
        text = (
            f"Your scheduled report from {institution.name} is attached: {title} ({detail}).\n\n"
            f"It was set up by {creator.display_name} and is sent {FREQUENCIES[schedule.frequency]}. "
            "Sign in to Campus to change or stop it."
        )
        sent = sum(
            1 for _, person in people
            if EmailService._send_smtp_email(person.user_email, f"{institution.name}: {title}", text, None, [(file_name, content, media)])
        )
        institution_service.audit(db, institution.id, creator, f"export.scheduled_{schedule.report}", f"{detail}; {schedule.fmt}; {count} row(s); {sent} of {len(people)} sent")
        status = "ok" if sent == len(people) else ("partial" if sent else "failed")
        _note(schedule, status, f"Sent to {sent} of {len(people)} recipient(s)." if sent else "The mail server refused every message. It will try again at the next scheduled time.")
        db.commit()
    except Exception as exc:  # one bad schedule must not stop the rest
        logger.exception("Scheduled report %s failed", schedule.id)
        db.rollback()
        try:
            _note(schedule, "failed", f"Could not build the report: {getattr(exc, 'detail', 'unexpected error')}")
            db.commit()
        except Exception:
            db.rollback()


def run_due():
    """Called by the campus worker each minute. Moves next_run_at first, so a crash mid-send
    means a missed report, never the same one sent again every minute."""
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        ids = [i for i, in db.query(CampusReportSchedule.id).filter(CampusReportSchedule.active.is_(True), CampusReportSchedule.next_run_at <= now).limit(20)]
    for schedule_id in ids:
        with SessionLocal() as db:
            row = db.query(CampusReportSchedule).filter_by(id=schedule_id, active=True).with_for_update().first()
            if row is None or _utc(row.next_run_at) > now:
                continue
            institution = db.get(Institution, row.institution_id)
            row.next_run_at = next_run(institution, row.frequency) if institution else now + timedelta(days=7)
            db.commit()
            _deliver(db, row)
