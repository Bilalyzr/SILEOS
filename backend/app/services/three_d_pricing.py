"""Pricing rules for 3D models (3D model pricing plan, 2026-12-02).

Whole rupees, like courses and ebooks. A model is "paid" once it carries a
price above zero. `is_for_sale` only decides whether NEW purchases are open;
unlisting a model never makes it free, so people who have no grant stay
locked out and buyers keep their access.
"""
from typing import Optional


def effective_price_inr(model) -> int:
    """What an individual buyer pays: the discount price when set, else the list price."""
    if model.discount_price_inr is not None:
        return int(model.discount_price_inr)
    return int(model.price_inr or 0)


def is_paid(model) -> bool:
    """True when the model needs a purchase (or a campus licence) to be opened."""
    return int(getattr(model, "price_inr", None) or 0) > 0


def can_buy_now(model) -> bool:
    return is_paid(model) and bool(model.is_for_sale)


def validate_pricing(
    *,
    is_library: bool,
    price_inr: Optional[int],
    discount_price_inr: Optional[int] = None,
    campus_price_inr: Optional[int] = None,
    is_for_sale: bool = False,
) -> None:
    """Raise ValueError with a plain message when a price setting is not allowed.

    Only admin library models may carry a price (decision 3), amounts are whole
    non-negative rupees, a discount must be below the list price, and a model
    cannot be put on sale without a price.
    """
    values = {"price": price_inr, "discount price": discount_price_inr, "campus price": campus_price_inr}
    for name, value in values.items():
        if value is None:
            continue
        if isinstance(value, bool) or not isinstance(value, int):
            raise ValueError(f"The {name} must be a whole number of rupees.")
        if value < 0:
            raise ValueError(f"The {name} cannot be negative.")
        if value > 10_000_000:
            raise ValueError(f"The {name} is too large.")
    priced = any(v for v in (price_inr, discount_price_inr, campus_price_inr))
    if priced and not is_library:
        raise ValueError("Only library models can have a price.")
    if discount_price_inr is not None:
        if not price_inr:
            raise ValueError("Set a price before setting a discount price.")
        if discount_price_inr >= price_inr:
            raise ValueError("The discount price must be lower than the price.")
    if campus_price_inr and not price_inr:
        raise ValueError("Set a price before setting a campus price.")
    if is_for_sale and not price_inr:
        raise ValueError("A model needs a price before it can be put on sale.")


def paid_access_reason(db, user, model):
    """Why this user may open a PAID model, or None when they may not.

    One of: 'admin', 'owner', 'purchased', 'campus_license'. Admins, the model's
    owner (the admin who uploaded it), a buyer with a grant, and members of a
    campus holding an active asset licence have access. Nothing else counts: not
    being an instructor, not an enrolment in a lesson that uses the model, not a
    public preview or a published lab or task. Anonymous visitors never do.
    """
    if user is None:
        return None
    if getattr(user, "role", None) in ("admin", "superadmin"):
        return "admin"
    if model.owner_id == user.id:
        return "owner"
    from app.models.three_d import ThreeDModelGrant

    if db.query(ThreeDModelGrant.id).filter_by(model_id=model.id, user_id=user.id).first():
        return "purchased"
    from app.services.growth_fulfillment import asset_access

    if asset_access(db, user.id, model.id):
        return "campus_license"
    return None


def has_paid_access(db, user, model) -> bool:
    """May this user open a PAID model? See `paid_access_reason`."""
    return paid_access_reason(db, user, model) is not None


def snapshot_prices_from_notes(notes, model=None):
    """(charged_inr, list_inr) for one 3D model capture, from the order notes
    written when the order was created.

    The one price authority for model payments: /verify, the webhook processor
    and the reconciliation sweeper all call it, so they cannot disagree on what
    a capture was supposed to cost. The checkout-time snapshot wins; the live
    row is only a fallback for a hand-built order with no snapshot. Returns
    (None, None) when neither exists, and callers must then refuse to price it.
    """
    notes = notes or {}

    def whole(key):
        try:
            value = notes.get(key)
            if value is not None and str(value).strip() != "":
                return int(str(value).strip())
        except (TypeError, ValueError, AttributeError):
            return None
        return None

    charged = whole("model_price_inr")
    if charged is None or charged <= 0:
        charged = effective_price_inr(model) if model is not None else None
    return charged, whole("model_list_price_inr")


def revoke_grants_for_order(db, order_id):
    """Take back the access a purchase order gave (a refund removes access at
    once). Only grants tied to this order are removed; admin hand-grants stay.
    Idempotent. Returns the model ids that were revoked. The caller commits."""
    from app.models.three_d import ThreeDModelGrant

    rows = db.query(ThreeDModelGrant).filter(
        ThreeDModelGrant.order_id == order_id, ThreeDModelGrant.source == "purchase"
    ).all()
    revoked = [row.model_id for row in rows]
    for row in rows:
        db.delete(row)
    return revoked


def purchase_model_ids_for_order(db, order_id):
    """Models that a purchase order gave access to (what a refund of it will take back)."""
    from app.models.three_d import ThreeDModelGrant

    return [row.model_id for row in db.query(ThreeDModelGrant).filter(
        ThreeDModelGrant.order_id == order_id, ThreeDModelGrant.source == "purchase").all()]
