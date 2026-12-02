"""Create the throwaway data for the 3D model pricing suite (run inside the backend container).

Makes four library models in four states, a lesson in the test course for each, two students (one is a
member of a throwaway campus) and writes /tmp/pricing_manifest.json with the logins (random passwords, never
printed). Everything is named "PRICING E2E ..." or pricing-e2e-...@example.com so cleanup.py can remove it.
"""
import json, os, secrets, struct
from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.security import get_password_hash
from app.models.course import Course, Lesson
from app.models.enrollment import Enrollment
from app.models.institution import Institution
from app.models.three_d import ThreeDModel, ThreeDModelGrant
from app.models.user import User, UserProfile
from app.routers import three_d as storage
from app.schemas.institution import InstitutionCreate
from app.services import institution_service as campus_svc
from app.services.platform_tenant_service import sync_institution_member
from app.models.institution import InstitutionMember

db = SessionLocal()
stamp = secrets.token_hex(3)
course = db.get(Course, int(os.environ.get("PRICING_COURSE_ID", "23")))
if course is None:
    raise SystemExit("The test course does not exist. Set PRICING_COURSE_ID to a published Meiporul or Utporul course.")
admin = db.query(User).filter(User.role == "admin").order_by(User.id).first()
if admin is None:
    raise SystemExit("No admin account to own the library models.")

body = json.dumps({"asset": {"version": "2.0"}, "scenes": [{"nodes": []}], "scene": 0, "nodes": []}).encode()
body += b" " * (-len(body) % 4)
glb = b"glTF" + struct.pack("<IIII", 2, 20 + len(body), len(body), 0x4E4F534A) + body
os.makedirs(os.path.join(storage.BASE_DIR, str(admin.id)), exist_ok=True)


def model(letter, label, **fields):
    relative = f"{admin.id}/pricing-e2e-{stamp}-{letter}.glb"
    with open(os.path.join(storage.BASE_DIR, relative), "wb") as fh:
        fh.write(glb)
    row = ThreeDModel(owner_id=admin.id, title=f"PRICING E2E {label} {stamp}", file_path=relative, format="glb",
                      file_size_bytes=len(glb), is_library=True, **fields)
    db.add(row)
    db.flush()
    lesson = Lesson(post_author=course.post_author, post_parent=course.id, post_title=f"PRICING E2E lesson {letter.upper()} {stamp}",
                    post_status="publish", post_type="lesson", menu_order=90 + len(letter), lesson_preview=False,
                    lesson_content_type="three_d", three_d_model_id=row.id)
    db.add(lesson)
    db.flush()
    return row.id, lesson.id


password = secrets.token_urlsafe(12)


def user(tag, n):
    row = User(user_login=f"pricing-e2e-{stamp}-{tag}", user_pass=get_password_hash(password), user_nicename=f"pricing-e2e-{tag}",
               user_email=f"pricing-e2e-{stamp}-{tag}@example.com", display_name=f"Pricing E2E {tag.upper()}", role="student",
               is_active=True, is_verified=True, profile_completed=True)
    db.add(row)
    db.flush()
    db.add(UserProfile(user_id=row.id, phone=f"+91987650{n:04d}"))   # a student without a phone is blocked by a prompt
    db.add(Enrollment(course_id=course.id, user_id=row.id, enrollment_status="enrolled"))
    return row


a, b, owner = user("a", 1), user("b", 2), user("owner", 3)
models = {
    "buyable": model("a", "buyable", price_inr=499, discount_price_inr=399, campus_price_inr=4999, is_for_sale=True),
    "granted": model("b", "given by admin", price_inr=299, is_for_sale=True),
    "offsale": model("d", "off sale", price_inr=199, is_for_sale=False),
    "free": model("f", "free"),
}
db.add(ThreeDModelGrant(model_id=models["granted"][0], user_id=a.id, source="admin"))

# A throwaway campus (it gets its tenant when it is created) with student B in it.
created = campus_svc.create(db, owner, InstitutionCreate(name=f"PRICING E2E campus {stamp}", kind="college", academic_year="2026-2027"))
campus = db.get(Institution, created["id"])
db.add(InstitutionMember(institution_id=campus.id, user_id=b.id, role="student", status="active", department=""))
sync_institution_member(db, institution=campus, user_id=b.id, role="student", status="active")
db.commit()

key = (getattr(get_settings(), "RAZORPAY_KEY_ID", "") or "")
json.dump({
    "stamp": stamp, "course": course.id, "password": password,
    "users": {"a": a.user_email, "b": b.user_email},
    "models": {k: v[0] for k, v in models.items()}, "lessons": {k: v[1] for k, v in models.items()},
    "campus": campus.id, "campus_name": campus.name,
    "gateway_keys": bool(key), "gateway_mode": "test" if key.startswith("rzp_test_") else ("live" if key.startswith("rzp_live_") else "none"),
}, open("/tmp/pricing_manifest.json", "w"))
print("setup ok", stamp, "gateway:", "test" if key.startswith("rzp_test_") else ("live" if key.startswith("rzp_live_") else "no keys"))
