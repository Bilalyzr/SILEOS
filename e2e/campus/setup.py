"""Create the throwaway institution owner for the Campus suite (run inside the backend container).

Prints nothing secret. Writes /tmp/campus_manifest.json with the owner's email, a random password and
an API token (used only for read-only server-truth checks). Everything the suite creates afterwards is
removed by e2e/live-class/cleanup_campus_check.py.
"""
import json, secrets
from datetime import timedelta
from app.core.database import SessionLocal
from app.core.security import create_access_token, get_password_hash
from app.models.user import User, UserProfile

db = SessionLocal()
stamp = secrets.token_hex(3)
password = secrets.token_urlsafe(12)
owner = User(user_login=f"campchk-{stamp}-owner", user_pass=get_password_hash(password), user_nicename=f"campchk-{stamp}",
             user_email=f"campchk-{stamp}-owner@example.com", display_name="Campus check owner", role="student",
             is_active=True, is_verified=True)
db.add(owner); db.commit(); db.refresh(owner)
db.add(UserProfile(user_id=owner.id, phone="+919876540001")); db.commit()  # a student without a phone is blocked by a prompt
token = create_access_token(data={"sub": str(owner.id)}, expires_delta=timedelta(hours=2))
json.dump({"stamp": stamp, "owner": {"id": owner.id, "email": owner.user_email, "password": password, "token": token}},
          open("/tmp/campus_manifest.json", "w"))
print("setup ok", stamp)
