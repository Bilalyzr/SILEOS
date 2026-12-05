"""Institution boundaries, invitations, academic lifecycle, and truthful billing."""
from datetime import datetime, timedelta, timezone
import importlib.util
from pathlib import Path
import pytest
from sqlalchemy import create_engine, inspect
from alembic.migration import MigrationContext
from alembic.operations import Operations
from app.models.institution import (
    InstitutionMember,
    InstitutionInvite,
    Institution,
    InstitutionAudit,
)
from app.models.course import Course
from app.models.enrollment import Enrollment

ROOT = "/api/v1/institutions"


@pytest.fixture
def campus(client, as_user, make_user):
    owner = make_user(role="instructor", email="owner@college.edu")
    as_user(owner)
    response = client.post(
        ROOT,
        json={
            "name": "Greenwood College",
            "kind": "college",
            "academic_year": "2026–2027",
        },
    )
    assert response.status_code == 201, response.text
    return owner, response.json()["id"]


def member(db, make_user, institution_id, role="student"):
    user = make_user()
    row = InstitutionMember(
        institution_id=institution_id,
        user_id=user.id,
        role=role,
        status="active",
        department="Science",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return user, row


def test_owner_is_not_platform_admin_and_settings_cannot_change_plan(
    campus, db, client
):
    owner, institution_id = campus
    assert owner.role == "instructor"
    assert client.get(ROOT).json()[0]["role"] == "owner"
    payload = {"name": "College", "academic_year": "2026", "plan": "enterprise"}
    assert client.patch(f"{ROOT}/{institution_id}", json=payload).status_code == 422
    assert db.get(Institution, institution_id).plan == "starter"


def test_other_institutions_and_platform_admin_have_no_implicit_access(
    campus, client, as_user, make_user
):
    _, institution_id = campus
    for role in ("student", "admin", "superadmin"):
        as_user(make_user(role=role))
        assert client.get(f"{ROOT}/{institution_id}").status_code == 404
        assert client.get(f"{ROOT}/{institution_id}/report.csv").status_code == 404
        assert client.get(ROOT).json() == []


def test_invitation_requires_matching_verified_account_and_single_use(
    campus, client, db, as_user, make_user
):
    owner, institution_id = campus
    invited = make_user(email="new@college.edu")
    result = client.post(
        f"{ROOT}/{institution_id}/invitations",
        json={"email": "NEW@college.edu", "role": "teacher"},
    )
    assert result.status_code == 201, result.text
    invitation_id = result.json()["id"]
    assert result.json()["delivery"] == "account_inbox"
    as_user(make_user(email="stranger@college.edu"))
    assert client.post(f"{ROOT}/invitations/{invitation_id}/accept").status_code == 404
    as_user(invited)
    inbox = client.get(f"{ROOT}/invitations").json()
    assert len(inbox) == 1
    assert datetime.fromisoformat(inbox[0]["expires_at"]).utcoffset() == timedelta(0)
    invited.is_verified = False
    db.commit()
    assert client.post(f"{ROOT}/invitations/{invitation_id}/accept").status_code == 403
    invited.is_verified = True
    db.commit()
    assert client.post(f"{ROOT}/invitations/{invitation_id}/accept").status_code == 200
    assert client.post(f"{ROOT}/invitations/{invitation_id}/accept").status_code == 409
    assert (
        invited.role == "student"
    )  # Institution teacher does not change platform role.


def test_expired_and_revoked_invites_cannot_join(
    campus, client, db, as_user, make_user
):
    owner, institution_id = campus
    for revoked in (False, True):
        u = make_user()
        as_user(owner)
        result = client.post(
            f"{ROOT}/{institution_id}/invitations", json={"email": u.user_email}
        )
        invitation_id = result.json()["id"]
        if revoked:
            assert (
                client.delete(
                    f"{ROOT}/{institution_id}/invitations/{invitation_id}"
                ).status_code
                == 200
            )
        else:
            db.get(InstitutionInvite, invitation_id).expires_at = datetime.now(
                timezone.utc
            ) - timedelta(days=1)
            db.commit()
        as_user(u)
        assert (
            client.post(f"{ROOT}/invitations/{invitation_id}/accept").status_code == 409
        )


def test_admin_cannot_promote_self_or_modify_owner(
    campus, client, db, as_user, make_user
):
    owner, institution_id = campus
    admin, row = member(db, make_user, institution_id, "admin")
    as_user(admin)
    owner_member = (
        db.query(InstitutionMember)
        .filter_by(user_id=owner.id, institution_id=institution_id)
        .one()
    )
    for target in (row.id, owner_member.id):
        assert (
            client.patch(
                f"{ROOT}/{institution_id}/members/{target}", json={"role": "student"}
            ).status_code
            == 403
        )
    assert (
        client.post(
            f"{ROOT}/{institution_id}/invitations",
            json={"email": "admin2@college.edu", "role": "admin"},
        ).status_code
        == 403
    )


def test_suspended_member_loses_institution_access(
    campus, client, db, as_user, make_user
):
    owner, institution_id = campus
    u, row = member(db, make_user, institution_id)
    assert (
        client.patch(
            f"{ROOT}/{institution_id}/members/{row.id}",
            json={"role": "student", "status": "suspended"},
        ).status_code
        == 200
    )
    as_user(u)
    assert client.get(f"{ROOT}/{institution_id}").status_code == 404
    assert u.is_active


def test_batch_rejects_cross_institution_and_nonstudent_ids_atomically(
    campus, client, db, make_user
):
    _, institution_id = campus
    _, valid = member(db, make_user, institution_id)
    _, teacher = member(db, make_user, institution_id, "teacher")
    batch_id = client.post(
        f"{ROOT}/{institution_id}/batches",
        json={"name": "Physics A", "academic_year": "2026"},
    ).json()["id"]
    for ids in ([valid.id, 999999], [teacher.id]):
        assert (
            client.post(
                f"{ROOT}/{institution_id}/batches/{batch_id}/members",
                json={"member_ids": ids},
            ).status_code
            == 422
        )
    assert (
        client.get(f"{ROOT}/{institution_id}").json()["batches"][0]["student_count"]
        == 0
    )
    for _ in range(2):
        assert (
            client.post(
                f"{ROOT}/{institution_id}/batches/{batch_id}/members",
                json={"member_ids": [valid.id, valid.id]},
            ).status_code
            == 200
        )
    assert (
        client.get(f"{ROOT}/{institution_id}").json()["batches"][0]["student_count"]
        == 1
    )


def test_assignment_reports_are_scoped_and_do_not_unlock_paid_courses(
    campus, client, db, as_user, make_user
):
    owner, institution_id = campus
    student, m = member(db, make_user, institution_id)
    outsider = make_user()
    course = Course(
        post_author=owner.id,
        post_title="=Physics",
        post_status="published",
        course_price_type="paid",
        course_price=500,
    )
    db.add(course)
    db.commit()
    assert (
        client.post(
            f"{ROOT}/{institution_id}/courses", json={"course_id": course.id}
        ).status_code
        == 201
    )
    linked = client.get(f"{ROOT}/{institution_id}").json()["courses"][0]["id"]
    batch = client.post(
        f"{ROOT}/{institution_id}/batches",
        json={"name": "Grade 11", "academic_year": "2026"},
    ).json()["id"]
    client.post(
        f"{ROOT}/{institution_id}/batches/{batch}/members", json={"member_ids": [m.id]}
    )
    assert (
        client.post(
            f"{ROOT}/{institution_id}/batches/{batch}/assignments",
            json={"institution_course_id": linked},
        ).status_code
        == 200
    )
    report = client.get(f"{ROOT}/{institution_id}").json()["report"]
    assert len(report) == 1 and report[0]["has_access"] is False
    assert db.query(Enrollment).filter_by(user_id=student.id).count() == 0
    db.add(
        Enrollment(
            user_id=student.id,
            course_id=course.id,
            enrollment_status="enrolled",
            course_progress_percentage=45,
        )
    )
    db.add(
        Enrollment(
            user_id=outsider.id,
            course_id=course.id,
            enrollment_status="enrolled",
            course_progress_percentage=99,
        )
    )
    db.commit()
    report = client.get(f"{ROOT}/{institution_id}").json()["report"]
    assert len(report) == 1 and report[0]["progress"] == 45
    exported = client.get(f"{ROOT}/{institution_id}/report.csv")
    assert "'=Physics" in exported.text
    as_user(student)
    data = client.get(f"{ROOT}/{institution_id}").json()
    assert (
        len(data["members"]) == 1
        and not data["invites"]
        and not data["activity"]
        and data["usage"] is None
    )
    assert len(data["report"]) == 1
    assert client.get(f"{ROOT}/{institution_id}/report.csv").status_code == 403


def test_student_cannot_mutate_academics_or_billing(
    campus, client, db, as_user, make_user
):
    _, institution_id = campus
    u, _ = member(db, make_user, institution_id)
    as_user(u)
    assert (
        client.post(
            f"{ROOT}/{institution_id}/batches",
            json={"name": "Class A", "academic_year": "2026"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"{ROOT}/{institution_id}/plan-requests", json={"plan": "enterprise"}
        ).status_code
        == 403
    )
    assert client.get(f"{ROOT}/{institution_id}/available-courses").status_code == 403


def test_plan_request_is_durable_idempotent_pending_not_activation(campus, client, db):
    _, institution_id = campus
    assert (
        client.post(
            f"{ROOT}/{institution_id}/plan-requests",
            json={"plan": "campus", "note": "500 students"},
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"{ROOT}/{institution_id}/plan-requests", json={"plan": "enterprise"}
        ).status_code
        == 409
    )
    data = client.get(f"{ROOT}/{institution_id}").json()
    assert data["institution"]["plan"] == "starter"
    assert data["plan_requests"][0]["status"] == "pending"
    assert (
        db.query(InstitutionAudit)
        .filter_by(institution_id=institution_id, action="plan.requested")
        .count()
        == 1
    )


def test_plan_capacity_counts_pending_invitations(campus, client, monkeypatch):
    from app.services import institution_service as svc

    _, institution_id = campus
    monkeypatch.setitem(
        svc.LIMITS, "starter", {"members": 2, "batches": 1, "courses": 1}
    )
    assert (
        client.post(
            f"{ROOT}/{institution_id}/invitations", json={"email": "first@college.edu"}
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"{ROOT}/{institution_id}/invitations", json={"email": "second@college.edu"}
        ).status_code
        == 409
    )


def test_unrelated_course_cannot_be_connected(campus, client, db, make_user):
    _, institution_id = campus
    other = make_user(role="instructor")
    course = Course(
        post_author=other.id,
        post_title="Other college private course",
        post_status="draft",
    )
    db.add(course)
    db.commit()
    assert (
        client.post(
            f"{ROOT}/{institution_id}/courses", json={"course_id": course.id}
        ).status_code
        == 404
    )
    assert not client.get(f"{ROOT}/{institution_id}/available-courses").json()


def test_timezone_and_blank_names_are_validated(client, as_user, make_user):
    as_user(make_user())
    for payload in (
        {"name": "  ", "academic_year": "2026"},
        {"name": "College", "academic_year": "2026", "timezone": "Not/AZone"},
    ):
        assert client.post(ROOT, json=payload).status_code == 422


def test_migration_upgrade_downgrade_roundtrip():
    path = Path(__file__).parents[1] / "alembic/versions/0030_institutions.py"
    spec = importlib.util.spec_from_file_location("institution_migration", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        migration.op = Operations(MigrationContext.configure(connection))
        migration.upgrade()
        assert "institution_members" in inspect(connection).get_table_names()
        migration.downgrade()
        assert not inspect(connection).get_table_names()
        migration.upgrade()
        assert len(inspect(connection).get_table_names()) == 9


def test_platform_review_requires_camp_superadmin_and_preserves_plan(
    campus, client, db, as_user, make_user
):
    owner, institution_id = campus
    client.post(f"{ROOT}/{institution_id}/plan-requests", json={"plan": "campus"})
    assert client.get(f"{ROOT}/platform/plan-requests").status_code == 403
    # LMS administrators are NOT Campus administrators: Campus has its own.
    for lms_role in ("admin", "superadmin"):
        as_user(make_user(role=lms_role))
        assert client.get(f"{ROOT}/platform/plan-requests").status_code == 403
    as_user(make_user(role="camp_superadmin"))
    queue = client.get(f"{ROOT}/platform/plan-requests").json()
    assert queue[0]["institution_id"] == institution_id
    request_id = queue[0]["id"]
    assert (
        client.patch(
            f"{ROOT}/platform/plan-requests/{request_id}",
            json={"status": "reviewed", "note": "Requirements checked"},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"{ROOT}/platform/plan-requests/{request_id}",
            json={"status": "declined", "note": "Second review"},
        ).status_code
        == 409
    )
    assert db.get(Institution, institution_id).plan == "starter"
    as_user(owner)
    assert (
        client.get(f"{ROOT}/{institution_id}").json()["plan_requests"][0]["status"]
        == "reviewed"
    )


def test_manager_creates_camp_teacher_and_camp_student_accounts(campus, client, db, as_user, make_user):
    from app.models.user import User

    owner, institution_id = campus
    as_user(owner)
    url = f"{ROOT}/{institution_id}/accounts"
    body = {"full_name": "Asha Teacher", "email": "asha@college.edu", "role": "teacher", "department": "Maths"}
    created = client.post(url, json=body)
    assert created.status_code == 201, created.text
    data = created.json()
    assert data["account_role"] == "camp_teacher" and data["institution_role"] == "teacher"
    assert len(data["temporary_password"]) >= 10
    user = db.query(User).filter_by(user_email="asha@college.edu").one()
    assert user.role == "camp_teacher" and user.is_verified and user.profile_completed
    assert user.user_pass != data["temporary_password"]  # stored hashed, never readable

    student = client.post(url, json={"full_name": "Ravi Student", "email": "ravi@college.edu", "role": "student"})
    assert student.status_code == 201 and student.json()["account_role"] == "camp_student"
    # The new IDs are active members of this institution.
    as_user(db.query(User).filter_by(user_email="ravi@college.edu").one())
    assert client.get(f"{ROOT}/{institution_id}").status_code == 200

    as_user(owner)
    assert client.post(url, json=body).status_code == 409  # email already has an account


def test_camp_accounts_are_managers_only_and_cannot_create_institutions(campus, client, db, as_user, make_user):
    owner, institution_id = campus
    as_user(owner)
    url = f"{ROOT}/{institution_id}/accounts"
    client.post(url, json={"full_name": "Asha Teacher", "email": "asha2@college.edu", "role": "teacher"})
    from app.models.user import User

    teacher = db.query(User).filter_by(user_email="asha2@college.edu").one()
    as_user(teacher)  # a Camp-Teacher may mint students only
    assert client.post(url, json={"full_name": "New Kid", "email": "kid2@college.edu", "role": "student"}).status_code == 201
    assert client.post(url, json={"full_name": "Another One", "email": "x@college.edu", "role": "teacher"}).status_code == 403
    assert client.post(url, json={"full_name": "Another One", "email": "x2@college.edu", "role": "parent"}).status_code == 403
    assert client.post(ROOT, json={"name": "Side campus", "kind": "school", "academic_year": "2026-2027", "timezone": "UTC", "description": ""}).status_code == 403
    as_user(make_user(role="student"))  # outsiders cannot create IDs for someone else's campus
    assert client.post(url, json={"full_name": "Another One", "email": "y@college.edu", "role": "student"}).status_code == 404


def test_only_the_owner_can_create_a_camp_admin_and_it_is_not_a_platform_admin(campus, client, db, as_user, make_user):
    from app.models.user import User

    owner, institution_id = campus
    as_user(owner)
    url = f"{ROOT}/{institution_id}/accounts"
    made = client.post(url, json={"full_name": "Meena Admin", "email": "meena@college.edu", "role": "admin"})
    assert made.status_code == 201, made.text
    assert made.json()["account_role"] == "camp_admin" and made.json()["institution_role"] == "admin"
    admin = db.query(User).filter_by(user_email="meena@college.edu").one()
    assert admin.role == "camp_admin"
    as_user(admin)  # a Camp-Admin manages this institution, but only the owner can mint another admin
    assert client.get(f"{ROOT}/{institution_id}").status_code == 200
    assert client.post(url, json={"full_name": "Second Admin", "email": "second@college.edu", "role": "admin"}).status_code == 403
    assert client.post(url, json={"full_name": "New Teacher", "email": "nt@college.edu", "role": "teacher"}).status_code == 201
    assert client.get(f"{ROOT}/platform/plan-requests").status_code == 403  # not a Campus platform admin
    assert client.post(ROOT, json={"name": "Side campus", "kind": "school", "academic_year": "2026-2027", "timezone": "UTC", "description": ""}).status_code == 403


def test_camp_superadmin_has_owner_powers_in_every_institution_without_changing_its_owner(campus, client, db, as_user, make_user):
    from app.models.institution import InstitutionMember
    from app.models.user import User

    owner, institution_id = campus
    platform = make_user(role="camp_superadmin")
    as_user(platform)
    listed = client.get(ROOT).json()
    assert [row["role"] for row in listed] == ["owner"]
    overview = client.get(f"{ROOT}/{institution_id}")
    assert overview.status_code == 200 and overview.json()["institution"]["role"] == "owner"
    # Owner-only action: creating a Camp-Admin.
    made = client.post(f"{ROOT}/{institution_id}/accounts", json={"full_name": "Meena Admin", "email": "meena2@college.edu", "role": "admin"})
    assert made.status_code == 201, made.text
    # The institution's own owner is unchanged and the platform account is not added as a member row.
    rows = db.query(InstitutionMember).filter_by(institution_id=institution_id).all()
    assert [r.role for r in rows if r.role == "owner"] == ["owner"]
    assert platform.id not in [r.user_id for r in rows]


def test_first_camp_admin_minted_by_the_superadmin_becomes_the_owner(
    client, as_user, make_user, db, strict_institution_creation
):
    """The superadmin creates a campus with no human owner; the first Camp-Admin
    it mints takes the owner member role (2026-12-03 role structure)."""
    from app.models.institution import InstitutionMember
    from app.models.user import User

    as_user(make_user(role="camp_superadmin", email="founder@campus.edu"))
    iid = client.post(
        ROOT, json={"name": "Founder College", "kind": "college", "academic_year": "2026-2027"}
    ).json()["id"]
    # No member rows at all: the platform account stands in instead.
    assert db.query(InstitutionMember).filter_by(institution_id=iid).count() == 0

    made = client.post(
        f"{ROOT}/{iid}/accounts",
        json={"full_name": "First Owner", "email": "first-owner@college.edu", "role": "admin"},
    )
    assert made.status_code == 201, made.text
    assert made.json()["institution_role"] == "owner"  # minted as Owner, not plain admin
    admin_row = db.query(InstitutionMember).filter_by(institution_id=iid).one()
    assert admin_row.role == "owner"
    admin = db.query(User).filter_by(user_email="first-owner@college.edu").one()
    assert admin.role == "camp_admin"

    # The new Owner runs the campus: mints another Camp-Admin (owner-only) and
    # teachers; the superadmin did not keep a member row.
    as_user(admin)
    assert client.post(
        f"{ROOT}/{iid}/accounts",
        json={"full_name": "Second Admin", "email": "second-owner@college.edu", "role": "admin"},
    ).status_code == 201
    assert client.post(
        f"{ROOT}/{iid}/accounts",
        json={"full_name": "More Staff", "email": "staff3@college.edu", "role": "teacher"},
    ).status_code == 201
    assert client.get(f"{ROOT}/platform/plan-requests").status_code == 403


def test_camp_parent_and_teacher_account_creation_hierarchy(campus, client, db, as_user):
    """Camp-Admin mints teacher/parent/student; teacher and parent mint
    students only (2026-12-03 role structure)."""
    from app.models.user import User

    owner, institution_id = campus
    as_user(owner)
    url = f"{ROOT}/{institution_id}/accounts"
    # The Owner mints a Camp-Parent.
    made = client.post(url, json={"full_name": "Kiran Parent", "email": "kiran@college.edu", "role": "parent"})
    assert made.status_code == 201, made.text
    assert made.json()["account_role"] == "camp_parent" and made.json()["institution_role"] == "parent"
    parent = db.query(User).filter_by(user_email="kiran@college.edu").one()
    assert parent.role == "camp_parent"

    as_user(parent)
    # A parent mints its own student — linked automatically (own-children rule).
    child = client.post(url, json={"full_name": "Nila Kid", "email": "nila@college.edu", "role": "student"})
    assert child.status_code == 201, child.text
    nila = db.query(User).filter_by(user_email="nila@college.edu").one()
    from app.models.campus_operations import ParentStudent

    assert (
        db.query(ParentStudent)
        .filter_by(parent_user_id=parent.id, student_user_id=nila.id)
        .count()
        == 1
    )
    # A parent cannot mint teachers, other parents or admins.
    assert client.post(url, json={"full_name": "Nope", "email": "n1@college.edu", "role": "teacher"}).status_code == 403
    assert client.post(url, json={"full_name": "Nope", "email": "n2@college.edu", "role": "parent"}).status_code == 403
    assert client.post(url, json={"full_name": "Nope", "email": "n3@college.edu", "role": "admin"}).status_code == 403

    # A plain student mints nothing.
    as_user(nila)
    assert client.post(url, json={"full_name": "Nope", "email": "n4@college.edu", "role": "student"}).status_code == 403


def test_teacher_and_parent_student_lists_and_password_resets(campus, client, db, as_user, make_user):
    """GET /students and reset-password: teacher sees the institution's
    students, a parent only its linked children (2026-12-03)."""
    from app.models.institution import InstitutionMember
    from app.models.user import User

    owner, institution_id = campus
    as_user(owner)
    url = f"{ROOT}/{institution_id}/accounts"
    client.post(url, json={"full_name": "Devi Teacher", "email": "devi@college.edu", "role": "teacher"})
    client.post(url, json={"full_name": "Kiran Parent", "email": "kiran2@college.edu", "role": "parent"})
    client.post(url, json={"full_name": "Nila Kid", "email": "nila2@college.edu", "role": "student"})
    client.post(url, json={"full_name": "Other Kid", "email": "other@college.edu", "role": "student"})
    teacher = db.query(User).filter_by(user_email="devi@college.edu").one()
    parent = db.query(User).filter_by(user_email="kiran2@college.edu").one()
    nila = db.query(User).filter_by(user_email="nila2@college.edu").one()
    rows = (
        db.query(InstitutionMember, User)
        .join(User, InstitutionMember.user_id == User.id)
        .filter(InstitutionMember.institution_id == institution_id)
        .all()
    )
    member_id = {u.user_email: m.id for m, u in rows}
    parent_member_id = member_id["kiran2@college.edu"]
    nila_member_id = member_id["nila2@college.edu"]
    other_member_id = member_id["other@college.edu"]

    # Linking a child to a parent is manager-only (teachers may not).
    as_user(teacher)
    assert (
        client.post(
            f"{ROOT}/{institution_id}/parents/{parent_member_id}/children",
            json={"student_member_id": nila_member_id},
        ).status_code
        == 403
    )
    as_user(owner)
    linked = client.post(
        f"{ROOT}/{institution_id}/parents/{parent_member_id}/children",
        json={"student_member_id": nila_member_id},
    )
    assert linked.status_code == 201, linked.text

    # Lists: teacher sees every student, the parent only its child.
    as_user(teacher)
    teacher_view = client.get(f"{ROOT}/{institution_id}/students").json()
    assert {row["email"] for row in teacher_view} == {"nila2@college.edu", "other@college.edu"}
    as_user(parent)
    parent_view = client.get(f"{ROOT}/{institution_id}/students").json()
    assert [row["email"] for row in parent_view] == ["nila2@college.edu"]

    # Resets: teacher resets any student; the parent only its linked child.
    as_user(teacher)
    assert client.post(f"{ROOT}/{institution_id}/students/{nila_member_id}/reset-password").status_code == 201
    assert client.post(f"{ROOT}/{institution_id}/students/{other_member_id}/reset-password").status_code == 201
    as_user(parent)
    ok = client.post(f"{ROOT}/{institution_id}/students/{nila_member_id}/reset-password")
    assert ok.status_code == 201 and len(ok.json()["temporary_password"]) >= 10
    assert (
        client.post(f"{ROOT}/{institution_id}/students/{other_member_id}/reset-password").status_code
        == 403
    )
    # A student cannot reset anything, and non-members get 404s.
    as_user(nila)
    assert client.post(f"{ROOT}/{institution_id}/students/{other_member_id}/reset-password").status_code == 403
    as_user(make_user(email="stranger@college.edu"))
    assert client.get(f"{ROOT}/{institution_id}/students").status_code == 404


def _guardian_assignment(institution_id, student_member_id):
    """Stand-in for a tuition fee account: _can_view_assignment reads only these two fields."""
    from types import SimpleNamespace

    return SimpleNamespace(institution_id=institution_id, student_member_id=student_member_id)


def test_lms_parent_with_approved_link_can_view_child_fee_account(campus, db, make_user):
    """Control: the guardian path works for the LMS 'parent' role it was written for."""
    from app.models.campus_operations import ParentLinkRequest
    from app.services import tuition_service

    _, institution_id = campus
    student, student_member = member(db, make_user, institution_id, role="student")
    guardian = make_user(role="parent")
    db.add(
        ParentLinkRequest(
            parent_user_id=guardian.id, student_user_id=student.id, status="approved"
        )
    )
    db.commit()
    assignment = _guardian_assignment(institution_id, student_member.id)
    assert tuition_service._can_view_assignment(db, assignment, guardian) is True


def test_camp_parent_linked_to_child_can_view_child_fee_account(campus, db, make_user):
    from app.models.campus_operations import ParentStudent
    from app.services import tuition_service

    _, institution_id = campus
    student, student_member = member(db, make_user, institution_id, role="student")
    parent = make_user(role="camp_parent")
    db.add(InstitutionMember(institution_id=institution_id, user_id=parent.id, role="parent", status="active"))
    db.add(ParentStudent(parent_user_id=parent.id, student_user_id=student.id))
    db.commit()
    assignment = _guardian_assignment(institution_id, student_member.id)
    assert tuition_service._can_view_assignment(db, assignment, parent) is True


def test_unlinked_camp_parent_cannot_view_fee_account(campus, db, make_user):
    from app.services import tuition_service

    _, institution_id = campus
    _, student_member = member(db, make_user, institution_id, role="student")
    stranger = make_user(role="camp_parent")
    assignment = _guardian_assignment(institution_id, student_member.id)
    assert tuition_service._can_view_assignment(db, assignment, stranger) is False


def test_owner_and_admin_mint_finance_warden_and_transport_accounts(campus, client, db, as_user, make_user):
    """Phase 1 role foundation: the three service roles are real Campus roles."""
    owner, institution_id = campus
    as_user(owner)
    url = f"{ROOT}/{institution_id}/accounts"
    for role in ("finance", "warden", "transport"):
        made = client.post(url, json={"full_name": f"{role.title()} Staff", "email": f"{role}1@college.edu", "role": role})
        assert made.status_code == 201, made.text
        assert made.json()["account_role"] == f"camp_{role}"
        assert made.json()["institution_role"] == role

    from app.models.user import User

    _, admin_row = member(db, make_user, institution_id, role="admin")
    admin_user = db.get(User, admin_row.user_id)
    as_user(admin_user)
    made = client.post(url, json={"full_name": "Second Finance", "email": "finance2@college.edu", "role": "finance"})
    assert made.status_code == 201, made.text


def test_teachers_and_service_staff_cannot_mint_service_role_accounts(campus, client, db, as_user, make_user):
    _, institution_id = campus
    url = f"{ROOT}/{institution_id}/accounts"
    teacher_user, _ = member(db, make_user, institution_id, role="teacher")
    as_user(teacher_user)
    for role in ("finance", "warden", "transport"):
        assert client.post(url, json={"full_name": "Nope Nope", "email": f"no-{role}@college.edu", "role": role}).status_code == 403

    finance_user, _ = member(db, make_user, institution_id, role="finance")
    as_user(finance_user)
    assert client.post(url, json={"full_name": "Nope Nope", "email": "no-fin@college.edu", "role": "student"}).status_code == 403


def test_camp_account_roles_all_use_the_camp_prefix():
    from app.services.institution_service import CAMP_ACCOUNT_ROLES

    assert all(value.startswith("camp_") for value in CAMP_ACCOUNT_ROLES.values())
    assert {"finance", "warden", "transport"} <= set(CAMP_ACCOUNT_ROLES)
