"""Central admin control plane for tenants, domains, and vertical entitlements."""

from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.schemas.platform_tenant import (
    EntitlementUpdate,
    TenantDomainCreate,
    TenantStatusUpdate,
)
from app.services.auth_service import AuthService
from app.services import platform_tenant_service as service


router = APIRouter()


@router.get("")
def list_tenants(
    status: Literal["trial", "active", "suspended", "archived"] | None = Query(
        default=None
    ),
    kind: Literal["platform", "institution", "franchise", "company", "creator"]
    | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(AuthService.require_admin),
):
    return service.list_tenants(db, status=status, kind=kind)


@router.get("/{tenant_id}")
def tenant_detail(
    tenant_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(AuthService.require_admin),
):
    return service.tenant_detail(db, tenant_id)


@router.patch("/{tenant_id}/status")
def update_status(
    tenant_id: int,
    command: TenantStatusUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(AuthService.require_admin),
):
    return service.update_status(
        db,
        tenant_id,
        status=command.status,
        reason=command.reason,
        actor_id=user.id,
    )


@router.put("/{tenant_id}/entitlements/{vertical}/{feature_key}")
def update_entitlement(
    tenant_id: int,
    vertical: str,
    feature_key: str,
    command: EntitlementUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(AuthService.require_admin),
):
    return service.set_entitlement(
        db,
        tenant_id,
        vertical=vertical,
        feature_key=feature_key,
        enabled=command.enabled,
        quota=command.quota,
        effective_from=command.effective_from,
        effective_through=command.effective_through,
        reason=command.reason,
        actor_id=user.id,
    )


@router.post("/{tenant_id}/domains", status_code=201)
def create_domain(
    tenant_id: int,
    command: TenantDomainCreate,
    db: Session = Depends(get_db),
    user: User = Depends(AuthService.require_admin),
):
    return service.add_domain(
        db,
        tenant_id,
        hostname=command.hostname,
        vertical=command.vertical,
        is_primary=command.is_primary,
        actor_id=user.id,
    )


@router.post("/institutions/{institution_id}/provision", status_code=201)
def provision_campus_tenant(
    institution_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(AuthService.require_admin),
):
    """Give one campus its platform tenant, so that licences and commercial plans can be
    sold to it. Safe to repeat: a campus that already has a tenant returns it. Campus
    members are read from the campus, so nobody has to be added by hand."""
    from fastapi import HTTPException
    from app.models.institution import Institution, InstitutionMember

    institution = db.query(Institution).filter(Institution.id == institution_id).with_for_update().first()
    if institution is None:
        raise HTTPException(status_code=404, detail="Campus not found")
    owner_row = (
        db.query(InstitutionMember)
        .filter_by(institution_id=institution.id, role="owner", status="active")
        .order_by(InstitutionMember.id)
        .first()
    )
    owner = db.query(User).filter(User.id == owner_row.user_id).first() if owner_row else None
    if owner is None:
        raise HTTPException(status_code=409, detail="This campus has no active owner to set up a workspace for.")
    already = bool(institution.tenant_id)
    tenant = service.provision_institution(db, institution, owner)
    db.commit()
    return {"institution_id": institution.id, "tenant_id": tenant.id, "name": tenant.name,
            "status": tenant.status, "created": not already}
