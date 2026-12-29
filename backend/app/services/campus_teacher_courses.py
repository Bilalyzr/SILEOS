"""Teacher courses workspace: assigned courses, syllabus tracker and the study-material publisher.

A teacher works on the courses linked to their own batches; owner/admin see every course.
Ticking a unit off keeps the students' ``EnrolledCourse`` syllabus counters in step, so the
camp_student portal shows the same progress the teacher recorded.
"""
import re
import uuid
import zipfile
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import BinaryIO, Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.campus_operations import CampusLearningCourse
from app.models.campus_student import CampusSyllabusUnit, CourseMaterial, EnrolledCourse
from app.models.campus_teacher_ops import CampusStaffProfile
from app.models.institution import InstitutionBatch, InstitutionBatchMember
from app.services import institution_service as institution_svc

STAFF = ("owner", "admin", "teacher")
TYPES = ("PDF", "SLIDES", "VIDEO", "LINK")
MAX_BYTES = 25 * 1024 * 1024
NAME_RE = re.compile(r"^([0-9a-f]{32})\.(pdf|pptx|ppt|mp4|webm|png|jpg)$")
MEDIA = {
    "pdf": "application/pdf", "ppt": "application/vnd.ms-powerpoint", "mp4": "video/mp4", "webm": "video/webm",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "png": "image/png", "jpg": "image/jpeg",
}


def scope_staff(db: Session, institution_id: int, user):
    return institution_svc.scope(db, institution_id, user, STAFF)


def teacher_courses(db: Session, institution, member) -> List[CampusLearningCourse]:
    """Courses this staff member may run. Teachers: those tied to their batches. Owner/admin: all."""
    q = db.query(CampusLearningCourse).filter(CampusLearningCourse.institution_id == institution.id)
    if member.role == "teacher":
        batch_ids = [r[0] for r in db.query(InstitutionBatchMember.batch_id).filter_by(member_id=member.id)]
        profile = db.query(CampusStaffProfile).filter_by(member_id=member.id).first()
        assigned = list((profile.assigned_course_ids if profile else None) or [])  # allotted on the admin's workload desk
        if not batch_ids and not assigned:
            return []
        q = q.filter(or_(CampusLearningCourse.batch_id.in_(batch_ids), CampusLearningCourse.id.in_(assigned)))
    return q.order_by(CampusLearningCourse.title).all()


def course_for(db: Session, institution, member, course_id: int) -> CampusLearningCourse:
    for c in teacher_courses(db, institution, member):
        if c.id == course_id:
            return c
    raise HTTPException(404, "Course not found.")


def _code(db: Session, course) -> str:
    row = db.query(EnrolledCourse.course_code).filter_by(course_id=course.id).first()
    return row[0] if row else f"CRS-{course.id:03d}"


def _units(db: Session, course_id: int) -> List[CampusSyllabusUnit]:
    return db.query(CampusSyllabusUnit).filter_by(course_id=course_id).order_by(CampusSyllabusUnit.unit_no).all()


def _unit_out(u: CampusSyllabusUnit) -> Dict:
    return {
        "id": u.id, "course_id": u.course_id, "unit_no": u.unit_no, "title": u.title,
        "topics": [t for t in (u.topics or "").split("\n") if t.strip()],
        "is_completed": u.completed_at is not None,
        "completed_at": u.completed_at.isoformat() if u.completed_at else None,
    }


def list_courses(db: Session, institution_id: int, user) -> List[Dict]:
    institution, member = scope_staff(db, institution_id, user)
    out = []
    for c in teacher_courses(db, institution, member):
        units = _units(db, c.id)
        done = sum(1 for u in units if u.completed_at)
        batch = db.get(InstitutionBatch, c.batch_id) if c.batch_id else None
        enrolled = db.query(func.count(EnrolledCourse.id)).filter_by(course_id=c.id, status="ACTIVE").scalar() or 0
        out.append({
            "course_id": c.id, "course_code": _code(db, c), "course_name": c.title,
            "batch_id": c.batch_id or 0, "batch_name": batch.name if batch else "All batches",
            "enrolled_count": enrolled, "syllabus_total_units": len(units), "syllabus_completed_units": done,
            "syllabus_pct": round(done * 100 / len(units)) if units else 0,
        })
    return out


def list_units(db: Session, institution_id: int, user) -> List[Dict]:
    institution, member = scope_staff(db, institution_id, user)
    ids = [c.id for c in teacher_courses(db, institution, member)]
    if not ids:
        return []
    rows = db.query(CampusSyllabusUnit).filter(CampusSyllabusUnit.course_id.in_(ids)).order_by(
        CampusSyllabusUnit.course_id, CampusSyllabusUnit.unit_no).all()
    return [_unit_out(u) for u in rows]


def _sync_students(db: Session, course_id: int) -> None:
    units = _units(db, course_id)
    done = sum(1 for u in units if u.completed_at)
    pct = round(done * 100 / len(units), 1) if units else 0.0
    db.query(EnrolledCourse).filter_by(course_id=course_id).update(
        {"syllabus_total_units": len(units), "syllabus_completed_units": done, "syllabus_pct": pct})


def add_unit(db: Session, institution_id: int, user, course_id: int, title: str, topics: List[str]) -> Dict:
    institution, member = scope_staff(db, institution_id, user)
    course_for(db, institution, member, course_id)
    nxt = (db.query(func.max(CampusSyllabusUnit.unit_no)).filter_by(course_id=course_id).scalar() or 0) + 1
    unit = CampusSyllabusUnit(
        institution_id=institution.id, course_id=course_id, unit_no=nxt, title=title.strip(),
        topics="\n".join(t.strip() for t in topics if t.strip()))
    db.add(unit)
    db.flush()
    _sync_students(db, course_id)
    institution_svc.save(db)
    return _unit_out(unit)


def _unit_of(db, institution, member, unit_id: int) -> CampusSyllabusUnit:
    unit = db.get(CampusSyllabusUnit, unit_id)
    if not unit or unit.institution_id != institution.id:
        raise HTTPException(404, "Unit not found.")
    course_for(db, institution, member, unit.course_id)
    return unit


def set_unit_completed(db: Session, institution_id: int, user, unit_id: int, completed: bool) -> Dict:
    institution, member = scope_staff(db, institution_id, user)
    unit = _unit_of(db, institution, member, unit_id)
    if completed:
        unit.completed_at = unit.completed_at or datetime.now(timezone.utc)
        unit.completed_by = user.id
    else:
        unit.completed_at = None
        unit.completed_by = None
    db.flush()
    _sync_students(db, unit.course_id)
    institution_svc.save(db)
    return _unit_out(unit)


def delete_unit(db: Session, institution_id: int, user, unit_id: int) -> None:
    institution, member = scope_staff(db, institution_id, user)
    unit = _unit_of(db, institution, member, unit_id)
    if db.query(CourseMaterial.id).filter_by(unit_id=unit.id).first():
        raise HTTPException(409, "Remove the materials in this unit first.")
    course_id = unit.course_id
    db.delete(unit)
    db.flush()
    _sync_students(db, course_id)
    institution_svc.save(db)


# ---------------------------------------------------------------- study materials

def _material_out(m: CourseMaterial) -> Dict:
    return {
        "id": m.id, "course_id": m.course_id, "unit_id": m.unit_id, "unit_no": m.unit_no or None,
        "title": m.title, "material_type": m.material_type, "file_url": m.file_url,
        "uploaded_at": m.uploaded_at.isoformat() if m.uploaded_at else "", "uploaded_by": m.uploaded_by,
        "published": bool(m.published),
    }


def list_materials(db: Session, institution_id: int, user, course_id: Optional[int] = None) -> List[Dict]:
    institution, member = scope_staff(db, institution_id, user)
    ids = [c.id for c in teacher_courses(db, institution, member)]
    if course_id is not None:
        ids = [i for i in ids if i == course_id]
    if not ids:
        return []
    rows = db.query(CourseMaterial).filter(CourseMaterial.course_id.in_(ids)).order_by(CourseMaterial.uploaded_at.desc()).all()
    return [_material_out(m) for m in rows]


def check_source(material_type: str, file_url: str) -> str:
    value = (file_url or "").strip()
    if material_type not in TYPES:
        raise HTTPException(422, "Material type must be PDF, SLIDES, VIDEO or LINK.")
    if value.startswith("material:"):
        if not NAME_RE.match(value[9:]):
            raise HTTPException(422, "That uploaded file reference is invalid.")
        return value
    if value.startswith("https://") and len(value) <= 500:
        return value
    raise HTTPException(422, "Provide an uploaded file or an https link.")


def _unit_fields(db, course_id: int, unit_id: Optional[int]):
    if unit_id is None:
        return None, 0, "General"
    unit = db.get(CampusSyllabusUnit, unit_id)
    if not unit or unit.course_id != course_id:
        raise HTTPException(422, "That unit does not belong to this course.")
    return unit.id, unit.unit_no, unit.title


def publish_material(db: Session, institution_id: int, user, data: Dict) -> Dict:
    institution, member = scope_staff(db, institution_id, user)
    course_for(db, institution, member, data["course_id"])
    unit_id, unit_no, unit_title = _unit_fields(db, data["course_id"], data.get("unit_id"))
    material = CourseMaterial(
        institution_id=institution.id, course_id=data["course_id"], unit_id=unit_id, unit_no=unit_no,
        unit_title=unit_title, title=data["title"].strip(), material_type=data["material_type"],
        file_url=check_source(data["material_type"], data["file_url"]), uploaded_by=user.id,
        published=bool(data.get("publish_immediately", True)))
    db.add(material)
    institution_svc.save(db)
    return _material_out(material)


def update_material(db: Session, institution_id: int, user, material_id: int, data: Dict) -> Dict:
    institution, member = scope_staff(db, institution_id, user)
    material = db.get(CourseMaterial, material_id)
    if not material or material.institution_id != institution.id:
        raise HTTPException(404, "Material not found.")
    course_for(db, institution, member, material.course_id)
    if "unit_id" in data:
        material.unit_id, material.unit_no, material.unit_title = _unit_fields(db, material.course_id, data["unit_id"])
    if data.get("title"):
        material.title = data["title"].strip()
    mtype = data.get("material_type") or material.material_type
    if data.get("file_url") or data.get("material_type"):
        material.file_url = check_source(mtype, data.get("file_url") or material.file_url)
        material.material_type = mtype
    if data.get("published") is not None:
        material.published = bool(data["published"])
    institution_svc.save(db)
    return _material_out(material)


def delete_material(db: Session, institution_id: int, user, material_id: int) -> None:
    institution, member = scope_staff(db, institution_id, user)
    material = db.get(CourseMaterial, material_id)
    if not material or material.institution_id != institution.id:
        raise HTTPException(404, "Material not found.")
    course_for(db, institution, member, material.course_id)
    db.delete(material)
    institution_svc.save(db)


# ---------------------------------------------------------------- uploaded files

def _kind(data: bytes) -> Optional[str]:
    head = data[:16]
    if head.startswith(b"%PDF"):
        return "pdf"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if head.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if head[4:8] == b"ftyp":
        return "mp4"
    if head.startswith(b"\x1a\x45\xdf\xa3"):
        return "webm"
    if head.startswith(b"\xd0\xcf\x11\xe0"):
        return "ppt"
    if head.startswith(b"PK\x03\x04"):
        try:
            with zipfile.ZipFile(BytesIO(data)) as z:
                if any(n.startswith("ppt/") for n in z.namelist()):
                    return "pptx"
        except zipfile.BadZipFile:
            return None
    return None


def _dir(institution_id: int) -> Path:
    path = Path(get_settings().UPLOAD_DIR) / "course-materials" / str(institution_id)
    path.mkdir(parents=True, exist_ok=True)
    return path


def save_file(db: Session, institution_id: int, user, stream: BinaryIO) -> Dict:
    institution, _ = scope_staff(db, institution_id, user)
    data = stream.read(MAX_BYTES + 1)
    if not data:
        raise HTTPException(422, "The file is empty.")
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "The file is larger than 25 MB.")
    kind = _kind(data)
    if not kind:
        raise HTTPException(415, "Upload a PDF, PowerPoint, MP4/WebM video, PNG or JPG file.")
    name = f"{uuid.uuid4().hex}.{kind}"
    (_dir(institution.id) / name).write_bytes(data)
    return {"file_url": f"material:{name}", "name": name, "size": len(data)}


def open_file(db: Session, institution_id: int, user, name: str):
    """Staff open any file of their campus; a student only a published material of a course they are enrolled in."""
    if not NAME_RE.match(name):
        raise HTTPException(404, "File not found.")
    institution, member = institution_svc.scope(db, institution_id, user, STAFF + ("student",))
    path = _dir(institution.id) / name
    if not path.is_file():
        raise HTTPException(404, "File not found.")
    if member.role == "student":
        row = db.query(CourseMaterial).filter_by(institution_id=institution.id, file_url=f"material:{name}", published=True).first()
        enrolled = row and db.query(EnrolledCourse.id).filter_by(
            institution_id=institution.id, student_member_id=member.id, course_id=row.course_id).first()
        if not enrolled:
            raise HTTPException(404, "File not found.")
    return path, MEDIA[NAME_RE.match(name).group(2)]
