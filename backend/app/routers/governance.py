"""Superadmin-only platform controls: /api/v1/superadmin/* and the platform-wide /api/v1/administration/* routes.

The guard is on each router, so a route added here cannot be left open. The LMS routes already under
/api/v1/superadmin live in routers/superadmin.py and keep their own guard.
"""
import hashlib
from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.governance_roles import is_superadmin_role
from app.schemas.campus_governance import FeatureFlagIn, MaintenanceIn, OverrideIn, PlanIn, SecurityPolicyIn
from app.services import governance, governance_dashboard, governance_lookups, governance_snapshots, people_access
from app.services.auth_service import AuthService


def require_governance(user=Depends(AuthService.get_current_active_user)):
    if not is_superadmin_role(user.role) or getattr(user, "_impersonated_by", None) is not None:
        raise HTTPException(403, "Only the Campus Superadmin can open this.")
    return user


superadmin = APIRouter(dependencies=[Depends(require_governance)])
administration = APIRouter(dependencies=[Depends(require_governance)])
Actor = Depends(require_governance)
Db = Depends(get_db)
Inst = Query(default=None, alias="institutionId", gt=0)


def _sid(request: Request) -> str:
    return hashlib.sha256(request.headers.get("authorization", "")[7:].encode()).hexdigest()


# ------------------------------------------------------------ /superadmin
@superadmin.get("/dashboard")
def dashboard(period: Literal["24h", "7d", "30d", "fy"] = Query(default="30d", alias="range"), db: Session = Db):
    return governance_dashboard.build(db, period)


@superadmin.get("/overrides")
def overrides(db: Session = Db):
    return governance.overrides(db)


@superadmin.post("/overrides", status_code=201)
def execute_override(data: OverrideIn, db: Session = Db, user=Actor):
    return governance.execute_override(db, user, data)


@superadmin.get("/audit-logs")
def audit_logs(module: Optional[str] = None, severity: Optional[str] = None, limit: int = Query(default=100, ge=1, le=500),
               offset: int = Query(default=0, ge=0), q: str = Query(default="", max_length=80), start: Optional[date] = None,
               end: Optional[date] = None, db: Session = Db):
    return governance_lookups.audit_page(db, limit, offset, q=q, module=module, severity=severity, start=start, end=end)


@superadmin.get("/audit-logs/export")
def audit_export(module: Optional[str] = None, severity: Optional[str] = None, q: str = Query(default="", max_length=80),
                 start: Optional[date] = None, end: Optional[date] = None,
                 fmt: Literal["csv", "json"] = Query("csv", alias="format"), db: Session = Db):
    if fmt == "json":
        rows = governance_lookups.audit_json(db, q=q, module=module, severity=severity, start=start, end=end)
        return JSONResponse(rows, headers={"Content-Disposition": 'attachment; filename="audit-log.json"'})
    text = governance_lookups.audit_csv(db, q=q, module=module, severity=severity, start=start, end=end)
    return Response(text, media_type="text/csv", headers={"Content-Disposition": 'attachment; filename="audit-log.csv"'})


@superadmin.get("/lookup/{kind}")
def override_lookup(kind: Literal["receipts", "sheets", "students"], q: str = Query(min_length=2, max_length=80), db: Session = Db):
    return getattr(governance_lookups, kind)(db, q)


@superadmin.get("/sessions")
def sessions(request: Request, db: Session = Db):
    return governance.sessions(db, _sid(request))


@superadmin.delete("/sessions/{session_id}")
def revoke_session(session_id: str, request: Request, db: Session = Db, user=Actor):
    return governance.revoke_session(db, user, session_id, _sid(request))


@superadmin.post("/sessions/revoke-all")
def revoke_all_sessions(db: Session = Db, user=Actor):
    return people_access.force_logout_all(db, user)


@superadmin.put("/maintenance")
def maintenance_mode(data: MaintenanceIn, db: Session = Db, user=Actor):
    return governance.set_maintenance(db, user, data.enabled, data.message, data.estimatedReturnAt, data.reason)


# ------------------------------------------------------------ /administration
@administration.put("/plan")
def save_plan(data: PlanIn, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance.save_plan(db, user, data, institution_id)


@administration.put("/feature-flags/{module_key}")
def set_flag(module_key: str, data: FeatureFlagIn, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance.set_flag(db, user, module_key, data.enabled, institution_id)


@administration.get("/security-policy")
def security_policy(db: Session = Db):
    return governance.security_policy(db)


@administration.put("/security-policy")
def save_security_policy(data: SecurityPolicyIn, db: Session = Db, user=Actor):
    return governance.save_security_policy(db, user, data)


@administration.get("/backups")
def backups(db: Session = Db):
    return governance_snapshots.listing(db)


@administration.post("/backups", status_code=202)
def create_backup(db: Session = Db, user=Actor):
    return governance_snapshots.create(db, user)


@administration.get("/backups/{snapshot_id}/download")
def download_backup(snapshot_id: int, db: Session = Db, user=Actor):
    path = governance_snapshots.open_for_download(db, user, snapshot_id)
    return FileResponse(path, media_type="application/gzip", filename=path.name, headers={"Cache-Control": "no-store"})


access = APIRouter()


@access.get("/my-permissions")
def my_permissions(db: Session = Db, user=Depends(AuthService.get_current_active_user)):
    return people_access.my_permissions(db, user)
