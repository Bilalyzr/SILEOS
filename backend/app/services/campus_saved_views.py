"""Saved filter views: a name for a page's filters, kept for one person or shared by a manager."""
import re
from urllib.parse import parse_qsl, urlencode

from fastapi import HTTPException

from app.models.campus_action_center import CampusSavedView
from app.services import institution_service

# Pages that have filters worth saving, as the campus routes name them.
PAGES = {"overview", "finance", "hostel", "transport", "academics", "staff", "people", "admissions", "exams"}
MAX_PER_PAGE = 20
_KEY = re.compile(r"^[a-z_]{1,24}$")


def _clean_query(raw):
    """Keep plain key=value filters only. A view can never carry a path, a host or a script."""
    pairs = parse_qsl((raw or "").lstrip("?"), keep_blank_values=False)
    if len(pairs) > 12:
        raise HTTPException(status_code=422, detail="A view can hold at most 12 filters.")
    for key, value in pairs:
        if not _KEY.match(key) or len(value) > 80:
            raise HTTPException(status_code=422, detail="That filter cannot be saved.")
    return urlencode(pairs)


def _row(row, mine):
    return {"id": row.id, "page": row.page, "name": row.name, "query": row.query, "shared": row.shared, "mine": mine}


def list_views(db, institution_id, user, page):
    institution_service.scope(db, institution_id, user)
    rows = (
        db.query(CampusSavedView)
        .filter(CampusSavedView.institution_id == institution_id, CampusSavedView.page == page)
        .filter((CampusSavedView.user_id == user.id) | (CampusSavedView.shared.is_(True)))
        .order_by(CampusSavedView.shared, CampusSavedView.name)
        .all()
    )
    return [_row(r, r.user_id == user.id) for r in rows]


def create(db, institution_id, user, *, page, name, query, shared):
    _, actor = institution_service.scope(db, institution_id, user)
    if page not in PAGES:
        raise HTTPException(status_code=422, detail="Unknown page.")
    name = " ".join((name or "").split())
    if not 1 <= len(name) <= 60:
        raise HTTPException(status_code=422, detail="Give the view a name of up to 60 characters.")
    if shared and actor.role not in institution_service.MANAGERS:
        raise HTTPException(status_code=403, detail="Only owners and admins can share a view with the campus.")
    query = _clean_query(query)
    mine = db.query(CampusSavedView).filter_by(institution_id=institution_id, user_id=user.id, page=page)
    existing = mine.filter_by(name=name).first()
    if existing is None and mine.count() >= MAX_PER_PAGE:
        raise HTTPException(status_code=409, detail=f"You can keep {MAX_PER_PAGE} views per page. Delete one first.")
    row = existing or CampusSavedView(institution_id=institution_id, user_id=user.id, page=page, name=name)
    row.query, row.shared = query, bool(shared)  # saving under an existing name replaces that view
    db.add(row)
    db.commit()
    db.refresh(row)
    return _row(row, True)


def delete(db, institution_id, user, view_id):
    _, actor = institution_service.scope(db, institution_id, user)
    row = db.query(CampusSavedView).filter_by(id=view_id, institution_id=institution_id).first()
    # A view that is not yours or shared with you does not exist as far as you can tell.
    if row is None or (row.user_id != user.id and not row.shared):
        raise HTTPException(status_code=404, detail="View not found.")
    if row.user_id != user.id and actor.role not in institution_service.MANAGERS:
        raise HTTPException(status_code=403, detail="Only the person who saved a shared view, or an owner or admin, can delete it.")
    db.delete(row)
    db.commit()
    return {"deleted": view_id}
