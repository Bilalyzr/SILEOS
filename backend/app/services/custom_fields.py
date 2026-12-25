"""Onboarding fields the Superadmin defines, and the values an institution holds for them."""
from datetime import date

from fastapi import HTTPException

from app.models.campus_governance import GovCustomField
from app.services.governance_audit import record_audit_event

MAX_EXTRA = 30


def as_dict(row):
    return {"id": row.id, "key": row.key, "label": row.label, "type": row.field_type, "options": row.options or [],
            "required": row.required, "defaultValue": row.default_value, "appliesToTypes": row.applies_to or [],
            "position": row.position, "archived": row.archived}


def rows(db, include_archived=False):
    query = db.query(GovCustomField)
    if not include_archived:
        query = query.filter_by(archived=False)
    return query.order_by(GovCustomField.position, GovCustomField.id).all()


def listing(db, include_archived=False):
    return [as_dict(r) for r in rows(db, include_archived)]


def _value(field, raw):
    """One value checked against its definition, in the type it is stored as."""
    bad = HTTPException(422, f"{field.label}: that is not a valid {field.field_type.lower()}.")
    if field.field_type == "BOOLEAN":
        if isinstance(raw, bool):
            return raw
        if str(raw).lower() in ("true", "false"):
            return str(raw).lower() == "true"
        raise bad
    if field.field_type == "NUMBER":
        try:
            number = float(raw)
        except (TypeError, ValueError):
            raise bad from None
        if number != number or number in (float("inf"), float("-inf")):
            raise bad
        return int(number) if number.is_integer() else number
    text = str(raw).strip()
    if len(text) > 500:
        raise HTTPException(422, f"{field.label}: at most 500 characters.")
    if field.field_type == "SELECT" and text not in (field.options or []):
        raise HTTPException(422, f"{field.label}: choose one of the listed options.")
    if field.field_type == "DATE":
        try:
            date.fromisoformat(text)
        except ValueError:
            raise bad from None
    return text


def _check_definition(row):
    if row.field_type == "SELECT" and not [o for o in row.options or [] if o.strip()]:
        raise HTTPException(422, "A list field needs at least one option.")
    if row.default_value not in (None, ""):
        _value(row, row.default_value)


def validate(db, kind, values: dict, kept: dict | None = None) -> dict:
    """Defined fields are typed and required ones enforced; anything else is kept as a short text pair."""
    definitions = rows(db, include_archived=True)
    out, known = {}, set()
    for field in definitions:
        known.add(field.key)
        if field.archived:
            if kept and field.key in kept:
                out[field.key] = kept[field.key]  # retired fields keep what was recorded
            continue
        if field.applies_to and kind not in field.applies_to:
            continue
        raw = values.get(field.key, field.default_value)
        if raw is None or raw == "":
            if field.required:
                raise HTTPException(422, f"{field.label} is required.")
            continue
        out[field.key] = _value(field, raw)
    extra = {k: v for k, v in values.items() if k not in known}
    if len(extra) > MAX_EXTRA:
        raise HTTPException(422, f"At most {MAX_EXTRA} extra fields.")
    for key, value in extra.items():
        key, value = str(key).strip(), "" if value is None else str(value).strip()
        if not key or len(key) > 60 or len(value) > 500:
            raise HTTPException(422, "Extra field names are up to 60 characters and values up to 500.")
        out[key] = value
    return out


def _log(db, actor, action, row):
    record_audit_event(db, actor=actor, module="SETTINGS", action=f"custom_field.{action}", target_type="custom_field",
                       target_id=row.id, target_label=row.key)


def create(db, actor, data):
    if db.query(GovCustomField.id).filter_by(key=data.key).first():
        raise HTTPException(409, "A field with this key already exists.")
    row = GovCustomField(key=data.key, label=data.label, field_type=data.type, options=[o.strip() for o in data.options if o.strip()],
                         required=data.required, default_value=data.defaultValue, applies_to=data.appliesToTypes,
                         position=db.query(GovCustomField).count())
    _check_definition(row)
    db.add(row)
    db.flush()
    _log(db, actor, "created", row)
    db.commit()
    return as_dict(row)


def _get(db, field_id):
    row = db.get(GovCustomField, field_id)
    if not row:
        raise HTTPException(404, "Field not found.")
    return row


def update(db, actor, field_id, data):
    row = _get(db, field_id)
    columns = {"label": "label", "options": "options", "required": "required", "defaultValue": "default_value",
               "appliesToTypes": "applies_to", "position": "position", "archived": "archived"}
    for name in data.model_fields_set:
        value = getattr(data, name)
        if value is not None or name == "defaultValue":
            setattr(row, columns[name], value)
    _check_definition(row)
    _log(db, actor, "updated", row)
    db.commit()
    return as_dict(row)


def archive(db, actor, field_id):
    row = _get(db, field_id)
    row.archived = True
    _log(db, actor, "archived", row)
    db.commit()
    return as_dict(row)
