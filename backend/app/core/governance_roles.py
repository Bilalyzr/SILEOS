"""One spelling rule for the Superadmin role (mirrors frontend config/roles.ts)."""
import re

CAMPUS_SUPERADMIN_ROLES = ("camp_superadmin", "camp_super_admin", "campus_superadmin", "super_admin", "superadmin")


def normalize_role(role) -> str:
    return re.sub(r"[\s-]+", "_", str(role or "").strip().lower())


def is_superadmin_role(role) -> bool:
    return normalize_role(role) in CAMPUS_SUPERADMIN_ROLES
