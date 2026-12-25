"""The institution's first owner: a new Campus admin, an existing one, or the Superadmin themselves."""
import secrets
import re
from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy import func

from app.core.security import create_access_token, get_password_hash
from app.models.institution import InstitutionMember
from app.models.user import User, UserProfile

SETUP_LINK_DAYS = 7
RESET_KEY_PREFIX = "pwdreset:"  # the marker /auth/reset-password consumes


def _by_email(db, email):
    return db.query(User).filter(func.lower(User.user_email) == email.lower()).first()


def _owns_room(db, user_id):
    if db.query(InstitutionMember).filter_by(user_id=user_id, role="owner").count() >= 5:
        raise HTTPException(409, "An account can own up to five institutions.")


def candidates(db, q: str):
    like = f"%{q.strip().lower()}%"
    found = (db.query(User).filter(User.role == "camp_admin", User.is_active.is_(True),
                                   func.lower(User.user_email).like(like) | func.lower(User.display_name).like(like))
             .order_by(User.user_email).limit(10))
    return [{"userId": u.id, "name": u.display_name or "", "email": u.user_email} for u in found]


def check(db, actor, data):
    """Refuses a bad owner before anything is written."""
    owner = data.owner
    if data.ownerMode == "ASSIGN_SELF":
        _owns_room(db, actor.id)
        return actor
    if data.ownerMode == "LINK_EXISTING":
        user = db.get(User, owner.existingUserId) if owner.existingUserId else (_by_email(db, owner.email) if owner.email else None)
        if not user:
            raise HTTPException(422, "Choose the existing account to link.")
        if user.role != "camp_admin" or not user.is_active:
            raise HTTPException(409, "Only an active Campus admin account can be linked.")
        _owns_room(db, user.id)
        return user
    if not owner.email or len(owner.name) < 2:
        raise HTTPException(422, "Enter the new campus admin's name and email.")
    if _by_email(db, owner.email):
        raise HTTPException(409, "An account with this email already exists. Use Link existing user.")
    return None


def create_account(db, data):
    """A new Campus admin with a single-use setup link. Returns (user, password to show once or None, link token)."""
    owner = data.owner
    email = owner.email.lower()
    password = owner.tempPassword or secrets.token_urlsafe(12)
    base = re.sub(r"[^a-z0-9]+", "-", email.split("@")[0]).strip("-")[:40] or "camp"
    login = f"{base}-{secrets.token_hex(3)}"
    user = User(user_login=login, user_pass=get_password_hash(password), user_nicename=login[:50], user_email=email,
                display_name=owner.name, role="camp_admin", is_active=True, is_verified=True, profile_completed=True)
    db.add(user)
    db.flush()
    if owner.phone:
        db.add(UserProfile(user_id=user.id, phone=owner.phone))
    jti = secrets.token_urlsafe(24)
    token = create_access_token(data={"sub": str(user.id), "type": "password_reset", "jti": jti},
                                expires_delta=timedelta(days=SETUP_LINK_DAYS))
    user.user_activation_key = f"{RESET_KEY_PREFIX}{jti}"
    shown = password if not owner.sendInviteEmail and not owner.tempPassword else None
    return user, shown, token
