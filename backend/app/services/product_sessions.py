"""Per-product refresh cookie, refresh and sign-out, so ending one session leaves the other."""
from datetime import timedelta

from fastapi import HTTPException, Request, Response
from sqlalchemy.orm import Session

from app.core import security
from app.models.user import User
from app.routers import auth as legacy
from app.services import product_scope as scope

COOKIES = {scope.CAMPUS: "sileos_campus_refresh", scope.LMS: "sileos_lms_refresh"}
NAMES = {scope.CAMPUS: "Campus OS", scope.LMS: "SashaLMS"}


def set_session(product: str):
    """A cookie setter for `product`. SashaLMS also keeps the older cross-subdomain cookie."""
    def apply(response: Response, request: Request, refresh_token: str) -> None:
        response.set_cookie(
            key=COOKIES[product], value=refresh_token, path="/api/v1/auth", httponly=True,
            samesite="lax", secure=request.url.scheme == "https" or bool(legacy._shared_cookie_domain(request)),
            max_age=security.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        )
        if product == scope.LMS:
            legacy._set_shared_session(response, request, refresh_token)
    return apply


def wrong_portal(db: Session, user: User, product: str) -> HTTPException:
    other = scope.LMS if product == scope.CAMPUS else scope.CAMPUS
    if scope.membership(db, user, other):
        return HTTPException(403, {
            "code": "WRONG_PORTAL", "suggestedPortal": other,
            "message": f"This account is registered for {NAMES[other]}.",
        })
    return HTTPException(403, {"code": "NO_PORTAL_ACCESS", "message": f"This account has no {NAMES[product]} access."})


def admit(db: Session, user: User, product: str) -> scope.Membership:
    found = scope.membership(db, user, product)
    if not found:
        raise wrong_portal(db, user, product)
    scope.record(db, user, found)
    return found


def _supplied(request: Request, product: str, token):
    token = token or request.cookies.get(COOKIES[product])
    if not token and product == scope.LMS:
        token = request.cookies.get(legacy._SSO_REFRESH_COOKIE)
    return token


def _read(token) -> dict:
    try:
        claims = security.verify_token(token, expected_type="refresh")
    except Exception:
        raise HTTPException(401, "Invalid refresh token") from None
    if security.is_session_revoked(claims):
        raise HTTPException(401, "Session revoked")
    return claims


def refresh(db: Session, request: Request, response: Response, product: str, token) -> dict:
    """New access token for this product. A token from before the split is upgraded in place."""
    supplied = _supplied(request, product, token)
    if not supplied:
        raise HTTPException(401, "Refresh token required")
    claims = _read(supplied)
    if claims.get("product") not in (None, product):
        raise HTTPException(403, {"code": "WRONG_PRODUCT_SCOPE", "message": f"Not a {NAMES[product]} session."})
    user = db.get(User, int(claims.get("sub") or 0))
    if not user or not user.is_active:
        raise HTTPException(401, "User not found")
    found = admit(db, user, product)
    data = {"sub": str(user.id), **scope.claims(found)}
    if not claims.get("product"):
        if product == scope.CAMPUS:
            # A Google sign-in on the Campus page leaves an unscoped shared cookie behind.
            legacy._clear_shared_session(response, request)
        supplied = security.create_refresh_token(data)
    access = security.create_access_token(data, timedelta(minutes=security.ACCESS_TOKEN_EXPIRE_MINUTES))
    set_session(product)(response, request, supplied)
    db.commit()
    return {
        "access_token": access, "refresh_token": supplied, "token_type": "bearer",
        "expires_in": security.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "user": {"id": user.id, "email": user.user_email, "login": user.user_login,
                 "display_name": user.display_name, "role": user.role},
    }


def logout(request: Request, response: Response, product: str, token) -> dict:
    """End this product's session only; the other product stays signed in."""
    response.delete_cookie(COOKIES[product], path="/api/v1/auth")
    if product == scope.LMS:
        legacy._clear_shared_session(response, request)
    claims = None
    header = request.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        access = header[7:].strip()
        try:
            claims = security.verify_token(access, expected_type=["access", "impersonation_access"])
        except Exception:
            claims = None
        if claims and claims.get("product") in (None, product):
            security.revoke_access_token(access)
    if claims is None and (supplied := _supplied(request, product, token)):
        try:
            claims = security.verify_token(supplied, expected_type="refresh")
        except Exception:
            claims = None
    # Ending a "view as" session drops only that token.
    if claims and claims.get("product") in (None, product) and claims.get("type") != "impersonation_access":
        security.revoke_all_user_sessions(int(claims["sub"]), product)
    return {"message": "Logged out successfully"}
