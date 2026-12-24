"""SILEOS platform owner: /api/v1/superadmin/{plans,tenants,subscriptions}. Superadmin only, by the router guard."""
from typing import Optional

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.routers.governance import require_governance
from app.schemas.subscription import AdminIn, AdminStatusIn, InvoiceIn, ModuleIn, SubscriptionIn
from app.services import governance, institution_service, platform_admins, platform_invoices, platform_subscription

platform = APIRouter(dependencies=[Depends(require_governance)])
Actor = Depends(require_governance)
Db = Depends(get_db)


@platform.get("/plans")
def plans():
    return [{"tier": tier, "memberLimit": institution_service.LIMITS[plan]["members"], "maxStorageGb": governance.QUOTAS[tier][0],
             "maxMonthlySms": governance.QUOTAS[tier][1]} for tier, plan in governance.TIER_PLAN.items()]


@platform.get("/tenants")
def tenants(db: Session = Db):
    return platform_subscription.tenants(db)


@platform.get("/subscriptions/dashboard")
def dashboard(institution_id: Optional[int] = Query(default=None, alias="institutionId", gt=0), db: Session = Db):
    return platform_subscription.dashboard(db, institution_id)


@platform.get("/subscriptions/{iid}")
def get_subscription(iid: int, db: Session = Db):
    return platform_subscription.snapshot(db, iid)


@platform.put("/subscriptions/{iid}")
def save_subscription(iid: int, data: SubscriptionIn, db: Session = Db, user=Actor):
    return platform_subscription.save(db, user, iid, data)


@platform.put("/subscriptions/{iid}/modules/{key}")
def set_module(iid: int, key: str, data: ModuleIn, db: Session = Db, user=Actor):
    return platform_subscription.set_module(db, user, iid, key, data.enabled)


@platform.get("/subscriptions/{iid}/events")
def events(iid: int, db: Session = Db):
    return platform_subscription.events(db, iid)


@platform.get("/subscriptions/{iid}/invoices")
def invoices(iid: int, db: Session = Db):
    return platform_invoices.listing(db, iid)


@platform.post("/subscriptions/{iid}/invoices", status_code=201)
def create_invoice(iid: int, data: InvoiceIn, db: Session = Db, user=Actor):
    return platform_invoices.create(db, user, iid, data)


@platform.post("/subscriptions/{iid}/invoices/{invoice_id}/paid")
def pay_invoice(iid: int, invoice_id: int, db: Session = Db, user=Actor):
    return platform_invoices.mark_paid(db, user, iid, invoice_id)


@platform.get("/subscriptions/{iid}/invoices/{invoice_id}/download")
def download_invoice(iid: int, invoice_id: int, db: Session = Db):
    number, html = platform_invoices.document(db, iid, invoice_id)
    return Response(html, media_type="text/html", headers={"Content-Disposition": f'attachment; filename="{number}.html"'})


@platform.get("/tenants/{iid}/admins")
def admins(iid: int, db: Session = Db):
    return platform_admins.listing(db, iid)


@platform.post("/tenants/{iid}/admins", status_code=201)
def add_admin(iid: int, data: AdminIn, db: Session = Db, user=Actor):
    return platform_admins.provision(db, user, iid, data)


@platform.put("/tenants/{iid}/admins/{user_id}")
def edit_admin(iid: int, user_id: int, data: AdminIn, db: Session = Db, user=Actor):
    return platform_admins.update(db, user, iid, user_id, data)


@platform.post("/tenants/{iid}/admins/{user_id}/reset-access")
def reset_admin(iid: int, user_id: int, db: Session = Db, user=Actor):
    return platform_admins.reset_access(db, user, iid, user_id)


@platform.post("/tenants/{iid}/admins/{user_id}/status")
def admin_status(iid: int, user_id: int, data: AdminStatusIn, db: Session = Db, user=Actor):
    return platform_admins.set_status(db, user, iid, user_id, data.status)


@platform.post("/tenants/{iid}/admins/{user_id}/primary")
def primary_admin(iid: int, user_id: int, db: Session = Db, user=Actor):
    return platform_admins.make_primary(db, user, iid, user_id)
