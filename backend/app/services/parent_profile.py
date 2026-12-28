"""The guardian's own contact details. The sign-in email is set by the campus and is not edited here."""
from app.models.campus_parent import ParentNotificationPrefs
from app.models.user import User, UserProfile
from app.services import institution_service as institution_svc
from app.services.parent_guard import refuse_view_as

ALTERNATE = "alternate_phone"  # kept beside the notification choices, so no new column


def _prefs_row(db, parent):
    return db.query(ParentNotificationPrefs).filter_by(parent_user_id=parent.id).first()


def get(db, parent):
    profile = db.query(UserProfile).filter_by(user_id=parent.id).first()
    row = _prefs_row(db, parent)
    return {"full_name": parent.display_name or "", "email": parent.user_email or "", "phone": (profile and profile.phone) or "",
            "alternate_phone": ((row.prefs or {}) if row else {}).get(ALTERNATE, ""), "address": (profile and profile.address) or ""}


def save(db, parent, data):
    refuse_view_as(parent)
    user = db.get(User, parent.id)
    profile = db.query(UserProfile).filter_by(user_id=user.id).first()
    if not profile:
        profile = UserProfile(user_id=user.id)
        db.add(profile)
    first, _, last = data.full_name.partition(" ")
    user.display_name = data.full_name
    profile.first_name, profile.last_name = first, last
    profile.phone, profile.address = data.phone, data.address
    row = _prefs_row(db, user)
    if not row:
        row = ParentNotificationPrefs(parent_user_id=user.id, prefs={})
        db.add(row)
    row.prefs = {**(row.prefs or {}), ALTERNATE: data.alternate_phone}
    institution_svc.save(db)
    return get(db, user)
