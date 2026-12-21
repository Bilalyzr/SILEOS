"""The extra figures the redesigned executive dashboard shows (Phase A5): period windows, year-on-year growth, today's registers,
the monthly fees-versus-admissions chart and the capacity split. Every number is finite; an empty campus gives zeros."""
from datetime import date, datetime, timedelta

from sqlalchemy import func

from app.models.admissions import AdmissionApplication
from app.models.campus_admin import CampusAcademicYear
from app.models.campus_operations import CampusAttendance
from app.models.campus_transport import CampusTransportAssignment, CampusTransportRoute
from app.models.institution import InstitutionBatch, InstitutionMember
from app.models.tuition import TuitionPayment
from app.services import campus_metrics, tuition_service

PERIODS = {"today": 1, "7d": 7, "30d": 30, "term": None}


def _pct(part, whole) -> float:
    return round(part / whole * 100, 1) if whole else 0.0


def days_for(db, inst, period) -> int:
    """Days in a named period. 'term' runs from the active academic year's start (at least a week, at most a year; 90 days when none)."""
    if period != "term":
        return PERIODS[period]
    today = tuition_service.local_today(inst)
    year = db.query(CampusAcademicYear).filter_by(institution_id=inst.id, is_active=True).first()
    if not year or year.start_date > today:
        return 90
    return max(7, min(365, (today - year.start_date).days + 1))


def enrollment_yoy(db, inst, today):
    """Growth in active students against a year ago, by joining date. None when there was nobody then."""
    base = db.query(InstitutionMember).filter(InstitutionMember.institution_id == inst.id, InstitutionMember.role == "student", InstitutionMember.status == "active")
    now = base.count()
    then = base.filter(InstitutionMember.created_at <= datetime.combine(today - timedelta(days=365), datetime.max.time()).astimezone()).count()
    return round((now - then) / then * 100, 1) if then else None


def registers_today(db, inst, today):
    batches = [b for (b,) in db.query(InstitutionBatch.id).filter_by(institution_id=inst.id)]
    marked = db.query(func.count(func.distinct(CampusAttendance.batch_id))).filter(CampusAttendance.batch_id.in_(batches or [0]), CampusAttendance.day == today).scalar() or 0
    return {"batches_marked": int(marked), "batches_total": len(batches)}


def monthly(db, inst, today, months=6):
    """Fees posted and applications received per calendar month, oldest first."""
    zone = tuition_service._zone(inst)
    first = date(today.year, today.month, 1)
    starts = []
    y, m = first.year, first.month
    for _ in range(months):
        starts.append(date(y, m, 1))
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    starts.reverse()
    index = {s: i for i, s in enumerate(starts)}
    collected, applied = [0.0] * months, [0] * months
    lower = datetime.combine(starts[0], datetime.min.time(), tzinfo=zone)
    for paid_at, amount in db.query(TuitionPayment.paid_at, TuitionPayment.amount).filter(
        TuitionPayment.institution_id == inst.id, TuitionPayment.status == "posted", TuitionPayment.paid_at >= lower).limit(50000):
        key = paid_at.astimezone(zone).date().replace(day=1)
        if key in index:
            collected[index[key]] += float(amount or 0)
    for (created,) in db.query(AdmissionApplication.created_at).filter(AdmissionApplication.institution_id == inst.id, AdmissionApplication.created_at >= lower).limit(50000):
        key = created.astimezone(zone).date().replace(day=1) if created else None
        if key in index:
            applied[index[key]] += 1
    return [{"label": s.strftime("%b"), "collected": round(collected[i], 2), "admissions": applied[i]} for i, s in enumerate(starts)]


def capacity(db, inst, hostel_counts):
    seats = db.query(func.coalesce(func.sum(InstitutionBatch.max_capacity), 0)).filter(InstitutionBatch.institution_id == inst.id, InstitutionBatch.status == "ACTIVE").scalar() or 0
    students = db.query(InstitutionMember).filter_by(institution_id=inst.id, role="student", status="active").count()
    beds_total = sum(hostel_counts.values())
    route_seats = db.query(func.coalesce(func.sum(CampusTransportRoute.capacity), 0)).filter_by(institution_id=inst.id).scalar() or 0
    riders = db.query(CampusTransportAssignment).filter_by(institution_id=inst.id, status="active").count()
    rows = [("academic", "Academic seats", min(students, seats) if seats else students, int(seats)), ("hostel", "Hostel beds", hostel_counts.get("occupied", 0), beds_total),
            ("transport", "Transport seats", min(riders, route_seats) if route_seats else riders, int(route_seats))]
    return [{"key": k, "label": label, "used": int(used), "total": int(total), "pct": _pct(used, total)} for k, label, used, total in rows]


def build(db, inst, hostel_counts, period, days):
    today = tuition_service.local_today(inst)
    year = db.query(CampusAcademicYear).filter_by(institution_id=inst.id, is_active=True).first()
    return {
        "period": period, "window": {"start": (today - timedelta(days=days - 1)).isoformat(), "end": today.isoformat(), "days": days},
        "academic_year": year.label if year else None, "enrollment_yoy_pct": enrollment_yoy(db, inst, today),
        "registers_today": registers_today(db, inst, today), "monthly": monthly(db, inst, today), "capacity": capacity(db, inst, hostel_counts),
        "attendance_floor": float(year.min_attendance_pct) if year else 75.0,
    }
