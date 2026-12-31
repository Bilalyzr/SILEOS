"""SILEOS report IDs, provenance, verification and PDF stamping."""
import io
import re

import pytest
from fastapi import Response
from fastapi.routing import APIRoute
from PyPDF2 import PdfReader
from reportlab.pdfgen import canvas

from app.models.document_export_log import DocumentExportLog
from app.services import pdf_registry, pdf_stamp
from tests.test_product_auth import CAMPUS_URL, LMS_URL, account, bearer, revocations, sign_in  # noqa: F401

ID = re.compile(r"^SIL-(CMP|LMS)-[A-Z]{3}-\d{8}-[0-9A-HJKMNP-TV-Z]{6}$")
BODY = {"docCode": "FIN", "format": "PDF", "documentTitle": "Fee Receipt"}
URL = "/api/v1/documents/issue-meta"


def auth_header(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def signed_in(client, account):
    def build(role, base=LMS_URL):
        member = role[len("camp_"):] if role.startswith("camp_") else None
        user = account(f"{role}-doc@example.com", role=role, member_role=member)
        return user, bearer(sign_in(client, base, user.user_email))
    return build


def test_ids_are_unique_and_logged(client, db, signed_in):
    _, headers = signed_in("student")
    ids = [client.post(URL, json=BODY, headers=headers).json()["reportId"] for _ in range(2)]
    assert len(set(ids)) == 2 and all(ID.match(i) for i in ids)
    assert db.query(DocumentExportLog).filter(DocumentExportLog.report_id.in_(ids)).count() == 2


def test_forged_identity_is_ignored(client, db, signed_in):
    user, headers = signed_in("camp_finance", CAMPUS_URL)
    forged = {**BODY, "generatedByName": "Mallory", "generatedByRole": "SILEOS Super Admin",
              "reportId": "SIL-CMP-FIN-19990101-AAAAAA", "product": "SASHALMS"}
    data = client.post(URL, json=forged, headers=headers).json()
    assert data["generatedBy"]["name"] == user.display_name
    assert data["generatedBy"]["role"] == "Finance Manager"
    assert data["product"] == "CAMPUS_OS" and data["reportId"] != forged["reportId"]
    row = db.query(DocumentExportLog).filter_by(report_id=data["reportId"]).one()
    assert (row.generated_by_name, row.generated_by_role) == (user.display_name, "Finance Manager")


def test_learners_cannot_self_issue_certificates_and_anonymous_is_refused(client, db, signed_in):
    _, headers = signed_in("student")
    assert client.post(URL, json={**BODY, "docCode": "CRT"}, headers=headers).status_code == 403
    client.cookies.clear()
    assert client.post(URL, json=BODY).status_code in (401, 403)


def test_verify_is_public_and_leaks_nothing_private(client, db, signed_in):
    user, headers = signed_in("student")
    report_id = client.post(URL, json=BODY, headers=headers).json()["reportId"]
    client.cookies.clear()
    data = client.get(f"/api/v1/documents/verify/{report_id}").json()
    assert data["valid"] is True and data["generatedByName"] == user.display_name
    assert user.user_email not in str(data) and "Identifier" not in str(data)
    assert client.get("/api/v1/documents/verify/SIL-LMS-FIN-20000101-ZZZZZZ").json() == {"valid": False}


def test_log_rows_are_immutable(client, db, signed_in):
    _, headers = signed_in("student")
    report_id = client.post(URL, json=BODY, headers=headers).json()["reportId"]
    row = db.query(DocumentExportLog).filter_by(report_id=report_id).one()
    row.generated_by_name = "Someone else"
    with pytest.raises(ValueError):
        db.commit()
    db.rollback()


def _pdf(pages=2):
    out = io.BytesIO()
    c = canvas.Canvas(out)
    for _ in range(pages):
        c.drawString(40, 400, "ORIGINAL CONTENT")
        c.showPage()
    c.save()
    return out.getvalue()


@pytest.mark.parametrize("compact", [False, True])
def test_stamp_adds_id_name_and_role_to_every_page(client, db, signed_in, compact):
    user, headers = signed_in("student")
    report_id = client.post(URL, json=BODY, headers=headers).json()["reportId"]
    row = db.query(DocumentExportLog).filter_by(report_id=report_id).one()
    reader = PdfReader(io.BytesIO(pdf_stamp.stamp(_pdf(), row, compact=compact)))
    for number, page in enumerate(reader.pages, 1):
        text = page.extract_text()
        assert "ORIGINAL CONTENT" in text and report_id in text and f"Page {number} of 2" in text
    assert report_id in reader.metadata["/Title"] and user.display_name in reader.metadata["/Creator"]


def test_report_downloads_are_stamped_and_uploads_are_left_alone(client, signed_in):
    from app.main import app
    original = _pdf(1)
    report = "/api/v1/institutions/1/fees/receipts/999999/pdf"
    upload = "/api/v1/institutions/1/resources/999999/download"
    routes = list(app.router.routes)
    for path in (report, upload):
        app.router.routes.insert(0, APIRoute(
            path, lambda: Response(original, media_type="application/pdf"), methods=["GET"]))
    try:
        _, headers = signed_in("student")
        res = client.get(report, headers=headers)
        assert res.headers["x-report-id"].startswith("SIL-CMP-FIN-")
        assert res.headers["content-disposition"].endswith(f'SILEOS_FIN_{res.headers["x-report-id"]}.pdf"')
        untouched = client.get(upload, headers=headers)
        assert untouched.content == original and "x-report-id" not in untouched.headers
        client.cookies.clear()
        assert client.get(report).content == original
    finally:
        app.router.routes[:] = routes
    for path in ("/api/v1/library/ebooks/1/download", upload,
                 "/api/v1/institutions/1/fees/payments/1/proof"):
        assert pdf_registry.match(path) is None


def test_view_as_records_the_admin_not_the_person_viewed(client, account):
    from app.core import security
    admin = account("boss@example.com", role="superadmin")
    viewed = account("viewed@example.com")
    token = security.create_impersonation_token(viewed.id, admin.id)
    res = client.post(URL, json=BODY, headers=auth_header(token))
    assert res.status_code == 201, res.text
    by = res.json()["generatedBy"]
    assert by["identifier"] == admin.user_email and by["role"] == "SILEOS Super Admin"
    assert viewed.display_name in by["name"]
