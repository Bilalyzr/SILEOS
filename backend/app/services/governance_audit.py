"""The one way to write the system audit log. Secrets are redacted before anything is stored."""
import json
import logging
import re
from contextvars import ContextVar

from app.models.campus_governance import GovAuditLog

logger = logging.getLogger(__name__)
request_ip: ContextVar[str] = ContextVar("governance_request_ip", default="")

MODULES = ("AUTH", "RBAC", "FINANCE", "EXAMS", "HOSTEL", "TRANSPORT", "ADMISSIONS", "SETTINGS", "SYSTEM")
_SECRET_KEY = re.compile(r"pass(word|wd)?|secret|token|api_?key|private|credential|authorization|key_hash|otp|totp", re.I)
_SECRET_TEXT = re.compile(r"((?:password|passwd|secret|token|api[_-]?key|authorization)\s*[=:]\s*)(\"[^\"]*\"|\S+)", re.I)
REDACTED = "[REDACTED]"


def redact(value):
    if isinstance(value, dict):
        return {k: REDACTED if _SECRET_KEY.search(str(k)) else redact(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [redact(v) for v in value]
    if isinstance(value, str):
        return _SECRET_TEXT.sub(lambda m: m.group(1) + REDACTED, value)
    return value


def _summary(value):
    if value is None:
        return None
    clean = redact(value)
    return (clean if isinstance(clean, str) else json.dumps(clean, default=str))[:4000]


def record_audit_event(db, *, module, action, actor=None, severity="INFO", target_type="", target_id="", target_label="",
                       before=None, after=None, reason=None, institution_id=None, commit=False):
    """Adds one row to the caller's transaction, so the event is kept exactly when the change is."""
    row = GovAuditLog(
        institution_id=institution_id, actor_id=getattr(actor, "id", None), actor_name=(getattr(actor, "display_name", "") or "")[:250],
        actor_role=(getattr(actor, "role", "") or "")[:50], module=module if module in MODULES else "SYSTEM", action=action[:80],
        severity=severity, target_type=target_type[:40], target_id=str(target_id)[:64], target_label=redact(str(target_label))[:250],
        before_summary=_summary(before), after_summary=_summary(after), reason=(redact(reason)[:500] if reason else None),
        ip_address=request_ip.get()[:64],
    )
    db.add(row)
    if commit:
        db.commit()
    return row


_PREFIX_MODULE = (
    ("member.", "RBAC"), ("invite", "RBAC"), ("invitation", "RBAC"), ("campus_account", "RBAC"), ("finance.", "FINANCE"), ("fees.", "FINANCE"), ("exam", "EXAMS"),
    ("admin.condonation", "EXAMS"), ("hostel", "HOSTEL"), ("transport", "TRANSPORT"), ("admission", "ADMISSIONS"), ("settings", "SETTINGS"),
)
_SENSITIVE = ("reversed", "void", "unlock", "condonation", "member.", "published", "deleted", "removed")


def mirror_institution_event(db, institution_id, actor, action, detail):
    """Critical campus actions already call institution_service.audit(); copy them into the system log."""
    module = next((m for p, m in _PREFIX_MODULE if action.startswith(p)), None)
    if module:
        severity = "WARNING" if any(s in action for s in _SENSITIVE) else "INFO"
        record_audit_event(db, module=module, action=action, actor=actor, severity=severity, target_label=detail, institution_id=institution_id)
