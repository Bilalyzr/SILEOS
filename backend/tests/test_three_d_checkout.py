"""3D model pricing, phase 3: checkout, fulfilment and refunds.

The gateway is faked the way tests/test_library_payments.py fakes it: the order
create call records its payload and fetch echoes it back, so /verify sees the
real checkout-time notes (including the rupee price snapshot).
"""
import hashlib
import hmac

import pytest

from app.models.payment import Order, OrderItem, OrderStatus, Payment, PaymentStatus
from app.models.three_d import ThreeDModel, ThreeDModelGrant
from app.models.webhook_event import WebhookEvent, WebhookEventStatus
from tests.test_lab_models import glb

PRICE = 499


class FakeOrders:
    last_payload = None

    class order:
        @staticmethod
        def create(payload):
            FakeOrders.last_payload = payload
            return {"id": "order_TEST1", "amount": payload["amount"], "currency": "INR", "notes": payload["notes"]}

        @staticmethod
        def fetch(order_id):
            return {"id": order_id, "amount": FakeOrders.last_payload["amount"],
                    "amount_paid": FakeOrders.last_payload["amount"], "currency": "INR",
                    "notes": FakeOrders.last_payload["notes"]}


@pytest.fixture(autouse=True)
def _reset_fake_orders():
    FakeOrders.last_payload = None
    yield
    FakeOrders.last_payload = None


@pytest.fixture
def gateway(monkeypatch):
    import app.routers.payments as pay

    monkeypatch.setattr(pay, "_razorpay_client", lambda: FakeOrders)
    monkeypatch.setattr(pay, "_razorpay_creds", lambda: ("rzp_key", "secret"))


@pytest.fixture
def storage(tmp_path, monkeypatch):
    from app.routers import three_d

    monkeypatch.setattr(three_d, "BASE_DIR", str(tmp_path))
    return tmp_path


def _model(db, storage, admin, *, price=PRICE, discount=None, for_sale=True, library=True):
    (storage / str(admin.id)).mkdir(exist_ok=True)
    relative = f"{admin.id}/m-{price}-{discount}-{for_sale}-{library}.glb"
    (storage / relative).write_bytes(glb())
    row = ThreeDModel(owner_id=admin.id, title="Heart", file_path=relative, format="glb",
                      file_size_bytes=len(glb()), is_library=library, price_inr=price,
                      discount_price_inr=discount, is_for_sale=for_sale)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def _verify_body(model_id, payment_id="pay_TEST1", order_id="order_TEST1"):
    sig = hmac.new(b"secret", f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()
    return {"razorpay_order_id": order_id, "razorpay_payment_id": payment_id,
            "razorpay_signature": sig, "three_d_model_id": model_id}


def _buy(client, model_id):
    created = client.post("/api/v1/payments/create-order", json={"three_d_model_id": model_id})
    assert created.status_code == 200, created.text
    return client.post("/api/v1/payments/verify", json=_verify_body(model_id))


def _can_open(client, model):
    return client.get(f"/api/v1/three-d/models/{model.id}/file").status_code


# ---------------------------------------------------------------- create-order

class TestCheckout:
    def test_exactly_one_target(self, client, as_user, student_user):
        as_user(student_user)
        for body in ({"course_id": 1, "three_d_model_id": 1}, {"ebook_id": 1, "three_d_model_id": 1},
                     {"bundle_id": 1, "three_d_model_id": 1}, {"invoice_id": 1, "three_d_model_id": 1}):
            assert client.post("/api/v1/payments/create-order", json=body).status_code == 422
        sig = hmac.new(b"secret", b"order_X|pay_X", hashlib.sha256).hexdigest()
        assert client.post("/api/v1/payments/verify", json={
            "razorpay_order_id": "order_X", "razorpay_payment_id": "pay_X", "razorpay_signature": sig,
            "course_id": 1, "three_d_model_id": 1}).status_code == 422

    def test_order_uses_the_server_price_and_a_snapshot(self, client, db, make_user, as_user, student_user, storage, gateway):
        model = _model(db, storage, make_user(role="admin"), price=500, discount=350)
        as_user(student_user)
        response = client.post("/api/v1/payments/create-order", json={"three_d_model_id": model.id})
        assert response.status_code == 200, response.text
        assert FakeOrders.last_payload["amount"] == 35000          # discount honoured, in paise
        notes = FakeOrders.last_payload["notes"]
        assert notes["three_d_model_id"] == str(model.id) and notes["user_id"] == str(student_user.id)
        assert notes["model_price_inr"] == "350" and notes["model_list_price_inr"] == "500"
        assert notes["model_discount_inr"] == "150"

    def test_coupons_are_rejected(self, client, db, make_user, as_user, student_user, storage, gateway):
        model = _model(db, storage, make_user(role="admin"))
        as_user(student_user)
        response = client.post("/api/v1/payments/create-order",
                               json={"three_d_model_id": model.id, "coupon_code": "SAVE10"})
        assert response.status_code == 400 and "Coupons" in response.json()["detail"]
        assert FakeOrders.last_payload is None

    @pytest.mark.parametrize("kwargs,status", [
        (dict(for_sale=False), 404),          # unlisted: looks like it does not exist
        (dict(library=False), 404),           # only library models can be sold
        (dict(price=None), 400),              # free
        (dict(price=100, discount=0), 400),   # a discount down to zero is free
    ])
    def test_models_that_cannot_be_bought(self, client, db, make_user, as_user, student_user, storage, gateway, kwargs, status):
        model = _model(db, storage, make_user(role="admin"), **kwargs)
        as_user(student_user)
        assert client.post("/api/v1/payments/create-order", json={"three_d_model_id": model.id}).status_code == status
        assert FakeOrders.last_payload is None

    def test_unknown_model_is_404(self, client, as_user, student_user, gateway):
        as_user(student_user)
        assert client.post("/api/v1/payments/create-order", json={"three_d_model_id": 99999}).status_code == 404

    def test_people_who_already_have_access_get_409(self, client, db, make_user, as_user, student_user, storage, gateway, monkeypatch):
        admin, buyer, member = make_user(role="admin"), make_user(role="student"), make_user(role="student")
        model = _model(db, storage, admin)
        db.add(ThreeDModelGrant(model_id=model.id, user_id=buyer.id))
        db.commit()
        for user in (buyer, admin):                      # an existing buyer, and the owner
            as_user(user)
            assert client.post("/api/v1/payments/create-order", json={"three_d_model_id": model.id}).status_code == 409
        from app.services import growth_fulfillment
        monkeypatch.setattr(growth_fulfillment, "asset_access", lambda db_, uid, mid: uid == member.id)
        as_user(member)                                  # a licensed campus member
        assert client.post("/api/v1/payments/create-order", json={"three_d_model_id": model.id}).status_code == 409
        assert FakeOrders.last_payload is None


# ---------------------------------------------------------------------- verify

class TestVerify:
    def test_a_paid_purchase_unlocks_the_model_end_to_end(self, client, db, make_user, as_user, student_user, storage, gateway):
        model = _model(db, storage, make_user(role="admin"))
        as_user(student_user)
        assert _can_open(client, model) == 403                       # locked before paying
        response = _buy(client, model.id)
        assert response.status_code == 200, response.text
        assert _can_open(client, model) == 200                       # open after paying

        grant = db.query(ThreeDModelGrant).filter_by(model_id=model.id, user_id=student_user.id).one()
        assert grant.source == "purchase" and grant.order_id is not None
        order = db.query(Order).filter(Order.three_d_model_id == model.id).one()
        assert float(order.total_amount) == PRICE and order.order_status == OrderStatus.COMPLETED
        assert order.payment_method == "razorpay_three_d_model"
        item = db.query(OrderItem).filter_by(order_id=order.id).one()
        assert item.order_item_type == "three_d_model_item"
        assert item.three_d_model_id == model.id and item.course_id is None and item.ebook_id is None
        payment = db.query(Payment).filter_by(gateway_payment_id="pay_TEST1").one()
        assert payment.payment_status == PaymentStatus.COMPLETED and float(payment.amount) == PRICE

    def test_verifying_twice_changes_nothing(self, client, db, make_user, as_user, student_user, storage, gateway):
        model = _model(db, storage, make_user(role="admin"))
        as_user(student_user)
        assert _buy(client, model.id).status_code == 200
        assert client.post("/api/v1/payments/verify", json=_verify_body(model.id)).status_code in (200, 409)
        assert db.query(Order).filter(Order.three_d_model_id == model.id).count() == 1
        assert db.query(Payment).filter_by(gateway_payment_id="pay_TEST1").count() == 1
        assert db.query(ThreeDModelGrant).filter_by(model_id=model.id).count() == 1

    def test_a_bad_signature_grants_nothing(self, client, db, make_user, as_user, student_user, storage, gateway):
        model = _model(db, storage, make_user(role="admin"))
        as_user(student_user)
        client.post("/api/v1/payments/create-order", json={"three_d_model_id": model.id})
        body = _verify_body(model.id)
        body["razorpay_signature"] = "0" * 64
        assert client.post("/api/v1/payments/verify", json=body).status_code == 400
        assert db.query(ThreeDModelGrant).count() == 0 and db.query(Payment).count() == 0

    def test_an_underpaid_order_grants_nothing(self, client, db, make_user, as_user, student_user, storage, gateway):
        model = _model(db, storage, make_user(role="admin"))
        as_user(student_user)
        client.post("/api/v1/payments/create-order", json={"three_d_model_id": model.id})
        FakeOrders.last_payload = {**FakeOrders.last_payload, "amount": 100}   # the gateway says less was paid
        response = client.post("/api/v1/payments/verify", json=_verify_body(model.id))
        assert response.status_code == 400
        assert db.query(ThreeDModelGrant).count() == 0

    def test_someone_elses_order_is_refused(self, client, db, make_user, as_user, student_user, storage, gateway):
        model = _model(db, storage, make_user(role="admin"))
        as_user(student_user)
        client.post("/api/v1/payments/create-order", json={"three_d_model_id": model.id})
        as_user(make_user(role="student"))
        assert client.post("/api/v1/payments/verify", json=_verify_body(model.id)).status_code == 403
        assert db.query(ThreeDModelGrant).count() == 0

    def test_the_order_must_be_for_this_model(self, client, db, make_user, as_user, student_user, storage, gateway):
        admin = make_user(role="admin")
        first, second = _model(db, storage, admin, price=300), _model(db, storage, admin, price=600)
        as_user(student_user)
        client.post("/api/v1/payments/create-order", json={"three_d_model_id": first.id})
        assert client.post("/api/v1/payments/verify", json=_verify_body(second.id)).status_code == 400
        assert db.query(ThreeDModelGrant).count() == 0

    def test_a_price_change_after_checkout_does_not_change_the_deal(self, client, db, make_user, as_user, student_user, storage, gateway):
        model = _model(db, storage, make_user(role="admin"))
        as_user(student_user)
        client.post("/api/v1/payments/create-order", json={"three_d_model_id": model.id})
        model.price_inr = 999
        db.commit()
        assert client.post("/api/v1/payments/verify", json=_verify_body(model.id)).status_code == 200
        assert float(db.query(Order).filter(Order.three_d_model_id == model.id).one().total_amount) == PRICE


# --------------------------------------------------------- webhook and sweeper

def _captured_event(db, user, model_id, *, amount_paise=PRICE * 100, pay_id="pay_WEB1", event_id="evt_m1", snapshot=str(PRICE)):
    event = WebhookEvent(
        event_id=event_id, event_type="payment.captured",
        payload={"payload": {"payment": {"entity": {
            "id": pay_id, "order_id": "order_WEB1", "amount": amount_paise, "currency": "INR",
            "notes": {"three_d_model_id": str(model_id), "user_id": str(user.id), "model_price_inr": snapshot},
        }}}},
        signature_valid=True)
    db.add(event)
    db.commit()
    return event


class FakeRzpClient:
    def __init__(self, orders, payments_by_order):
        self._orders, self._pbo, self.order = orders, payments_by_order, self

    def all(self, opts):
        return {"items": self._orders}

    def payments(self, order_id):
        return {"items": self._pbo.get(order_id, [])}


class TestWebhookAndSweeper:
    def test_the_webhook_grants_access(self, db, make_user, student_user, storage):
        from app.services.webhook_processor import process_webhook_event

        model = _model(db, storage, make_user(role="admin"))
        event = _captured_event(db, student_user, model.id)
        process_webhook_event(db, event)
        assert event.status == WebhookEventStatus.PROCESSED, event.last_error
        grant = db.query(ThreeDModelGrant).filter_by(model_id=model.id, user_id=student_user.id).one()
        assert grant.source == "purchase" and grant.order_id is not None
        assert float(db.query(Order).filter(Order.three_d_model_id == model.id).one().total_amount) == PRICE

    def test_a_duplicate_webhook_changes_nothing(self, db, make_user, student_user, storage):
        from app.services.webhook_processor import process_webhook_event

        model = _model(db, storage, make_user(role="admin"))
        process_webhook_event(db, _captured_event(db, student_user, model.id))
        process_webhook_event(db, _captured_event(db, student_user, model.id, event_id="evt_m2"))
        assert db.query(Payment).count() == 1 and db.query(ThreeDModelGrant).count() == 1

    def test_verify_and_webhook_produce_the_same_rows(self, client, db, make_user, as_user, student_user, storage, gateway):
        from app.services.webhook_processor import process_webhook_event

        model = _model(db, storage, make_user(role="admin"), price=500, discount=350)
        as_user(student_user)
        client.post("/api/v1/payments/create-order", json={"three_d_model_id": model.id})
        assert client.post("/api/v1/payments/verify", json=_verify_body(model.id)).status_code == 200
        process_webhook_event(db, _captured_event(db, student_user, model.id, amount_paise=35000,
                                                  pay_id="pay_TEST1", event_id="evt_dup", snapshot="350"))
        assert db.query(Order).filter(Order.three_d_model_id == model.id).count() == 1
        assert db.query(Payment).count() == 1 and db.query(ThreeDModelGrant).count() == 1

    def test_the_sweeper_recovers_an_orphaned_capture(self, db, make_user, student_user, storage):
        from app.services.reconciliation import reconcile_gateway_orders

        model = _model(db, storage, make_user(role="admin"))
        order = {"id": "order_SW1", "status": "paid",
                 "notes": {"three_d_model_id": str(model.id), "user_id": str(student_user.id), "model_price_inr": str(PRICE)}}
        captured = {"id": "pay_SW1", "status": "captured", "amount": PRICE * 100, "currency": "INR"}
        assert reconcile_gateway_orders(db, FakeRzpClient([order], {"order_SW1": [captured]})) == 1
        assert db.query(ThreeDModelGrant).filter_by(model_id=model.id, user_id=student_user.id).count() == 1
        assert reconcile_gateway_orders(db, FakeRzpClient([order], {"order_SW1": [captured]})) == 0   # nothing left to do

    def test_a_deleted_model_still_records_the_money(self, db, make_user, student_user, monkeypatch):
        from app.services import email_service
        from app.services.webhook_processor import process_webhook_event

        alerts = []
        monkeypatch.setattr(email_service.EmailService, "send_payment_alert", staticmethod(lambda *a, **k: alerts.append(a)))
        event = _captured_event(db, student_user, 424242)
        process_webhook_event(db, event)
        assert db.query(Payment).filter_by(gateway_payment_id="pay_WEB1").count() == 1
        assert db.query(ThreeDModelGrant).count() == 0 and alerts


# --------------------------------------------------------------------- refunds

@pytest.fixture
def refund_gateway(monkeypatch):
    from app.services import refund_service

    calls = []

    def fake(gateway_payment_id, amount_paise, reason):
        calls.append((gateway_payment_id, amount_paise, reason))
        return {"status": "processed", "refund_id": f"rfnd_{len(calls)}", "amount": amount_paise, "currency": "INR"}

    monkeypatch.setattr(refund_service, "_gateway_refund", fake)
    return calls


def _refund_event(db, pay_id, *, amount=PRICE * 100, event_id="evt_rf1"):
    event = WebhookEvent(
        event_id=event_id, event_type="refund.processed",
        payload={"payload": {"refund": {"entity": {
            "id": "rfnd_WH1", "payment_id": pay_id, "amount": amount, "currency": "INR", "status": "processed"}}}},
        signature_valid=True)
    db.add(event)
    db.commit()
    return event


class TestRefunds:
    REASON = "Bought the wrong model by mistake, refund approved"

    def test_an_admin_refund_removes_access_at_once(self, client, db, make_user, as_user, student_user, storage, gateway, refund_gateway):
        from app.services.refund_service import refund_order

        model = _model(db, storage, make_user(role="admin"))
        as_user(student_user)
        assert _buy(client, model.id).status_code == 200
        assert _can_open(client, model) == 200
        order = db.query(Order).filter(Order.three_d_model_id == model.id).one()

        result = refund_order(db, order.id, reason=self.REASON, actor_id=1)
        assert result["revoked_model_ids"] == [model.id] and result["revoked_course_ids"] == []
        assert refund_gateway == [("pay_TEST1", PRICE * 100, self.REASON)]
        assert db.query(ThreeDModelGrant).filter_by(model_id=model.id, user_id=student_user.id).count() == 0
        assert _can_open(client, model) == 403
        db.refresh(order)
        assert order.order_status == OrderStatus.REFUNDED

    def test_only_the_refunded_orders_grant_is_removed(self, db, make_user, student_user, storage, refund_gateway):
        from app.services.refund_service import refund_order
        from app.services.webhook_processor import process_webhook_event

        admin, other = make_user(role="admin"), make_user(role="student")
        first, second = _model(db, storage, admin, price=300), _model(db, storage, admin, price=600)
        process_webhook_event(db, _captured_event(db, student_user, first.id, amount_paise=30000, pay_id="pay_A", event_id="e_a", snapshot="300"))
        process_webhook_event(db, _captured_event(db, student_user, second.id, amount_paise=60000, pay_id="pay_B", event_id="e_b", snapshot="600"))
        db.add(ThreeDModelGrant(model_id=first.id, user_id=other.id, source="admin"))   # an admin hand-grant
        db.commit()

        refund_order(db, db.query(Order).filter(Order.three_d_model_id == first.id).one().id, reason=self.REASON, actor_id=1)
        assert db.query(ThreeDModelGrant).filter_by(model_id=first.id, user_id=student_user.id).count() == 0
        assert db.query(ThreeDModelGrant).filter_by(model_id=second.id, user_id=student_user.id).count() == 1
        assert db.query(ThreeDModelGrant).filter_by(model_id=first.id, user_id=other.id).count() == 1

    def test_a_full_refund_from_the_gateway_dashboard_removes_access(self, db, make_user, student_user, storage):
        from app.services.webhook_processor import process_webhook_event

        model = _model(db, storage, make_user(role="admin"))
        process_webhook_event(db, _captured_event(db, student_user, model.id))
        event = _refund_event(db, "pay_WEB1")
        process_webhook_event(db, event)
        assert event.status == WebhookEventStatus.PROCESSED, event.last_error
        assert db.query(ThreeDModelGrant).filter_by(model_id=model.id).count() == 0

    def test_a_partial_refund_keeps_access(self, db, make_user, student_user, storage):
        from app.services.webhook_processor import process_webhook_event

        model = _model(db, storage, make_user(role="admin"))
        process_webhook_event(db, _captured_event(db, student_user, model.id))
        process_webhook_event(db, _refund_event(db, "pay_WEB1", amount=10000))
        assert db.query(ThreeDModelGrant).filter_by(model_id=model.id).count() == 1

    def test_a_late_duplicate_capture_cannot_undo_a_refund(self, db, make_user, student_user, storage):
        from app.services.fulfillment_service import fulfill_model_purchase
        from app.services.webhook_processor import process_webhook_event

        model = _model(db, storage, make_user(role="admin"))
        process_webhook_event(db, _captured_event(db, student_user, model.id))
        process_webhook_event(db, _refund_event(db, "pay_WEB1"))
        assert db.query(ThreeDModelGrant).count() == 0
        fulfill_model_purchase(db, user=student_user, model_id=model.id, razorpay_order_id="order_WEB1",
                               razorpay_payment_id="pay_WEB1", paid_amount=float(PRICE))
        db.commit()
        assert db.query(ThreeDModelGrant).count() == 0


class TestPlatformKeepsTheMoney:
    def test_a_model_sale_creates_no_instructor_earning_and_no_enrolment(self, client, db, make_user, as_user, student_user, storage, gateway):
        from app.models.enrollment import Enrollment
        from app.models.payment import Earning

        model = _model(db, storage, make_user(role="admin"))
        as_user(student_user)
        assert _buy(client, model.id).status_code == 200
        assert db.query(Earning).count() == 0
        assert db.query(Enrollment).count() == 0


class TestRevenueReporting:
    def test_each_model_is_named_in_the_admin_revenue_breakdown(self, client, db, make_user, student_user, storage):
        """A model line has no course and no ebook; unfixed it showed as 'Course #None'."""
        from app.core.security import create_access_token
        from app.services.fulfillment_service import fulfill_model_purchase

        admin = make_user(role="admin")
        heart = _model(db, storage, admin, price=500)
        lung = _model(db, storage, admin, price=300)
        for model, pay_id, amount in ((heart, "pay_R1", 500.0), (lung, "pay_R2", 300.0)):
            model.title = "Heart" if model is heart else "Lung"
            fulfill_model_purchase(db, user=student_user, model_id=model.id, razorpay_order_id="order_" + pay_id,
                                   razorpay_payment_id=pay_id, paid_amount=amount)
        db.commit()
        client.headers["Authorization"] = "Bearer " + create_access_token({"sub": str(admin.id)})
        body = client.get("/api/v1/admin/revenue").json()
        rows = {row["course_title"]: row for row in body["top_courses"]}
        assert "Course #None" not in rows and "Uncategorized" not in rows
        assert rows["Heart"]["revenue"] == 500.0 and rows["Heart"]["transactions"] == 1
        assert rows["Lung"]["revenue"] == 300.0
        assert body["course_revenue"] == 800.0
