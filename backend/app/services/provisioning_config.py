"""What the creation wizard offers: plan presets, regional choices, grading scales and fee heads."""
from datetime import date, timedelta

from app.schemas.campus_governance import MODULE_KEYS
from app.services.institution_service import LIMITS

TIERS = ("STARTER", "GROWTH", "ENTERPRISE")
TIER_PLAN = {"STARTER": "starter", "GROWTH": "campus", "ENTERPRISE": "enterprise"}
QUOTA_KEYS = ("maxStudents", "maxStaff", "maxMembers", "maxBatches", "maxCourses", "maxStorageGb", "maxMonthlySms", "maxCampuses")
COLUMNS = dict(zip(QUOTA_KEYS, ("max_students", "max_staff", "max_members", "max_batches", "max_courses", "max_storage_gb",
                                "max_monthly_sms", "max_campuses")))


def _quota(students, staff, members, batches, courses, storage, sms, campuses):
    return dict(zip(QUOTA_KEYS, (students, staff, members, batches, courses, storage, sms, campuses)))


PRESETS = {
    "TRIAL": _quota(50, 10, 100, 10, 20, 5, 500, 1),
    "STARTER": _quota(80, 15, 100, 10, 20, 5, 1000, 1),
    "GROWTH": _quota(800, 100, 1000, 100, 200, 50, 10_000, 3),
    "ENTERPRISE": _quota(8000, 1000, 10_000, 1000, 2000, 500, 100_000, 20),
}
PRESETS["CUSTOM"] = dict(PRESETS["STARTER"])
# Modules a preset leaves switched off.
PRESET_OFF = {"TRIAL": ("ONLINE_PAYMENTS",), "STARTER": ("HOSTEL", "TRANSPORT", "ONLINE_PAYMENTS")}
TIMEZONES = ("Asia/Kolkata", "UTC", "Europe/London", "America/New_York", "Asia/Dubai", "Asia/Singapore")
CURRENCIES = ("INR", "USD", "EUR", "GBP", "AED", "SGD")
# (grade, from %, to %, grade point, pass)
GRADING = {
    "PERCENTAGE": (("A+", 90, 100, 10), ("A", 80, 89.99, 9), ("B", 70, 79.99, 8), ("C", 60, 69.99, 7), ("D", 50, 59.99, 6),
                   ("E", 40, 49.99, 5), ("F", 0, 39.99, 0)),
    "CGPA_10": (("O", 90, 100, 10), ("A+", 80, 89.99, 9), ("A", 70, 79.99, 8), ("B+", 60, 69.99, 7), ("B", 50, 59.99, 6),
                ("P", 40, 49.99, 5), ("F", 0, 39.99, 0)),
    "LETTER": (("A", 85, 100, 4), ("B", 70, 84.99, 3), ("C", 55, 69.99, 2), ("D", 40, 54.99, 1), ("F", 0, 39.99, 0)),
}
FEE_HEADS = (("TUITION", "Tuition fee", "TUITION", True), ("ADMISSION", "Admission fee", "ADMISSION", False),
             ("EXAM", "Examination fee", "EXAM", True), ("LIBRARY", "Library fee", "LIBRARY", True))


def preset_modules(preset) -> dict:
    return {key: key not in PRESET_OFF.get(preset, ()) for key in MODULE_KEYS}


def covering_tier(quotas) -> str:
    """The smallest tier whose own member, batch and course limits already fit these quotas."""
    for tier in TIERS:
        limits = LIMITS[TIER_PLAN[tier]]
        if all(quotas[f"max{key.title()}"] <= limits[key] for key in limits):
            return tier
    return "ENTERPRISE"


def is_customized(row) -> bool:
    """Whether this campus's quotas differ from the preset it was sold as."""
    preset = row.plan_preset or row.tier or "STARTER"
    if preset == "CUSTOM":
        return True
    base = PRESETS[preset]
    return any(getattr(row, column) not in (None, base[key]) for key, column in COLUMNS.items())


def default_year(today=None) -> dict:
    """June to May, the Indian academic year."""
    today = today or date.today()
    first = today.year if today.month >= 6 else today.year - 1
    return {"label": f"{first}-{(first + 1) % 100:02d}", "startDate": date(first, 6, 1).isoformat(),
            "endDate": date(first + 1, 5, 31).isoformat()}


def terms(name_structure, year_label, start: date, end: date):
    """The academic year split into its terms, the first of which is seeded."""
    parts = {"ANNUAL": 1, "SEMESTER": 2, "TRIMESTER": 3}[name_structure]
    name = f"Year {year_label}" if parts == 1 else ("Semester 1" if parts == 2 else "Term 1")
    return name, start, start + timedelta(days=(end - start).days // parts)
