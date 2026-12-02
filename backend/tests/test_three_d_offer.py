"""3D model pricing, phase 5: the offer a buyer sees and the 'My models' list."""
import pytest

from app.models.payment import Order, OrderStatus
from app.models.three_d import ThreeDModel, ThreeDModelGrant

OFFER = "/api/v1/three-d/models/{}/offer"
PURCHASES = "/api/v1/three-d/purchases"


def _model(db, owner, *, library=True, **extra):
    row = ThreeDModel(owner_id=owner.id, title="Heart", file_path=f"{owner.id}/h.glb", format="glb",
                      file_size_bytes=10, is_library=library, **extra)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def test_offer_for_a_paid_model_a_user_can_buy(client, db, make_user, as_user, student_user):
    model = _model(db, make_user(role="admin"), price_inr=500, discount_price_inr=400, is_for_sale=True)
    as_user(student_user)
    body = client.get(OFFER.format(model.id)).json()
    assert body == {"model_id": model.id, "title": "Heart", "is_paid": True, "price_inr": 500, "discount_price_inr": 400,
                    "effective_price_inr": 400, "has_access": False, "access_reason": None, "can_buy_now": True,
                    "campus_price_inr": None, "campuses": []}


def test_offer_says_so_when_the_model_is_off_sale(client, db, make_user, as_user, student_user):
    model = _model(db, make_user(role="admin"), price_inr=500, is_for_sale=False)
    as_user(student_user)
    body = client.get(OFFER.format(model.id)).json()
    assert body["is_paid"] is True and body["has_access"] is False and body["can_buy_now"] is False


def test_offer_for_a_free_model_has_nothing_to_buy(client, db, make_user, as_user, student_user):
    model = _model(db, make_user(role="admin"))
    as_user(student_user)
    body = client.get(OFFER.format(model.id)).json()
    assert body["is_paid"] is False and body["has_access"] is True and body["can_buy_now"] is False
    assert body["effective_price_inr"] == 0


def test_offer_reports_why_someone_already_has_access(client, db, make_user, as_user, monkeypatch):
    from app.services import growth_fulfillment

    admin, buyer, member = make_user(role="admin"), make_user(role="student"), make_user(role="student")
    model = _model(db, admin, price_inr=500, is_for_sale=True)
    db.add(ThreeDModelGrant(model_id=model.id, user_id=buyer.id))
    db.commit()
    monkeypatch.setattr(growth_fulfillment, "asset_access", lambda db_, uid, mid: uid == member.id)
    for user, reason in ((admin, "admin"), (buyer, "purchased"), (member, "campus_license")):
        as_user(user)
        body = client.get(OFFER.format(model.id)).json()
        assert body["has_access"] is True and body["access_reason"] == reason and body["can_buy_now"] is False


def test_offer_is_only_for_library_models_and_needs_a_sign_in(client, db, make_user, as_user, student_user):
    admin = make_user(role="admin")
    private = _model(db, admin, library=False)
    assert client.get(OFFER.format(private.id)).status_code == 401           # signed out
    as_user(student_user)
    assert client.get(OFFER.format(private.id)).status_code == 404            # not a library model
    assert client.get(OFFER.format(99999)).status_code == 404


def test_purchases_lists_only_my_models_newest_first(client, db, make_user, as_user, student_user):
    admin, other = make_user(role="admin"), make_user(role="student")
    first, second, theirs = _model(db, admin, price_inr=300), _model(db, admin, price_inr=600), _model(db, admin, price_inr=900)
    order = Order(user_id=student_user.id, three_d_model_id=first.id, order_key="K1", order_status=OrderStatus.COMPLETED,
                  currency="INR", subtotal_amount=300, discount_amount=0, total_amount=300,
                  payment_method="razorpay_three_d_model", billing_email="")
    db.add(order)
    db.flush()
    db.add(ThreeDModelGrant(model_id=first.id, user_id=student_user.id, order_id=order.id, source="purchase"))
    db.commit()
    db.add(ThreeDModelGrant(model_id=second.id, user_id=student_user.id, source="admin"))       # given by hand, no order
    db.add(ThreeDModelGrant(model_id=theirs.id, user_id=other.id, source="purchase"))           # someone else's
    db.commit()
    as_user(student_user)
    rows = client.get(PURCHASES).json()["purchases"]
    assert [r["model_id"] for r in rows] == [second.id, first.id]
    by_id = {r["model_id"]: r for r in rows}
    assert by_id[first.id]["amount_inr"] == 300.0 and by_id[first.id]["source"] == "purchase" and by_id[first.id]["order_id"] == order.id
    assert by_id[second.id]["amount_inr"] is None and by_id[second.id]["source"] == "admin"


def test_purchases_are_empty_for_a_new_user_and_need_a_sign_in(client, as_user, student_user):
    assert client.get(PURCHASES).status_code == 401
    as_user(student_user)
    assert client.get(PURCHASES).json() == {"purchases": []}
