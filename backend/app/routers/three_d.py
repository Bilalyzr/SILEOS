"""3D model library — instructor GLB upload/list/stream/delete (Phase 2).

Hardening (blueprint §8.4 doctrine, scaled to this phase):
  - magic-byte check: the file MUST start with b"glTF" (GLB container) —
    extension is never trusted;
  - hard size cap 50MB (per-file; budget enforcement deepens in the
    optimisation-pipeline phase);
  - uuid filenames stored PRIVATELY under backend/three_d/{owner_id}/ —
    never nginx-served; streams require auth via this router;
  - owner-or-admin access on every surface.
"""
import json
import os
import uuid
from pathlib import Path, PureWindowsPath

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.three_d import ThreeDModel
from app.services.auth_service import AuthService

router = APIRouter()

MAX_GLB_BYTES = 50 * 1024 * 1024
GLB_MAGIC = b"glTF"
BASE_DIR = os.environ.get('THREE_D_ROOT') or os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(
    os.path.abspath(__file__)))), "three_d")


# Paid-model teaser: a short-lived signed token that unlocks ONE model's file
# stream for the preview window (<model-viewer> cannot send auth headers, so
# the token rides the query string). Statelessly time-boxed by the JWT expiry;
# issuance is paced per client IP in memory (dev-grade: per worker process).
PREVIEW_TOKEN_TTL_SECONDS = 60
PREVIEW_RATE_PER_MINUTE = 12
_preview_issued: dict[str, tuple[float, int]] = {}


def _preview_rate_ok(client_ip: str) -> bool:
    import time

    now = time.monotonic()
    window_start, count = _preview_issued.get(client_ip, (now, 0))
    if now - window_start >= 60:
        window_start, count = now, 0
    count += 1
    _preview_issued[client_ip] = (window_start, count)
    return count <= PREVIEW_RATE_PER_MINUTE


def _model_dir(owner_id: int) -> str:
    d = os.path.join(BASE_DIR, str(owner_id))
    os.makedirs(d, exist_ok=True)
    return d


def _resolve(rel_path: str) -> str:
    """Path-traversal guard: resolved path must stay inside BASE_DIR."""
    # Older Windows uploads stored backslashes; Linux needs normalized paths.
    relative = rel_path.replace('\\', '/')
    base = Path(BASE_DIR).resolve()
    if PureWindowsPath(relative).drive or relative.startswith('/') or '..' in relative.split('/'):
        raise HTTPException(status_code=404, detail="File not found")
    full = (base / relative).resolve()
    if base not in full.parents or not full.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    return str(full)


def _get_owned(db: Session, model_id: int, user) -> ThreeDModel:
    m = db.query(ThreeDModel).filter(ThreeDModel.id == model_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="3D model not found")
    if m.owner_id != user.id and user.role not in ("admin", "superadmin"):
        raise HTTPException(status_code=403, detail="Not your 3D model")
    return m


from app.services import three_d_pricing as _pricing


def _model_dict(m: ThreeDModel) -> dict:
    return {
        "id": m.id,
        "title": m.title,
        "format": m.format,
        "file_size_bytes": m.file_size_bytes,
        "created_at": m.created_at,
        "owner_id": m.owner_id,
        "is_library": bool(getattr(m, "is_library", False)),
        # Public price facts (the campus price stays admin-only).
        "price_inr": getattr(m, "price_inr", None),
        "discount_price_inr": getattr(m, "discount_price_inr", None),
        "effective_price_inr": _pricing.effective_price_inr(m),
        "is_paid": _pricing.is_paid(m),
        "is_for_sale": bool(getattr(m, "is_for_sale", False)),
    }


@router.post("/models", status_code=201)
async def upload_model(
    title: str = "",
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(AuthService.require_instructor),
):
    raw = await file.read(MAX_GLB_BYTES + 1)
    if len(raw) > MAX_GLB_BYTES:
        raise HTTPException(status_code=413,
                            detail="GLB exceeds the 50MB limit")
    if len(raw) < 4 or raw[:4] != GLB_MAGIC:
        raise HTTPException(status_code=422,
                            detail="Not a valid GLB file (magic bytes missing)")
    # v2.0 §11 (WP9): budget check — 422 over hard caps, tier warnings returned
    from app.services.lab_model_service import validate_glb
    budget = validate_glb(raw)

    rel = f"{current_user.id}/{uuid.uuid4()}.glb"
    full = _model_dir(current_user.id)
    os.makedirs(full, exist_ok=True)
    with open(os.path.join(full, os.path.basename(rel)), "wb") as f:
        f.write(raw)

    m = ThreeDModel(
        owner_id=current_user.id,
        title=(title or os.path.basename(file.filename or "model"))[:200],
        file_path=rel,
        file_size_bytes=len(raw),
        format="glb",
    )
    db.add(m)
    db.commit()
    db.refresh(m)
    return {**_model_dict(m), "budget": budget}


@router.get("/models")
async def list_models(
    db: Session = Depends(get_db),
    current_user=Depends(AuthService.require_instructor),
):
    rows = (db.query(ThreeDModel)
            .filter(ThreeDModel.owner_id == current_user.id)
            .order_by(ThreeDModel.created_at.desc()).all())
    # Admin-curated shared library (content libraries, 2026-09-05): every
    # instructor can browse + attach these; excludes the caller's own rows.
    library = (db.query(ThreeDModel)
               .filter(ThreeDModel.is_library == True, ThreeDModel.owner_id != current_user.id)  # noqa: E712
               .order_by(ThreeDModel.title).all())
    return {"models": [_model_dict(m) for m in rows], "library": [_model_dict(m) for m in library]}


@router.post('/models/restore-library')
def restore_bundled_library(db: Session = Depends(get_db), current_user=Depends(AuthService.require_admin)):
    from app.services.model_library_service import install_library
    try:
        return {'models': install_library(db, current_user)}
    except (ValueError, OSError) as exc:
        raise HTTPException(422, 'The bundled model library is incomplete or invalid. Check the release assets.') from exc


@router.get("/models/{model_id}/offer")
async def model_offer(
    model_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(AuthService.get_current_active_user),
):
    """What a buyer needs to know about one library model: whether it is paid, the
    price they would pay, and whether they can already open it. Only library
    models are ever sold, so any other model looks like it does not exist."""
    m = db.query(ThreeDModel).filter(ThreeDModel.id == model_id).first()
    if not m or not m.is_library:
        raise HTTPException(status_code=404, detail="3D model not found")
    paid = _pricing.is_paid(m)
    reason = _pricing.paid_access_reason(db, current_user, m) if paid else None
    has_access = (not paid) or reason is not None
    # A member of a campus is told what a campus licence costs, so they can ask their
    # campus administrator. Nobody else sees the campus price.
    from app.services.growth_fulfillment import campus_names
    campuses = campus_names(db, current_user.id) if (paid and not has_access and m.campus_price_inr) else []
    return {
        "campus_price_inr": m.campus_price_inr if campuses else None,
        "campuses": campuses,
        "model_id": m.id,
        "title": m.title,
        "is_paid": paid,
        "price_inr": m.price_inr,
        "discount_price_inr": m.discount_price_inr,
        "effective_price_inr": _pricing.effective_price_inr(m),
        "has_access": has_access,
        "access_reason": reason,
        "can_buy_now": bool(paid and not has_access and m.is_for_sale),
    }


@router.get("/purchases")
async def my_model_purchases(
    db: Session = Depends(get_db),
    current_user=Depends(AuthService.get_current_active_user),
):
    """The paid 3D models this user can open because they bought them (or were
    given access by an admin), newest first."""
    from app.models.payment import Order
    from app.models.three_d import ThreeDModelGrant

    rows = (db.query(ThreeDModelGrant, ThreeDModel, Order)
            .join(ThreeDModel, ThreeDModel.id == ThreeDModelGrant.model_id)
            .outerjoin(Order, Order.id == ThreeDModelGrant.order_id)
            .filter(ThreeDModelGrant.user_id == current_user.id)
            .order_by(ThreeDModelGrant.granted_at.desc(), ThreeDModelGrant.id.desc()).all())
    purchases = [{
        "model_id": model.id,
        "title": model.title,
        "granted_at": grant.granted_at,
        "source": grant.source,
        "order_id": grant.order_id,
        "amount_inr": float(order.total_amount) if order is not None and order.total_amount is not None else None,
        "campus": None,
        "valid_until": None,
    } for grant, model, order in rows]
    # Models opened through a campus licence. A model the user also bought is listed once, as bought.
    from app.services.growth_fulfillment import licensed_assets
    owned = {item["model_id"] for item in purchases}
    for licence in licensed_assets(db, current_user.id):
        if licence["model_id"] in owned:
            continue
        model = db.query(ThreeDModel).filter(ThreeDModel.id == licence["model_id"]).first()
        if model is None:
            continue
        owned.add(model.id)
        purchases.append({
            "model_id": model.id,
            "title": model.title,
            "granted_at": licence["delivered_at"],
            "source": "campus_license",
            "order_id": None,
            "amount_inr": None,
            "campus": licence["campus"],
            "valid_until": licence["valid_until"].isoformat() if licence["valid_until"] else None,
        })
    return {"purchases": purchases}


@router.get("/models/{model_id}/file")
async def stream_model(
    model_id: int,
    tier: str | None = None,
    preview_token: str | None = Query(None),
    db: Session = Depends(get_db),
    current_user=Depends(AuthService.get_optional_current_user),
):
    from app.services.lab_model_service import referencing_labs
    public_lab = referencing_labs(db, model_id).first() is not None
    m = db.query(ThreeDModel).filter(ThreeDModel.id == model_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="3D model not found")
    from app.services import three_d_pricing
    paid = three_d_pricing.is_paid(m)

    # The gallery's 20-second teaser: a signed preview token unlocks ONE paid
    # model's stream for its short TTL, for any visitor (anonymous included) —
    # <model-viewer> cannot send auth headers, so the token rides the query.
    preview_ok = False
    if preview_token:
        from app.core.security import verify_token

        try:
            payload = verify_token(preview_token, expected_type="model_preview")
            preview_ok = payload.get("sub") == str(model_id)
        except Exception:
            preview_ok = False

    if paid:
        if current_user is None and not preview_ok:
            # Anonymous visitors never stream a paid model — the gallery shows
            # them the purchase card instead (a live preview token unlocks it).
            raise HTTPException(
                401,
                'This is a paid 3D model. Buy it to open it.',
            )
        if current_user is not None and not preview_ok and not three_d_pricing.has_paid_access(db, current_user, m):
            # A paid model opens only for a buyer, a licensed campus member, its
            # owner or an admin — or for the brief signed preview window.
            # Public previews, published labs and tasks, lesson enrolment and the
            # instructor library shortcut do not unlock it, and neither does the
            # tier parameter.
            raise HTTPException(
                403,
                'This is a paid 3D model. Buy it to open it.',
            )
    elif getattr(m, "collection", None) == "meiporul-ar":
        # Free models of a public showroom collection are showroom content:
        # the AR gallery has always served them publicly, and keeping that
        # lets <model-viewer> load them without an auth header.
        pass
    elif current_user is None and not public_lab:
        # Public-preview lessons (2026-09-05): visitors may stream ONLY models
        # attached to a lesson the instructor opened as a public preview.
        from app.services.public_preview import require_anonymous_preview
        require_anonymous_preview(db, "three_d_model_id", model_id, "This 3D model")
    elif current_user is not None and not public_lab:
        from app.services.public_preview import allows_anonymous
        from app.models.course import Course, Lesson
        from app.models.enrollment import Enrollment
        from app.models.three_d_task import ThreeDTask
        allowed = (m.owner_id == current_user.id or current_user.role in ('admin', 'superadmin')
                   or (m.is_library and current_user.role == 'instructor')
                   or getattr(m, "collection", None) == "meiporul-ar"
                   or allows_anonymous(db, 'three_d_model_id', model_id))
        if not allowed:
            from app.services.growth_fulfillment import asset_access
            allowed = asset_access(db, current_user.id, model_id)
        if not allowed:
            allowed = db.query(Lesson.id).join(Enrollment, Enrollment.course_id == Lesson.post_parent).filter(
                Lesson.three_d_model_id == model_id, Enrollment.user_id == current_user.id,
                Enrollment.enrollment_status.in_(('enrolled', 'completed'))).first() is not None
        if not allowed:
            allowed = db.query(Lesson.id).join(Course, Course.id == Lesson.post_parent).filter(
                Lesson.three_d_model_id == model_id, Course.post_author == current_user.id).first() is not None
        if not allowed:
            allowed = db.query(ThreeDTask.id).filter(ThreeDTask.model_id == model_id,
                (ThreeDTask.status == 'published') | (ThreeDTask.owner_id == current_user.id)).first() is not None
        if not allowed:
            allowed = referencing_labs(db, model_id).filter_by(created_by=current_user.id).first() is not None
        if not allowed:
            raise HTTPException(403, 'This model is private. Open it through an accessible lesson or published lab.')
    rel = m.file_path
    tiers = getattr(m, "tier_files", None) or {}
    if tier and tier.upper() in tiers:
        try:
            _resolve(tiers[tier.upper()])
            rel = tiers[tier.upper()]
        except HTTPException as exc:
            if exc.status_code != 404:
                raise
            # Missing optional tiers must fall back to the original on phones.
    full = _resolve(rel)
    # Gallery models: free ones are public showroom content with immutable
    # UUID filenames — cache them hard so repeat views are instant. Paid
    # models (and everything else) stay no-store.
    is_public_gallery = getattr(m, "collection", None) == "meiporul-ar" and not paid
    cache_control = (
        "public, max-age=604800, immutable" if is_public_gallery else "private, no-store"
    )
    return FileResponse(full, media_type="model/gltf-binary",
                        filename=f"{m.id}.glb",
                        headers={"Cache-Control": cache_control, "X-Tier": (tier or "T1").upper() if rel != m.file_path else "T1"})


@router.delete("/models/{model_id}")
async def delete_model(
    model_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(AuthService.require_instructor),
):
    m = _get_owned(db, model_id, current_user)
    from app.models.three_d import ThreeDModelGrant
    if db.query(ThreeDModelGrant.id).filter_by(model_id=model_id).first():
        raise HTTPException(409, 'This model has buyers and cannot be deleted. Take it off sale instead.')
    from app.models.course import Lesson
    from app.services.lab_model_service import referencing_labs
    from app.models.three_d_task import ThreeDTask
    if referencing_labs(db, model_id).first() or db.query(ThreeDTask.id).filter_by(model_id=model_id).first():
        raise HTTPException(409, 'This model is attached to a lab or 3D task. Detach it first.')
    in_use = db.query(Lesson).filter(
        Lesson.three_d_model_id == model_id).count()
    if in_use:
        raise HTTPException(status_code=409,
                            detail=f"Attached to {in_use} lesson(s) — detach first")
    full = _resolve(m.file_path)
    db.delete(m)
    db.commit()
    try:
        os.remove(full)
    except OSError:
        pass
    return {"deleted": True, "id": model_id}


@router.get("/gallery")
async def meiporul_gallery(
    db: Session = Depends(get_db),
    current_user=Depends(AuthService.get_optional_current_user),
):
    """The Meiporul AR gallery: every library model in the collection, with the
    caller's access state per model.

    Anonymous visitors are expected here — the gallery is a public showroom.
    `status` is "free" for models without a price, "owned" when the caller
    holds one (purchase, campus licence, ownership, admin) and "locked" for a
    paid model this caller has not bought. Locked models expose only the price
    facts; their file streams 401 until they are bought.
    """
    from fastapi import Response as FastAPIResponse
    from app.services import three_d_pricing

    rows = (
        db.query(ThreeDModel)
        .filter(
            ThreeDModel.collection == "meiporul-ar",
            ThreeDModel.is_library.is_(True),
        )
        .order_by(ThreeDModel.category.asc(), ThreeDModel.title.asc())
        .all()
    )
    items = []
    for m in rows:
        paid = three_d_pricing.is_paid(m)
        if not paid:
            status = "free"
        elif current_user is not None and three_d_pricing.has_paid_access(db, current_user, m):
            status = "owned"
        else:
            status = "locked"
        items.append(
            {
                "id": m.id,
                "title": m.title,
                "category": m.category or "Gallery",
                "description": m.description or "",
                "format": m.format,
                "file_size_bytes": m.file_size_bytes,
                "is_for_sale": bool(m.is_for_sale),
                "price_inr": getattr(m, "price_inr", None),
                "discount_price_inr": getattr(m, "discount_price_inr", None),
                "effective_price_inr": three_d_pricing.effective_price_inr(m),
                "status": status,
            }
        )
    # Prices and on-sale flags change from the admin dialog — never let an
    # intermediate cache serve a stale showroom.
    return FastAPIResponse(content=json.dumps(items), media_type="application/json",
                           headers={"Cache-Control": "no-store"})


@router.post("/models/{model_id}/preview")
async def request_model_preview(
    model_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user=Depends(AuthService.get_optional_current_user),
):
    """Issue a short-lived token that unlocks ONE paid model's file stream for
    the gallery's 20-second preview. Anonymous callers are expected — the
    preview is marketing. Free models have nothing to preview (422); issuance
    is paced per client IP so this cannot be used as a permanent download
    channel."""
    from datetime import datetime, timedelta, timezone

    from app.core.security import create_access_token
    from app.services import three_d_pricing

    m = db.query(ThreeDModel).filter(ThreeDModel.id == model_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="3D model not found")
    if not three_d_pricing.is_paid(m):
        raise HTTPException(status_code=422, detail="This model is free — it does not need a preview.")

    client_ip = (request.client.host if request.client else "unknown")
    if not _preview_rate_ok(client_ip):
        raise HTTPException(
            status_code=429,
            detail="Too many previews. Wait a minute, then try again.",
            headers={"Retry-After": "60"},
        )

    now = datetime.now(timezone.utc)
    token = create_access_token(
        data={"sub": str(m.id), "type": "model_preview"},
        expires_delta=timedelta(seconds=PREVIEW_TOKEN_TTL_SECONDS),
    )
    return {
        "model_id": m.id,
        "preview_token": token,
        "expires_in": PREVIEW_TOKEN_TTL_SECONDS,
        "issued_at": now.isoformat(),
    }


@router.get("/tools")
async def media_tools(current_user=Depends(AuthService.require_instructor)):
    """Which media tools the host has (roadmap item 9). Honest: nothing is faked."""
    from app.services.media_pipeline import tool_status
    return tool_status()


@router.post("/models/{model_id}/build-tiers")
async def build_tiers(
    model_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(AuthService.require_instructor),
):
    """Pre-generate T2/T3 GLBs with gltf-transform (simplify + webp textures).
    503 with the install hint when the tool is missing."""
    from app.services import media_pipeline as mp
    m = db.query(ThreeDModel).filter(ThreeDModel.id == model_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="3D model not found")
    if m.owner_id != current_user.id and current_user.role not in ("admin", "superadmin") and not m.is_library:
        raise HTTPException(status_code=403, detail="Not your model")
    if not mp.gltf_transform_path():
        raise HTTPException(status_code=503, detail="gltf-transform is not installed on this server (npm i -g @gltf-transform/cli)")
    src = _resolve(m.file_path)
    try:
        built = mp.build_glb_tiers(src)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Tier build failed: {str(exc)[:300]}")
    base_dir = os.path.dirname(m.file_path)
    m.tier_files = {tier: os.path.join(base_dir, os.path.basename(path)).replace("\\", "/") for tier, path in built.items()}
    db.commit()
    sizes = {tier: os.path.getsize(_resolve(rel)) for tier, rel in m.tier_files.items()}
    return {"model_id": m.id, "tiers": m.tier_files, "sizes": {"T1": m.file_size_bytes, **sizes}}
