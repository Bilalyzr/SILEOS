"""The two sign-in pipelines: /auth/campus/* and /auth/lms/*."""
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security_middleware import client_ip_of
from app.core import login_throttle
from app.models.institution import Institution, InstitutionMember
from app.routers import auth as legacy
from app.schemas.auth import LoginRequest, RegisterRequest
from app.schemas.product_auth import CampusLoginRequest, CampusSignupRequest, SessionRequest
from app.services import campus_invites, product_sessions as sessions
from app.services import product_scope as scope

campus = APIRouter()
lms = APIRouter()


def _sign_in(body: LoginRequest, request: Request, response: Response, db: Session, product: str, slug=None) -> Any:
    def admit(user):
        found = sessions.admit(db, user, product)
        if slug and user.role != "camp_superadmin":
            inst = db.query(Institution).filter_by(slug=slug.strip().lower()).first()
            member = inst and db.query(InstitutionMember).filter_by(
                institution_id=inst.id, user_id=user.id, status="active").first()
            if not member:
                raise HTTPException(403, {"code": "WRONG_INSTITUTION",
                                          "message": "This account is not part of that institution."})
            found = found._replace(role=member.role, institution_id=inst.id)
        return scope.claims(found), sessions.set_session(product)

    return legacy.sign_in(body, request, response, db, admit)


@campus.post("/login")
def campus_login(body: CampusLoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    return _sign_in(body, request, response, db, scope.CAMPUS, body.institution_slug)


@lms.post("/login")
def lms_login(body: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    return _sign_in(body, request, response, db, scope.LMS)


@lms.post("/signup")
async def lms_signup(body: RegisterRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """Self-service learner or instructor registration. Gives no Campus OS access."""
    return await legacy.register(body, background_tasks, db)


@campus.post("/signup", status_code=201)
def campus_signup(body: CampusSignupRequest, request: Request, db: Session = Depends(get_db)):
    """Invitation only: there is no open Campus sign-up."""
    ip = client_ip_of(request)
    login_throttle.check(ip, "campus-signup")
    try:
        user = campus_invites.accept_new_account(db, body.token, body.full_name, body.password)
    except HTTPException:
        login_throttle.record_failure(ip, "campus-signup")
        raise
    return {"email": user.user_email, "message": "Account created. Sign in to continue."}


def _session_routes(router: APIRouter, product: str) -> None:
    @router.post("/refresh")
    def refresh(body: SessionRequest, request: Request, response: Response, db: Session = Depends(get_db)):
        return sessions.refresh(db, request, response, product, body.refresh_token)

    @router.post("/logout")
    def logout(body: SessionRequest, request: Request, response: Response):
        return sessions.logout(request, response, product, body.refresh_token)


_session_routes(campus, scope.CAMPUS)
_session_routes(lms, scope.LMS)
