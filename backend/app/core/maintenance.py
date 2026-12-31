"""Maintenance mode and session tracking, applied to every /api request.

While maintenance is on, everyone but the Superadmin gets 503 {maintenance, message, estimatedReturnAt}. Sign-in, the
health probes, the governance routes, internal workers and payment webhooks stay open, so the Superadmin can never be
locked out and no payment confirmation is lost.
"""
import hashlib
import logging
import time
from datetime import datetime, timezone

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from app.core.database import get_db
from app.core.governance_roles import is_superadmin_role

logger = logging.getLogger(__name__)
CACHE_SECONDS = 5  # each worker notices a toggle within this
TOUCH_SECONDS = 60
OPEN_PREFIXES = (
    "/api/health", "/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/auth/me", "/api/v1/auth/logout", "/api/v1/auth/2fa",
    *(f"/api/v1/auth/{product}/{step}" for product in ("campus", "lms") for step in ("login", "refresh", "logout")),
    "/api/v1/documents/verify/", "/api/v1/auth/session", "/api/v1/superadmin", "/api/v1/administration", "/api/v1/internal/", "/api/v1/admin/impersonate/end",
)
_cache = {"at": 0.0, "state": None}
_touched: dict[str, float] = {}
_pending: dict[str, int] = {}  # requests seen since the session was last written


def reset_cache() -> None:
    _cache.update(at=0.0, state=None)
    _touched.clear()
    _pending.clear()


def _count(db, user_id, requests):
    """Adds to today's row. Two workers may insert together; the loser adds to the winner's row."""
    from sqlalchemy.exc import IntegrityError

    from app.models.campus_governance import GovDailyActivity

    today = datetime.now(timezone.utc).date()
    for _ in range(2):
        where = db.query(GovDailyActivity).filter_by(day=today, user_id=user_id)
        if not where.update({GovDailyActivity.requests: GovDailyActivity.requests + requests}, synchronize_session=False):
            db.add(GovDailyActivity(day=today, user_id=user_id, requests=requests))
        try:
            db.commit()
            return
        except IntegrityError:
            db.rollback()


def _session(app):
    """The request database, honouring the override tests install."""
    return app.dependency_overrides.get(get_db, get_db)()


def _read_state(app):
    from app.models.campus_governance import GovSecurityPolicy

    gen = _session(app)
    db = next(gen)
    try:
        row = db.get(GovSecurityPolicy, 1)
        if not row or not row.maintenance_enabled:
            return {"enabled": False}
        eta = row.estimated_return_at
        return {"enabled": True, "message": row.maintenance_message or "Campus OS is under maintenance.",
                "estimatedReturnAt": (eta.replace(tzinfo=eta.tzinfo or timezone.utc)).isoformat() if eta else None}
    finally:
        gen.close()


async def state(app):
    if _cache["state"] is None or time.monotonic() - _cache["at"] > CACHE_SECONDS:
        try:
            _cache["state"] = await run_in_threadpool(_read_state, app)
        except Exception:  # noqa: BLE001 - an unreadable flag must not take the platform down
            logger.exception("Could not read maintenance state")
            _cache["state"] = {"enabled": False}
        _cache["at"] = time.monotonic()
    return _cache["state"]


def _claims(token: str):
    from app.core.security import verify_token

    try:
        return verify_token(token, expected_type=["access", "impersonation_access"])
    except Exception:  # noqa: BLE001
        return None


def client_ip(request: Request) -> str:
    return (request.headers.get("cf-connecting-ip") or request.headers.get("x-real-ip") or (request.client.host if request.client else "") or "")[:64]


def _superadmin_and_touch(app, token, claims, ip, agent, touch, requests=0):
    from app.models.campus_governance import GovUserSession
    from app.models.user import User

    gen = _session(app)
    db = next(gen)
    try:
        user = db.get(User, int(claims.get("sub") or 0))
        actor = db.get(User, int(claims["impersonated_by"])) if claims.get("impersonated_by") else user
        is_super = bool(actor and actor.is_active and is_superadmin_role(actor.role))
        if touch and user and user.is_active and not claims.get("impersonated_by"):
            sid = hashlib.sha256(token.encode()).hexdigest()
            row = db.get(GovUserSession, sid)
            if not row:
                row = GovUserSession(session_id=sid, user_id=user.id)
                db.add(row)
            row.ip_address, row.user_agent, row.last_active_at = ip, agent[:300], datetime.now(timezone.utc)
            db.commit()
            _count(db, user.id, max(requests, 1))
        return is_super
    finally:
        gen.close()


async def governance_middleware(request: Request, call_next):
    from app.services.governance_audit import request_ip

    path = request.url.path
    if not path.startswith("/api/") or request.method == "OPTIONS":
        return await call_next(request)
    ip = client_ip(request)
    request_ip.set(ip)
    current = await state(request.app)
    header = request.headers.get("authorization", "")
    token = header[7:] if header.lower().startswith("bearer ") else ""
    claims = _claims(token) if token else None
    is_super = False
    if claims:
        key = hashlib.sha256(token.encode()).hexdigest()
        if len(_pending) > 5000:
            _pending.clear()
        _pending[key] = _pending.get(key, 0) + 1
        touch = time.monotonic() - _touched.get(key, -TOUCH_SECONDS) >= TOUCH_SECONDS
        if touch or current["enabled"]:
            if len(_touched) > 5000:
                _touched.clear()
            try:
                is_super = await run_in_threadpool(_superadmin_and_touch, request.app, token, claims, ip,
                                                   request.headers.get("user-agent", ""), touch,
                                                   _pending.pop(key, 0) if touch else 0)
                _touched[key] = time.monotonic() if touch else _touched.get(key, 0.0)
            except Exception:  # noqa: BLE001 - tracking must never fail a request
                logger.exception("Session tracking failed")
    if current["enabled"] and not is_super and not path.startswith(OPEN_PREFIXES) and "/webhook" not in path:
        return JSONResponse(status_code=503, headers={"Retry-After": "300", "Cache-Control": "no-store"},
                            content={"maintenance": True, "message": current["message"], "estimatedReturnAt": current["estimatedReturnAt"],
                                     "detail": current["message"]})
    return await call_next(request)
