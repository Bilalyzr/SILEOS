"""Seed realistic demo data into the existing Sona College of Technology campus.

Fills the campus the five standing demo logins already belong to
(campus-admin@, sona-admin@, sona-teacher@, sona-parent@, sona-student@
@sileos.sashainfinity.com) through the app's real API, so every record fits the
forms and workflows. Their passwords are NOT touched. Extra people (a registrar,
5 more teachers, 15 more parents, 23 more students) get Camp IDs with ONE shared
demo password that is never printed or committed.

Adds: batches, attendance, assessments and scores, two exams with marks, fee
plans with payments, bus routes, hostels with passes, staff leave, timetable and
calendar, notices, goals, report-card comments, resources, learning courses,
admissions, and a pending plan request.

Usage (inside the backend container):
  DEMO_PASSWORD='...' python scripts/seed_campus_demo.py          # seed
  python scripts/seed_campus_demo.py --remove                     # take it back out
If DEMO_PASSWORD is unset a random one is generated and written to
/tmp/campus_demo_credentials.txt (mode 600). Refuses to seed twice. Extra demo
accounts end @sona-demo.example.com, so --remove removes only them and the
campus content (it never deletes the five standing logins or the campus).
"""
import os
import random
import secrets
import sys
from datetime import date, datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.database import SessionLocal
from app.core.security import get_password_hash
from app.models.institution import Institution, InstitutionMember
from app.models.user import User

DEMO = "sona-demo.example.com"
HOST = "sileos.sashainfinity.com"
SUPERADMIN_EMAIL = f"campus-admin@{HOST}"
OWNER_EMAIL = f"sona-admin@{HOST}"
TEACHER_EMAIL = f"sona-teacher@{HOST}"
PARENT_EMAIL = f"sona-parent@{HOST}"
STUDENT_EMAIL = f"sona-student@{HOST}"
TODAY = date(2026, 12, 4)
IST = timezone(timedelta(hours=5, minutes=30))
rng = random.Random(20261204)

db = SessionLocal()


def find_campus():
    owner = db.query(User).filter(User.user_email == OWNER_EMAIL).first()
    if not owner:
        sys.exit(f"{OWNER_EMAIL} does not exist on this database.")
    member = db.query(InstitutionMember).filter_by(user_id=owner.id, role="owner").first()
    if not member:
        sys.exit(f"{OWNER_EMAIL} owns no campus.")
    return db.query(Institution).filter_by(id=member.institution_id).one()


# ----------------------------------------------------------------- removal
def remove():
    inst = find_campus()
    fks = db.execute(text("""select cl.relname, att.attname, rf.relname from pg_constraint c
      join pg_class cl on cl.oid=c.conrelid join pg_class rf on rf.oid=c.confrelid
      join pg_attribute att on att.attrelid=c.conrelid and att.attnum=c.conkey[1]
      where c.contype='f' and array_length(c.conkey,1)=1""")).fetchall()
    has_id = {r[0] for r in db.execute(text(
        "select table_name from information_schema.columns where column_name='id' and table_schema='public'"))}

    def purge(table, ids, seen=()):
        if not ids or table in seen:
            return
        for child, col, parent in fks:
            if parent != table or child == table:
                continue
            if child in has_id:
                rows = [r[0] for r in db.execute(
                    text(f'select id from "{child}" where "{col}" = any(:i)'), {"i": ids})]
                if rows:
                    purge(child, rows, seen + (table,))
            db.execute(text(f'delete from "{child}" where "{col}" = any(:i)'), {"i": ids})
        db.execute(text(f'delete from "{table}" where id = any(:i)'), {"i": ids})

    extra = [r[0] for r in db.execute(text("select id from users where user_email like :a"), {"a": f"%@{DEMO}"})]
    keep_tables = {"institutions", "institution_members", "institution_audit"}
    tables = [r[0] for r in db.execute(text(
        "select c.table_name from information_schema.columns c where c.column_name='institution_id' "
        "and c.table_schema='public' and c.table_name in (select table_name from information_schema.columns "
        "where column_name='id' and table_schema='public')"))]
    for table in tables:
        if table in keep_tables:
            continue
        ids = [r[0] for r in db.execute(text(f'select id from "{table}" where institution_id=:i'), {"i": inst.id})]
        purge(table, ids)
    purge("users", extra)
    db.commit()
    print(f"cleared demo content from campus {inst.id}; removed {len(extra)} demo accounts")


if "--remove" in sys.argv:
    remove()
    sys.exit(0)

CAMPUS = find_campus()
CID = CAMPUS.id
AY = CAMPUS.academic_year
if db.execute(text("select count(*) from institution_batches where institution_id=:i"), {"i": CID}).scalar() \
        or db.query(User).filter(User.user_email.like(f"%@{DEMO}")).first():
    sys.exit("Demo data already exists in this campus. Run with --remove first.")

# ------------------------------------------------------------------ helpers
from app.main import app  # noqa: E402
from app.services.auth_service import AuthService  # noqa: E402
from app.core import security_middleware as _sm  # noqa: E402


async def _no_limit(self, identity):  # this one process makes hundreds of calls from one in-process client
    return None


_sm.RateLimitMiddleware._check_general_rate_limit = _no_limit  # affects only this seeding process

client = TestClient(app, base_url="http://localhost")
ROOT = "/api/v1/institutions"
USERS = {}  # key -> User
PASSWORD = os.environ.get("DEMO_PASSWORD") or secrets.token_urlsafe(14)


def act(user):
    app.dependency_overrides[AuthService.get_current_active_user] = lambda: user
    app.dependency_overrides[AuthService.get_optional_current_user] = lambda: user


def call(user, method, path, body=None, ok=(200, 201, 204)):
    act(user)
    kw = {"json": body} if body is not None else {}
    r = client.request(method, path, headers={"Idempotency-Key": secrets.token_hex(16)}, **kw)
    if r.status_code not in ok:
        raise SystemExit(f"{method} {path} -> {r.status_code}: {r.text[:400]}")
    return r.json() if r.content and r.headers.get("content-type", "").startswith("application/json") else None


def soft(user, method, path, body=None):
    """Like call() but a refusal only prints a note (workflow rules may reject some demo rows)."""
    act(user)
    h = {"Idempotency-Key": secrets.token_hex(16)}
    r = client.request(method, path, json=body, headers=h) if body is not None else client.request(method, path, headers=h)
    if r.status_code >= 400:
        print(f"  note: {method} {path.split('/institutions/')[-1][:60]} -> {r.status_code} {r.text[:120]}")
        return None
    return r.json() if r.content else None


def mint(inst_id, actor, key, name, email, role, department=""):
    out = call(actor, "POST", f"{ROOT}/{inst_id}/accounts",
               {"full_name": name, "email": email, "role": role, "department": department})
    user = db.query(User).filter(User.id == out["user_id"]).one()
    user.user_pass = get_password_hash(PASSWORD)  # one shared demo password
    db.commit()
    USERS[key] = user
    return db.query(InstitutionMember).filter_by(institution_id=inst_id, user_id=user.id).one().id


def at(d, hh, mm=0):
    return datetime(d.year, d.month, d.day, hh, mm, tzinfo=IST).isoformat()


def weekdays_back(n, start=TODAY):
    days, d = [], start - timedelta(days=1)
    while len(days) < n:
        if d.weekday() < 5:
            days.append(d)
        d -= timedelta(days=1)
    return sorted(days)


# ------------------------------------------------------------------ cast
def existing(email):
    u = db.query(User).filter(User.user_email == email).first()
    if not u:
        sys.exit(f"{email} does not exist on this database.")
    return u


def member_id_of(user):
    m = db.query(InstitutionMember).filter_by(institution_id=CID, user_id=user.id).first()
    if not m:
        sys.exit(f"{user.user_email} is not a member of this campus.")
    return m.id


def slug(name):
    return name.lower().replace("prof. ", "").replace("dr. ", "").replace(" ", ".")


BATCHES = {  # key -> (name, department, subjects with teacher key, total annual fee)
    1: ("B.E. CSE - Year 2", "Computer Science",
        [("Data Structures", "t_cs"), ("Database Management Systems", "t_cs"), ("Discrete Mathematics", "t_math")], 110000),
    2: ("B.E. ECE - Year 3", "Electronics",
        [("Digital Signal Processing", "t_ece"), ("VLSI Design", "t_ece"), ("Technical Communication", "t_eng")], 105000),
    3: ("B.E. Mechanical - Year 1", "Mechanical",
        [("Engineering Mathematics", "t_math"), ("Engineering Physics", "t_phy"), ("Engineering Graphics", "t_mech")], 95000),
}
TEACHERS = [  # key, name, department  (t_math is the standing sona-teacher login)
    ("t_cs", "Dr. Karthik Subramanian", "Computer Science"),
    ("t_ece", "Dr. Anita Deshmukh", "Electronics"),
    ("t_mech", "Prof. Rahul Verma", "Mechanical"),
    ("t_phy", "Dr. Sneha Iyer", "Physics"),
    ("t_eng", "Prof. Mohammed Faisal", "English"),
]
FAMILIES = [  # family, parent name, [(first name, batch)]   (Menon = the standing parent and student logins)
    ("Menon", "Suresh Menon", [("Aarav", 1), ("Diya", 3)]),
    ("Iyer", "Lakshmi Iyer", [("Ananya", 1), ("Rohan", 2)]),
    ("Sharma", "Vikram Sharma", [("Ishaan", 2), ("Kavya", 3)]),
    ("Reddy", "Sunitha Reddy", [("Aditya", 1)]),
    ("Khan", "Imran Khan", [("Zara", 1), ("Ayaan", 3)]),
    ("Nair", "Deepa Nair", [("Meera", 2)]),
    ("Patel", "Hitesh Patel", [("Riya", 1), ("Krish", 2)]),
    ("Gupta", "Neha Gupta", [("Arjun", 3)]),
    ("Joseph", "Thomas Joseph", [("Sara", 2), ("Jacob", 3)]),
    ("Banerjee", "Soumitra Banerjee", [("Ritwik", 1)]),
    ("Singh", "Harpreet Singh", [("Simran", 2)]),
    ("Pillai", "Radhika Pillai", [("Nikhil", 3)]),
    ("Kumar", "Ramesh Kumar", [("Pranav", 1), ("Tanvi", 2)]),
    ("Das", "Anjali Das", [("Aisha", 3)]),
    ("Choudhary", "Manoj Choudhary", [("Vihaan", 1)]),
    ("Fernandes", "Rosy Fernandes", [("Lara", 2), ("Neil", 3)]),
]
TOTAL = {k: v[3] for k, v in BATCHES.items()}

print("Seeding", CAMPUS.name, f"(campus {CID})")
superadmin = existing(SUPERADMIN_EMAIL)
USERS["superadmin"] = superadmin
owner = existing(OWNER_EMAIL)
USERS["owner"] = owner
USERS["t_math"] = existing(TEACHER_EMAIL)
USERS["parent:Suresh Menon"] = existing(PARENT_EMAIL)
USERS["student:Aarav.Menon"] = existing(STUDENT_EMAIL)
owner_mid = member_id_of(owner)
teacher_mid = {"t_math": member_id_of(USERS["t_math"])}
parent_mid = {"Suresh Menon": member_id_of(USERS["parent:Suresh Menon"])}
student_mid = {"student:Aarav.Menon": member_id_of(USERS["student:Aarav.Menon"])}
student_key = {}

registrar_mid = mint(CID, owner, "registrar", "Arvind Nair", f"registrar@{DEMO}", "admin", "Administration")
for key, name, dept in TEACHERS:
    teacher_mid[key] = mint(CID, owner, key, name, f"{slug(name)}@{DEMO}", "teacher", dept)
for family, pname, kids in FAMILIES:
    if pname not in parent_mid:
        parent_mid[pname] = mint(CID, owner, f"parent:{pname}", pname, f"{slug(pname)}@{DEMO}", "parent", "Parent")
    for first, batch in kids:
        key = f"student:{first}.{family}"
        if key not in student_mid:
            student_mid[key] = mint(CID, owner, key, f"{first} {family}", f"{first.lower()}.{family.lower()}@{DEMO}",
                                    "student", BATCHES[batch][1])
        student_key[key] = (first, family, batch, pname)
        soft(owner, "POST", f"{ROOT}/{CID}/parents/{parent_mid[pname]}/children", {"student_member_id": student_mid[key]})
print("accounts:", len(USERS))

SID = CID
soft(owner, "PUT", f"{ROOT}/{SID}/branding",
     {"title": "Sona College of Technology", "subtitle": "Autonomous institution · Salem"})

BATCH = {}
for key, (name, dept, _subs, _tot) in BATCHES.items():
    b = call(owner, "POST", f"{ROOT}/{SID}/batches", {"name": name, "department": dept, "academic_year": AY})
    BATCH[key] = b["id"]
    mids = [m for k, m in student_mid.items() if student_key[k][2] == key]
    call(owner, "POST", f"{ROOT}/{SID}/batches/{b['id']}/members", {"member_ids": mids})
by_grade = {g: [k for k in student_mid if student_key[k][2] == g] for g in BATCHES}

t1 = call(owner, "POST", f"{ROOT}/{SID}/terms", {"name": "Odd Semester 2026", "starts_on": "2026-07-06", "ends_on": "2026-12-19"})
call(owner, "POST", f"{ROOT}/{SID}/terms", {"name": "Even Semester 2027", "starts_on": "2027-01-11", "ends_on": "2027-05-14"})
T1 = t1["id"]

soft(owner, "PUT", f"{ROOT}/{SID}/pilot/grading-policy", {"bands": [
    {"label": "O", "min_percent": 90}, {"label": "A+", "min_percent": 80}, {"label": "A", "min_percent": 70},
    {"label": "B+", "min_percent": 60}, {"label": "B", "min_percent": 50}, {"label": "C", "min_percent": 40},
    {"label": "RA", "min_percent": 0}]})

ability = {k: rng.uniform(52, 94) for k in student_mid}
habit = {k: rng.choice([0.99, 0.97, 0.96, 0.94, 0.9, 0.82]) for k in student_mid}
habit["student:Aarav.Menon"] = 0.99
ability["student:Aarav.Menon"] = 88

CLASS_TEACHER = {1: "t_cs", 2: "t_ece", 3: "t_math"}
for grade in BATCHES:
    for day in weekdays_back(15):
        entries = []
        for k in by_grade[grade]:
            status = "present" if rng.random() < habit[k] else rng.choice(["absent", "absent", "late", "excused"])
            entries.append({"member_id": student_mid[k], "status": status})
        call(USERS[CLASS_TEACHER[grade]], "PUT", f"{ROOT}/{SID}/attendance",
             {"batch_id": BATCH[grade], "day": day.isoformat(), "entries": entries})

ASSESS = [
    ("Internal Assessment 1 - {s}", 50, date(2026, 9, 4), True),
    ("Assignment - {s}", 20, date(2026, 10, 2), True),
    ("Internal Assessment 2 - {s}", 50, date(2026, 11, 6), True),
    ("Lab Record - {s}", 25, date(2026, 12, 18), False),
]
FEEDBACK = ["Excellent work, keep it up.", "Good understanding; revise the derivations.", "Needs more practice on problem solving.",
            "Neat presentation and clear steps.", "Please review the corrections and resubmit.", ""]
for grade, (_n, _d, subs, _t) in BATCHES.items():
    for i, (subject, tkey) in enumerate(subs):
        for title, mx, due, scored in ASSESS:
            if title.startswith("Lab Record") and i != 0:
                continue
            a = call(USERS[tkey], "POST", f"{ROOT}/{SID}/assessments", {
                "batch_id": BATCH[grade], "term_id": T1, "title": title.format(s=subject),
                "max_score": mx, "due_on": due.isoformat()})
            if scored:
                entries = []
                for k in by_grade[grade]:
                    pct = max(28, min(99, rng.gauss(ability[k], 8)))
                    entries.append({"member_id": student_mid[k], "score": round(mx * pct / 100 * 2) / 2,
                                    "feedback": rng.choice(FEEDBACK)})
                call(USERS[tkey], "PUT", f"{ROOT}/{SID}/assessments/{a['id']}/scores", {"entries": entries})

print(" exams")
MID = call(owner, "POST", f"{ROOT}/{SID}/exams", {"term_id": T1, "name": "Internal Assessment II", "kind": "unit"})
ANN = call(owner, "POST", f"{ROOT}/{SID}/exams", {"term_id": T1, "name": "End Semester Examination - Dec 2026", "kind": "final"})
for grade, (_n, _d, subs, _t) in BATCHES.items():
    for j, (subject, tkey) in enumerate(subs):
        p = call(owner, "POST", f"{ROOT}/{SID}/exams/{MID['id']}/papers", {
            "batch_id": BATCH[grade], "subject": subject, "max_marks": 50, "pass_marks": 25,
            "starts_at": at(date(2026, 11, 2) + timedelta(days=j * 2), 10), "duration_minutes": 90,
            "room": f"Block {chr(65 + grade)}-{200 + j}"})
        marks = []
        for k in by_grade[grade]:
            pct = max(25, min(98, rng.gauss(ability[k] - 4, 9)))
            marks.append({"member_id": student_mid[k], "marks": round(50 * pct / 100)})
        marks[-1] = {"member_id": marks[-1]["member_id"], "marks": None, "absent": True, "remarks": "Medical leave"}
        if grade == 1 and j == 0:
            marks[-1] = {"member_id": marks[-1]["member_id"], "marks": 29}
        call(USERS[tkey], "PUT", f"{ROOT}/{SID}/exams/{MID['id']}/papers/{p['id']}/marks", {"entries": marks})
        call(owner, "POST", f"{ROOT}/{SID}/exams/{ANN['id']}/papers", {
            "batch_id": BATCH[grade], "subject": subject, "max_marks": 100, "pass_marks": 50,
            "starts_at": at(date(2026, 12, 14) + timedelta(days=j * 2), 9), "duration_minutes": 180,
            "room": f"Hall {chr(65 + grade)}-{100 + j}"})
soft(owner, "POST", f"{ROOT}/{SID}/exams/{MID['id']}/publish")
soft(owner, "POST", f"{ROOT}/{SID}/exams/{ANN['id']}/publish")

print(" fees")
PLAN = {}
for grade, total in TOTAL.items():
    tuition, lab, exam_fee = int(total * 0.8), int(total * 0.1), int(total * 0.05)
    library = total - tuition - lab - exam_fee
    inst_amounts = [(date(2026, 7, 10), int(total * 0.5)), (date(2026, 11, 30), int(total * 0.3))]
    inst_amounts.append((date(2027, 1, 31), total - sum(a for _, a in inst_amounts)))
    plan = call(USERS["registrar"], "POST", f"{ROOT}/{SID}/fees/plans", {
        "name": f"{BATCHES[grade][0]} Annual Fee {AY}", "academic_year": AY, "currency": "INR",
        "description": f"Tuition, lab, examination and library fees for {BATCHES[grade][0]}.",
        "components": [{"code": "TUITION", "name": "Tuition fee", "amount": tuition},
                       {"code": "LAB", "name": "Laboratory fee", "amount": lab},
                       {"code": "EXAM", "name": "Examination fee", "amount": exam_fee},
                       {"code": "LIBRARY", "name": "Library and e-resources", "amount": library}],
        "installments": [{"name": f"Instalment {n + 1}", "due_on": d.isoformat(), "amount": a}
                         for n, (d, a) in enumerate(inst_amounts)]})
    PLAN[grade] = plan
    call(USERS["registrar"], "POST", f"{ROOT}/{SID}/fees/plans/{plan['id']}/publish")
ASSIGN = {}
for k, mid in student_mid.items():
    ASSIGN[k] = call(USERS["registrar"], "POST", f"{ROOT}/{SID}/fees/assignments",
                     {"student_member_id": mid, "plan_id": PLAN[student_key[k][2]]["id"], "note": ""})
METHODS = ["upi", "bank_transfer", "upi", "card", "cash"]
for n, k in enumerate(sorted(student_mid)):
    total = TOTAL[student_key[k][2]]
    fraction = [1.0, 0.8, 0.5, 0.5, 0.8, 1.0, 0.5, 0.0][n % 8]
    if fraction == 0:
        continue
    for part, amount, when in ((1, int(total * 0.5), date(2026, 7, 8)), (2, int(total * 0.3), date(2026, 11, 26))):
        if fraction < 0.8 and part == 2:
            break
        if fraction == 0.8 and part == 2 and n % 2:
            amount = amount // 2
        method = METHODS[(n + part) % len(METHODS)]
        body = {"amount": amount, "method": method, "paid_at": at(when + timedelta(days=n % 4), 11),
                "reference": f"{method.upper()}-{2026}{n:03d}{part}", "note": ""}
        if method in ("cash", "cheque"):
            body["received_by_member_id"] = registrar_mid
        soft(USERS["registrar"], "POST", f"{ROOT}/{SID}/fees/assignments/{ASSIGN[k]['id']}/payments", body)
soft(USERS["registrar"], "POST", f"{ROOT}/{SID}/fees/assignments/{ASSIGN['student:Diya.Menon']['id']}/adjustments",
     {"kind": "discount", "amount": 5000, "reason": "Sibling concession (second child)"})
soft(USERS["registrar"], "POST", f"{ROOT}/{SID}/fees/assignments/{ASSIGN['student:Vihaan.Choudhary']['id']}/adjustments",
     {"kind": "waiver", "amount": 12000, "reason": "Merit scholarship approved by the principal"})

print(" transport")
ROUTES = [
    ("Route 1 - Salem Central", "TN 30 AB 4521", "Murugan S", "+919840011111", 50, 18000,
     [("Salem New Bus Stand", "06:45", "17:40", "Near the clock tower"), ("Fairlands", "06:58", "17:27", "Opp. petrol bunk"),
      ("Five Roads", "07:10", "17:15", "Signal junction"), ("Sona Campus", "07:50", "16:45", "Main gate")]),
    ("Route 2 - Omalur", "TN 30 CD 7788", "Selvam P", "+919840022222", 50, 16000,
     [("Omalur Bus Stand", "06:50", "17:35", "Temple road"), ("Kamalapuram", "07:05", "17:20", "Bus stop"),
      ("Sona Campus", "07:55", "16:45", "Main gate")]),
    ("Route 3 - Attur", "TN 30 EF 1032", "Raju K", "+919840033333", 40, 20000,
     [("Attur Bus Stand", "06:30", "18:00", "Opp. town hall"), ("Valapady", "06:55", "17:35", "Junction"),
      ("Sona Campus", "07:50", "16:45", "Main gate")]),
]
ROUTE = {}
for name, veh, drv, ph, cap, fee, stops in ROUTES:
    ROUTE[name] = call(owner, "POST", f"{ROOT}/{SID}/transport/routes", {
        "name": name, "vehicle_number": veh, "driver_name": drv, "driver_phone": ph, "capacity": cap,
        "fee_amount": fee, "currency": "INR",
        "stops": [{"name": s, "pickup_time": p, "drop_time": d, "landmark": l} for s, p, d, l in stops]})
for rid, kids in zip([r["id"] for r in ROUTE.values()],
                     [by_grade[1][:5], by_grade[2][:5] + by_grade[3][:1], by_grade[3][1:5] + by_grade[1][5:6]]):
    route = soft(owner, "GET", f"{ROOT}/{SID}/transport/routes") or []
    stops = next((r.get("stops") for r in route if r["id"] == rid), None) or []
    for i, k in enumerate(kids):
        if stops:
            soft(owner, "POST", f"{ROOT}/{SID}/transport/routes/{rid}/assignments",
                 {"member_id": student_mid[k], "stop_id": stops[i % max(1, len(stops) - 1)]["id"]})
    roster = soft(owner, "GET", f"{ROOT}/{SID}/transport/routes/{rid}/roster") or {}
    rows = roster.get("students") or roster.get("assignments") or roster.get("roster") or []
    entries = [{"member_id": r.get("member_id"), "boarded": True, "dropped": True} for r in rows if r.get("member_id")]
    if entries:
        soft(owner, "PUT", f"{ROOT}/{SID}/transport/routes/{rid}/boarding",
             {"day": (TODAY - timedelta(days=1)).isoformat(), "entries": entries})

print(" hostel")
# A block's warden must be an active Camp-Warden member (a teacher cannot hold a block), so each hostel gets one.
warden_mid = {
    "male": mint(CID, owner, "warden_boys", "Mr. Gopal Krishnan", f"warden.boys@{DEMO}", "warden", "Hostel"),
    "female": mint(CID, owner, "warden_girls", "Mrs. Revathi Narayanan", f"warden.girls@{DEMO}", "warden", "Hostel"),
}
for name, gender in (("Sona Boys Hostel", "male"), ("Sona Girls Hostel", "female")):
    call(owner, "POST", f"{ROOT}/{SID}/hostel/blocks", {
        "name": name, "warden_member_id": warden_mid[gender], "gender": gender, "fee_amount": 65000, "currency": "INR",
        "rooms": [{"number": f"{100 + i + 1}", "floor": "1", "room_type": "double", "capacity": 2} for i in range(6)]})
occupancy = soft(owner, "GET", f"{ROOT}/{SID}/hostel/occupancy") or {}
room_ids = {}
for blk in occupancy.get("blocks") or []:
    room_ids["female" if "Girls" in blk["name"] else "male"] = [r["id"] for r in blk.get("rooms", [])]
hostel_students = {"male": ["student:Aditya.Reddy", "student:Ritwik.Banerjee", "student:Vihaan.Choudhary",
                            "student:Pranav.Kumar", "student:Arjun.Gupta", "student:Nikhil.Pillai"],
                   "female": ["student:Ananya.Iyer", "student:Zara.Khan", "student:Riya.Patel", "student:Simran.Singh",
                              "student:Aisha.Das", "student:Kavya.Sharma"]}
for g, keys in hostel_students.items():
    rooms = room_ids.get(g, [])
    for i, k in enumerate(keys):
        if rooms:
            soft(owner, "POST", f"{ROOT}/{SID}/hostel/rooms/{rooms[i // 2]}/allocations", {"member_id": student_mid[k]})
for k, kind, reason, days in (("student:Aditya.Reddy", "outpass", "Family function in Madurai", 2),
                               ("student:Zara.Khan", "leave", "Cousin's wedding", 4),
                               ("student:Pranav.Kumar", "outpass", "Dental appointment", 1)):
    p = soft(USERS[k], "POST", f"{ROOT}/{SID}/hostel/passes", {
        "kind": kind, "reason": reason, "leaves_at": at(TODAY + timedelta(days=1), 16),
        "returns_at": at(TODAY + timedelta(days=1 + days), 18)})
    if p and k != "student:Pranav.Kumar":
        soft(owner, "POST", f"{ROOT}/{SID}/hostel/passes/{p['id']}/approve", {"note": "Approved; parent informed."})
soft(owner, "POST", f"{ROOT}/{SID}/hostel/visitors",
     {"member_id": student_mid["student:Ananya.Iyer"], "visitor_name": "Lakshmi Iyer", "relation": "Mother",
      "phone": "+919840044444"})

print(" staff leave")
soft(owner, "PUT", f"{ROOT}/{SID}/staff/leave/types", {"academic_year": AY, "types": [
    {"code": "CL", "name": "Casual leave", "annual_quota": 12},
    {"code": "ML", "name": "Medical leave", "annual_quota": 10},
    {"code": "OD", "name": "On duty (conference or training)", "annual_quota": 15}]})
raw = soft(owner, "GET", f"{ROOT}/{SID}/staff/leave/types") or []
types = {t["code"]: t["id"] for t in (raw.get("types", []) if isinstance(raw, dict) else raw)}
for tkey, code, start, end, note, decide in (
        ("t_cs", "CL", date(2026, 11, 10), date(2026, 11, 11), "Family function", "approve"),
        ("t_ece", "ML", date(2026, 11, 24), date(2026, 11, 25), "Viral fever", "approve"),
        ("t_math", "ML", date(2026, 12, 8), date(2026, 12, 9), "Medical check-up", None),
        ("t_mech", "OD", date(2026, 12, 14), date(2026, 12, 15), "Presenting a paper at a conference", None)):
    if code in types:
        req = soft(USERS[tkey], "POST", f"{ROOT}/{SID}/staff/leave",
                   {"type_id": types[code], "starts_on": start.isoformat(), "ends_on": end.isoformat(), "note": note})
        if req and decide:
            soft(owner, "POST", f"{ROOT}/{SID}/staff/leave/{req['id']}/approve", {"note": "Approved."})

print(" calendar")
for grade, (bname, _d, subs, _t) in BATCHES.items():
    for n, (subject, tkey) in enumerate(subs * 2):
        for start, until in ((date(2026, 11, 16), "2026-12-11"), (date(2027, 1, 11), "2027-02-26")):
            d = start + timedelta(days=(n * 2 + grade) % 5)  # classes pause for the End Semester Examination
            soft(owner, "POST", f"{ROOT}/{SID}/pilot/events", {
                "title": f"{subject} - {bname}", "kind": "class", "starts_at": at(d, 9 + (n % 3)),
                "ends_at": at(d, 9 + (n % 3), 50),
                "batch_id": BATCH[grade], "teacher_member_id": teacher_mid[tkey],
                "location": f"Room {chr(65 + grade)}-{201 + n}", "recurrence": "weekly", "repeat_until": until})
for title, kind, d, hh, dur, loc, desc in (
        ("Parent-Teacher Meeting", "meeting", date(2026, 12, 13), 10, 3, "Seminar Hall", "Internal assessment performance discussion."),
        ("Sona Spark Tech Symposium", "event", date(2026, 12, 18), 9, 7, "Main Auditorium", "Project expo and paper presentations."),
        ("Winter Break", "holiday", date(2026, 12, 24), 0, 23, "", "Classes resume on 4 January."),
        ("Campus Placement Drive", "event", date(2027, 1, 12), 9, 8, "Placement Cell", "Recruiters: TCS, Zoho, Bosch."),
        ("Annual Day", "event", date(2027, 1, 22), 16, 3, "Main Auditorium", "Chief guest: the Vice-Chancellor."),
        ("Republic Day", "holiday", date(2027, 1, 26), 0, 23, "", "National holiday.")):
    soft(owner, "POST", f"{ROOT}/{SID}/pilot/events", {
        "title": title, "kind": kind, "starts_at": at(d, hh),
        "ends_at": (datetime(d.year, d.month, d.day, hh, tzinfo=IST) + timedelta(hours=dur)).isoformat(),
        "location": loc, "description": desc})

soft(owner, "POST", f"{ROOT}/{SID}/pilot/announcements", {
    "title": "End Semester Examination timetable released",
    "body": "The End Semester Examinations begin on Monday 14 December. Hall tickets are available on the portal; "
            "students with dues must clear them with the accounts office before 10 December."})
soft(owner, "POST", f"{ROOT}/{SID}/pilot/announcements", {
    "title": "Winter break and re-opening",
    "body": "The campus will be closed from 24 December to 3 January. Classes resume on Monday 4 January. "
            "Hostel students should return by 6 pm on 3 January."})
soft(USERS["t_cs"], "POST", f"{ROOT}/{SID}/pilot/announcements", {
    "title": "DBMS mini-project demo schedule",
    "body": "Project demos run on 10 and 11 December in Lab 3. Each team gets 10 minutes; bring the report and source code.",
    "batch_id": BATCH[1]})
soft(USERS["t_math"], "POST", f"{ROOT}/{SID}/pilot/announcements", {
    "title": "Engineering Mathematics: assignment 3 due",
    "body": "Submit assignment 3 (Chapters 5 and 6) by 11 December. Late submissions lose five marks.",
    "batch_id": BATCH[3]})

soft(owner, "POST", f"{ROOT}/{SID}/pilot/goals", {"title": "Score a CGPA of 8.5 this semester", "target_date": "2026-12-31",
     "member_id": student_mid["student:Diya.Menon"]})
soft(USERS["t_cs"], "POST", f"{ROOT}/{SID}/pilot/goals", {"title": "Finish the DBMS mini-project", "target_date": "2026-12-10",
     "member_id": student_mid["student:Ananya.Iyer"]})
soft(USERS["t_math"], "POST", f"{ROOT}/{SID}/pilot/goals", {
    "title": "Close the Discrete Mathematics gap before the End Semester exam", "target_date": "2026-12-12",
    "member_id": student_mid["student:Aarav.Menon"]})

COMMENTS = ["A consistent and curious learner who participates actively.",
            "Has shown steady improvement; encourage regular lab practice.",
            "Capable of more; needs to focus during revision.",
            "Excellent attitude and leadership in project work."]
for k, mid in student_mid.items():
    soft(owner, "PUT", f"{ROOT}/{SID}/pilot/report-cards/{mid}/comment",
         {"term_id": T1, "overall_comment": rng.choice(COMMENTS)})

for title, grade, who, body in (
        ("Data Structures lab manual", 1, "t_cs", "Lab 1: Arrays and linked lists\nLab 2: Stacks and queues\nLab 3: Trees\nLab 4: Graph traversal\n"),
        ("Engineering Mathematics problem set", 3, "t_math", "Set 5\n1. Evaluate the Jacobian of (x,y)->(u,v)\n2. Solve y'' + 4y = 0\n3. Find eigenvalues of [[2,1],[1,2]]\n"),
        ("College handbook 2026-27", None, "owner", "Sona College of Technology handbook\nWorking hours 8:30 am to 4:30 pm\nAttendance rule: minimum 75 percent\n")):
    act(USERS[who])
    r = client.post(f"{ROOT}/{SID}/resources", data={"title": title, **({"batch_id": str(BATCH[grade])} if grade else {})},
                    files={"file": ("notes.txt", body.encode(), "text/plain")})
    if r.status_code >= 400:
        print("  note: resource", r.status_code, r.text[:100])

print(" learning")
LESSONS = {
    "Linear Algebra Foundations": ("Vectors, matrices and eigenvalues for first-year engineers.", BATCH[3], [
        ("Vectors and matrices", "A matrix is a rectangular array of numbers; it represents a linear transformation."),
        ("Determinants and inverses", "A square matrix is invertible exactly when its determinant is not zero."),
        ("Eigenvalues and eigenvectors", "Solve det(A - lambda I) = 0 to find the eigenvalues.")]),
    "Placement Preparation Basics": ("Aptitude, resume and interview habits.", None, [
        ("Building a one-page resume", "Lead with projects and skills; keep it to one page with measurable results."),
        ("Aptitude practice plan", "Practise 20 questions daily: quantitative, logical, then verbal."),
        ("Interview day checklist", "Resume copies, ID, laptop charger; arrive 30 minutes early.")]),
}
LC = {}
for title, (summary, batch_id, lessons) in LESSONS.items():
    body = {"title": title, "summary": summary}
    if batch_id:
        body["batch_id"] = batch_id
    c = call(USERS["t_math"], "POST", f"{ROOT}/{SID}/learning-courses", body)
    LC[title] = c
    for lt, lb in lessons:
        call(USERS["t_math"], "POST", f"{ROOT}/{SID}/learning-courses/{c['id']}/lessons", {"title": lt, "body": lb})
    soft(USERS["t_math"], "PUT", f"{ROOT}/{SID}/learning-courses/{c['id']}/publish", {"published": True})
for title, c in LC.items():
    detail = soft(USERS["t_math"], "GET", f"{ROOT}/{SID}/learning-courses/{c['id']}") or {}
    lessons = detail.get("content", [])
    pool = by_grade[3] if title == "Linear Algebra Foundations" else list(student_mid)[:8]
    for k in pool:
        for lesson in lessons[: rng.randint(1, len(lessons))]:
            soft(USERS[k], "PUT", f"{ROOT}/{SID}/learning-courses/{c['id']}/lessons/{lesson['id']}/complete")

print(" admissions")
progs, intakes = {}, {}
for name, code, level, months, cap in (("B.E. Computer Science and Engineering", "BECSE-27", "undergraduate", 48, 120),
                                       ("B.E. Mechanical Engineering", "BEME-27", "undergraduate", 48, 60),
                                       ("M.E. VLSI Design", "MEVLSI-27", "postgraduate", 24, 18)):
    p = call(owner, "POST", f"{ROOT}/{SID}/admissions/programs",
             {"name": name, "code": code, "level": level, "department": "Admissions", "duration_months": months,
              "status": "active"})
    progs[code] = p
    intakes[code] = call(owner, "POST", f"{ROOT}/{SID}/admissions/intakes", {
        "program_id": p["id"], "name": f"{name} - 2027 intake", "academic_year": "2027-2028",
        "starts_on": "2027-08-02", "closes_on": "2027-06-30", "capacity": cap, "status": "open"})
APPS = [("Advik Rao", "BECSE-27", "submitted"), ("Myra Kapoor", "BECSE-27", "screening"), ("Kabir Malhotra", "BECSE-27", "documents"),
        ("Anvi Shah", "BECSE-27", "interview"), ("Reyansh Gowda", "BECSE-27", "offered"), ("Navya Bhat", "BEME-27", "waitlisted"),
        ("Samar Ali", "BEME-27", "submitted"), ("Trisha Menon", "MEVLSI-27", "interview"), ("Dhruv Jain", "MEVLSI-27", "decision"),
        ("Pooja Hegde", "BEME-27", "screening")]
ORDER = ["submitted", "screening", "documents", "assessment", "interview", "decision", "offered"]
for i, (name, code, stage) in enumerate(APPS):
    app_ = call(USERS["registrar"], "POST", f"{ROOT}/{SID}/admissions/applications", {
        "full_name": name, "email": f"{slug(name)}@guardian-demo.example.com", "phone": f"+9198400{50000 + i}",
        "program_id": progs[code]["id"], "intake_id": intakes[code]["id"],
        "date_of_birth": f"{2009 if code != 'MEVLSI-27' else 2003}-0{(i % 9) + 1}-1{i % 9}",
        "address": "Salem, Tamil Nadu",
        "prior_institution": rng.choice(["Velammal Matriculation HSS", "PSG Polytechnic", "Kendriya Vidyalaya Salem"]),
        "source": rng.choice(["website", "walk-in", "referral", "education fair"])})
    version = app_.get("version", 1)
    path = ORDER[: ORDER.index(stage) + 1] if stage in ORDER else ["submitted", "screening", "decision", "waitlisted"]
    for st in path:
        got = soft(USERS["registrar"], "PATCH", f"{ROOT}/{SID}/admissions/applications/{app_['id']}/stage",
                   {"stage": st, "reason": "Seats full; place on the waiting list." if st == "waitlisted" else "",
                    "expected_version": version})
        if got is None:
            break
        version = got.get("version", version + 1)

for title in ("Follow up on overdue Instalment 2 fees", "Approve the Mathematics department leave (8-9 Dec)",
              "Confirm Annual Day chief guest"):
    soft(owner, "POST", f"{ROOT}/{SID}/today/actions", {"title": title})
soft(owner, "POST", f"{ROOT}/{SID}/plan-requests",
     {"plan": "campus", "note": "Intake is growing past 100 members; we need the Campus plan before the new semester."})

# ------------------------------------------------------------ notes file
app.dependency_overrides.clear()
path = "/tmp/campus_demo_credentials.txt"
with open(path, "w") as f:
    f.write("Standing logins keep their own passwords (not changed):\n")
    for label, email in (("Campus Superadmin", SUPERADMIN_EMAIL), ("Camp-Admin (Owner)", OWNER_EMAIL),
                         ("Camp-Teacher", TEACHER_EMAIL), ("Camp-Parent", PARENT_EMAIL), ("Camp-Student", STUDENT_EMAIL)):
        f.write(f"  {label}: {email}\n")
    f.write(f"Extra demo accounts (@{DEMO}) share this password: {PASSWORD}\n")
os.chmod(path, 0o600)
print(f"done: {len(USERS)} accounts in campus {CID}; notes written to {path}")
