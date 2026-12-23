"""Campus Superadmin governance API (Phase SA1): /api/v1/superadmin/* and /api/v1/administration/*.

The guard is on each router, so a route added here cannot be left open. The LMS routes already under
/api/v1/superadmin live in routers/superadmin.py and keep their own guard.
"""
import hashlib
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.governance_roles import is_superadmin_role
from app.schemas.campus_governance import (ApiKeyIn, FeatureFlagIn, InstitutionProfileIn, IntegrationIn, MaintenanceIn, OverrideIn,
                                           PlanIn, SecurityPolicyIn, WebhookIn, AccountStatusIn, ProvisionIn,
                                           RevokedPermissionsIn, RoleChangeIn, RolloverIn)
from app.services import governance, governance_dashboard, governance_periods, people_access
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
def dashboard(db: Session = Db):
    return governance_dashboard.build(db)


@superadmin.get("/overrides")
def overrides(db: Session = Db):
    return governance.overrides(db)


@superadmin.post("/overrides", status_code=201)
def execute_override(data: OverrideIn, db: Session = Db, user=Actor):
    return governance.execute_override(db, user, data)


@superadmin.get("/audit-logs")
def audit_logs(module: Optional[str] = None, severity: Optional[str] = None, limit: int = Query(default=100, ge=1, le=500),
               offset: int = Query(default=0, ge=0), db: Session = Db):
    return governance.audit_logs(db, module, severity, limit, offset)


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
@administration.get("/plan")
def plan(institution_id: Optional[int] = Inst, db: Session = Db):
    return governance.plan(db, institution_id)


@administration.put("/plan")
def save_plan(data: PlanIn, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance.save_plan(db, user, data, institution_id)


@administration.get("/usage")
def usage(institution_id: Optional[int] = Inst, db: Session = Db):
    return governance.usage(db, institution_id)


@administration.get("/feature-flags")
def flags(institution_id: Optional[int] = Inst, db: Session = Db):
    return governance.feature_flags(db, institution_id)


@administration.put("/feature-flags/{module_key}")
def set_flag(module_key: str, data: FeatureFlagIn, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance.set_flag(db, user, module_key, data.enabled, institution_id)


@administration.get("/integrations")
def integrations(institution_id: Optional[int] = Inst, db: Session = Db):
    return governance.integrations(db, institution_id)


@administration.post("/integrations", status_code=201)
def add_integration(data: IntegrationIn, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance.save_integration(db, user, data, None, institution_id)


@administration.put("/integrations/{integration_id}")
def edit_integration(integration_id: int, data: IntegrationIn, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance.save_integration(db, user, data, integration_id, institution_id)


@administration.post("/integrations/{integration_id}/test")
def test_integration(integration_id: int, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance.test_integration(db, user, integration_id, institution_id)


@administration.delete("/integrations/{integration_id}")
def delete_integration(integration_id: int, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance.delete_integration(db, user, integration_id, institution_id)


@administration.get("/api-keys")
def api_keys(institution_id: Optional[int] = Inst, db: Session = Db):
    return governance.api_keys(db, institution_id)


@administration.post("/api-keys", status_code=201)
def add_api_key(data: ApiKeyIn, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance.create_api_key(db, user, data, institution_id)


@administration.post("/api-keys/{key_id}/revoke")
def revoke_api_key(key_id: int, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance.revoke_api_key(db, user, key_id, institution_id)


@administration.get("/webhooks")
def webhooks(institution_id: Optional[int] = Inst, db: Session = Db):
    return governance.webhooks(db, institution_id)


@administration.post("/webhooks", status_code=201)
def add_webhook(data: WebhookIn, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance.save_webhook(db, user, data, None, institution_id)


@administration.put("/webhooks/{webhook_id}")
def edit_webhook(webhook_id: int, data: WebhookIn, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance.save_webhook(db, user, data, webhook_id, institution_id)


@administration.delete("/webhooks/{webhook_id}")
def delete_webhook(webhook_id: int, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance.delete_webhook(db, user, webhook_id, institution_id)


@administration.get("/security-policy")
def security_policy(db: Session = Db):
    return governance.security_policy(db)


@administration.put("/security-policy")
def save_security_policy(data: SecurityPolicyIn, db: Session = Db, user=Actor):
    return governance.save_security_policy(db, user, data)


@administration.get("/institution-profile")
def institution_profile(institution_id: Optional[int] = Inst, db: Session = Db):
    return governance.profile(db, institution_id)


@administration.put("/institution-profile")
def save_institution_profile(data: InstitutionProfileIn, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance.save_profile(db, user, data, institution_id)


@administration.get("/backups")
def backups(db: Session = Db):
    return governance.backups(db)


@administration.post("/backups", status_code=201)
def create_backup(db: Session = Db, user=Actor):
    return governance.create_backup(db, user)


# ------------------------------------------------------------ /administration/people-access
PA = "/people-access"


@administration.get(PA + "/institutions")
def pa_institutions(db: Session = Db):
    return people_access.institutions(db)


@administration.get(PA + "/accounts")
def pa_accounts(db: Session = Db):
    return people_access.accounts(db)


@administration.post(PA + "/accounts", status_code=201)
def pa_provision(data: ProvisionIn, db: Session = Db, user=Actor):
    return people_access.provision(db, user, data)


@administration.post(PA + "/accounts/{user_id}/role")
def pa_role(user_id: int, data: RoleChangeIn, db: Session = Db, user=Actor):
    return people_access.change_role(db, user, user_id, data)


@administration.post(PA + "/accounts/{user_id}/status")
def pa_status(user_id: int, data: AccountStatusIn, db: Session = Db, user=Actor):
    return people_access.set_status(db, user, user_id, data.status)


@administration.post(PA + "/accounts/{user_id}/logout")
def pa_logout(user_id: int, db: Session = Db, user=Actor):
    return people_access.force_logout(db, user, user_id)


@administration.get(PA + "/permissions")
def pa_permissions(db: Session = Db):
    return people_access.role_permissions(db)


@administration.put(PA + "/permissions/{role}")
def pa_save_permissions(role: str, data: RevokedPermissionsIn, db: Session = Db, user=Actor):
    return people_access.save_role_permissions(db, user, role, data.revoked)


@administration.delete(PA + "/permissions/{role}")
def pa_reset_permissions(role: str, db: Session = Db, user=Actor):
    return people_access.save_role_permissions(db, user, role, [])


@administration.get(PA + "/invitations")
def pa_invitations(db: Session = Db):
    return people_access.invitations(db)


@administration.post(PA + "/invitations/{invite_id}/resend")
def pa_resend(invite_id: int, db: Session = Db, user=Actor):
    return people_access.resend_invitation(db, user, invite_id)


@administration.delete(PA + "/invitations/{invite_id}")
def pa_revoke(invite_id: int, db: Session = Db, user=Actor):
    return people_access.revoke_invitation(db, user, invite_id)


@administration.get(PA + "/audit")
def pa_audit(db: Session = Db):
    return people_access.audit(db)


# ------------------------------------------------------------ plan, usage and academic periods (SA3)
@administration.get("/activity")
def activity(institution_id: Optional[int] = Inst, db: Session = Db):
    return governance_periods.activity(db, institution_id)


@administration.get("/billing-history")
def billing_history(institution_id: Optional[int] = Inst, db: Session = Db):
    return governance_periods.invoices(db, institution_id)


@administration.get("/academic-periods")
def academic_periods(institution_id: Optional[int] = Inst, db: Session = Db):
    return governance_periods.periods(db, institution_id)


@administration.put("/academic-periods/{kind}/{period_id}/lock")
def lock_period(kind: str, period_id: int, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance_periods.set_lock(db, user, kind, period_id, True, institution_id)


@administration.delete("/academic-periods/{kind}/{period_id}/lock")
def unlock_period(kind: str, period_id: int, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance_periods.set_lock(db, user, kind, period_id, False, institution_id)


@administration.post("/rollover", status_code=201)
def rollover(data: RolloverIn, institution_id: Optional[int] = Inst, db: Session = Db, user=Actor):
    return governance_periods.rollover(db, user, data, institution_id)


# ------------------------------------------------------------ any signed-in account
access = APIRouter()


@access.get("/my-permissions")
def my_permissions(db: Session = Db, user=Depends(AuthService.get_current_active_user)):
    return people_access.my_permissions(db, user)
