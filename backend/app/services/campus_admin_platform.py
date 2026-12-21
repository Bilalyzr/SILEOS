"""Surfaces only the Campus Superadmin may open: plan and usage, role matrix, system audit log (Phase A1).

The campus owner and admins get 403 here. The role matrix is defined in code (campus_permissions and the
frontend permission map), so it is shown, not edited, through the API.
"""
from fastapi import HTTPException

from app.models.institution import Institution, InstitutionAudit
from app.services import institution_service as institution_svc
from app.services.campus_admin_common import superadmin_only
from app.services.campus_permissions import AUDIENCES, ENDPOINT_AUDIENCE


def _campus(db, institution_id):
    inst = db.query(Institution).filter_by(id=institution_id).first()
    if not inst:
        raise HTTPException(404, "Institution not found.")
    return inst


def plan_usage(db, institution_id, user):
    superadmin_only(user)
    inst = _campus(db, institution_id)
    usage = institution_svc.usage(db, inst)
    return {"plan": inst.plan, "limits": usage["limits"], "usage": {k: v for k, v in usage.items() if k != "limits"}}


def role_matrix(db, institution_id, user):
    superadmin_only(user)
    _campus(db, institution_id)
    routes = {}
    for audience in ENDPOINT_AUDIENCE.values():
        routes[audience] = routes.get(audience, 0) + 1
    return {"audiences": {name: list(roles) for name, roles in AUDIENCES.items()}, "routes_per_audience": routes, "editable": False}


def system_audit(db, institution_id, user, limit=200):
    superadmin_only(user)
    _campus(db, institution_id)
    rows = db.query(InstitutionAudit).filter_by(institution_id=institution_id).order_by(InstitutionAudit.id.desc()).limit(min(limit, 500)).all()
    return [
        {"id": r.id, "actor_id": r.actor_id, "action": r.action, "detail": r.detail, "created_at": institution_svc.utc(r.created_at).isoformat() if r.created_at else None}
        for r in rows
    ]
