"""Membership-scoped institution APIs. No platform-role bypass."""
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Literal, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.services.auth_service import AuthService
from app.services import campus_csv, campus_export
from app.services import institution_service as svc
from app.schemas.institution import (
    InstitutionCreate,
    InviteCreate,
    CampAccountCreate,
    MemberUpdate,
    BatchCreate,
    BatchMembers,
    CourseConnect,
    AssignmentCreate,
    PlanRequestCreate,
    PlanRequestReview,
    ParentChildLink,
)
from app.models.institution import (
    InstitutionAudit,
    InstitutionInvite,
    InstitutionBatchMember,
    InstitutionMember,
    InstitutionPlanRequest,
    Institution,
)
from app.models.user import AdminImpersonationLog, User

router = APIRouter()
CurrentUser = Depends(AuthService.get_current_active_user)


@router.get("/platform/plan-requests")
def platform_requests(db: Session = Depends(get_db), user=CurrentUser):
    if user.role not in svc.PLATFORM_ADMIN_ROLES:
        raise HTTPException(403, "Campus administrator access required.")
    return [
        {
            "id": r.id,
            "institution": inst.name,
            "institution_id": inst.id,
            "plan": r.plan,
            "status": r.status,
            "note": r.note,
            "contact_email": owner.user_email,
            "created_at": svc.utc(r.created_at),
        }
        for r, inst, owner in db.query(InstitutionPlanRequest, Institution, User)
        .join(Institution, Institution.id == InstitutionPlanRequest.institution_id)
        .join(User, User.id == InstitutionPlanRequest.requested_by)
        .order_by(InstitutionPlanRequest.id.desc())
        .limit(200)
        .all()
    ]


@router.patch("/platform/plan-requests/{request_id}")
def review_request(
    request_id: int,
    data: PlanRequestReview,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    if user.role not in svc.PLATFORM_ADMIN_ROLES:
        raise HTTPException(403, "Campus administrator access required.")
    row = (
        db.query(InstitutionPlanRequest)
        .filter_by(id=request_id)
        .with_for_update()
        .first()
    )
    if not row:
        raise HTTPException(404, "Request not found.")
    if row.status != "pending":
        raise HTTPException(409, "This request has already been reviewed.")
    row.status = data.status
    svc.audit(
        db,
        row.institution_id,
        user,
        "plan.request_reviewed",
        f"{data.status}: {data.note}",
    )
    svc.save(db)
    return {"status": row.status}


# ---------------------------------------------------------------------------
# Campus impersonation (Answers doc 2026-12-11: exactly like sashalms)
#
#   - camp_superadmin may open ANY campus account except another
#     camp_superadmin (same hard block as the LMS superadmin router).
#   - camp_admin may open only strictly-lower accounts INSIDE THEIR OWN
#     campus (owner + delegate cannot open each other).
#   - 30-minute, non-refreshable token; no written reason required.
#   - Sessions are recorded ONLY in the platform-level
#     admin_impersonation_logs table (never in a campus audit trail).
#   - Exit reuses the shared POST /admin/impersonate/end (idempotent).
# ---------------------------------------------------------------------------
CAMP_IMPERSONATORS = ("camp_superadmin", "camp_admin")
_CAMP_IMPERSONATION_TARGETS_FORBIDDEN = ("camp_superadmin", "camp_admin")


@router.get("/platform/rollup")
def platform_rollup(db: Session = Depends(get_db), user=CurrentUser):
    """Platform-wide multi-campus rollup (Answers: the Superadmin gets extra
    KPIs scoped to their platform-wide access). Camp-superadmin only."""
    if user.role not in svc.PLATFORM_ADMIN_ROLES:
        raise HTTPException(403, "Campus superadmin access required.")

    from sqlalchemy import func

    active = InstitutionMember.status == "active"
    campuses = db.query(func.count(Institution.id)).scalar() or 0
    members = db.query(func.count(InstitutionMember.id)).filter(active).scalar() or 0
    students = (
        db.query(func.count(InstitutionMember.id))
        .filter(active, InstitutionMember.role == "student")
        .scalar()
        or 0
    )
    staff = (
        db.query(func.count(InstitutionMember.id))
        .filter(
            active,
            InstitutionMember.role.in_(("teacher", "finance", "warden", "transport", "manager")),
        )
        .scalar()
        or 0
    )
    pending_invites = (
        db.query(func.count(InstitutionInvite.id))
        .filter(InstitutionInvite.status == "pending")
        .scalar()
        or 0
    )
    # Who is using it, and who is about to hit a plan limit.
    since = datetime.now(timezone.utc) - timedelta(days=7)
    active_7d = (
        db.query(func.count(func.distinct(User.id)))
        .join(InstitutionMember, InstitutionMember.user_id == User.id)
        .filter(active, User.last_login >= since)
        .scalar()
        or 0
    )
    plan_requests = db.query(func.count(InstitutionPlanRequest.id)).filter(InstitutionPlanRequest.status == "pending").scalar() or 0
    per_campus = dict(db.query(InstitutionMember.institution_id, func.count(InstitutionMember.id)).filter(active).group_by(InstitutionMember.institution_id).all())
    near_limit = []
    for campus in db.query(Institution).all():
        limit = svc.LIMITS.get(campus.plan, svc.LIMITS["starter"])["members"]
        used = per_campus.get(campus.id, 0)
        if limit and used * 100 >= limit * 90:
            near_limit.append({"id": campus.id, "name": campus.name, "plan": campus.plan, "members": used, "limit": limit, "rate": round(100 * used / limit)})
    near_limit.sort(key=lambda row: -row["rate"])
    return {
        "campuses": campuses,
        "members": members,
        "students": students,
        "staff": staff,
        "pending_invites": pending_invites,
        "active_7d": active_7d,
        "plan_requests": plan_requests,
        "near_limit_count": len(near_limit),
        "near_limit": near_limit[:5],
    }


@router.get("/platform/impersonation-logs")
def campus_impersonation_logs(
    status: str = "all",
    limit: int = 200,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    """Platform-level impersonation audit — camp_superadmin only.

    Lazily closes stale open sessions (their 30-minute token is dead) so
    "open" always means a session that could still be live. `status`
    filters: all | open | stale | closed.
    """
    if user.role not in svc.PLATFORM_ADMIN_ROLES:
        raise HTTPException(403, "Campus superadmin access required.")

    from app.core.security import IMPERSONATION_TOKEN_EXPIRE_MINUTES

    cutoff = svc.utc(datetime.now(timezone.utc)) - timedelta(
        minutes=IMPERSONATION_TOKEN_EXPIRE_MINUTES
    )
    stale_rows = (
        db.query(AdminImpersonationLog)
        .filter(
            AdminImpersonationLog.ended_at.is_(None),
            AdminImpersonationLog.started_at < cutoff,
        )
        .all()
    )
    for row in stale_rows:
        row.ended_at = svc.utc(row.started_at) + timedelta(
            minutes=IMPERSONATION_TOKEN_EXPIRE_MINUTES
        )
    if stale_rows:
        svc.save(db)

    rows = (
        db.query(AdminImpersonationLog)
        .order_by(AdminImpersonationLog.id.desc())
        .limit(500)
        .all()
    )
    user_ids = {r.admin_user_id for r in rows} | {r.target_user_id for r in rows}
    users = {
        u.id: u for u in db.query(User).filter(User.id.in_(user_ids or {0})).all()
    }
    campus_by_user: dict = {}
    for member, inst in (
        db.query(InstitutionMember, Institution)
        .join(Institution, Institution.id == InstitutionMember.institution_id)
        .filter(InstitutionMember.user_id.in_(user_ids or {0}))
        .all()
    ):
        campus_by_user.setdefault(member.user_id, inst.name)

    out = []
    for row in rows:
        admin = users.get(row.admin_user_id)
        target = users.get(row.target_user_id)
        started = svc.utc(row.started_at)
        ended = svc.utc(row.ended_at) if row.ended_at else None
        if ended is None:
            row_status = "open"
        elif (ended - started).total_seconds() >= (IMPERSONATION_TOKEN_EXPIRE_MINUTES - 1) * 60:
            row_status = "stale"  # lazily closed at token expiry
        else:
            row_status = "closed"
        if status != "all" and row_status != status:
            continue
        out.append(
            {
                "id": row.id,
                "actor_role": row.actor_role or "admin",
                "admin_email": admin.user_email if admin else str(row.admin_user_id),
                "admin_name": (admin.display_name if admin else "") or "",
                "target_email": target.user_email if target else str(row.target_user_id),
                "target_name": (target.display_name if target else "") or "",
                "target_role": target.role if target else "",
                "target_campus": campus_by_user.get(row.target_user_id, "—"),
                "started_at": started.isoformat(),
                "ended_at": ended.isoformat() if ended else None,
                "duration_min": (
                    round((ended - started).total_seconds() / 60, 1) if ended else None
                ),
                "status": row_status,
                "reason": row.reason,
            }
        )
        if len(out) >= max(1, min(limit, 500)):
            break
    return out


@router.post("/platform/impersonate/{target_user_id}")
def campus_impersonate(
    target_user_id: int,
    payload: Optional[Dict[str, Any]] = None,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    """Open a 30-minute session as a campus account (camp_superadmin or
    camp_admin). No reason required. Anti-chaining is enforced the same
    way as the LMS routers (a session cannot start another session)."""
    if user.role not in CAMP_IMPERSONATORS:
        raise HTTPException(
            403, "Only the Campus superadmin or a Campus admin can open sessions."
        )
    if getattr(user, "_impersonated_by", None) is not None:
        raise HTTPException(
            403, "Impersonation sessions cannot start another impersonation."
        )
    target = db.query(User).filter(User.id == target_user_id).first()
    if not target or not target.is_active:
        raise HTTPException(404, "Target user not found.")
    if target.id == user.id:
        raise HTTPException(400, "You cannot open a session on your own account.")
    # Hard block on admin-tier targets (mirrors the LMS invariant). The UI
    # keeps this path out of reach; the API refuses cleanly — the site must
    # never wedge because of it.
    if target.role in _CAMP_IMPERSONATION_TARGETS_FORBIDDEN:
        raise HTTPException(403, "Campus admin accounts cannot be impersonated.")
    if user.role == "camp_admin":
        administered = {
            m.institution_id
            for m in db.query(InstitutionMember)
            .filter(
                InstitutionMember.user_id == user.id,
                InstitutionMember.role.in_(("owner", "admin")),
                InstitutionMember.status == "active",
            )
            .all()
        }
        target_campuses = {
            m.institution_id
            for m in db.query(InstitutionMember)
            .filter(
                InstitutionMember.user_id == target.id,
                InstitutionMember.status == "active",
            )
            .all()
        }
        if not administered & target_campuses:
            raise HTTPException(
                403, "You can only open sessions inside your own campus."
            )

    from app.core.security import create_impersonation_token

    log_row = AdminImpersonationLog(
        admin_user_id=user.id,
        target_user_id=target.id,
        started_at=datetime.now(timezone.utc),
        actor_role=user.role,
        reason=(payload or {}).get("reason") if isinstance(payload, dict) else None,
    )
    db.add(log_row)
    svc.save(db)

    token = create_impersonation_token(target_user_id=target.id, admin_id=user.id)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": 30 * 60,
        "target": {
            "id": target.id,
            "display_name": target.display_name,
            "role": target.role,
            "email": target.user_email,
        },
        "log_id": log_row.id,
    }


@router.get("")
def mine(db: Session = Depends(get_db), user=CurrentUser):
    return svc.list_mine(db, user)


@router.post("", status_code=201)
def create(data: InstitutionCreate, db: Session = Depends(get_db), user=CurrentUser):
    return svc.create(db, user, data)


@router.get("/invitations")
def invitations(db: Session = Depends(get_db), user=CurrentUser):
    return svc.pending_invites(db, user)


@router.post("/invitations/{invite_id}/accept")
def accept(invite_id: int, db: Session = Depends(get_db), user=CurrentUser):
    return svc.accept_invite(db, invite_id, user)


@router.get("/{institution_id}")
def overview(institution_id: int, db: Session = Depends(get_db), user=CurrentUser):
    return svc.overview(db, institution_id, user)


@router.patch("/{institution_id}")
def update(
    institution_id: int,
    data: InstitutionCreate,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    inst, member = svc.scope(db, institution_id, user, svc.MANAGERS, lock=True)
    for key, value in data.model_dump().items():
        setattr(inst, key, value)
    svc.audit(db, institution_id, user, "institution.updated", inst.name)
    svc.save(db)
    return svc.serialize(inst, member.role)


@router.post("/{institution_id}/invitations", status_code=201)
def invite(
    institution_id: int,
    data: InviteCreate,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    return svc.invite(db, institution_id, user, data)


@router.post("/{institution_id}/accounts", status_code=201)
def create_camp_account(
    institution_id: int,
    data: CampAccountCreate,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    return svc.create_camp_account(db, institution_id, user, data)


@router.get("/{institution_id}/audit")
def audit_trail(
    institution_id: int, db: Session = Depends(get_db), user=CurrentUser
):
    """System audit log: recent role/access mutations. Campus Superadmin only (the owner and admins get 403)."""
    from app.services.campus_admin_common import superadmin_only

    superadmin_only(user)
    _, actor = svc.scope(db, institution_id, user, svc.OPERATIONS)
    rows = (
        db.query(InstitutionAudit, User)
        .join(User, InstitutionAudit.actor_id == User.id)
        .filter(InstitutionAudit.institution_id == institution_id)
        .order_by(InstitutionAudit.id.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": audit_row.id,
            "actor": actor_row.display_name or actor_row.user_email,
            "action": audit_row.action,
            "detail": audit_row.detail,
            "at": svc.utc(audit_row.created_at) if audit_row.created_at else None,
        }
        for audit_row, actor_row in rows
    ]


@router.get("/{institution_id}/students")
def list_students(
    institution_id: int, db: Session = Depends(get_db), user=CurrentUser
):
    """Students a Camp-Teacher or Camp-Parent may manage (parent: own children)."""
    return svc.list_students(db, institution_id, user)


@router.post("/{institution_id}/students/{member_id}/reset-password", status_code=201)
def reset_student_password(
    institution_id: int,
    member_id: int,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    """Fresh one-time password for a student Camp ID (teacher: any student,
    parent: own linked children only)."""
    return svc.reset_student_password(db, institution_id, user, member_id)


@router.post("/{institution_id}/parents/{parent_member_id}/children", status_code=201)
def link_parent_child(
    institution_id: int,
    parent_member_id: int,
    data: ParentChildLink,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    """Link an existing Camp-Student to a Camp-Parent (managers only)."""
    return svc.link_parent_child(
        db, institution_id, user, parent_member_id, data.student_member_id
    )


@router.delete(
    "/{institution_id}/parents/{parent_member_id}/children/{student_member_id}"
)
def unlink_parent_child(
    institution_id: int,
    parent_member_id: int,
    student_member_id: int,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    """Remove a Camp-Parent ↔ Camp-Student link (managers only)."""
    return svc.unlink_parent_child(
        db, institution_id, user, parent_member_id, student_member_id
    )


@router.delete("/{institution_id}/invitations/{invite_id}")
def revoke_invite(
    institution_id: int, invite_id: int, db: Session = Depends(get_db), user=CurrentUser
):
    _, actor = svc.scope(db, institution_id, user, svc.MANAGERS, lock=True)
    row = (
        db.query(InstitutionInvite)
        .filter_by(id=invite_id, institution_id=institution_id)
        .first()
    )
    if not row:
        raise HTTPException(404, "Invitation not found.")
    if row.role == "admin" and actor.role != "owner":
        raise HTTPException(
            403, "Only the owner can revoke an administrator invitation."
        )
    if row.status != "pending":
        raise HTTPException(409, "This invitation is no longer pending.")
    row.status = "revoked"
    svc.audit(db, institution_id, user, "invitation.revoked", row.email)
    svc.save(db)
    return {"status": "revoked"}


@router.patch("/{institution_id}/members/{member_id}")
def member_update(
    institution_id: int,
    member_id: int,
    data: MemberUpdate,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    svc.update_member(db, institution_id, member_id, user, data)
    return {"status": "updated"}


@router.post("/{institution_id}/batches", status_code=201)
def batch_create(
    institution_id: int,
    data: BatchCreate,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    return svc.create_batch(db, institution_id, user, data)


@router.post("/{institution_id}/batches/{batch_id}/members")
def batch_members(
    institution_id: int,
    batch_id: int,
    data: BatchMembers,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    svc.add_batch_members(db, institution_id, batch_id, user, data.member_ids)
    return {"status": "updated"}


@router.delete("/{institution_id}/batches/{batch_id}/members/{member_id}")
def remove_batch_member(
    institution_id: int,
    batch_id: int,
    member_id: int,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    svc.scope(db, institution_id, user, svc.MANAGERS, lock=True)
    batch = svc.batch_scope(db, institution_id, batch_id)
    row = (
        db.query(InstitutionBatchMember)
        .filter_by(batch_id=batch_id, member_id=member_id)
        .first()
    )
    if not row:
        raise HTTPException(404, "Batch member not found.")
    db.delete(row)
    svc.audit(
        db,
        institution_id,
        user,
        "batch.member_removed",
        f"{batch.name}: member #{member_id}",
    )
    svc.save(db)
    return {"status": "removed"}


@router.get("/{institution_id}/available-courses")
def available(institution_id: int, db: Session = Depends(get_db), user=CurrentUser):
    return svc.available_courses(db, institution_id, user)


@router.post("/{institution_id}/courses", status_code=201)
def connect(
    institution_id: int,
    data: CourseConnect,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    svc.connect_course(db, institution_id, user, data.course_id)
    return {"status": "connected"}


@router.post("/{institution_id}/batches/{batch_id}/assignments")
def assign(
    institution_id: int,
    batch_id: int,
    data: AssignmentCreate,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    svc.assign_course(db, institution_id, batch_id, user, data)
    return {"status": "assigned"}


@router.get("/{institution_id}/report.csv")
def export_report(
    institution_id: int,
    fmt: Literal["csv", "xlsx", "pdf"] = Query(default="csv", alias="format"),
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    svc.scope(db, institution_id, user, svc.STAFF)
    rows = svc.report_rows(db, institution_id, user)
    body = campus_csv.build(
        ["Batch", "Student", "Course", "Progress (%)", "Enrollment", "Due date"],
        [
            [
                campus_csv.cell(row["batch"]),
                campus_csv.cell(row["student"]),
                campus_csv.cell(row["course"]),
                row["progress"],
                "Enrolled" if row["has_access"] else "Enrollment needed",
                row["due_date"] or "",
            ]
            for row in rows
        ],
    )
    return campus_export.respond(
        db, institution_id, user, report="progress", body=body, fmt=fmt,
        stem=f"institution-{institution_id}-progress", detail=f"{len(rows)} row(s)",
    )


@router.post("/{institution_id}/plan-requests", status_code=201)
def request_plan(
    institution_id: int,
    data: PlanRequestCreate,
    db: Session = Depends(get_db),
    user=CurrentUser,
):
    svc.request_plan(db, institution_id, user, data)
    return {
        "status": "pending",
        "detail": "Request saved for review. Your current plan has not changed.",
    }
