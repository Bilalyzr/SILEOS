"""Campus sign-up by invitation: a signed, emailed link creates the account and joins the campus."""
import html
import logging
import re
import secrets
import threading
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import event, func
from sqlalchemy.orm import Session

from app.core import security
from app.core.config import get_settings
from app.models.institution import Institution, InstitutionInvite
from app.models.user import User
from app.services import institution_service as institutions
from app.services.email_service import EmailService

logger = logging.getLogger(__name__)


def invite_token(invite: InstitutionInvite) -> str:
    return security.create_access_token(
        {"sub": str(invite.id), "type": "campus_invite", "email": invite.email}, timedelta(days=7)
    )


def queue_email(db: Session, invite: InstitutionInvite) -> None:
    """
    Email the link once the invitation is committed (single, bulk and admissions invites alike).
    It goes only to the invited address, which is what proves the address is theirs.
    """
    db.flush()
    inst = db.get(Institution, invite.institution_id)
    link = f"{get_settings().FRONTEND_URL.rstrip('/')}/signup/campus#token={invite_token(invite)}"
    name = inst.name if inst else "your institution"
    text = (f"You've been invited to join {name} on SILEOS Campus OS.\n\nCreate your account: {link}\n\n"
            "Already have an account with this email? Sign in instead. The link expires in 7 days.")
    body = (f"<p>You've been invited to join <b>{html.escape(name)}</b> on SILEOS Campus OS.</p>"
            f'<p><a href="{link}">Create your account</a></p>'
            "<p>Already have an account with this email? Sign in instead. The link expires in 7 days.</p>")
    db.info.setdefault("invite_mail", []).append((invite.email, f"Join {name} on Campus OS", text, body))


@event.listens_for(Session, "after_commit")
def _deliver(session: Session) -> None:
    # Off the request: SMTP can take many seconds.
    for message in session.info.pop("invite_mail", []):
        threading.Thread(target=_send, args=message, daemon=True).start()


@event.listens_for(Session, "after_rollback")
def _discard(session: Session) -> None:
    session.info.pop("invite_mail", None)


def _send(to_email: str, subject: str, text: str, body: str) -> None:
    try:
        EmailService._send_or_mock(to_email, subject, text, body)
    except Exception:  # noqa: BLE001
        logger.exception("Could not email a campus invitation")


def accept_new_account(db: Session, token: str, full_name: str, password: str) -> User:
    bad = HTTPException(400, "This invitation link is invalid or has expired.")
    try:
        claims = security.verify_token(token, expected_type="campus_invite")
    except Exception:
        raise bad from None
    invite = db.get(InstitutionInvite, int(claims.get("sub") or 0))
    if (not invite or invite.email != claims.get("email") or invite.status != "pending"
            or institutions.utc(invite.expires_at) <= datetime.now(timezone.utc)):
        raise bad
    if db.query(User).filter(func.lower(User.user_email) == invite.email).first():
        raise HTTPException(409, "An account with this email already exists. Sign in to accept the invitation.")
    base = re.sub(r"[^a-z0-9]+", "-", invite.email.split("@")[0]).strip("-")[:40] or "camp"
    login = f"{base}-{secrets.token_hex(3)}"
    user = User(
        user_login=login, user_nicename=login[:50], user_email=invite.email, display_name=full_name.strip(),
        user_pass=security.get_password_hash(password), role=institutions.CAMP_ACCOUNT_ROLES[invite.role],
        is_active=True, is_verified=True, profile_completed=True,
    )
    db.add(user)
    db.flush()
    institutions.accept_invite(db, invite.id, user)  # seats, tenant sync, audit; commits
    return user
