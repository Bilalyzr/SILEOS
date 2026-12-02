"""3D model pricing, phase 2: who may open a paid model."""
import pytest

from app.models.course import Course, Lesson
from app.models.enrollment import Enrollment
from app.models.three_d import ThreeDModel, ThreeDModelGrant
from tests.test_lab_models import auth, glb

PRICE = 499


@pytest.fixture
def storage(tmp_path, monkeypatch):
    from app.routers import three_d

    monkeypatch.setattr(three_d, "BASE_DIR", str(tmp_path))
    return tmp_path


def _library_model(db, storage, admin, *, price=None, for_sale=True, tiers=None):
    (storage / str(admin.id)).mkdir(exist_ok=True)
    relative = f"{admin.id}/library-{price}.glb"
    (storage / relative).write_bytes(glb())
    row = ThreeDModel(
        owner_id=admin.id, title="Heart", file_path=relative, format="glb", file_size_bytes=len(glb()),
        is_library=True, price_inr=price, is_for_sale=for_sale, tier_files=tiers,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def _course_with(db, author, model, *, student=None):
    course = Course(post_author=author.id, post_title="Anatomy", course_type="meiporul", post_status="publish")
    db.add(course)
    db.flush()
    db.add(Lesson(post_author=author.id, post_parent=course.id, post_title="Heart", post_status="publish",
                  post_type="lesson", menu_order=1, lesson_preview=False,
                  lesson_content_type="three_d", three_d_model_id=model.id))
    if student is not None:
        db.add(Enrollment(course_id=course.id, user_id=student.id, enrollment_status="enrolled"))
    db.commit()
    return course


def _get(client, model, tier=None):
    suffix = f"?tier={tier}" if tier else ""
    return client.get(f"/api/v1/three-d/models/{model.id}/file{suffix}")


def test_free_model_access_is_unchanged(client, db, make_user, as_user, storage):
    admin, teacher, student = make_user(role="admin"), make_user(role="instructor"), make_user(role="student")
    model = _library_model(db, storage, admin, price=None)
    _course_with(db, teacher, model, student=student)
    as_user(teacher)
    assert _get(client, model).status_code == 200      # instructor library shortcut
    as_user(student)
    assert _get(client, model).status_code == 200      # enrolled in a lesson that uses it
    as_user(make_user(role="student"))
    assert _get(client, model).status_code == 403      # a stranger, as before


def test_price_of_zero_is_free(client, db, make_user, as_user, storage):
    admin, teacher = make_user(role="admin"), make_user(role="instructor")
    model = _library_model(db, storage, admin, price=0)
    as_user(teacher)
    assert _get(client, model).status_code == 200


def test_paid_model_is_closed_to_everyone_without_a_purchase(client, db, make_user, as_user, storage):
    admin, teacher, student = make_user(role="admin"), make_user(role="instructor"), make_user(role="student")
    model = _library_model(db, storage, admin, price=PRICE)
    _course_with(db, teacher, model, student=student)

    assert _get(client, model).status_code == 401                      # signed out
    as_user(teacher)
    assert _get(client, model).status_code == 403                      # instructor library shortcut no longer applies
    as_user(student)
    assert _get(client, model).status_code == 403                      # lesson enrolment no longer applies
    response = _get(client, model)
    assert "paid" in response.json()["detail"].lower()


def test_tier_parameter_does_not_open_a_paid_model(client, db, make_user, as_user, storage):
    admin, student = make_user(role="admin"), make_user(role="student")
    (storage / str(admin.id)).mkdir(exist_ok=True)
    (storage / f"{admin.id}/low.glb").write_bytes(glb())
    model = _library_model(db, storage, admin, price=PRICE, tiers={"T2": f"{admin.id}/low.glb"})
    as_user(student)
    assert _get(client, model, tier="T2").status_code == 403
    assert _get(client, model, tier="t3").status_code == 403


def test_owner_and_admins_can_open_a_paid_model(client, db, make_user, as_user, storage):
    admin, other_admin, superadmin = make_user(role="admin"), make_user(role="admin"), make_user(role="superadmin")
    model = _library_model(db, storage, admin, price=PRICE)
    for user in (admin, other_admin, superadmin):
        as_user(user)
        assert _get(client, model).status_code == 200


def test_a_buyer_can_open_it_and_other_users_still_cannot(client, db, make_user, as_user, storage):
    admin, buyer, other = make_user(role="admin"), make_user(role="student"), make_user(role="student")
    model = _library_model(db, storage, admin, price=PRICE)
    db.add(ThreeDModelGrant(model_id=model.id, user_id=buyer.id))
    db.commit()
    as_user(buyer)
    response = _get(client, model)
    assert response.status_code == 200 and response.content == glb()
    as_user(other)
    assert _get(client, model).status_code == 403


def test_taking_a_model_off_sale_keeps_it_locked_and_keeps_buyers_in(client, db, make_user, as_user, storage):
    admin, buyer, other = make_user(role="admin"), make_user(role="student"), make_user(role="student")
    model = _library_model(db, storage, admin, price=PRICE, for_sale=False)
    db.add(ThreeDModelGrant(model_id=model.id, user_id=buyer.id))
    db.commit()
    as_user(buyer)
    assert _get(client, model).status_code == 200
    as_user(other)
    assert _get(client, model).status_code == 403


def test_a_refund_removes_access_at_once(client, db, make_user, as_user, storage):
    admin, buyer = make_user(role="admin"), make_user(role="student")
    model = _library_model(db, storage, admin, price=PRICE)
    grant = ThreeDModelGrant(model_id=model.id, user_id=buyer.id)
    db.add(grant)
    db.commit()
    as_user(buyer)
    assert _get(client, model).status_code == 200
    db.delete(grant)
    db.commit()
    assert _get(client, model).status_code == 403


def test_a_licensed_campus_member_can_open_it(client, db, make_user, as_user, storage, monkeypatch):
    from app.services import growth_fulfillment

    admin, member = make_user(role="admin"), make_user(role="student")
    model = _library_model(db, storage, admin, price=PRICE)
    monkeypatch.setattr(growth_fulfillment, "asset_access", lambda db_, user_id, model_id: user_id == member.id and model_id == model.id)
    as_user(member)
    assert _get(client, model).status_code == 200
    as_user(make_user(role="student"))
    assert _get(client, model).status_code == 403


def test_a_published_lab_or_public_preview_does_not_unlock_a_paid_model(client, db, make_user, as_user, storage, monkeypatch):
    from app.services import lab_model_service

    admin, teacher, student = make_user(role="admin"), make_user(role="instructor"), make_user(role="student")
    model = _library_model(db, storage, admin, price=PRICE)
    course = _course_with(db, teacher, model)
    lesson = db.query(Lesson).filter_by(post_parent=course.id).one()
    lesson.lesson_preview = True            # public preview lesson in a published course
    db.commit()

    class _Published:
        def filter_by(self, **_):
            return self

        def first(self):
            return object()

    monkeypatch.setattr(lab_model_service, "referencing_labs", lambda db_, model_id: _Published())
    assert _get(client, model).status_code == 401       # signed out, even with a public lab and a preview
    as_user(student)
    assert _get(client, model).status_code == 403


def test_a_paid_model_cannot_be_exported_inside_a_course_backup(client, db, make_user, as_user, storage):
    admin, teacher = make_user(role="admin"), make_user(role="instructor")
    paid = _library_model(db, storage, admin, price=PRICE)
    free = _library_model(db, storage, admin, price=None)
    paid_course = _course_with(db, teacher, paid)
    free_course = _course_with(db, teacher, free)
    auth(client, teacher)
    blocked = client.get(f"/api/v1/course-packages/courses/{paid_course.id}/backup")
    assert blocked.status_code == 422, blocked.text
    assert "paid 3D model" in blocked.json()["detail"]
    assert client.get(f"/api/v1/course-packages/courses/{free_course.id}/backup").status_code == 200


def test_a_model_with_buyers_cannot_be_deleted(client, db, make_user, as_user, storage):
    admin, buyer = make_user(role="admin"), make_user(role="student")
    model = _library_model(db, storage, admin, price=PRICE)
    db.add(ThreeDModelGrant(model_id=model.id, user_id=buyer.id))
    db.commit()
    auth(client, admin)
    response = client.delete(f"/api/v1/three-d/models/{model.id}")
    assert response.status_code == 409 and "buyers" in response.json()["detail"]
    assert db.get(ThreeDModel, model.id) is not None
