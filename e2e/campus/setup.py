"""Create the throwaway institution owner for the Campus suite (run inside the backend container).

Since the 2026-12-03 role structure only the Campus superadmin may create
institutions, so this script also mints a camp_superadmin, provisions the
institution through the real service path, and inserts the throwaway owner as
the institution's owner member. Prints nothing secret. Writes
/tmp/campus_manifest.json with both accounts' emails, random passwords, an API
token for the owner (used only for read-only server-truth checks) and the
institution id. Everything the suite creates afterwards is removed by
e2e/live-class/cleanup_campus_check.py.
"""
import json, secrets
from datetime import timedelta
from app.core.database import SessionLocal
from app.core.security import create_access_token, get_password_hash
from app.models.institution import InstitutionMember
from app.models.user import User, UserProfile

db = SessionLocal()
stamp = secrets.token_hex(3)
password = secrets.token_urlsafe(12)
owner = User(user_login=f"campchk-{stamp}-owner", user_pass=get_password_hash(password), user_nicename=f"campchk-{stamp}",
             user_email=f"campchk-{stamp}-owner@example.com", display_name="Campus check owner", role="student",
             is_active=True, is_verified=True)
db.add(owner); db.commit(); db.refresh(owner)
db.add(UserProfile(user_id=owner.id, phone="+919876540001")); db.commit()  # a student without a phone is blocked by a prompt

sa_password = secrets.token_urlsafe(12)
superadmin = User(user_login=f"campchk-{stamp}-sa", user_pass=get_password_hash(sa_password),
                  user_nicename=f"campchk-{stamp}-sa", user_email=f"campchk-{stamp}-sa@example.com",
                  display_name="Campus check superadmin", role="camp_superadmin",
                  is_active=True, is_verified=True)
db.add(superadmin); db.commit(); db.refresh(superadmin)

from app.schemas.institution import InstitutionCreate
from app.services import institution_service as svc

name = f"Campus flow check suite {stamp}"
inst = svc.create(db, superadmin, InstitutionCreate(
    name=name, kind="college", academic_year="2026-2027"))
db.add(InstitutionMember(institution_id=inst["id"], user_id=owner.id, role="owner",
                         status="active", department=""))
db.commit()

token = create_access_token(data={"sub": str(owner.id)}, expires_delta=timedelta(hours=2))
json.dump({"stamp": stamp,
           "institution": {"id": inst["id"], "name": name},
           "superadmin": {"email": superadmin.user_email, "password": sa_password},
           "owner": {"id": owner.id, "email": owner.user_email, "password": password, "token": token}},
          open("/tmp/campus_manifest.json", "w"))
print("setup ok", stamp)
