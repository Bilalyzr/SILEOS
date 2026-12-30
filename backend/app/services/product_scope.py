"""Product memberships, product token claims and the API paths each product owns."""
from datetime import datetime, timezone
from typing import NamedTuple, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.institution import InstitutionInvite, InstitutionMember
from app.models.product_membership import ProductMembership
from app.models.user import User

CAMPUS = "CAMPUS_OS"
LMS = "SASHALMS"
PRODUCTS = (CAMPUS, LMS)

# Only these are split. Everything else (auth, users, uploads, live, courses, labs...) serves both.
# /campus-growth is left shared: platform admins manage its sales leads there.
CAMPUS_PREFIXES = ("institutions", "parent", "administration", "access")
LMS_PREFIXES = (
    "checkout", "orders", "memberships", "bundles", "wishlist", "coupons",
    "internships", "candidates", "companies", "cohorts", "spoc",
)


class Membership(NamedTuple):
    product: str
    role: str
    institution_id: Optional[int]
    status: str  # ACTIVE | INVITED | SUSPENDED


def is_campus_role(role: Optional[str]) -> bool:
    return (role or "").startswith("camp_")


def derive(db: Session, user: User, product: str) -> Optional[Membership]:
    """What the account's existing role and institution records already entitle it to."""
    if product == LMS:
        return None if is_campus_role(user.role) else Membership(LMS, user.role or "student", None, "ACTIVE")
    member = (
        db.query(InstitutionMember)
        .filter_by(user_id=user.id, status="active")
        .order_by(InstitutionMember.id)
        .first()
    )
    if is_campus_role(user.role):
        role = user.role[len("camp_"):]
        return Membership(CAMPUS, member.role if member else role, member.institution_id if member else None, "ACTIVE")
    if member:
        return Membership(CAMPUS, member.role, member.institution_id, "ACTIVE")
    invite = (
        db.query(InstitutionInvite)
        .filter(
            func.lower(InstitutionInvite.email) == (user.user_email or "").lower(),
            InstitutionInvite.status == "pending",
            InstitutionInvite.expires_at > datetime.now(timezone.utc),
        )
        .first()
    )
    return Membership(CAMPUS, invite.role, invite.institution_id, "INVITED") if invite else None


def membership(db: Session, user: User, product: str) -> Optional[Membership]:
    """The account's usable membership of `product`, or None. A SUSPENDED row always wins."""
    row = db.query(ProductMembership).filter_by(user_id=user.id, product=product).first()
    if row and row.status == "SUSPENDED":
        return None
    found = derive(db, user, product)
    if found:
        return found
    return Membership(product, row.role, row.institution_id, row.status) if row else None


def record(db: Session, user: User, found: Membership) -> bool:
    """Keep the stored row in step with what was resolved. Idempotent; True when it changed."""
    row = db.query(ProductMembership).filter_by(user_id=user.id, product=found.product).first()
    if row is None:
        row = ProductMembership(user_id=user.id, product=found.product)
        db.add(row)
    elif (row.role, row.institution_id, row.status) == (found.role, found.institution_id, found.status):
        return False
    row.role, row.institution_id, row.status = found.role, found.institution_id, found.status
    return True


def claims(found: Membership) -> dict:
    return {"product": found.product, "role": found.role, "institution_id": found.institution_id}


def impersonation_claims(target: User, actor: User) -> dict:
    """A "view as" token stays in the product of the person being viewed."""
    actor_product = getattr(actor, "_product", None)
    if is_campus_role(target.role):
        return {"product": CAMPUS}
    return {"product": actor_product} if actor_product else {}


def required_product(path: str) -> Optional[str]:
    parts = path.split("/")  # "", "api", "v1", <prefix>, ...
    if len(parts) < 4 or parts[1] != "api":
        return None
    if parts[3] in CAMPUS_PREFIXES:
        return CAMPUS
    return LMS if parts[3] in LMS_PREFIXES else None


def out_of_scope(token_claims: dict, path: str) -> bool:
    """True when a product-scoped token is presented to the other product's API.

    Tokens without a product (issued before the split, or by the legacy /auth/login that the
    mobile app still uses) keep their previous reach; role guards apply to them as before.
    """
    product, needed = token_claims.get("product"), required_product(path)
    return bool(product and needed and product != needed)
