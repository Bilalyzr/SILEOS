"""3D model pricing, phase 4: the admin pricing route and sales figures."""
import pytest

from app.models.payment import Order, OrderItem, OrderStatus, Payment, PaymentStatus
from app.models.three_d import ThreeDModel, ThreeDModelGrant

ADMIN = "/api/v1/admin/content-library/three-d"


def _model(db, owner, *, library=True, **extra):
    row = ThreeDModel(owner_id=owner.id, title="Heart", file_path=f"{owner.id}/h.glb", format="glb",
                      file_size_bytes=10, is_library=library, **extra)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def _set(client, model_id, **body):
    return client.patch(f"{ADMIN}/{model_id}/pricing", json=body)


def test_an_admin_can_price_a_library_model(client, db, make_user, as_user):
    admin = make_user(role="admin")
    model = _model(db, admin)
    as_user(admin)
    response = _set(client, model.id, price_inr=499, discount_price_inr=299, campus_price_inr=4999, is_for_sale=True)
    assert response.status_code == 200, response.text
    body = response.json()
    assert (body["price_inr"], body["discount_price_inr"], body["campus_price_inr"]) == (499, 299, 4999)
    assert body["effective_price_inr"] == 299 and body["is_paid"] is True and body["is_for_sale"] is True
    db.refresh(model)
    assert (model.price_inr, model.discount_price_inr, model.campus_price_inr, model.is_for_sale) == (499, 299, 4999, True)


@pytest.mark.parametrize("role", ["student", "instructor"])
def test_only_admins_can_price_models(client, db, make_user, role):
    # Real sign-in tokens: the as_user helper replaces the admin check, so it cannot test roles.
    from tests.test_lab_models import auth

    model = _model(db, make_user(role="admin"))
    auth(client, make_user(role=role))
    assert _set(client, model.id, price_inr=499).status_code == 403
    db.refresh(model)
    assert model.price_inr is None


def test_signed_out_visitors_cannot_price_models(client, db, make_user):
    model = _model(db, make_user(role="admin"))
    assert _set(client, model.id, price_inr=499).status_code == 401


def test_a_real_admin_token_works(client, db, make_user):
    from tests.test_lab_models import auth

    admin = make_user(role="admin")
    model = _model(db, admin)
    auth(client, admin)
    assert _set(client, model.id, price_inr=499).status_code == 200


def test_a_non_library_model_cannot_be_priced(client, db, make_user, as_user):
    admin = make_user(role="admin")
    model = _model(db, admin, library=False)
    as_user(admin)
    response = _set(client, model.id, price_inr=499)
    assert response.status_code == 422 and "library" in response.json()["detail"]


@pytest.mark.parametrize("body,fragment", [
    (dict(price_inr=100, discount_price_inr=100), "lower than the price"),
    (dict(price_inr=100, discount_price_inr=150), "lower than the price"),
    (dict(price_inr=None, is_for_sale=True), "needs a price"),
    (dict(price_inr=-5), None),
    (dict(price_inr=100.5), None),
    (dict(price_inr=99999999), None),
])
def test_bad_prices_are_rejected(client, db, make_user, as_user, body, fragment):
    admin = make_user(role="admin")
    model = _model(db, admin)
    as_user(admin)
    response = _set(client, model.id, **body)
    assert response.status_code == 422, response.text
    if fragment:
        assert fragment in response.json()["detail"]
    db.refresh(model)
    assert model.price_inr is None and model.is_for_sale is False


def test_removing_the_price_makes_the_model_free_again(client, db, make_user, as_user):
    admin = make_user(role="admin")
    model = _model(db, admin, price_inr=499, discount_price_inr=299, campus_price_inr=4999, is_for_sale=True)
    as_user(admin)
    body = _set(client, model.id, price_inr=None).json()
    assert body["is_paid"] is False and body["price_inr"] is None and body["effective_price_inr"] == 0
    assert body["discount_price_inr"] is None and body["campus_price_inr"] is None and body["is_for_sale"] is False


def test_a_priced_model_cannot_be_taken_out_of_the_library(client, db, make_user, as_user):
    admin = make_user(role="admin")
    priced, free = _model(db, admin, price_inr=499), _model(db, admin)
    as_user(admin)
    blocked = client.patch(f"{ADMIN}/{priced.id}", json={"is_library": False})
    assert blocked.status_code == 409 and "price" in blocked.json()["detail"]
    assert client.patch(f"{ADMIN}/{free.id}", json={"is_library": False}).status_code == 200
    _set(client, priced.id, price_inr=None)
    assert client.patch(f"{ADMIN}/{priced.id}", json={"is_library": False}).status_code == 200


def test_changing_the_price_keeps_buyers_in(client, db, make_user, as_user):
    admin, buyer = make_user(role="admin"), make_user(role="student")
    model = _model(db, admin, price_inr=499, is_for_sale=True)
    db.add(ThreeDModelGrant(model_id=model.id, user_id=buyer.id))
    db.commit()
    as_user(admin)
    _set(client, model.id, price_inr=999, is_for_sale=False)
    assert db.query(ThreeDModelGrant).filter_by(model_id=model.id, user_id=buyer.id).count() == 1


def test_the_list_shows_price_and_sales(client, db, make_user, as_user):
    admin, one, two, three = (make_user(role="admin"), make_user(role="student"),
                              make_user(role="student"), make_user(role="student"))
    model = _model(db, admin, price_inr=500, discount_price_inr=400, is_for_sale=True)
    free = _model(db, admin)

    def sale(user, pay_id, status):
        order = Order(user_id=user.id, three_d_model_id=model.id, order_key=f"K-{pay_id}", order_status=status,
                      currency="INR", subtotal_amount=500, discount_amount=100, total_amount=400,
                      payment_method="razorpay_three_d_model", billing_email="")
        db.add(order)
        db.flush()
        db.add(OrderItem(order_id=order.id, course_id=None, ebook_id=None, three_d_model_id=model.id,
                         order_item_name="Heart", order_item_type="three_d_model_item", quantity=1, subtotal=500, total=400))
        db.add(Payment(user_id=user.id, order_id=order.id, payment_method="razorpay_three_d_model", gateway_payment_id=pay_id,
                       amount=400, currency="INR", payment_status=PaymentStatus.COMPLETED))
        if status == OrderStatus.COMPLETED:
            db.add(ThreeDModelGrant(model_id=model.id, user_id=user.id, order_id=order.id, source="purchase"))

    sale(one, "pay_1", OrderStatus.COMPLETED)
    sale(two, "pay_2", OrderStatus.COMPLETED)
    sale(three, "pay_3", OrderStatus.REFUNDED)
    db.add(ThreeDModelGrant(model_id=model.id, user_id=admin.id, source="admin"))   # a hand-grant
    db.commit()

    as_user(admin)
    rows = {row["id"]: row for row in client.get(ADMIN).json()["models"]}
    sales = rows[model.id]["sales"]
    assert sales == {"buyers": 2, "hand_grants": 1, "orders": 2, "revenue_inr": 800.0, "refunded": 1, "refunded_inr": 400.0, "licences": 0}
    assert rows[model.id]["effective_price_inr"] == 400 and rows[model.id]["campus_price_inr"] is None
    assert rows[free.id]["sales"] == {"buyers": 0, "hand_grants": 0, "orders": 0, "revenue_inr": 0.0, "refunded": 0, "refunded_inr": 0.0, "licences": 0}


def test_instructors_see_prices_but_not_the_campus_price(client, db, make_user, as_user):
    from tests.test_lab_models import auth

    admin, teacher = make_user(role="admin"), make_user(role="instructor")
    model = _model(db, admin, price_inr=500, discount_price_inr=400, campus_price_inr=4999, is_for_sale=True)
    auth(client, teacher)
    library = client.get("/api/v1/three-d/models").json()["library"]
    row = next(item for item in library if item["id"] == model.id)
    assert row["price_inr"] == 500 and row["effective_price_inr"] == 400 and row["is_paid"] is True and row["is_for_sale"] is True
    assert "campus_price_inr" not in row and "sales" not in row


def test_an_unpriced_model_looks_free_everywhere(client, db, make_user, as_user):
    from tests.test_lab_models import auth

    admin, teacher = make_user(role="admin"), make_user(role="instructor")
    model = _model(db, admin)
    auth(client, teacher)
    row = next(item for item in client.get("/api/v1/three-d/models").json()["library"] if item["id"] == model.id)
    assert row["is_paid"] is False and row["price_inr"] is None and row["effective_price_inr"] == 0
