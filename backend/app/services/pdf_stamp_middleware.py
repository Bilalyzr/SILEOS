"""Stamps report PDFs on their way out, so no route or layout has to change.

Only signed-in downloads are stamped: the public certificate links have no
account to name and keep their own hash verification.
"""
import logging
import re

from fastapi import Request, Response
from fastapi.concurrency import run_in_threadpool

from app.core.database import get_db
from app.core.security import verify_token
from app.models.institution import Institution
from app.models.user import User
from app.services import pdf_registry, pdf_stamp, report_ids

logger = logging.getLogger(__name__)


def _stamped(request: Request, pdf: bytes, rule, source_id) -> tuple[bytes, str] | None:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        return None
    provider = request.app.dependency_overrides.get(get_db, get_db)
    session = provider()
    db = next(session)
    try:
        claims = verify_token(token, expected_type=("access", "impersonation_access"))
        user = db.get(User, int(claims["sub"]))
        if user is None:
            return None
        found = re.search(r"/institutions/(\d+)/", request.url.path)
        institution_id = int(found.group(1)) if found else None
        log = report_ids.issue(
            db, user, product=rule.product, doc_code=rule.code, fmt="PDF", title=rule.title,
            origin="SERVER", institution_id=institution_id,
            source_type=rule.source, source_id=source_id, admin_id=claims.get("impersonated_by"))
        institution = db.get(Institution, institution_id) if institution_id else None
        stamped = pdf_stamp.stamp(pdf, log, compact=rule.compact,
                                  institution=institution.name if institution else None)
        return stamped, log.report_id
    finally:
        session.close()


async def stamp_pdf_responses(request: Request, call_next):
    response = await call_next(request)
    found = pdf_registry.match(request.url.path)
    if (not found or request.method != "GET" or response.status_code != 200
            or not response.headers.get("content-type", "").startswith("application/pdf")):
        return response
    body = b"".join([chunk async for chunk in response.body_iterator])
    headers = {k: v for k, v in response.headers.items() if k.lower() != "content-length"}
    try:
        result = await run_in_threadpool(_stamped, request, body, *found)
    except Exception:  # a report must still download if stamping fails
        logger.exception("Could not stamp PDF for %s", request.url.path)
        result = None
    if result:
        body, report_id = result
        kind = "inline" if headers.get("content-disposition", "").startswith("inline") else "attachment"
        headers["content-disposition"] = f'{kind}; filename="SILEOS_{found[0].code}_{report_id}.pdf"'
        headers["x-report-id"] = report_id
    return Response(content=body, status_code=200, headers=headers)
