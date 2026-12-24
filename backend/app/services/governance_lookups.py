"""Phase SA4: finding the target of an override, and audit log search and export."""
import csv
import io
from datetime import date, datetime, time, timedelta, timezone

from fastapi.encoders import jsonable_encoder
from sqlalchemy import or_

from app.models.campus_exams import CampusExam, CampusExamPaper
from app.models.campus_finance import PaymentReceipt
from app.models.campus_governance import GovAuditLog
from app.models.campus_student import ExamCycle
from app.models.institution import Institution, InstitutionMember
from app.models.user import User
from app.services import governance

LIMIT = 20


def _only(column, institution_id):
    return () if institution_id is None else (column == institution_id,)


def _like(text):
    return "%" + text.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


def receipts(db, q, institution_id=None):
    rows = (db.query(PaymentReceipt, User.display_name, Institution.name)
            .join(InstitutionMember, InstitutionMember.id == PaymentReceipt.student_member_id)
            .join(User, User.id == InstitutionMember.user_id).join(Institution, Institution.id == PaymentReceipt.institution_id)
            .filter(PaymentReceipt.status == "POSTED", *_only(PaymentReceipt.institution_id, institution_id), PaymentReceipt.receipt_number.ilike(_like(q), escape="\\"))
            .order_by(PaymentReceipt.id.desc()).limit(LIMIT))
    return [{"id": r.id, "label": f"{r.receipt_number} · {student} · ₹{r.total_amount:,.2f}", "detail": campus} for r, student, campus in rows]


def sheets(db, q, institution_id=None):
    """Locked marks sheets only: an open sheet needs no override."""
    rows = (db.query(CampusExamPaper, CampusExam, Institution.name).join(CampusExam, CampusExam.id == CampusExamPaper.exam_id)
            .join(Institution, Institution.id == CampusExam.institution_id)
            .filter(CampusExamPaper.locked_at.isnot(None), *_only(CampusExam.institution_id, institution_id), or_(CampusExam.name.ilike(_like(q), escape="\\"),
                                                             CampusExamPaper.subject.ilike(_like(q), escape="\\")))
            .order_by(CampusExamPaper.id.desc()).limit(LIMIT))
    return [{"id": p.id, "label": f"{exam.name} · {p.subject}", "detail": campus} for p, exam, campus in rows]


def students(db, q, institution_id=None):
    rows = (db.query(InstitutionMember, User, Institution.name).join(User, User.id == InstitutionMember.user_id)
            .join(Institution, Institution.id == InstitutionMember.institution_id)
            .filter(InstitutionMember.role == "student", *_only(InstitutionMember.institution_id, institution_id), InstitutionMember.status == "active",
                    or_(User.display_name.ilike(_like(q), escape="\\"), User.user_email.ilike(_like(q), escape="\\")))
            .order_by(User.display_name).limit(LIMIT))
    out = []
    for member, user, campus in rows:
        cycles = db.query(ExamCycle).filter_by(institution_id=member.institution_id).order_by(ExamCycle.starts_on.desc()).limit(12)
        out.append({"id": member.id, "label": f"{user.display_name} · {user.user_email}", "detail": campus,
                    "cycles": [{"id": c.id, "name": c.name} for c in cycles]})
    return out


def audit_query(db, q="", module=None, severity=None, start: date | None = None, end: date | None = None, institution_id: int | None = None):
    query = db.query(GovAuditLog).filter(*_only(GovAuditLog.institution_id, institution_id))
    if module:
        query = query.filter(GovAuditLog.module == module.upper())
    if severity:
        query = query.filter(GovAuditLog.severity == severity.upper())
    if q.strip():
        query = query.filter(or_(*(column.ilike(_like(q), escape="\\") for column in
                                   (GovAuditLog.actor_name, GovAuditLog.target_label, GovAuditLog.action))))
    if start:
        query = query.filter(GovAuditLog.created_at >= datetime.combine(start, time.min, timezone.utc))
    if end:
        query = query.filter(GovAuditLog.created_at < datetime.combine(end + timedelta(days=1), time.min, timezone.utc))
    return query.order_by(GovAuditLog.id.desc())


def audit_page(db, limit, offset, **filters):
    query = audit_query(db, **filters)
    return {"total": query.order_by(None).count(), "items": [governance.audit_dict(r) for r in query.offset(offset).limit(limit)]}


def _cell(value):
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text  # spreadsheets must not run it


def audit_json(db, **filters):
    return jsonable_encoder([governance.audit_dict(row) for row in audit_query(db, **filters).limit(20_000)])


def audit_csv(db, **filters):
    fields = ("createdAt", "actorName", "actorRole", "module", "action", "severity", "targetLabel", "reason", "ipAddress",
              "beforeSummary", "afterSummary")
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(fields)
    for row in audit_query(db, **filters).limit(20_000):
        item = governance.audit_dict(row)
        writer.writerow([_cell(item[f]) for f in fields])
    return out.getvalue()
