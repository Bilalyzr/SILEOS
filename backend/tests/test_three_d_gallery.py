"""Meiporul AR gallery: collection models, public listing, gated streaming.

The gallery (frontend /meiporul-ar) renders library models tagged with
collection "meiporul-ar": free models are public showroom content and stream
to anyone; paid ones stream only to buyers, licensed campus members, the owner
and admins, and the public listing reports them as locked.
"""

import os

import pytest

from app.models.course import Course
from app.models.three_d import ThreeDModel
from tests.test_coding_analytics import _enrol

GALLERY = "/api/v1/three-d/gallery"
FILES = "/api/v1/three-d/models"


def _preview_request(client, model_id):
    return client.post(f"{FILES}/{model_id}/preview")


def _admin(db):
    from app.models.user import User

    admin = User(
        user_login="gallery_admin", user_pass="x", user_nicename="gallery_admin",
        user_email="gallery_admin@example.com", display_name="Gallery Admin",
        role="admin",
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin


def _model(db, admin, *, title, for_sale=False, price=None, collection="meiporul-ar", category="Surfaces", library=True):
    path = os.path.join("1", f"{title.lower().replace(' ', '-')}.glb")
    m = ThreeDModel(
        owner_id=admin.id,
        title=title,
        file_path=path,
        file_size_bytes=1024,
        format="glb",
        is_library=library,
        collection=collection,
        category=category,
        description=f"{title}: a verification model.",
        price_inr=price,
        discount_price_inr=None,
        campus_price_inr=None,
        is_for_sale=for_sale,
    )
    db.add(m)
    db.commit()
    db.refresh(m)
    return m


def _write_file(db, model, admin):
    """Put a real file where _resolve looks for it (BASE_DIR/<owner>/<rel>)."""
    from app.routers.three_d import BASE_DIR

    full = os.path.join(BASE_DIR, str(admin.id), os.path.basename(model.file_path))
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "wb") as fh:
        fh.write(b"glTF-binary")
    return full


@pytest.fixture(autouse=True)
def _fresh_preview_budget():
    """The preview limiter is per-IP in-memory and tests all share one IP."""
    from app.routers import three_d as router_mod

    router_mod._preview_issued.clear()
    yield
    router_mod._preview_issued.clear()


@pytest.fixture()
def gallery_admin(db):
    return _admin(db)


class TestGalleryListing:
    def test_lists_only_gallery_models_with_access_states(self, client, db, as_user, make_user, gallery_admin):
        free = _model(db, gallery_admin, title="Free torus")
        paid = _model(db, gallery_admin, title="Paid knot", for_sale=True, price=499)
        _model(db, gallery_admin, title="Private upload", collection=None)
        _model(db, gallery_admin, title="Draft not in library", library=False)
        student = make_user(role="student")
        as_user(student)

        r = client.get(GALLERY)
        assert r.status_code == 200, r.text
        items = {item["id"]: item for item in r.json()}
        assert set(items) == {free.id, paid.id}
        assert items[free.id]["status"] == "free"
        assert items[free.id]["category"] == "Surfaces"
        assert items[paid.id]["status"] == "locked"
        assert items[paid.id]["effective_price_inr"] == 499

    def test_buyer_sees_the_paid_model_as_owned(self, client, db, as_user, make_user, gallery_admin):
        paid = _model(db, gallery_admin, title="Paid knot", for_sale=True, price=499)
        student = make_user(role="student")
        from app.models.three_d import ThreeDModelGrant

        db.add(ThreeDModelGrant(user_id=student.id, model_id=paid.id, order_id=None))
        db.commit()
        as_user(student)

        body = client.get(GALLERY).json()
        assert [item["status"] for item in body if item["id"] == paid.id] == ["owned"]


class TestGalleryStreaming:
    def test_free_gallery_model_streams_to_anonymous(self, client, db, as_user, gallery_admin):
        free = _model(db, gallery_admin, title="Free torus")
        _write_file(db, free, gallery_admin)

        r = client.get(f"{FILES}/{free.id}/file")  # no Authorization header at all
        assert r.status_code == 200, r.text
        assert r.content == b"glTF-binary"

    def test_free_gallery_model_streams_to_a_logged_in_student_without_any_relationship(self, client, db, as_user, make_user, gallery_admin):
        free = _model(db, gallery_admin, title="Free torus")
        _write_file(db, free, gallery_admin)
        student = make_user(role="student")
        as_user(student)

        r = client.get(f"{FILES}/{free.id}/file")
        assert r.status_code == 200, r.text
        assert r.content == b"glTF-binary"

    def test_paid_gallery_model_is_locked_for_anonymous_and_non_buyers(self, client, db, as_user, make_user, gallery_admin):
        paid = _model(db, gallery_admin, title="Paid knot", for_sale=True, price=499)
        _write_file(db, paid, gallery_admin)
        student = make_user(role="student")

        r = client.get(f"{FILES}/{paid.id}/file")  # anonymous
        assert r.status_code == 401, r.text
        assert "paid" in r.json()["detail"]

        as_user(student)
        r = client.get(f"{FILES}/{paid.id}/file")
        assert r.status_code == 403, r.text

    def test_buyer_streams_the_paid_model(self, client, db, as_user, make_user, gallery_admin):
        paid = _model(db, gallery_admin, title="Paid knot", for_sale=True, price=499)
        _write_file(db, paid, gallery_admin)
        student = make_user(role="student")
        from app.models.three_d import ThreeDModelGrant

        db.add(ThreeDModelGrant(user_id=student.id, model_id=paid.id, order_id=None))
        db.commit()
        as_user(student)

        r = client.get(f"{FILES}/{paid.id}/file")
        assert r.status_code == 200, r.text
        assert r.content == b"glTF-binary"

    def test_a_model_that_leaves_the_collection_stops_streaming_publicly(self, client, db, as_user, gallery_admin):
        free = _model(db, gallery_admin, title="Free torus")
        _write_file(db, free, gallery_admin)
        assert client.get(f"{FILES}/{free.id}/file").status_code == 200

        free.collection = None
        db.commit()
        r = client.get(f"{FILES}/{free.id}/file")  # anonymous again
        assert r.status_code == 401, r.text


class TestAdminGalleryFields:
    def test_pricing_and_collection_are_set_through_the_admin_api(self, client, db, as_user, gallery_admin):
        model = _model(db, gallery_admin, title="Free torus", collection=None)
        as_user(gallery_admin)

        # Pricing endpoint: set a price -> the model becomes payable.
        r = client.patch(
            f"/api/v1/admin/content-library/three-d/{model.id}/pricing",
            json={"price_inr": 299, "discount_price_inr": None, "campus_price_inr": None, "is_for_sale": True},
        )
        assert r.status_code == 200, r.text

        # Generic PATCH: put it into the gallery with display copy.
        r = client.patch(
            f"/api/v1/admin/content-library/three-d/{model.id}",
            json={"collection": "meiporul-ar", "category": "Solids", "description": "A torus."},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["collection"] == "meiporul-ar"
        assert body["category"] == "Solids"
        assert body["description"] == "A torus."
        assert body["is_for_sale"] is True and body["price_inr"] == 299

        # Clearing the price makes it free again; collection is independent.
        r = client.patch(
            f"/api/v1/admin/content-library/three-d/{model.id}/pricing",
            json={"price_inr": None, "discount_price_inr": None, "campus_price_inr": None, "is_for_sale": False},
        )
        assert r.status_code == 200, r.text
        assert client.get(GALLERY).json()[0]["status"] == "free"

    def test_gallery_requires_library_models(self, client, db, as_user, gallery_admin):
        model = _model(db, gallery_admin, title="Loose upload", library=False)
        as_user(gallery_admin)
        r = client.patch(
            f"/api/v1/admin/content-library/three-d/{model.id}",
            json={"collection": "meiporul-ar"},
        )
        assert r.status_code == 200, r.text
        assert client.get(GALLERY).json() == []


class TestPaidModelPreview:
    """The gallery's 20-second teaser: a short-lived signed token unlocks ONE
    paid model's file stream, without creating an entitlement."""

    def _preview(self, client, model_id):
        return client.post(f"{FILES}/{model_id}/preview")

    def _setup_paid(self, db, gallery_admin):
        paid = _model(db, gallery_admin, title="Paid knot", for_sale=True, price=499)
        _write_file(db, paid, gallery_admin)
        return paid

    def test_preview_issues_a_token_that_unlocks_the_stream_for_anyone(self, client, db, as_user, gallery_admin):
        paid = self._setup_paid(db, gallery_admin)

        # Anonymous visitor (no Authorization header anywhere in this test).
        r = self._preview(client, paid.id)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["model_id"] == paid.id
        assert body["preview_token"]

        stream = client.get(f"{FILES}/{paid.id}/file", params={"preview_token": body["preview_token"]})
        assert stream.status_code == 200, stream.text
        assert stream.content.startswith(b"glTF")

        # Without the token the same stream stays locked (401 anonymous / 403 logged-in).
        assert client.get(f"{FILES}/{paid.id}/file").status_code == 401

    def test_preview_token_is_bound_to_its_model(self, client, db, as_user, gallery_admin):
        paid = self._setup_paid(db, gallery_admin)
        other = _model(db, gallery_admin, title="Other paid", for_sale=True, price=199)

        body = self._preview(client, paid.id).json()
        stream = client.get(f"{FILES}/{other.id}/file", params={"preview_token": body["preview_token"]})
        assert stream.status_code in (401, 403), stream.text

    def test_preview_rejects_free_models_and_unknown_ids(self, client, db, as_user, gallery_admin):
        free = _model(db, gallery_admin, title="Free torus", for_sale=False)
        assert self._preview(client, free.id).status_code == 422
        assert self._preview(client, 999999).status_code == 404

    def test_preview_is_rate_limited_per_ip(self, client, db, as_user, gallery_admin):
        from app.routers import three_d as router_mod

        paid = self._setup_paid(db, gallery_admin)
        limit = router_mod.PREVIEW_RATE_PER_MINUTE
        seen_429 = False
        for _ in range(limit + 1):
            r = self._preview(client, paid.id)
            if r.status_code == 429:
                seen_429 = True
                break
        assert seen_429, "expected a 429 once the per-IP preview budget is spent"


class TestGalleryCachingAndPreviewTtl:
    def test_free_gallery_file_is_publicly_cacheable(self, client, db, as_user, gallery_admin):
        free = _model(db, gallery_admin, title="Free torus")
        _write_file(db, free, gallery_admin)

        r = client.get(f"{FILES}/{free.id}/file")
        assert r.status_code == 200, r.text
        assert "public" in r.headers["cache-control"] and "max-age" in r.headers["cache-control"]

    def test_paid_gallery_file_stays_no_store(self, client, db, as_user, gallery_admin):
        paid = _model(db, gallery_admin, title="Paid knot", for_sale=True, price=499)
        _write_file(db, paid, gallery_admin)

        as_user(gallery_admin)  # buyers/owners get the file; header must still be no-store
        r = client.get(f"{FILES}/{paid.id}/file")
        assert r.status_code == 200, r.text
        assert "no-store" in r.headers["cache-control"]

    def test_gallery_listing_is_never_cached(self, client, db, as_user, gallery_admin):
        _model(db, gallery_admin, title="Free torus")
        r = client.get(GALLERY)
        assert r.status_code == 200, r.text
        assert "no-store" in r.headers["cache-control"]

    def test_preview_token_lives_longer_than_a_slow_mesh_download(self, client, db, as_user, gallery_admin):
        paid = _model(db, gallery_admin, title="Paid knot", for_sale=True, price=499)
        r = _preview_request(client, paid.id)
        assert r.status_code == 200, r.text
        assert r.json()["expires_in"] == 60
