"""Which PDF responses are SILEOS reports, and how each is labelled. First match wins."""
import re
from dataclasses import dataclass

CMP, LMS = "CAMPUS_OS", "SASHALMS"


@dataclass(frozen=True)
class Rule:
    pattern: str
    code: str
    title: str
    product: str
    source: str | None = None
    compact: bool = False


_I = r"^/institutions/\d+"
# Only routes whose PDF the backend generates. Uploaded files must never match.
RULES = (
    Rule(_I + r"/fees/receipts/(\d+)/pdf$", "FIN", "Fee Receipt", CMP, "receiptId"),
    Rule(_I + r"/fees/invoices/(\d+)/pdf$", "FIN", "Fee Invoice", CMP, "invoiceId"),
    Rule(_I + r"/fees/assignments/(\d+)/statement\.pdf$", "FIN", "Fee Statement", CMP, "assignmentId"),
    Rule(_I + r"/fees/(?:collection|discounts|aging)\.csv$", "FIN", "Fee Report", CMP),
    Rule(_I + r"/fees/cash/csv$", "FIN", "Cash Desk Report", CMP),
    Rule(_I + r"/exams/(\d+)/hall-tickets/(?:me|\d+)/pdf$", "EXM", "Exam Hall Ticket", CMP, "examCycleId"),
    Rule(_I + r"/exams/(\d+)/results/\d+/marksheet\.pdf$", "EXM", "Marksheet", CMP, "examCycleId"),
    Rule(_I + r"/pilot/report-cards/(\d+)\.pdf$", "EXM", "Report Card", CMP, "memberId"),
    Rule(_I + r"/admissions/applications/(\d+)/offer\.pdf$", "ADM", "Admission Offer Letter", CMP, "applicationId"),
    Rule(_I + r"/admin/service-requests/(\d+)/certificate\.pdf$", "CRT", "Institution Certificate", CMP, "requestId", True),
    Rule(_I + r"/attendance\.csv$", "ATT", "Attendance Report", CMP),
    Rule(_I + r"/hostel/(?:occupancy|passes|visitors)\.csv$", "HST", "Hostel Report", CMP),
    Rule(_I + r"/transport/(?:occupancy|routes/\d+/(?:roster|boarding))\.csv$", "TRN", "Transport Report", CMP),
    Rule(_I + r"/staff/leave/report$", "REP", "Staff Leave Report", CMP),
    Rule(_I + r"/report\.csv$", "REP", "Institution Report", CMP),
    Rule(r"^/certificates/(?:download|admin/download)/\d+$", "CRT", "Course Certificate", LMS, None, True),
    Rule(r"^/certificates/download-(?:html-)?pdf/[^/]+/[^/]+$", "CRT", "Course Certificate", LMS, None, True),
    Rule(r"^/(?:companies/billing/invoices|admin/company-invoices)/(\d+)/pdf$", "FIN", "Company Invoice", LMS, "invoiceId"),
    Rule(r"^/platform/growth/invoices/(\d+)/document$", "FIN", "Invoice", LMS, "invoiceId"),
    Rule(r"^/live/classes/(\d+)/report\.pdf$", "REP", "Live Class Report", LMS, "classId"),
    Rule(r"^/companies/me/reports/attendance$", "ATT", "Attendance Report", LMS),
    Rule(r"^/funnel/instructor/report\.pdf$", "REP", "Instructor Report", LMS),
    Rule(r"^/(?:admin|instructor|spoc|student|company)/export/[\w-]+$", "REP", "Data Export", LMS),
)


def match(path: str) -> tuple[Rule, str | None] | None:
    if not path.startswith("/api/v1/"):
        return None
    tail = path[len("/api/v1"):]
    for rule in RULES:
        found = re.search(rule.pattern, tail)
        if found:
            digits = [g for g in found.groups() if g and g.isdigit()]
            return rule, digits[0] if rule.source and digits else None
    return None
