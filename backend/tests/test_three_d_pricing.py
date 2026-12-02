"""3D model pricing, phase 1: data model and pricing rules."""
from types import SimpleNamespace

import pytest
from sqlalchemy.exc import IntegrityError

from app.models.three_d import ThreeDModel, ThreeDModelGrant
from app.models.payment import Order, OrderItem
from app.services import three_d_pricing as pricing


def _model(db, owner, **extra):
    row = ThreeDModel(owner_id=owner.id, title="Heart", file_path=f"{owner.id}/heart.glb", is_library=True, **extra)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def test_new_models_are_free_and_not_for_sale(db, make_user):
    model = _model(db, make_user(role="admin"))
    assert model.price_inr is None and model.discount_price_inr is None and model.campus_price_inr is None
    assert model.is_for_sale is False
    assert pricing.is_paid(model) is False
    assert pricing.effective_price_inr(model) == 0


def test_price_discount_and_effective_price(db, make_user):
    model = _model(db, make_user(role="admin"), price_inr=499, discount_price_inr=299, campus_price_inr=4999, is_for_sale=True)
    assert pricing.is_paid(model) and pricing.can_buy_now(model)
    assert pricing.effective_price_inr(model) == 299
    model.discount_price_inr = None
    assert pricing.effective_price_inr(model) == 499


def test_unlisting_never_makes_a_paid_model_free(db, make_user):
    model = _model(db, make_user(role="admin"), price_inr=499, is_for_sale=False)
    assert pricing.is_paid(model) is True
    assert pricing.can_buy_now(model) is False


def test_one_grant_per_user_and_model(db, make_user):
    admin, buyer = make_user(role="admin"), make_user(role="student")
    model = _model(db, admin, price_inr=499, is_for_sale=True)
    db.add(ThreeDModelGrant(model_id=model.id, user_id=buyer.id))
    db.commit()
    db.add(ThreeDModelGrant(model_id=model.id, user_id=buyer.id))
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_orders_and_items_can_point_at_a_model(db, make_user):
    columns = {c.name for c in Order.__table__.columns}, {c.name for c in OrderItem.__table__.columns}
    assert all("three_d_model_id" in names for names in columns)


@pytest.mark.parametrize("kwargs,message", [
    (dict(is_library=False, price_inr=100), "Only library models"),
    (dict(is_library=True, price_inr=-5), "cannot be negative"),
    (dict(is_library=True, price_inr=100, discount_price_inr=100), "lower than the price"),
    (dict(is_library=True, price_inr=None, discount_price_inr=50), "Set a price"),
    (dict(is_library=True, price_inr=None, campus_price_inr=900), "Set a price"),
    (dict(is_library=True, price_inr=None, is_for_sale=True), "needs a price"),
    (dict(is_library=True, price_inr=12.5), "whole number"),
    (dict(is_library=True, price_inr=True), "whole number"),
])
def test_validate_pricing_rejects(kwargs, message):
    with pytest.raises(ValueError, match=message):
        pricing.validate_pricing(**kwargs)


def test_validate_pricing_accepts_valid_and_free():
    pricing.validate_pricing(is_library=True, price_inr=499, discount_price_inr=299, campus_price_inr=4999, is_for_sale=True)
    pricing.validate_pricing(is_library=False, price_inr=None)
    pricing.validate_pricing(is_library=False, price_inr=0)


def test_migration_0054_upgrades_and_rolls_back():
    """Run alembic 0054 on a scratch database: columns and the grants table appear, and downgrade removes them."""
    import importlib.util
    from pathlib import Path

    import sqlalchemy as sa
    from alembic.migration import MigrationContext
    from alembic.operations import Operations

    path = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0054_three_d_model_pricing.py"
    spec = importlib.util.spec_from_file_location("migration_0054", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)

    engine = sa.create_engine("sqlite://")
    with engine.begin() as conn:
        for ddl in (
            "create table users (id integer primary key)",
            "create table orders (id integer primary key)",
            "create table order_items (id integer primary key, order_id integer)",
            "create table three_d_models (id integer primary key, title varchar(200))",
        ):
            conn.execute(sa.text(ddl))
        with Operations.context(MigrationContext.configure(conn)):
            migration.upgrade()
            migration.upgrade()  # running it twice must be harmless
        insp = sa.inspect(conn)
        assert {"price_inr", "discount_price_inr", "campus_price_inr", "is_for_sale"} <= {c["name"] for c in insp.get_columns("three_d_models")}
        assert insp.has_table("three_d_model_grants")
        assert "three_d_model_id" in {c["name"] for c in insp.get_columns("orders")}
        assert "three_d_model_id" in {c["name"] for c in insp.get_columns("order_items")}
        with Operations.context(MigrationContext.configure(conn)):
            migration.downgrade()
        insp = sa.inspect(conn)
        assert not insp.has_table("three_d_model_grants")
        assert "price_inr" not in {c["name"] for c in insp.get_columns("three_d_models")}
        assert "three_d_model_id" not in {c["name"] for c in insp.get_columns("orders")}
