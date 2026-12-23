"""Phase SA4: connection checks and webhook test events. Addresses come from a form, so private networks are refused."""
import ipaddress
import json
import smtplib
import socket
import ssl
from urllib.parse import urlsplit

import httpx
from fastapi import HTTPException

from app.services import ai_provider_vault as vault, governance
from app.services.governance_audit import record_audit_event

TIMEOUT = 8
SMTP_PORTS = (25, 465, 587, 2525)


class Refused(Exception):
    """A reason that is safe to show: it never carries a secret."""


def public_host(host: str) -> None:
    try:
        found = {info[4][0] for info in socket.getaddrinfo(host, None)}
    except (socket.gaierror, UnicodeError):
        raise Refused("The host name could not be found.") from None
    if not found or not all(ipaddress.ip_address(a.split("%")[0]).is_global for a in found):
        raise Refused("Private and local network addresses are not allowed.")


def _smtp(config, secret):
    host, user = str(config.get("host", "")).strip(), str(config.get("username", "")).strip()
    try:
        port = int(config.get("port", 587))
    except (TypeError, ValueError):
        port = 0
    if not host or not user or port not in SMTP_PORTS:
        raise Refused(f"Set host, username and a port from {SMTP_PORTS}.")
    public_host(host)
    context = ssl.create_default_context()
    try:
        server = smtplib.SMTP_SSL(host, port, timeout=TIMEOUT, context=context) if port == 465 else smtplib.SMTP(host, port, timeout=TIMEOUT)
        with server:
            if port != 465:
                server.starttls(context=context)  # never send the password in clear text
            server.login(user, secret)
    except smtplib.SMTPAuthenticationError:
        raise Refused("The mail server rejected the username or password.") from None
    except (smtplib.SMTPException, OSError):
        raise Refused("Could not open a secure connection to the mail server.") from None


def _gateway(name, config, secret):
    if "razorpay" in name:
        key_id = str(config.get("keyId", "")).strip()
        if not key_id:
            raise Refused("Set the Key ID.")
        request = {"url": "https://api.razorpay.com/v1/orders?count=1", "auth": (key_id, secret)}
    else:
        request = {"url": "https://api.stripe.com/v1/balance", "headers": {"Authorization": f"Bearer {secret}"}}
    try:
        status = httpx.get(timeout=TIMEOUT, **request).status_code
    except (httpx.HTTPError, UnicodeError):
        raise Refused("The payment provider could not be reached.") from None
    if status != 200:
        raise Refused(f"The payment provider rejected these keys (HTTP {status}).")


def check(row, secret):
    """'HEALTHY' only after the provider accepted the credentials; None when there is no check for this kind."""
    name, config = row.provider_name.lower(), row.public_config or {}
    if row.provider_type == "SMTP_EMAIL":
        _smtp(config, secret)
    elif row.provider_type == "PAYMENT_GATEWAY" and ("razorpay" in name or "stripe" in name):
        _gateway(name, config, secret)
    else:
        return None
    return "HEALTHY"


def test_integration(db, user, integration_id, institution_id=None):
    inst = governance.institution(db, institution_id)
    row = governance._owned(db, governance.GovIntegration, integration_id, inst, "Integration")
    row.last_tested_at, row.last_test_error = governance.now(), None
    try:
        if not row.secret_encrypted:
            raise Refused("No secret is saved.")
        result = check(row, vault.decrypt_api_key(row.secret_encrypted))
        row.last_test_status = result or "UNTESTED"
        if not result:
            row.last_test_error = "There is no live check for this provider yet. Settings are saved."
    except Refused as refused:
        row.last_test_status, row.last_test_error = "FAILED", str(refused)[:250]
    except vault.ProviderConfigurationError:
        row.last_test_status, row.last_test_error = "FAILED", "The saved secret cannot be read. Replace it."
    record_audit_event(db, actor=user, module="SETTINGS", action="integration.tested", target_type="integration", target_id=row.id,
                       target_label=row.provider_name, after={"status": row.last_test_status}, institution_id=inst.id)
    db.commit()
    return governance._integration(row)


def test_webhook(db, user, webhook_id, institution_id=None):
    inst = governance.institution(db, institution_id)
    row = governance._owned(db, governance.GovWebhook, webhook_id, inst, "Webhook")
    parts = urlsplit(row.url)
    error = None
    try:
        if parts.scheme != "https" or not parts.hostname:
            raise Refused("Only https addresses can receive events.")
        public_host(parts.hostname)
        status = httpx.post(row.url, content=json.dumps({"event": "test.ping", "sentAt": governance.iso(governance.now())}),
                            headers={"Content-Type": "application/json"}, timeout=TIMEOUT, follow_redirects=False).status_code
        if not 200 <= status < 300:
            error = f"The endpoint answered HTTP {status}."
    except Refused as refused:
        raise HTTPException(422, str(refused)) from None
    except (httpx.HTTPError, UnicodeError):
        error = "The endpoint could not be reached."
    row.last_delivery_status = "FAILED" if error else "DELIVERED"
    row.failure_count = row.failure_count + 1 if error else 0
    record_audit_event(db, actor=user, module="SETTINGS", action="webhook.tested", target_type="webhook", target_id=row.id,
                       target_label=row.url.split("?")[0], after={"status": row.last_delivery_status}, institution_id=inst.id)
    db.commit()
    return {**governance._hook(row), "error": error}
