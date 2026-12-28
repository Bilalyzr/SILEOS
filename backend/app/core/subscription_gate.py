"""Enforces the subscription on every Campus request, by path, so no handler can forget to.

* A suspended campus is locked for everyone on it. The SILEOS Superadmin is never locked.
* A module that is not paid for answers 403 on all its routes.
* The Superadmin does not run a campus's daily work: only the routes needed to set a campus up stay open to them.
Payment confirmations (webhooks and verify calls) stay open so money already taken is never lost.
"""
import logging
import re

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from app.core.database import get_db
from app.core.governance_roles import is_superadmin_role

logger = logging.getLogger(__name__)
ONLINE_CONFIRM = re.compile(r"/fees/online-orders/\d+/verify/?$")  # a student confirming money the gateway already took
CAMPUS_PATH = re.compile(r"^/api/v1/institutions/(\d+)(/.*)?$")
PARENT_PATH = re.compile(r"^/api/v1/parents?(/|$)")
# What the platform owner may touch inside a campus: its record, its people's accounts and its billing.
OWNER_OPEN = re.compile(r"^/?$|^/(accounts|members|invitations|impersonate|audit|billing|plan-requests|control-plane|branding)(/|$)|^/admin/profile(/|$)")
MODULES = {
    "HOSTEL": re.compile(r"(^|/)hostel(/|$|-)"),
    "TRANSPORT": re.compile(r"(^|/)transport(/|$|-)"),
    "FINANCE": re.compile(r"(^|/)(finance|fees)(/|$|-)"),
    "EXAMS": re.compile(r"(^|/)(exams?|exam-cycles|exam-papers|exam-slots|marks-sheets|grading-scale|grading-policy|invigilators|invigilation"
                        r"|results|hall-tickets?|report-cards|reevaluations|reevaluation-requests)(/|$)"),
    "LIBRARY": re.compile(r"(^|/)library(/|$|-)"),
    # ONLINE_PAYMENTS is left to the payment service: it refuses new orders and still settles ones already started
    "ADMISSIONS": re.compile(r"(^|/)admissions(/|$)"),
    "NOTICES": re.compile(r"(^|/)(notices|announcements|notice-files)(/|$)"),
}


def _lookup(app, claims, institution_id, rest):
    from app.models.institution import InstitutionMember
    from app.models.user import User
    from app.services import subscription

    gen = app.dependency_overrides.get(get_db, get_db)()
    db = next(gen)
    try:
        user = db.get(User, int(claims.get("sub") or 0))
        if not user:
            return None  # the route answers 401 itself
        if is_superadmin_role(user.role):
            return None if institution_id is None or OWNER_OPEN.search(rest) else {"ownerOnly": True}
        viewer = db.get(User, int(claims["impersonated_by"])) if claims.get("impersonated_by") else None
        if institution_id is None:  # parent portal: locked only when every campus they belong to is
            ids = [i for (i,) in db.query(InstitutionMember.institution_id).filter_by(user_id=user.id, status="active")]
            locked = bool(ids) and all(subscription.status_of(db, i) in subscription.LOCKED_STATUSES for i in ids)
            return {"suspended": True} if locked else None
        if not db.query(InstitutionMember.id).filter_by(institution_id=institution_id, user_id=user.id).first():
            return None  # not their campus: the route refuses, without saying anything about its subscription
        if subscription.status_of(db, institution_id) in subscription.LOCKED_STATUSES and not (viewer and is_superadmin_role(viewer.role)):
            return {"suspended": True}
        off = subscription.disabled_modules(db, institution_id)
        hit = next((key for key in off if key in MODULES and MODULES[key].search(rest)), None)
        return {"module": hit} if hit else None
    finally:
        gen.close()


def _refuse(detail, **extra):
    return JSONResponse(status_code=403, headers={"Cache-Control": "no-store"}, content={"detail": detail, **extra})


async def subscription_middleware(request: Request, call_next):
    path = request.url.path
    campus = CAMPUS_PATH.match(path)
    if request.method == "OPTIONS" or "/webhook" in path or ONLINE_CONFIRM.search(path) or not (campus or PARENT_PATH.match(path)):
        return await call_next(request)
    header = request.headers.get("authorization", "")
    if not header.lower().startswith("bearer "):
        return await call_next(request)
    from app.core.maintenance import _claims

    claims = _claims(header[7:])
    if not claims:
        return await call_next(request)
    institution_id = int(campus.group(1)) if campus else None
    rest = (campus.group(2) or "") if campus else ""
    try:
        verdict = await run_in_threadpool(_lookup, request.app, claims, institution_id, rest)
    except Exception:  # noqa: BLE001 - an unreadable subscription must not take the campus down
        logger.exception("Could not read the subscription")
        verdict = None
    if not verdict:
        return await call_next(request)
    if verdict.get("suspended"):
        return _refuse("This campus's SILEOS subscription is suspended. Contact SILEOS to restore it.", subscriptionSuspended=True)
    if verdict.get("module"):
        label = verdict["module"].replace("_", " ").title()
        return _refuse(f"{label} is not part of this campus's subscription — contact SILEOS to add it.", moduleDisabled=verdict["module"])
    return _refuse("Daily campus work belongs to the campus admin.", platformOwnerOnly=True)
