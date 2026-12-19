"""Teacher courses workspace routes (Phase TC3): /teacher/courses, syllabus, materials, assignments."""
from datetime import datetime
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, File, Query, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services import campus_teacher_assignments as assignments
from app.services import campus_teacher_courses as courses
from app.services.auth_service import AuthService

router = APIRouter()
Current = Depends(AuthService.get_current_active_user)
T = "/{institution_id}/teacher"


class UnitIn(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    topics: List[str] = Field(default_factory=list, max_length=40)


class CompleteIn(BaseModel):
    completed: bool


class MaterialIn(BaseModel):
    course_id: int
    unit_id: Optional[int] = None
    title: str = Field(min_length=1, max_length=200)
    material_type: Literal["PDF", "SLIDES", "VIDEO", "LINK"]
    file_url: str = Field(min_length=1, max_length=500)
    publish_immediately: bool = True


class MaterialPatch(BaseModel):
    unit_id: Optional[int] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    material_type: Optional[Literal["PDF", "SLIDES", "VIDEO", "LINK"]] = None
    file_url: Optional[str] = Field(default=None, max_length=500)
    published: Optional[bool] = None


class AssignmentIn(BaseModel):
    course_id: int
    batch_id: Optional[int] = None
    title: str = Field(min_length=1, max_length=200)
    instructions: str = Field(default="", max_length=5000)
    due_at: datetime
    max_marks: int = Field(ge=1, le=1000)
    allow_late: bool = False
    save_as_draft: bool = False


class StatusIn(BaseModel):
    status: Literal["PUBLISHED", "CLOSED"]


class GradeIn(BaseModel):
    action: Literal["grade", "return"] = "grade"
    marks_obtained: Optional[float] = None
    feedback: str = Field(default="", max_length=4000)


@router.get(T + "/courses")
def get_courses(institution_id: int, db: Session = Depends(get_db), user=Current):
    return courses.list_courses(db, institution_id, user)


@router.get(T + "/syllabus-units")
def get_units(institution_id: int, db: Session = Depends(get_db), user=Current):
    return courses.list_units(db, institution_id, user)


@router.post(T + "/courses/{course_id}/syllabus-units", status_code=201)
def post_unit(institution_id: int, course_id: int, body: UnitIn, db: Session = Depends(get_db), user=Current):
    return courses.add_unit(db, institution_id, user, course_id, body.title, body.topics)


@router.post(T + "/syllabus-units/{unit_id}/complete")
def post_complete(institution_id: int, unit_id: int, body: CompleteIn, db: Session = Depends(get_db), user=Current):
    return courses.set_unit_completed(db, institution_id, user, unit_id, body.completed)


@router.delete(T + "/syllabus-units/{unit_id}", status_code=204)
def remove_unit(institution_id: int, unit_id: int, db: Session = Depends(get_db), user=Current):
    courses.delete_unit(db, institution_id, user, unit_id)
    return Response(status_code=204)


@router.get(T + "/materials")
def get_materials(institution_id: int, course_id: Optional[int] = Query(None), db: Session = Depends(get_db), user=Current):
    return courses.list_materials(db, institution_id, user, course_id)


@router.post(T + "/materials", status_code=201)
def post_material(institution_id: int, body: MaterialIn, db: Session = Depends(get_db), user=Current):
    return courses.publish_material(db, institution_id, user, body.model_dump())


@router.patch(T + "/materials/{material_id}")
def patch_material(institution_id: int, material_id: int, body: MaterialPatch, db: Session = Depends(get_db), user=Current):
    return courses.update_material(db, institution_id, user, material_id, body.model_dump(exclude_unset=True))


@router.delete(T + "/materials/{material_id}", status_code=204)
def remove_material(institution_id: int, material_id: int, db: Session = Depends(get_db), user=Current):
    courses.delete_material(db, institution_id, user, material_id)
    return Response(status_code=204)


@router.post(T + "/materials/upload", status_code=201)
def upload_material(institution_id: int, file: UploadFile = File(...), db: Session = Depends(get_db), user=Current):
    return courses.save_file(db, institution_id, user, file.file)


@router.get("/{institution_id}/course-materials/files/{name}")
def download_material(institution_id: int, name: str, db: Session = Depends(get_db), user=Current):
    path, media = courses.open_file(db, institution_id, user, name)
    return FileResponse(path, media_type=media, headers={"Content-Disposition": f'inline; filename="{name}"'})


@router.get(T + "/assignments")
def get_assignments(institution_id: int, course_id: Optional[int] = Query(None), status: Optional[str] = Query(None),
                    db: Session = Depends(get_db), user=Current):
    return assignments.list_assignments(db, institution_id, user, course_id, status)


@router.post(T + "/assignments", status_code=201)
def post_assignment(institution_id: int, body: AssignmentIn, db: Session = Depends(get_db), user=Current):
    return assignments.create_assignment(db, institution_id, user, body.model_dump())


@router.post(T + "/assignments/{assignment_id}/status")
def post_status(institution_id: int, assignment_id: int, body: StatusIn, db: Session = Depends(get_db), user=Current):
    return assignments.set_status(db, institution_id, user, assignment_id, body.status)


@router.get(T + "/assignments/{assignment_id}/submissions")
def get_submissions(institution_id: int, assignment_id: int, db: Session = Depends(get_db), user=Current):
    return assignments.list_submissions(db, institution_id, user, assignment_id)


@router.post(T + "/assignments/{assignment_id}/submissions/{student_id}/grade")
def post_grade(institution_id: int, assignment_id: int, student_id: int, body: GradeIn,
               db: Session = Depends(get_db), user=Current):
    return assignments.grade_submission(db, institution_id, user, assignment_id, student_id, body.model_dump())
