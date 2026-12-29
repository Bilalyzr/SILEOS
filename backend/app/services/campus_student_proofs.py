"""Leave / on-duty proof files: uploaded by the student, private, readable by the owner and by campus staff."""
import re
import uuid
from pathlib import Path
from typing import BinaryIO, Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.campus_student import StudentLeaveRequest
from app.models.institution import InstitutionMember
from app.models.user import User
from app.services import institution_service as institution_svc

MAX_BYTES = 5 * 1024 * 1024
MAX_PER_STUDENT = 30
STAFF = ("owner", "admin", "teacher")
NAME_RE = re.compile(r"^(\d+)-([0-9a-f]{32})\.(pdf|png|jpg|webp)$")
MEDIA = {"pdf": "application/pdf", "png": "image/png", "jpg": "image/jpeg", "webp": "image/webp"}


def _kind(head: bytes) -> Optional[str]:
    """The real file type, from its first bytes (never trust the filename or the client's content type)."""
    if head.startswith(b"%PDF"):
        return "pdf"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if head.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "webp"
    return None


def _dir(institution_id: int) -> Path:
    path = Path(get_settings().UPLOAD_DIR) / "leave-proofs" / str(institution_id)
    path.mkdir(parents=True, exist_ok=True)
    return path


def save_proof(db: Session, institution_id: int, user, stream: BinaryIO) -> Dict:
    institution, member = institution_svc.scope(db, institution_id, user, ("student",))
    return store(institution.id, member.id, stream)


def store(institution_id: int, member_id: int, stream: BinaryIO) -> Dict:
    """Keep one checked proof file for a student. The caller has already authorised who is asking."""
    folder = _dir(institution_id)
    if len(list(folder.glob(f"{member_id}-*"))) >= MAX_PER_STUDENT:
        raise HTTPException(429, "Too many proof files uploaded. Submit a request with an existing one.")
    data = stream.read(MAX_BYTES + 1)
    if not data:
        raise HTTPException(422, "The file is empty.")
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "The file is larger than 5 MB.")
    kind = _kind(data[:16])
    if not kind:
        raise HTTPException(415, "Upload a PDF, PNG, JPG or WEBP file.")
    name = f"{member_id}-{uuid.uuid4().hex}.{kind}"
    (folder / name).write_bytes(data)
    return {"proof": f"proof:{name}", "name": name, "size": len(data)}


def check_attachment(db: Session, institution_id: int, member_id: int, value: Optional[str]) -> Optional[str]:
    """A leave request may carry nothing, the caller's own uploaded proof, or an https link."""
    if not value or not value.strip():
        return None
    value = value.strip()
    if value.startswith("proof:"):
        m = NAME_RE.match(value[6:])
        if not m or int(m.group(1)) != member_id or not (_dir(institution_id) / value[6:]).is_file():
            raise HTTPException(422, "That proof file was not found. Upload it again.")
        return value
    if value.startswith("https://") and len(value) <= 500:
        return value
    raise HTTPException(422, "Attach an uploaded file or an https link.")


def member_file(institution_id: int, member_id: int, name: str):
    """One student's stored proof, for a caller already authorised for that student."""
    m = NAME_RE.match(name)
    path = _dir(institution_id) / name if m and int(m.group(1)) == member_id else None
    if not path or not path.is_file():
        raise HTTPException(404, "Proof not found.")
    return path, MEDIA[m.group(3)]


def open_proof(db: Session, institution_id: int, user, name: str):
    """Resolve a stored proof for download. Students get only their own; staff get any in their campus."""
    m = NAME_RE.match(name)
    if not m:
        raise HTTPException(404, "Proof not found.")
    institution, member = institution_svc.scope(db, institution_id, user, ("student",) + STAFF)
    if member.role == "student" and int(m.group(1)) != member.id:
        raise HTTPException(404, "Proof not found.")
    path = _dir(institution.id) / name
    if not path.is_file():
        raise HTTPException(404, "Proof not found.")
    return path, MEDIA[m.group(3)]


def list_all_leaves(db: Session, institution_id: int, user, status: Optional[str] = None) -> List[Dict]:
    """Staff view of leave / OD requests across the campus, with the student's name and proof."""
    institution, _ = institution_svc.scope(db, institution_id, user, STAFF)
    q = (
        db.query(StudentLeaveRequest, User.display_name)
        .join(InstitutionMember, InstitutionMember.id == StudentLeaveRequest.student_member_id)
        .outerjoin(User, User.id == InstitutionMember.user_id)
        .filter(StudentLeaveRequest.institution_id == institution.id)
    )
    if status:
        from app.models.campus_student import LeaveStatus
        try:
            q = q.filter(StudentLeaveRequest.status == LeaveStatus(status))
        except ValueError:
            raise HTTPException(422, "Unknown status.")
    out = []
    for r, name in q.order_by(StudentLeaveRequest.created_at.desc()).limit(200).all():
        att = r.attachment_url or ""
        out.append({
            "id": r.id, "student_member_id": r.student_member_id, "student_name": name,
            "leave_type": r.leave_type.value, "from_date": r.from_date.isoformat(), "to_date": r.to_date.isoformat(),
            "reason": r.reason, "status": r.status.value, "review_remark": r.review_remark,
            "proof_file": att[6:] if att.startswith("proof:") else None,
            "proof_link": att if att.startswith("https://") else None,
        })
    return out
