"""Audit log, overrides and academic periods of one campus, under /api/v1/administration."""
from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.governance_scope import Campus, campus_scope
from app.schemas.campus_governance import OverrideIn, RolloverIn
from app.services import governance, governance_lookups, governance_periods, subscription

campus = APIRouter(dependencies=[Depends(campus_scope)])
Scope = Depends(campus_scope)
Db = Depends(get_db)


@campus.get("/audit-logs")
def audit_logs(module: Optional[str] = None, severity: Optional[str] = None, limit: int = Query(default=100, ge=1, le=500),
               offset: int = Query(default=0, ge=0), q: str = Query(default="", max_length=80), start: Optional[date] = None,
               end: Optional[date] = None, c: Campus = Scope, db: Session = Db):
    return governance_lookups.audit_page(db, limit, offset, q=q, module=module, severity=severity, start=start, end=end,
                                         institution_id=c.institution_id)


@campus.get("/audit-logs/export")
def audit_export(module: Optional[str] = None, severity: Optional[str] = None, q: str = Query(default="", max_length=80),
                 start: Optional[date] = None, end: Optional[date] = None,
                 fmt: Literal["csv", "json"] = Query("csv", alias="format"), c: Campus = Scope, db: Session = Db):
    filters = {"q": q, "module": module, "severity": severity, "start": start, "end": end, "institution_id": c.institution_id}
    if fmt == "json":
        return JSONResponse(governance_lookups.audit_json(db, **filters),
                            headers={"Content-Disposition": 'attachment; filename="audit-log.json"'})
    return Response(governance_lookups.audit_csv(db, **filters), media_type="text/csv",
                    headers={"Content-Disposition": 'attachment; filename="audit-log.csv"'})


@campus.get("/overrides")
def overrides(c: Campus = Scope, db: Session = Db):
    return governance.overrides(db, institution_id=c.institution_id)


@campus.post("/overrides", status_code=201)
def execute_override(data: OverrideIn, c: Campus = Scope, db: Session = Db):
    module = "FINANCE" if data.overrideType == "RECEIPT_REVERSAL" else "EXAMS"
    if not c.platform and module in subscription.disabled_modules(db, c.institution_id):
        raise HTTPException(403, f"{module.title()} is not part of this campus's subscription — contact SILEOS to add it.")
    return governance.execute_override(db, c.user, data, only_campus=None if c.platform else c.institution_id)


@campus.get("/lookup/{kind}")
def override_lookup(kind: Literal["receipts", "sheets", "students"], q: str = Query(min_length=2, max_length=80),
                    c: Campus = Scope, db: Session = Db):
    return getattr(governance_lookups, kind)(db, q, c.institution_id)


@campus.get("/academic-periods")
def academic_periods(c: Campus = Scope, db: Session = Db):
    return governance_periods.periods(db, c.institution_id)


@campus.put("/academic-periods/{kind}/{period_id}/lock")
def lock_period(kind: str, period_id: int, c: Campus = Scope, db: Session = Db):
    return governance_periods.set_lock(db, c.user, kind, period_id, True, c.institution_id)


@campus.delete("/academic-periods/{kind}/{period_id}/lock")
def unlock_period(kind: str, period_id: int, c: Campus = Scope, db: Session = Db):
    return governance_periods.set_lock(db, c.user, kind, period_id, False, c.institution_id)


@campus.post("/rollover", status_code=201)
def rollover(data: RolloverIn, c: Campus = Scope, db: Session = Db):
    return governance_periods.rollover(db, c.user, data, c.institution_id)
