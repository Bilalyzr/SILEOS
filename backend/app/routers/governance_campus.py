"""Campus governance routes: the campus admin on their own campus, or the Superadmin on any.

/api/v1/administration/*. The guard is on the router, so a route added here cannot be left open.
"""
from typing import Optional

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.governance_scope import Campus, campus_scope
from app.routers.governance import _sid
from app.schemas.campus_governance import (AccountStatusIn, ApiKeyIn, InstitutionProfileIn, IntegrationIn, ProvisionIn,
                                           RevokedPermissionsIn, RoleChangeIn, WebhookIn)
from app.services import campus_profile
from app.services import governance, governance_outbound, governance_periods, platform_invoices
from app.services import people_access_campus as pac, subscription

campus = APIRouter(dependencies=[Depends(campus_scope)])
Scope = Depends(campus_scope)
Db = Depends(get_db)
PA = "/people-access"


@campus.get("/plan")
def plan(c: Campus = Scope, db: Session = Db):
    return governance.plan(db, c.institution_id)


@campus.get("/seats")
def seats(c: Campus = Scope, db: Session = Db):
    return subscription.seats(db, governance.institution(db, c.institution_id).id)


@campus.get("/usage")
def usage(c: Campus = Scope, db: Session = Db):
    return governance.usage(db, c.institution_id)


@campus.get("/feature-flags")
def flags(c: Campus = Scope, db: Session = Db):
    return governance.feature_flags(db, c.institution_id)


@campus.get("/integrations")
def integrations(c: Campus = Scope, db: Session = Db):
    return governance.integrations(db, c.institution_id)


@campus.post("/integrations", status_code=201)
def add_integration(data: IntegrationIn, c: Campus = Scope, db: Session = Db):
    return governance.save_integration(db, c.user, data, None, c.institution_id)


@campus.put("/integrations/{integration_id}")
def edit_integration(integration_id: int, data: IntegrationIn, c: Campus = Scope, db: Session = Db):
    return governance.save_integration(db, c.user, data, integration_id, c.institution_id)


@campus.post("/integrations/{integration_id}/test")
def test_integration(integration_id: int, c: Campus = Scope, db: Session = Db):
    return governance_outbound.test_integration(db, c.user, integration_id, c.institution_id)


@campus.delete("/integrations/{integration_id}")
def delete_integration(integration_id: int, c: Campus = Scope, db: Session = Db):
    return governance.delete_integration(db, c.user, integration_id, c.institution_id)


@campus.get("/api-keys")
def api_keys(c: Campus = Scope, db: Session = Db):
    return governance.api_keys(db, c.institution_id)


@campus.post("/api-keys", status_code=201)
def add_api_key(data: ApiKeyIn, c: Campus = Scope, db: Session = Db):
    return governance.create_api_key(db, c.user, data, c.institution_id)


@campus.post("/api-keys/{key_id}/revoke")
def revoke_api_key(key_id: int, c: Campus = Scope, db: Session = Db):
    return governance.revoke_api_key(db, c.user, key_id, c.institution_id)


@campus.get("/webhooks")
def webhooks(c: Campus = Scope, db: Session = Db):
    return governance.webhooks(db, c.institution_id)


@campus.post("/webhooks", status_code=201)
def add_webhook(data: WebhookIn, c: Campus = Scope, db: Session = Db):
    return governance.save_webhook(db, c.user, data, None, c.institution_id)


@campus.put("/webhooks/{webhook_id}")
def edit_webhook(webhook_id: int, data: WebhookIn, c: Campus = Scope, db: Session = Db):
    return governance.save_webhook(db, c.user, data, webhook_id, c.institution_id)


@campus.delete("/webhooks/{webhook_id}")
def delete_webhook(webhook_id: int, c: Campus = Scope, db: Session = Db):
    return governance.delete_webhook(db, c.user, webhook_id, c.institution_id)


@campus.get("/institution-profile")
def institution_profile(c: Campus = Scope, db: Session = Db):
    return governance.profile(db, c.institution_id)


@campus.put("/institution-profile")
def save_institution_profile(data: InstitutionProfileIn, c: Campus = Scope, db: Session = Db):
    return governance.save_profile(db, c.user, data, c.institution_id)


@campus.post("/webhooks/{webhook_id}/test")
def test_webhook(webhook_id: int, c: Campus = Scope, db: Session = Db):
    return governance_outbound.test_webhook(db, c.user, webhook_id, c.institution_id)




@campus.get(PA + "/institutions")
def pa_institutions(c: Campus = Scope, db: Session = Db):
    return pac.institutions(db, c)


@campus.get(PA + "/accounts")
def pa_accounts(c: Campus = Scope, db: Session = Db):
    return pac.accounts(db, c)


@campus.post(PA + "/accounts", status_code=201)
def pa_provision(data: ProvisionIn, c: Campus = Scope, db: Session = Db):
    return pac.provision(db, c, data)


@campus.post(PA + "/accounts/{user_id}/role")
def pa_role(user_id: int, data: RoleChangeIn, c: Campus = Scope, db: Session = Db):
    return pac.change_role(db, c, user_id, data)


@campus.post(PA + "/accounts/{user_id}/status")
def pa_status(user_id: int, data: AccountStatusIn, c: Campus = Scope, db: Session = Db):
    return pac.set_status(db, c, user_id, data.status)


@campus.post(PA + "/accounts/{user_id}/logout")
def pa_logout(user_id: int, c: Campus = Scope, db: Session = Db):
    return pac.force_logout(db, c, user_id)


@campus.get(PA + "/permissions")
def pa_permissions(c: Campus = Scope, db: Session = Db):
    return pac.role_permissions(db, c)


@campus.put(PA + "/permissions/{role}")
def pa_save_permissions(role: str, data: RevokedPermissionsIn, c: Campus = Scope, db: Session = Db):
    return pac.save_role_permissions(db, c, role, data.revoked)


@campus.delete(PA + "/permissions/{role}")
def pa_reset_permissions(role: str, c: Campus = Scope, db: Session = Db):
    return pac.save_role_permissions(db, c, role, [])


@campus.get(PA + "/invitations")
def pa_invitations(c: Campus = Scope, db: Session = Db):
    return pac.invitations(db, c)


@campus.post(PA + "/invitations/{invite_id}/resend")
def pa_resend(invite_id: int, c: Campus = Scope, db: Session = Db):
    return pac.resend_invitation(db, c, invite_id)


@campus.delete(PA + "/invitations/{invite_id}")
def pa_revoke(invite_id: int, c: Campus = Scope, db: Session = Db):
    return pac.revoke_invitation(db, c, invite_id)


@campus.get(PA + "/audit")
def pa_audit(c: Campus = Scope, db: Session = Db):
    return pac.audit(db, c)


@campus.get("/activity")
def activity(c: Campus = Scope, db: Session = Db):
    return governance_periods.activity(db, c.institution_id)


@campus.get("/billing-history")
def billing_history(c: Campus = Scope, db: Session = Db):
    return governance_periods.invoices(db, c.institution_id)


@campus.get("/sessions")
def sessions(request: Request, c: Campus = Scope, db: Session = Db):
    return pac.sessions(db, c, _sid(request))


@campus.delete("/sessions/{session_id}")
def revoke_session(session_id: str, request: Request, c: Campus = Scope, db: Session = Db):
    return pac.revoke_session(db, c, session_id, _sid(request))


@campus.get("/subscription-invoices")
def subscription_invoices(c: Campus = Scope, db: Session = Db):
    return platform_invoices.listing(db, governance.institution(db, c.institution_id).id)


@campus.get("/subscription-invoices/{invoice_id}/download")
def download_subscription_invoice(invoice_id: int, c: Campus = Scope, db: Session = Db):
    number, html = platform_invoices.document(db, governance.institution(db, c.institution_id).id, invoice_id)
    return Response(html, media_type="text/html", headers={"Content-Disposition": f'attachment; filename="{number}.html"'})


@campus.get("/campus-profile")
def profile_summary(c: Campus = Scope, db: Session = Db):
    return campus_profile.read(db, governance.institution(db, c.institution_id).id)
