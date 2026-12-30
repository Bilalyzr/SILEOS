"""Scoped school administration; assignments never bypass LMS purchase/access rules."""
from datetime import datetime, timedelta, timezone
import re
import secrets
from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from app.models.institution import (
    Institution,
    InstitutionMember,
    InstitutionInvite,
    InstitutionBatch,
    InstitutionBatchMember,
    InstitutionCourse,
    InstitutionAssignment,
    InstitutionAudit,
    InstitutionPlanRequest,
)
from app.core.security import get_password_hash
from app.models.user import User
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.services.course_access import can_edit, collaborated_course_ids

from app.services.campus_permissions import (  # noqa: F401  (re-exported for the service modules)
    ADMISSIONS_VIEW,
    CAMP_ID_CREATORS,
    FEE_OPS,
    FIN_CLEAR,
    HOSTEL_BLOCKS,
    HOSTEL_STAFF,
    MANAGERS,
    OPERATIONS,
    SERVICE_ROLES,
    STAFF,
    TRANSPORT_OPS,
    TRANSPORT_STAFF,
    WARDEN_OPS,
)

# Pilot limits are enforced under the institution row lock. Paid activation is a separate workflow.
LIMITS = {
    "starter": {"members": 100, "batches": 10, "courses": 20},
    "campus": {"members": 1000, "batches": 100, "courses": 200},
    "enterprise": {"members": 10000, "batches": 1000, "courses": 2000},
}

# The Campus superadmin operates on EVERY institution (creates them, support,
# plan approval, billing recovery, overseeing every campus-level account).
# This is a Campus-only role, signed in through /campus/login. LMS
# admin/superadmin deliberately have NO Campus access so the two products keep
# separate administrators and separate redirects.
PLATFORM_ADMIN_ROLES = ("camp_superadmin",)

# Only the Campus superadmin may create institutions (2026-12-03 role
# structure). `create()` enforces this; tests open it up via the conftest
# `_open_campus_creation` fixture because most suites need a workspace.
INSTITUTION_CREATORS = PLATFORM_ADMIN_ROLES

# Campus-only account roles. They are separate from the LMS `instructor` and
# `student` roles so Campus sign-ins never collide with LMS dashboards.
CAMP_ACCOUNT_ROLES = {
    "admin": "camp_admin",
    "teacher": "camp_teacher",
    "student": "camp_student",
    "parent": "camp_parent",
    "finance": "camp_finance",
    "warden": "camp_warden",
    "transport": "camp_transport",
    "manager": "camp_manager",
}
# Every Campus-only account role (superadmin plus the minted account roles).
# Tests use it to tell Campus accounts from LMS accounts.
CAMP_ONLY_ROLES = (
    "camp_superadmin",
    *CAMP_ACCOUNT_ROLES.values(),
)

# Who may mint which kind of Camp ID, keyed by the actor's institution role.
# The first Camp-Admin minted in an institution without a human owner becomes
# that institution's Owner (see create_camp_account).
CAMP_ID_HIERARCHY = {
    "owner": ("admin", "manager", "teacher", "parent", "student", "finance", "warden", "transport"),
    "admin": ("manager", "teacher", "parent", "student", "finance", "warden", "transport"),
    "teacher": ("student",),
    "parent": ("student",),
}


class _PlatformAdminMember:
    """Stand-in InstitutionMember for a Campus platform admin without membership.

    Grants owner-level powers in every institution (create Camp-Admins, billing,
    plan and owner-only settings). It is not a database row, so the institution's
    own owner is unchanged and nothing is added to its member list.
    """

    id = None
    role = "owner"
    status = "active"

    def __init__(self, institution_id, user_id):
        self.institution_id = institution_id
        self.user_id = user_id


def utc(value):
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def verified(user):
    if not user.is_verified:
        raise HTTPException(
            403, "Verify your email before managing institution access."
        )


def scope(db, institution_id, user, roles=None, lock=False):
    member = (
        db.query(InstitutionMember)
        .filter_by(institution_id=institution_id, user_id=user.id, status="active")
        .first()
    )
    if not member and getattr(user, "role", None) in PLATFORM_ADMIN_ROLES:
        member = _PlatformAdminMember(institution_id, user.id)
    if not member:
        raise HTTPException(404, "Institution not found.")
    q = db.query(Institution).filter_by(id=institution_id)
    institution = q.with_for_update().one() if lock else q.one()
    if lock and member.id is not None:
        # An access change may have committed while this command waited for the
        # institution lock. Re-read membership before authorizing the mutation.
        # (Skipped for the platform-admin stand-in, which is not a DB row.)
        db.refresh(member)
        if member.status != "active":
            raise HTTPException(404, "Institution not found.")
    if roles and member.role not in roles:
        raise HTTPException(403, "Your institution role cannot perform this action.")
    from app.services.campus_billing import effective_plan

    institution.plan = effective_plan(db, institution_id)
    request_state = getattr(user, "_request_state", None)
    if request_state is not None:
        request_state.tenant_id = institution.tenant_id
        request_state.business_vertical = "seyappaduporul"
    return institution, member


def require_staff_record(member):
    """The Superadmin acts on a campus without being its staff, so "my own" records have nobody to belong to."""
    if member.id is None:
        raise HTTPException(403, "This belongs to a staff member's own record, and the Superadmin has none on this campus.")


def audit(db, institution_id, user, action, detail):
    db.add(
        InstitutionAudit(
            institution_id=institution_id,
            actor_id=user.id,
            action=action,
            detail=detail[:250],
        )
    )
    from app.services.governance_audit import mirror_institution_event

    mirror_institution_event(db, institution_id, user, action, detail)


def save(db):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            409, "This record already exists. Refresh and try again."
        ) from None


def limits_for(db, inst):
    """The plan tier's limits, with whatever SILEOS set for this campus on top."""
    from app.models.campus_governance import GovSubscriptionPlan

    limits = dict(LIMITS.get(inst.plan, LIMITS["starter"]))
    row = db.query(GovSubscriptionPlan).filter_by(institution_id=inst.id).first()
    for key in limits:
        custom = getattr(row, f"max_{key}", None) if row else None
        if custom is not None:
            limits[key] = custom
    return limits


def usage(db, inst):
    from app.models.campus_operations import CampusLearningCourse

    now = datetime.now(timezone.utc)
    members = (
        db.query(InstitutionMember)
        .filter_by(institution_id=inst.id, status="active")
        .count()
    )
    invites = (
        db.query(InstitutionInvite)
        .filter(
            InstitutionInvite.institution_id == inst.id,
            InstitutionInvite.status == "pending",
            InstitutionInvite.expires_at > now,
        )
        .count()
    )
    return {
        "members": members,
        "reserved_seats": invites,
        "batches": db.query(InstitutionBatch).filter_by(institution_id=inst.id).count(),
        "courses": db.query(InstitutionCourse).filter_by(institution_id=inst.id).count()
        + db.query(CampusLearningCourse).filter_by(institution_id=inst.id).count(),
        "limits": limits_for(db, inst),
    }


def capacity(db, inst, resource):
    u = usage(db, inst)
    total = u[resource] + (u["reserved_seats"] if resource == "members" else 0)
    if total >= u["limits"][resource]:
        raise HTTPException(409, f"The current plan's {resource} limit is reached ({u['limits'][resource]}). Contact SILEOS to upgrade.")


def serialize(inst, role):
    return {
        "id": inst.id,
        "tenant_id": inst.tenant_id,
        "name": inst.name,
        "slug": inst.slug,
        "kind": inst.kind,
        "academic_year": inst.academic_year,
        "timezone": inst.timezone,
        "description": inst.description,
        "plan": inst.plan,
        "role": role,
    }


def create(db, user, data):
    verified(user)
    # Exclusive to the Campus superadmin (2026-12-03 role structure): it is the
    # only account that may create institutions. Tests open this up via the
    # conftest `_open_campus_creation` fixture (tests/conftest.py).
    if getattr(user, "role", None) not in INSTITUTION_CREATORS:
        raise HTTPException(403, "Only the Campus superadmin can create institutions.")
    # Lock the account to serialize workspace creation for one owner.
    db.query(User).filter_by(id=user.id).with_for_update().one()
    if (
        db.query(InstitutionMember).filter_by(user_id=user.id, role="owner").count()
        >= 5
    ):
        raise HTTPException(409, "An account can own up to five institutions.")
    slug = re.sub(r"[^a-z0-9]+", "-", data.name.lower()).strip("-")[:70] or "campus"
    inst = Institution(
        **data.model_dump(), slug=f"{slug}-{secrets.token_hex(4)}", plan="starter"
    )
    db.add(inst)
    db.flush()
    # Every campus gets its platform workspace (tenant) when it is made, so licences
    # and commercial plans can be sold to it and its members are mirrored into it.
    from app.services.platform_tenant_service import provision_institution

    provision_institution(db, inst, user)
    if getattr(user, "role", None) not in PLATFORM_ADMIN_ROLES:
        # The human creator becomes the owner member. The Campus superadmin
        # never takes a member row — its stand-in grants access everywhere, and
        # the first Camp-Admin it mints becomes the institution's human Owner.
        db.add(
            InstitutionMember(
                institution_id=inst.id,
                user_id=user.id,
                role="owner",
                status="active",
                department="",
            )
        )
    audit(db, inst.id, user, "institution.created", inst.name)
    save(db)
    return serialize(inst, "owner")


def list_mine(db, user):
    # Platform admins see every campus (they manage/support all of them);
    # everyone else sees only their active memberships.
    if getattr(user, "role", None) in PLATFORM_ADMIN_ROLES:
        return [
            serialize(i, "owner")
            for i in db.query(Institution).order_by(Institution.name).all()
        ]
    return [
        serialize(i, m.role)
        for i, m in db.query(Institution, InstitutionMember)
        .join(InstitutionMember, InstitutionMember.institution_id == Institution.id)
        .filter(
            InstitutionMember.user_id == user.id, InstitutionMember.status == "active"
        )
        .order_by(Institution.name)
        .all()
    ]


def assert_admin_delegate_cap(db, institution_id, exclude_member_id=None):
    """Answers (2026-12-11): a campus runs on Owner + one delegate Camp-Admin.
    A second active admin membership is refused with 409."""
    q = db.query(InstitutionMember).filter_by(
        institution_id=institution_id, role="admin", status="active"
    )
    if exclude_member_id:
        q = q.filter(InstitutionMember.id != exclude_member_id)
    if q.first():
        raise HTTPException(
            409,
            "This campus already has its delegate Camp-Admin (Owner + one delegate).",
        )
    # A pending admin invitation holds the delegate seat until accepted,
    # declined or revoked — otherwise the owner could promise the seat twice.
    if (
        db.query(InstitutionInvite)
        .filter_by(institution_id=institution_id, role="admin", status="pending")
        .first()
    ):
        raise HTTPException(
            409,
            "A pending Camp-Admin invitation already holds the delegate seat.",
        )


def invite(db, institution_id, user, data, commit=True):
    verified(user)
    inst, member = scope(db, institution_id, user, OPERATIONS, lock=True)
    if data.role == "admin" and member.role != "owner":
        raise HTTPException(
            403, "Only the institution owner can invite an administrator."
        )
    if data.role == "admin":
        assert_admin_delegate_cap(db, institution_id)
    email = str(data.email).lower()
    existing_member = (
        db.query(InstitutionMember)
        .join(User, User.id == InstitutionMember.user_id)
        .filter(
            InstitutionMember.institution_id == institution_id,
            func.lower(User.user_email) == email,
        )
        .first()
    )
    if existing_member:
        raise HTTPException(
            409, "This account is already a member. Manage its access in People."
        )
    row = (
        db.query(InstitutionInvite)
        .filter_by(institution_id=institution_id, email=email)
        .first()
    )
    if (
        row
        and row.status == "pending"
        and utc(row.expires_at) > datetime.now(timezone.utc)
    ):
        raise HTTPException(409, "An active invitation already exists for this email.")
    capacity(db, inst, "members")
    if not row:
        row = InstitutionInvite(institution_id=institution_id, email=email)
        db.add(row)
    row.role, row.department, row.status = data.role, data.department, "pending"
    row.expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    audit(db, institution_id, user, "member.invited", f"{email} · {data.role}")
    from app.services.campus_invites import queue_email

    queue_email(db, row)
    if commit:
        save(db)
    else:
        db.flush()
    return {"id": row.id, "status": "pending", "delivery": "account_inbox"}


def create_camp_account(db, institution_id, actor, data):
    """Create a Campus-only sign-in (Camp-Admin / Camp-Teacher / Camp-Parent /
    Camp-Student) and add it to this institution.

    Hierarchy (2026-12-03 role structure): the Owner and the Campus superadmin
    may mint every kind; an Admin mints teachers, parents and students; a
    Teacher or a Parent mints students only. Returns a one-time password for
    hand-over; it is never stored in readable form or written to the audit log.
    """
    verified(actor)
    inst, member = scope(db, institution_id, actor, CAMP_ID_CREATORS, lock=True)
    allowed = CAMP_ID_HIERARCHY.get(member.role, ())
    if data.role not in allowed:
        raise HTTPException(
            403, "Your institution role cannot create this kind of Camp ID."
        )
    email = str(data.email).lower()
    if db.query(User).filter(func.lower(User.user_email) == email).first():
        raise HTTPException(
            409,
            "An account with this email already exists. Invite it from People instead.",
        )
    capacity(db, inst, "members")
    password = secrets.token_urlsafe(10)
    base = re.sub(r"[^a-z0-9]+", "-", email.split("@")[0]).strip("-")[:40] or "camp"
    login = f"{base}-{secrets.token_hex(3)}"
    account_role = CAMP_ACCOUNT_ROLES[data.role]
    account = User(
        user_login=login,
        user_pass=get_password_hash(password),
        user_nicename=login[:50],
        user_email=email,
        display_name=data.full_name,
        role=account_role,
        is_active=True,
        is_verified=True,  # created by an institution manager, so no email loop
        profile_completed=True,  # no LMS profile-completion redirect
    )
    db.add(account)
    db.flush()
    member_role = data.role
    if data.role == "admin":
        has_owner = (
            db.query(InstitutionMember)
            .filter_by(institution_id=inst.id, role="owner", status="active")
            .first()
        )
        if not has_owner:
            # The first Camp-Admin minted in an institution without a human
            # owner (i.e. created by the Campus superadmin) becomes the Owner.
            member_role = "owner"
        else:
            # Owner + one delegate (Answers 2026-12-11): a second active
            # delegate Camp-Admin is refused.
            assert_admin_delegate_cap(db, inst.id)
    db.add(
        InstitutionMember(
            institution_id=inst.id,
            user_id=account.id,
            role=member_role,
            department=data.department,
            status="active",
        )
    )
    if member.role == "parent" and data.role == "student":
        # A Camp-Parent minting a student is its guardian: link them at once,
        # so the parent manages this child without a separate approval round.
        from app.models.campus_operations import ParentStudent

        db.add(
            ParentStudent(parent_user_id=actor.id, student_user_id=account.id)
        )
    if data.role != "parent":
        # Parents are not mirrored into the platform tenant: the tenant kernel's
        # role vocabulary has no parent role and parents hold no licences.
        from app.services.platform_tenant_service import sync_institution_member

        sync_institution_member(
            db, institution=inst, user_id=account.id, role=member_role, status="active"
        )
    audit(db, inst.id, actor, "member.account_created", f"{email} · {account_role}")
    save(db)
    return {
        "user_id": account.id,
        "email": email,
        "display_name": data.full_name,
        "account_role": account_role,
        "institution_role": member_role,
        "temporary_password": password,
    }


def _institution_students(db, institution_id):
    """Active student members of one institution, with their account rows."""
    return (
        db.query(InstitutionMember, User)
        .join(User, InstitutionMember.user_id == User.id)
        .filter(
            InstitutionMember.institution_id == institution_id,
            InstitutionMember.role == "student",
            InstitutionMember.status == "active",
        )
        .order_by(InstitutionMember.id)
        .all()
    )


def list_students(db, institution_id, actor):
    """Students a Camp-Teacher or Camp-Parent may see.

    Teachers and managers see every student of the institution; a parent sees
    only the children linked to them through parent_students.
    """
    verified(actor)
    inst, member = scope(db, institution_id, actor, CAMP_ID_CREATORS)
    rows = _institution_students(db, inst.id)
    if member.role == "parent":
        from app.models.campus_operations import ParentStudent

        linked = {
            row.student_user_id
            for row in db.query(ParentStudent)
            .filter(ParentStudent.parent_user_id == actor.id, ParentStudent.status == "ACTIVE")
            .all()
        }
        rows = [(m, u) for (m, u) in rows if u.id in linked]
    return [
        {
            "member_id": m.id,
            "user_id": u.id,
            "full_name": u.display_name,
            "email": u.user_email,
            "department": m.department or "",
            "camp_role": u.role,
        }
        for (m, u) in rows
    ]


def reset_student_password(db, institution_id, actor, member_id):
    """Issue a fresh one-time password for a student's Camp ID.

    Teachers may reset any student of their institution; a parent only their
    own linked children. Never stored readable, never written to the audit
    detail — the same rule as Camp ID creation.
    """
    verified(actor)
    inst, member = scope(db, institution_id, actor, CAMP_ID_CREATORS, lock=True)
    target = (
        db.query(InstitutionMember)
        .filter_by(id=member_id, institution_id=inst.id, role="student")
        .first()
    )
    if not target:
        raise HTTPException(404, "Student not found.")
    student = db.query(User).filter_by(id=target.user_id).first()
    if not student or student.role != "camp_student":
        raise HTTPException(404, "Student not found.")
    if member.role == "parent":
        from app.models.campus_operations import ParentStudent

        linked = (
            db.query(ParentStudent)
            .filter_by(parent_user_id=actor.id, student_user_id=student.id, status="ACTIVE")
            .first()
        )
        if not linked:
            raise HTTPException(
                403, "You can only manage the students linked to you."
            )
    password = secrets.token_urlsafe(10)
    student.user_pass = get_password_hash(password)
    audit(db, inst.id, actor, "member.password_reset", student.user_email)
    save(db)
    return {
        "user_id": student.id,
        "email": student.user_email,
        "display_name": student.display_name,
        "temporary_password": password,
    }


def link_parent_child(db, institution_id, actor, parent_member_id, student_member_id):
    """Link an existing Camp-Student to a Camp-Parent (operations roles)."""
    verified(actor)
    inst, _member = scope(db, institution_id, actor, OPERATIONS, lock=True)
    from app.models.campus_operations import ParentStudent

    parent_member = (
        db.query(InstitutionMember)
        .filter_by(id=parent_member_id, institution_id=inst.id, role="parent")
        .first()
    )
    student_member = (
        db.query(InstitutionMember)
        .filter_by(id=student_member_id, institution_id=inst.id, role="student")
        .first()
    )
    if not parent_member or not student_member:
        raise HTTPException(404, "Parent or student not found.")
    existing = (
        db.query(ParentStudent)
        .filter_by(
            parent_user_id=parent_member.user_id,
            student_user_id=student_member.user_id,
        )
        .first()
    )
    if existing and existing.status == "ACTIVE":
        return {"linked": True, "already": True}
    if existing:
        existing.status = "ACTIVE"
    else:
        db.add(
            ParentStudent(
                parent_user_id=parent_member.user_id,
                student_user_id=student_member.user_id,
            )
        )
    audit(
        db,
        inst.id,
        actor,
        "member.parent_linked",
        f"parent {parent_member.user_id} → student {student_member.user_id}",
    )
    save(db)
    return {"linked": True, "already": False}


def unlink_parent_child(db, institution_id, actor, parent_member_id, student_member_id):
    """Remove a Camp-Parent ↔ Camp-Student link (operations roles)."""
    verified(actor)
    inst, _member = scope(db, institution_id, actor, OPERATIONS, lock=True)
    from app.models.campus_operations import ParentStudent

    parent_member = (
        db.query(InstitutionMember)
        .filter_by(id=parent_member_id, institution_id=inst.id, role="parent")
        .first()
    )
    student_member = (
        db.query(InstitutionMember)
        .filter_by(id=student_member_id, institution_id=inst.id, role="student")
        .first()
    )
    if not parent_member or not student_member:
        raise HTTPException(404, "Parent or student not found.")
    row = (
        db.query(ParentStudent)
        .filter_by(
            parent_user_id=parent_member.user_id,
            student_user_id=student_member.user_id,
        )
        .first()
    )
    if row and row.status == "ACTIVE":
        row.status, row.can_approve_gate_pass, row.is_primary_contact = "REVOKED", False, False
        audit(
            db,
            inst.id,
            actor,
            "member.parent_unlinked",
            f"parent {parent_member.user_id} ✕ student {student_member.user_id}",
        )
        save(db)
    return {"linked": False}


def pending_invites(db, user):
    verified(user)
    return [
        {
            "id": r.id,
            "institution_name": i.name,
            "role": r.role,
            "expires_at": utc(r.expires_at),
        }
        for r, i in db.query(InstitutionInvite, Institution)
        .join(Institution, Institution.id == InstitutionInvite.institution_id)
        .filter(
            func.lower(InstitutionInvite.email) == user.user_email.lower(),
            InstitutionInvite.status == "pending",
            InstitutionInvite.expires_at > datetime.now(timezone.utc),
        )
        .all()
    ]


def accept_invite(db, invite_id, user):
    verified(user)
    invite = db.query(InstitutionInvite).filter_by(id=invite_id).first()
    if not invite or invite.email != user.user_email.lower():
        raise HTTPException(404, "Invitation not found.")
    inst = (
        db.query(Institution)
        .filter_by(id=invite.institution_id)
        .with_for_update()
        .one()
    )
    db.refresh(invite)
    if invite.status != "pending" or utc(invite.expires_at) <= datetime.now(
        timezone.utc
    ):
        raise HTTPException(409, "This invitation is no longer active.")
    existing = (
        db.query(InstitutionMember)
        .filter_by(institution_id=inst.id, user_id=user.id)
        .first()
    )
    if existing:
        raise HTTPException(409, "You already belong to this institution.")
    current = usage(db, inst)
    if current["members"] >= current["limits"]["members"]:
        raise HTTPException(409, f"The institution has no available seats ({current['limits']['members']} members).")
    db.add(
        InstitutionMember(
            institution_id=inst.id,
            user_id=user.id,
            role=invite.role,
            department=invite.department,
            status="active",
        )
    )
    from app.services.platform_tenant_service import sync_institution_member

    sync_institution_member(
        db, institution=inst, user_id=user.id, role=invite.role, status="active"
    )
    invite.status = "accepted"
    audit(db, inst.id, user, "member.joined", user.display_name or "Member joined")
    save(db)
    return serialize(inst, invite.role)


def update_member(db, institution_id, member_id, user, data):
    inst, actor = scope(db, institution_id, user, OPERATIONS, lock=True)
    member = (
        db.query(InstitutionMember)
        .filter_by(id=member_id, institution_id=institution_id)
        .first()
    )
    if not member:
        raise HTTPException(404, "Member not found.")
    if member.role == "owner" or member.user_id == user.id:
        raise HTTPException(403, "Owner and self access cannot be changed here.")
    target = db.get(User, member.user_id)
    if target is not None and getattr(target, "role", None) in PLATFORM_ADMIN_ROLES:
        raise HTTPException(403, "A Campus Superadmin account cannot be created, edited or demoted here.")
    if actor.role != "owner" and (member.role == "admin" or data.role == "admin"):
        raise HTTPException(403, "Only the owner can manage administrators.")
    if data.role == "admin" and member.role != "admin":
        assert_admin_delegate_cap(db, institution_id, exclude_member_id=member.id)
    if member.status != "active" and data.status == "active":
        capacity(db, inst, "members")
    for key, value in data.model_dump().items():
        setattr(member, key, value)
    from app.services.platform_tenant_service import sync_institution_member

    sync_institution_member(
        db,
        institution=inst,
        user_id=member.user_id,
        role=member.role,
        status=member.status,
    )
    audit(
        db,
        institution_id,
        user,
        "member.updated",
        f"Member #{member.id}: {member.role}, {member.status}",
    )
    save(db)


def create_batch(db, institution_id, user, data):
    inst, _ = scope(db, institution_id, user, OPERATIONS, lock=True)
    capacity(db, inst, "batches")
    row = InstitutionBatch(institution_id=institution_id, **data.model_dump())
    db.add(row)
    audit(db, institution_id, user, "batch.created", data.name)
    save(db)
    return {"id": row.id}


def batch_scope(db, institution_id, batch_id):
    row = (
        db.query(InstitutionBatch)
        .filter_by(id=batch_id, institution_id=institution_id)
        .first()
    )
    if not row:
        raise HTTPException(404, "Batch not found.")
    return row


def ensure_batch_room(db, batch, incoming_member_ids):
    """409 when seating these students would pass the batch's capacity (0 = uncapped). Teachers do not take seats."""
    if not batch.max_capacity:
        return
    db.query(InstitutionBatch.id).filter_by(id=batch.id).with_for_update().first()
    seated = {
        member_id
        for (member_id,) in db.query(InstitutionBatchMember.member_id)
        .join(InstitutionMember, InstitutionMember.id == InstitutionBatchMember.member_id)
        .filter(InstitutionBatchMember.batch_id == batch.id, InstitutionMember.role == "student")
        .all()
    }
    new = set(incoming_member_ids) - seated
    if new and len(seated) + len(new) > batch.max_capacity:
        raise HTTPException(409, f"The batch is full ({len(seated)} of {batch.max_capacity} seats).")


def add_batch_members(db, institution_id, batch_id, user, ids):
    scope(db, institution_id, user, OPERATIONS, lock=True)
    batch = batch_scope(db, institution_id, batch_id)
    ids = set(ids)
    members = (
        db.query(InstitutionMember)
        .filter(
            InstitutionMember.id.in_(ids),
            InstitutionMember.institution_id == institution_id,
            InstitutionMember.role == "student",
            InstitutionMember.status == "active",
        )
        .all()
    )
    if len(members) != len(ids):
        raise HTTPException(422, "Choose active students from this institution only.")
    ensure_batch_room(db, batch, ids)
    existing = {
        r.member_id
        for r in db.query(InstitutionBatchMember).filter_by(batch_id=batch_id).all()
    }
    for member_id in ids - existing:
        db.add(InstitutionBatchMember(batch_id=batch_id, member_id=member_id))
    audit(
        db,
        institution_id,
        user,
        "batch.members_added",
        f"{batch.name}: {len(ids - existing)} students",
    )
    save(db)


def available_courses(db, institution_id, user):
    scope(db, institution_id, user, STAFF)
    # No global catalog enumeration: offer the actor's own or collaborated courses.
    ids = collaborated_course_ids(db, user.id)
    return [
        {"id": c.id, "title": c.post_title, "status": c.post_status}
        for c in db.query(Course)
        .filter((Course.post_author == user.id) | Course.id.in_(ids))
        .order_by(Course.post_title)
        .limit(200)
        .all()
    ]


def connect_course(db, institution_id, user, course_id):
    inst, _ = scope(db, institution_id, user, STAFF, lock=True)
    course = db.query(Course).filter_by(id=course_id).first()
    if not course or not can_edit(db, course, user):
        raise HTTPException(404, "Editable course not found.")
    if (
        db.query(InstitutionCourse)
        .filter_by(institution_id=institution_id, course_id=course_id)
        .first()
    ):
        raise HTTPException(409, "This course is already connected.")
    capacity(db, inst, "courses")
    row = InstitutionCourse(
        institution_id=institution_id, course_id=course_id, connected_by=user.id
    )
    db.add(row)
    audit(db, institution_id, user, "course.connected", course.post_title)
    save(db)


def assign_course(db, institution_id, batch_id, user, data):
    scope(db, institution_id, user, OPERATIONS, lock=True)
    batch = batch_scope(db, institution_id, batch_id)
    linked = (
        db.query(InstitutionCourse)
        .filter_by(id=data.institution_course_id, institution_id=institution_id)
        .first()
    )
    if not linked:
        raise HTTPException(404, "Connected course not found.")
    course = db.query(Course).filter_by(id=linked.course_id).one()
    # Course creation stores "publish" while the publish endpoint stores
    # "published" (see PUBLISHED_STATUSES in routers/courses.py) — accept both
    # spellings, or every freshly created "published" course is rejected here.
    if course.post_status not in ("publish", "published", "PUBLISH", "PUBLISHED"):
        raise HTTPException(409, "Publish this course before assigning it to a batch.")
    row = (
        db.query(InstitutionAssignment)
        .filter_by(batch_id=batch_id, institution_course_id=linked.id)
        .first()
    )
    if not row:
        row = InstitutionAssignment(batch_id=batch_id, institution_course_id=linked.id)
        db.add(row)
    row.due_date = data.due_date.isoformat() if data.due_date else None
    audit(
        db,
        institution_id,
        user,
        "course.assigned",
        f"{course.post_title} → {batch.name}",
    )
    save(db)


def report_rows(db, institution_id, user):
    _, actor = scope(db, institution_id, user)
    q = (
        db.query(
            InstitutionBatch,
            InstitutionMember,
            User,
            InstitutionCourse,
            Course,
            InstitutionAssignment,
        )
        .join(
            InstitutionBatchMember,
            InstitutionBatchMember.batch_id == InstitutionBatch.id,
        )
        .join(
            InstitutionMember, InstitutionMember.id == InstitutionBatchMember.member_id
        )
        .join(User, User.id == InstitutionMember.user_id)
        .join(
            InstitutionAssignment, InstitutionAssignment.batch_id == InstitutionBatch.id
        )
        .join(
            InstitutionCourse,
            InstitutionCourse.id == InstitutionAssignment.institution_course_id,
        )
        .join(Course, Course.id == InstitutionCourse.course_id)
        .filter(
            InstitutionBatch.institution_id == institution_id,
            InstitutionMember.institution_id == institution_id,
            InstitutionCourse.institution_id == institution_id,
            InstitutionMember.status == "active",
            InstitutionMember.role == "student",
        )
    )
    if actor.role not in STAFF:
        q = q.filter(InstitutionMember.user_id == user.id)
    rows = q.order_by(InstitutionBatch.name, User.display_name, Course.post_title).all()
    user_ids = {r[2].id for r in rows}
    course_ids = {r[4].id for r in rows}
    enrollments = (
        db.query(Enrollment)
        .filter(
            Enrollment.user_id.in_(user_ids),
            Enrollment.course_id.in_(course_ids),
            Enrollment.enrollment_status.in_(("enrolled", "active", "completed")),
        )
        .all()
        if rows
        else []
    )
    progress = {}
    for e in enrollments:
        key = (e.user_id, e.course_id)
        progress[key] = max(progress.get(key, 0), e.course_progress_percentage or 0)
    return [
        {
            "batch_id": b.id,
            "batch": b.name,
            "student": u.display_name or "Student",
            "user_id": u.id,
            "course_id": c.id,
            "course": c.post_title,
            "due_date": a.due_date,
            "progress": min(100, max(0, progress.get((u.id, c.id), 0))),
            "has_access": (u.id, c.id) in progress,
        }
        for b, m, u, ic, c, a in rows
    ]


def overview(db, institution_id, user):
    inst, actor = scope(db, institution_id, user)
    staff, manager = actor.role in STAFF, actor.role in OPERATIONS
    members_q = (
        db.query(InstitutionMember, User)
        .join(User, User.id == InstitutionMember.user_id)
        .filter(InstitutionMember.institution_id == institution_id)
    )
    if not staff:
        visible = InstitutionMember.user_id == user.id
        if actor.role in SERVICE_ROLES:
            # Finance, warden and transport pick students for fees, beds and routes.
            # They see active students (name and id only; emails stay hidden), and
            # finance also sees who can receive cash.
            listed = ("student",) + (FEE_OPS if actor.role == "finance" else ())
            visible = or_(
                visible,
                (InstitutionMember.role.in_(listed)) & (InstitutionMember.status == "active"),
            )
        members_q = members_q.filter(visible)
    members = [
        {
            "id": m.id,
            "user_id": u.id,
            "name": u.display_name or "Member",
            "email": u.user_email if manager or u.id == user.id else "",
            "role": m.role,
            "department": m.department,
            "status": m.status,
        }
        for m, u in members_q.order_by(User.display_name).all()
    ]
    bq = db.query(InstitutionBatch).filter_by(institution_id=institution_id)
    if not staff:
        bq = bq.join(
            InstitutionBatchMember,
            InstitutionBatchMember.batch_id == InstitutionBatch.id,
        ).filter(InstitutionBatchMember.member_id == actor.id)
    batches = []
    for b in bq.order_by(InstitutionBatch.name).all():
        member_ids = [
            r.member_id
            for r in db.query(InstitutionBatchMember)
            .join(
                InstitutionMember,
                InstitutionMember.id == InstitutionBatchMember.member_id,
            )
            .filter(
                InstitutionBatchMember.batch_id == b.id,
                InstitutionMember.status == "active",
                InstitutionMember.role == "student",
            )
            .all()
        ]
        assignments = [
            {
                "id": a.id,
                "institution_course_id": a.institution_course_id,
                "due_date": a.due_date,
            }
            for a in db.query(InstitutionAssignment).filter_by(batch_id=b.id).all()
        ]
        batches.append(
            {
                "id": b.id,
                "name": b.name,
                "department": b.department,
                "academic_year": b.academic_year,
                "student_count": len(member_ids),
                "member_ids": member_ids if staff else [actor.id],
                "assignments": assignments,
            }
        )
    cq = (
        db.query(InstitutionCourse, Course)
        .join(Course, Course.id == InstitutionCourse.course_id)
        .filter(InstitutionCourse.institution_id == institution_id)
    )
    if not staff:
        assigned = {
            a["institution_course_id"] for b in batches for a in b["assignments"]
        }
        cq = cq.filter(InstitutionCourse.id.in_(assigned))
    courses = [
        {
            "id": ic.id,
            "course_id": c.id,
            "title": c.post_title,
            "status": c.post_status,
            "can_edit": can_edit(db, c, user),
        }
        for ic, c in cq.order_by(Course.post_title).all()
    ]
    invites = (
        [
            {
                "id": i.id,
                "email": i.email,
                "role": i.role,
                "status": "expired"
                if i.status == "pending"
                and utc(i.expires_at) <= datetime.now(timezone.utc)
                else i.status,
                "expires_at": utc(i.expires_at),
            }
            for i in db.query(InstitutionInvite)
            .filter_by(institution_id=institution_id)
            .order_by(InstitutionInvite.id.desc())
            .limit(100)
        ]
        if manager
        else []
    )
    events = (
        [
            {
                "id": a.id,
                "action": a.action,
                "detail": a.detail,
                "created_at": utc(a.created_at),
            }
            for a in db.query(InstitutionAudit)
            .filter_by(institution_id=institution_id)
            .order_by(InstitutionAudit.id.desc())
            .limit(50)
        ]
        if manager
        else []
    )
    requests = (
        [
            {
                "id": r.id,
                "plan": r.plan,
                "status": r.status,
                "created_at": utc(r.created_at),
            }
            for r in db.query(InstitutionPlanRequest)
            .filter_by(institution_id=institution_id)
            .order_by(InstitutionPlanRequest.id.desc())
            .limit(20)
        ]
        if manager
        else []
    )
    return {
        "institution": serialize(inst, actor.role),
        "members": members,
        "batches": batches,
        "courses": courses,
        "invites": invites,
        "activity": events,
        "usage": usage(db, inst) if staff else None,
        "plan_requests": requests,
        "report": report_rows(db, institution_id, user),
    }


def request_plan(db, institution_id, user, data):
    scope(db, institution_id, user, MANAGERS, lock=True)  # the campus admin asks SILEOS for an upgrade
    pending = (
        db.query(InstitutionPlanRequest)
        .filter_by(institution_id=institution_id, status="pending")
        .first()
    )
    if pending:
        raise HTTPException(409, "A plan request is already pending review.")
    db.add(
        InstitutionPlanRequest(
            institution_id=institution_id,
            requested_by=user.id,
            **data.model_dump(),
            status="pending",
        )
    )
    audit(db, institution_id, user, "plan.requested", data.plan)
    save(db)
