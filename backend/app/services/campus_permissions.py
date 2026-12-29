"""Who may call each Campus endpoint: one place to read and to test.

The role groups below are the single definition (institution_service and the
service modules import them). ENDPOINT_AUDIENCE lists every route under
/institutions/{institution_id}, keyed by (method, path after that prefix), with
the audience that route is meant for. tests/test_campus_permission_map.py fails
when a route is missing from this table, and probes the read routes to check the
code still matches it, so a new or widened route cannot slip through unnoticed.

Audience names (membership roles; a Campus platform admin may act in any campus):
  OWNER        the campus owner only
  MANAGERS     owner and admin
  STAFF        owner, admin and teacher (teachers act on their own batches)
  FEE_OPS      owner, admin and finance
  WARDEN_OPS / HOSTEL_STAFF / TRANSPORT_OPS / TRANSPORT_STAFF   see the groups below
  CAMP_ID_CREATORS   people who may create or reset learner sign-ins
  HOSTEL_BLOCKS  HOSTEL_STAFF plus finance (hostel fees)
  ANY_MEMBER   any active member; the handler narrows what each role sees (own records, or a role's own view)
  PARTICIPANT  fee routes checked against the caller's link to the account (student,
               linked guardian, fee staff); outsiders get 404
  PLATFORM     reserved for platform-only routes (none under a campus today)
"""

MANAGERS = ("owner", "admin")
# `manager` is the Transport Manager (decision 2026-12-10): it runs transport and
# nothing else. It holds no fee, hostel, staff, exam, batch or people power.
STAFF = ("owner", "admin", "teacher")
TEACHER = ("teacher",)  # the personal teacher workspace (today, attendance, progress)
# Kept as its own name so the ENDPOINT_AUDIENCE rows stay readable. Today it is
# the same set as MANAGERS.
# The manager membership role runs transport only (TRANSPORT_OPS/STAFF);
# daily-operations audiences stay MANAGERS.
OPERATIONS = MANAGERS
FEE_OPS = ("owner", "admin", "finance")
WARDEN_OPS = ("owner", "admin", "warden")
TRANSPORT_OPS = ("owner", "admin", "transport", "manager")
TRANSPORT_STAFF = ("owner", "admin", "teacher", "transport", "manager")
# Phase T1 fleet reads: management plus finance (fee zones / dues / fleet
# costs, read-only). Camp-teacher and camp-warden are deliberately absent —
# the transport spec blocks them with 403.
FLEET_READ = TRANSPORT_OPS + ("finance",)

# Phase F1 finance ledger audiences:
#   FIN_OPS      owner/admin/finance — operational CRUD
#   FIN_APPROVE  owner/admin — approvals (finance drafts, management approves)
#   FIN_CLEAR    clearance badge reads: management + finance + warden +
#                manager; camp_teacher stays 403 (spec F1).
FIN_CLEAR = ("owner", "admin", "finance", "warden", "manager")
HOSTEL_STAFF = ("owner", "admin", "teacher", "warden")
HOSTEL_BLOCKS = HOSTEL_STAFF + ("finance",)  # finance reads blocks for hostel fees only
SERVICE_ROLES = ("finance", "warden", "transport")
ADMISSIONS_VIEW = MANAGERS + ("finance",)  # finance reads admissions for fee handoff
CAMP_ID_CREATORS = ("owner", "admin", "teacher", "parent")
OWNER = ("owner",)
STUDENT = ("student",)
# Hall-ticket eligibility: the student reads their own; fee staff check any student.
STUDENT_OR_FEE = ("student", "owner", "admin", "finance")
STAFF_FIN = STAFF + ("finance",)
STUDENT_OR_STAFF = ("student",) + STAFF

ALL_ROLES = ("owner", "admin", "manager", "teacher", "parent", "student", "finance", "warden", "transport")

AUDIENCES = {
    "OWNER": OWNER,
    "STUDENT": STUDENT,
    "STUDENT_OR_FEE": STUDENT_OR_FEE,
    "STAFF_FIN": STAFF_FIN,
    "STUDENT_OR_STAFF": STUDENT_OR_STAFF,
    "MANAGERS": MANAGERS,
    "ADMISSIONS_VIEW": ADMISSIONS_VIEW,
    "OPERATIONS": OPERATIONS,
    "STAFF": STAFF,
    "TEACHER": TEACHER,
    "FEE_OPS": FEE_OPS,
    "WARDEN_OPS": WARDEN_OPS,
    "TRANSPORT_OPS": TRANSPORT_OPS,
    "FLEET_READ": FLEET_READ,
    "FIN_CLEAR": FIN_CLEAR,
    "TRANSPORT_STAFF": TRANSPORT_STAFF,
    "HOSTEL_STAFF": HOSTEL_STAFF,
    "HOSTEL_BLOCKS": HOSTEL_BLOCKS,
    "CAMP_ID_CREATORS": CAMP_ID_CREATORS,
    "ANY_MEMBER": ALL_ROLES,
    "PARTICIPANT": ALL_ROLES,
    "PLATFORM": (),
    "PARENT_DESK": ("owner", "admin", "teacher", "warden", "transport", "manager"),
}

ENDPOINT_AUDIENCE = {
    # ---- Parent portal, campus side ----
    ("GET", "/parent-links"): "OPERATIONS",
    ("PUT", "/parent-links/{parent_member_id}/{student_member_id}"): "OPERATIONS",
    ("GET", "/ptm-slots"): "STAFF",
    ("GET", "/ptm-teachers"): "STAFF",
    ("POST", "/ptm-slots"): "STAFF",
    ("PATCH", "/ptm-slots/{slot_id}"): "STAFF",
    ("GET", "/parent-threads"): "PARENT_DESK",
    ("GET", "/parent-threads/{thread_id}"): "PARENT_DESK",
    ("POST", "/parent-threads/{thread_id}/messages"): "PARENT_DESK",
    # ---- Phase A3 academics and exam desks ----
    ("GET", "/admin/timetable/rooms"): "MANAGERS",
    ("POST", "/admin/timetable/check"): "MANAGERS",
    ("POST", "/admin/timetable/publish"): "MANAGERS",
    ("GET", "/admin/catalog"): "MANAGERS",
    ("POST", "/admin/catalog"): "MANAGERS",
    ("PUT", "/admin/catalog/{course_id}"): "MANAGERS",
    ("GET", "/admin/syllabus-progress"): "MANAGERS",
    ("GET", "/admin/attendance-monitor"): "MANAGERS",
    ("GET", "/admin/condonation-history"): "MANAGERS",
    ("GET", "/admin/calendar"): "MANAGERS",
    ("POST", "/admin/calendar"): "MANAGERS",
    ("DELETE", "/admin/calendar/{entry_id}"): "MANAGERS",
    ("POST", "/admin/terms"): "MANAGERS",
    ("PUT", "/admin/terms/{term_id}"): "MANAGERS",
    ("GET", "/admin/exam-cycles/{cycle_id}/schedule"): "MANAGERS",
    ("POST", "/admin/exam-papers"): "MANAGERS",
    ("DELETE", "/admin/exam-papers/{paper_id}"): "MANAGERS",
    ("GET", "/admin/exam-papers/{paper_id}/teachers"): "MANAGERS",
    ("POST", "/admin/exam-papers/{paper_id}/invigilators"): "MANAGERS",
    ("DELETE", "/admin/invigilators/{invigilation_id}"): "MANAGERS",
    ("GET", "/admin/exam-cycles/{cycle_id}/moderation"): "MANAGERS",
    ("GET", "/admin/marks-sheets/{paper_id}"): "MANAGERS",
    ("POST", "/admin/marks-sheets/{paper_id}/approve"): "MANAGERS",
    ("GET", "/admin/exam-cycles/{cycle_id}/publish-preview"): "MANAGERS",
    ("GET", "/admin/reevaluations"): "MANAGERS",
    ("POST", "/admin/reevaluations/{reeval_id}/finalize"): "MANAGERS",
    # ---- Phase A2 admin desks ----
    ("GET", "/admin/courses"): "MANAGERS",
    ("GET", "/admin/applications/{application_id}"): "MANAGERS",
    ("PUT", "/admin/applications/{application_id}/score"): "MANAGERS",
    ("PUT", "/admin/applications/{application_id}/offer-fee"): "MANAGERS",
    ("PUT", "/admin/applications/{application_id}/documents/{document_id}"): "MANAGERS",
    ("POST", "/admin/applications/{application_id}/advance"): "MANAGERS",
    ("GET", "/admin/seat-quotas"): "MANAGERS",
    ("GET", "/admin/enrollments"): "MANAGERS",
    ("GET", "/admin/students"): "MANAGERS",
    ("GET", "/admin/students/{member_id}"): "MANAGERS",
    ("PUT", "/admin/students/{member_id}/profile"): "MANAGERS",
    ("POST", "/admin/students/import"): "MANAGERS",
    ("GET", "/admin/service-requests"): "MANAGERS",
    ("POST", "/admin/service-requests/{request_id}/move"): "MANAGERS",
    ("GET", "/admin/service-requests/{request_id}/certificate.pdf"): "MANAGERS",
    ("POST", "/admin/promotions"): "MANAGERS",
    ("GET", "/admin/alumni"): "MANAGERS",
    ("GET", "/admin/staff-roles"): "MANAGERS",
    ("POST", "/admin/staff"): "MANAGERS",
    ("GET", "/admin/workload"): "MANAGERS",
    ("PUT", "/admin/workload/{member_id}"): "MANAGERS",
    ("GET", "/admin/leaves"): "MANAGERS",
    # ---- Campus admin API (Phase A1): owner and admin only; the three below are Campus Superadmin only ----
    ("GET", "/admin/dashboard"): "MANAGERS",
    ("GET", "/admin/approvals"): "MANAGERS",
    ("POST", "/admin/approvals/{kind}/{item_id}/approve"): "MANAGERS",
    ("POST", "/admin/approvals/{kind}/{item_id}/reject"): "MANAGERS",
    ("GET", "/admin/academic-years"): "MANAGERS",
    ("POST", "/admin/academic-years"): "MANAGERS",
    ("PUT", "/admin/academic-years/{year_id}"): "MANAGERS",
    ("GET", "/admin/departments"): "MANAGERS",
    ("POST", "/admin/departments"): "MANAGERS",
    ("PUT", "/admin/departments/{department_id}"): "MANAGERS",
    ("GET", "/admin/batches"): "MANAGERS",
    ("POST", "/admin/batches"): "MANAGERS",
    ("PUT", "/admin/batches/{batch_id}"): "MANAGERS",
    ("GET", "/admin/staff"): "MANAGERS",
    ("PUT", "/admin/staff/{member_id}"): "MANAGERS",
    ("GET", "/admin/applications"): "MANAGERS",
    ("POST", "/admin/applications/{application_id}/enroll"): "MANAGERS",
    ("GET", "/admin/timetable"): "MANAGERS",
    ("POST", "/admin/timetable"): "MANAGERS",
    ("PUT", "/admin/timetable/{slot_id}"): "MANAGERS",
    ("DELETE", "/admin/timetable/{slot_id}"): "MANAGERS",
    ("GET", "/admin/condonations"): "MANAGERS",
    ("POST", "/admin/condonations"): "MANAGERS",
    ("POST", "/admin/condonations/{condonation_id}/revoke"): "MANAGERS",
    ("GET", "/admin/exam-cycles"): "MANAGERS",
    ("POST", "/admin/exam-cycles"): "MANAGERS",
    ("PUT", "/admin/exam-cycles/{cycle_id}"): "MANAGERS",
    ("POST", "/admin/exam-cycles/{cycle_id}/exams/{exam_id}"): "MANAGERS",
    ("POST", "/admin/exam-cycles/{cycle_id}/publish"): "MANAGERS",
    ("GET", "/admin/exam-slots"): "MANAGERS",
    ("POST", "/admin/exam-slots"): "MANAGERS",
    ("GET", "/admin/grading-scale"): "MANAGERS",
    ("PUT", "/admin/grading-scale"): "MANAGERS",
    ("POST", "/admin/marks-sheets/{paper_id}/unlock"): "MANAGERS",
    ("GET", "/admin/facilities"): "MANAGERS",
    ("POST", "/admin/facilities"): "MANAGERS",
    ("PUT", "/admin/facilities/{facility_id}"): "MANAGERS",
    ("GET", "/admin/library/books"): "MANAGERS",
    ("POST", "/admin/library/books"): "MANAGERS",
    ("GET", "/admin/library/transactions"): "MANAGERS",
    ("POST", "/admin/library/issue"): "MANAGERS",
    ("POST", "/admin/library/transactions/{txn_id}/return"): "MANAGERS",
    ("GET", "/admin/notices"): "MANAGERS",
    ("POST", "/admin/notices"): "MANAGERS",
    ("GET", "/admin/approvals/{kind}/{item_id}"): "MANAGERS",
    ("GET", "/admin/oversight"): "MANAGERS",
    ("GET", "/admin/rooms"): "MANAGERS",
    ("POST", "/admin/rooms"): "MANAGERS",
    ("PUT", "/admin/rooms/{room_id}"): "MANAGERS",
    ("GET", "/admin/room-bookings"): "MANAGERS",
    ("PUT", "/admin/library/books/{book_id}"): "MANAGERS",
    ("DELETE", "/admin/library/books/{book_id}"): "MANAGERS",
    ("POST", "/admin/notices/{notice_id}/pin"): "MANAGERS",
    ("POST", "/admin/notices/{notice_id}/unpublish"): "MANAGERS",
    ("GET", "/admin/view-as/accounts"): "MANAGERS",
    ("GET", "/admin/view-as/sessions"): "MANAGERS",
    ("GET", "/admin/settings"): "MANAGERS",
    ("PUT", "/admin/settings/institution"): "MANAGERS",
    ("PUT", "/admin/settings/policies"): "MANAGERS",
    ("GET", "/admin/profile"): "MANAGERS",
    ("PATCH", "/admin/profile"): "MANAGERS",
    ("GET", "/admin/plan-usage"): "PLATFORM",
    ("GET", "/admin/role-matrix"): "PLATFORM",
    ("GET", "/admin/system-audit"): "PLATFORM",
    # ---- Student domain (campus_student router; students see only their own rows) ----
    ("GET", "/student/library/reservations"): "STUDENT",
    ("POST", "/student/library/reservations"): "STUDENT",
    ("GET", "/student/library/reservations/all"): "MANAGERS",
    ("POST", "/student/library/reservations/{reservation_id}/cancel"): "STUDENT",
    ("POST", "/student/library/reservations/{reservation_id}/review"): "MANAGERS",
    ("POST", "/student/library/issue"): "MANAGERS",
    ("POST", "/student/leave/proof"): "STUDENT",
    ("GET", "/student/leave/proof/{name}"): "STUDENT_OR_STAFF",
    ("GET", "/student/leave/all"): "STAFF",
    ("GET", "/student/timetable"): "STUDENT",
    ("POST", "/student/timetable"): "STAFF",
    ("GET", "/student/attendance"): "STUDENT",
    ("POST", "/student/attendance/recalculate"): "STAFF",
    ("GET", "/student/leave"): "STUDENT",
    ("POST", "/student/leave"): "STUDENT",
    ("POST", "/student/leave/{leave_id}/review"): "STAFF",
    ("GET", "/student/courses"): "STUDENT",
    ("GET", "/student/courses/{course_id}/materials"): "STUDENT",
    ("POST", "/campus-assignments"): "STAFF",
    ("GET", "/student/assignments"): "STUDENT",
    ("POST", "/student/assignments/{assignment_id}/submit"): "STUDENT",
    ("POST", "/student/assignments/{assignment_id}/grade"): "STAFF",
    # Teacher workspace (TC1 today/attendance/progress; TC3 courses, syllabus, materials, assignment desk).
    ("GET", "/teacher/today"): "TEACHER",
    ("GET", "/teacher/attendance"): "TEACHER",
    ("GET", "/teacher/progress"): "TEACHER",
    ("GET", "/teacher/courses"): "STAFF",
    ("GET", "/teacher/syllabus-units"): "STAFF",
    ("POST", "/teacher/courses/{course_id}/syllabus-units"): "STAFF",
    ("POST", "/teacher/syllabus-units/{unit_id}/complete"): "STAFF",
    ("DELETE", "/teacher/syllabus-units/{unit_id}"): "STAFF",
    ("GET", "/teacher/materials"): "STAFF",
    ("POST", "/teacher/materials"): "STAFF",
    ("PATCH", "/teacher/materials/{material_id}"): "STAFF",
    ("DELETE", "/teacher/materials/{material_id}"): "STAFF",
    ("POST", "/teacher/materials/upload"): "STAFF",
    ("GET", "/teacher/assignments"): "STAFF",
    ("POST", "/teacher/assignments"): "STAFF",
    ("POST", "/teacher/assignments/{assignment_id}/status"): "STAFF",
    ("GET", "/teacher/assignments/{assignment_id}/submissions"): "STAFF",
    ("POST", "/teacher/assignments/{assignment_id}/submissions/{student_id}/grade"): "STAFF",
    ("GET", "/course-materials/files/{name}"): "STUDENT_OR_STAFF",
    # Teacher operations (TC4).
    ("GET", "/teacher/batches"): "STAFF",
    ("GET", "/teacher/batches/{batch_id}/students"): "STAFF",
    ("GET", "/teacher/students/{student_id}/academic"): "STAFF",
    ("GET", "/teacher/progress/analytics"): "STAFF",
    ("GET", "/teacher/dashboard"): "TEACHER",
    ("GET", "/teacher/timetable"): "TEACHER",
    ("GET", "/teacher/students/batch/{batch_id}"): "TEACHER",
    ("GET", "/teacher/attendance/session"): "TEACHER",
    ("POST", "/teacher/attendance/submit"): "TEACHER",
    ("GET", "/teacher/lecture-logs"): "TEACHER",
    ("POST", "/teacher/lecture-logs"): "TEACHER",
    ("GET", "/teacher/od-requests"): "TEACHER",
    ("POST", "/teacher/od-requests/{request_id}/{action}"): "TEACHER",
    ("GET", "/teacher/interventions"): "STAFF",
    ("POST", "/teacher/interventions"): "STAFF",
    ("PATCH", "/teacher/interventions/{iv_id}"): "STAFF",
    ("GET", "/teacher/notices"): "STAFF",
    ("POST", "/teacher/notices"): "STAFF",
    ("POST", "/teacher/notices/upload"): "STAFF",
    ("GET", "/notice-files/{name}"): "STUDENT_OR_STAFF",
    ("GET", "/teacher/exam-papers"): "STAFF",
    ("GET", "/teacher/exam-papers/{paper_id}/sheet"): "STAFF",
    ("PUT", "/teacher/exam-papers/{paper_id}/sheet"): "STAFF",
    ("POST", "/teacher/exam-papers/{paper_id}/unlock"): "OPERATIONS",
    ("POST", "/teacher/exam-papers/{paper_id}/invigilators"): "OPERATIONS",
    ("GET", "/teacher/invigilation"): "STAFF",
    ("GET", "/teacher/reevaluations"): "STAFF",
    ("POST", "/teacher/reevaluations/{reeval_id}/review"): "STAFF",
    ("GET", "/teacher/rooms"): "STAFF",
    ("GET", "/teacher/rooms/check"): "STAFF",
    ("GET", "/teacher/room-bookings"): "STAFF",
    ("POST", "/teacher/room-bookings"): "STAFF",
    ("POST", "/teacher/room-bookings/{booking_id}/cancel"): "STAFF",
    ("POST", "/rooms"): "OPERATIONS",
    ("GET", "/room-bookings"): "OPERATIONS",
    ("POST", "/room-bookings/{booking_id}/decide"): "OPERATIONS",
    ("GET", "/teacher/library"): "STAFF",
    ("GET", "/teacher/library/catalog"): "STAFF",
    ("POST", "/teacher/library/reservations"): "STAFF",
    ("POST", "/teacher/library/reservations/{rid}/cancel"): "STAFF",
    ("GET", "/teacher/profile"): "STAFF",
    ("PATCH", "/teacher/profile"): "STAFF",
    ("GET", "/teacher/leave/slots"): "STAFF",
    ("POST", "/teacher/leave"): "STAFF",
    ("GET", "/student/exams"): "STUDENT",
    ("GET", "/student/hall-ticket/{exam_cycle_id}"): "STUDENT_OR_FEE",
    ("GET", "/student/results"): "STUDENT",
    ("GET", "/student/progress"): "STUDENT",
    ("GET", "/student/notices"): "STUDENT",
    ("POST", "/student/notices/{notice_id}/read"): "STUDENT",
    ("GET", "/student/service-requests"): "STUDENT",
    ("POST", "/student/service-requests"): "STUDENT",
    ("POST", "/student/service-requests/{request_id}/review"): "MANAGERS",
    ("GET", "/student/library"): "STUDENT",
    ("POST", "/student/library/{borrow_id}/return"): "MANAGERS",
    ("GET", "/student/dashboard"): "STUDENT",
    ("GET", "/student/reevaluation-requests"): "STUDENT",
    ("POST", "/student/reevaluation-requests"): "STUDENT",
    ("GET", "/student/reevaluation-requests/all"): "STAFF_FIN",
    ("POST", "/student/reevaluation-requests/{reeval_id}/review"): "MANAGERS",
    ("GET", "/student/profile"): "STUDENT",
    ("PUT", "/student/profile"): "STUDENT",
    ("GET", "/student/profile/{member_id}"): "STAFF",
    ("PUT", "/student/profile/{member_id}"): "MANAGERS",
    ("GET", "/"): "ANY_MEMBER",  # institutions.overview
    ("PATCH", "/"): "MANAGERS",  # institutions.update
    ("POST", "/invitations"): "OPERATIONS",  # institutions.invite
    ("POST", "/accounts"): "CAMP_ID_CREATORS",  # institutions.create_camp_account
    ("GET", "/students"): "CAMP_ID_CREATORS",
    ("GET", "/audit"): "PLATFORM",  # Campus Superadmin only (admin: 403), see campus_admin_common.superadmin_only
     # institutions.list_students
    ("POST", "/students/{member_id}/reset-password"): "CAMP_ID_CREATORS",  # institutions.reset_student_password
    ("POST", "/parents/{parent_member_id}/children"): "OPERATIONS",  # institutions.link_parent_child
    ("DELETE", "/parents/{parent_member_id}/children/{student_member_id}"): "OPERATIONS",  # institutions.unlink_parent_child
    ("DELETE", "/invitations/{invite_id}"): "OPERATIONS",  # institutions.revoke_invite
    ("PATCH", "/members/{member_id}"): "OPERATIONS",  # institutions.member_update
    ("POST", "/batches"): "OPERATIONS",  # institutions.batch_create
    ("POST", "/batches/{batch_id}/members"): "OPERATIONS",  # institutions.batch_members
    ("DELETE", "/batches/{batch_id}/members/{member_id}"): "OPERATIONS",  # institutions.remove_batch_member
    ("GET", "/available-courses"): "STAFF",  # institutions.available
    ("POST", "/courses"): "STAFF",  # institutions.connect
    ("POST", "/batches/{batch_id}/assignments"): "OPERATIONS",  # institutions.assign
    ("GET", "/attendance.csv"): "STAFF",  # campus_action_center.attendance_csv
    ("GET", "/report.csv"): "STAFF",  # institutions.export_report
    ("POST", "/plan-requests"): "OWNER",  # institutions.request_plan
    ("POST", "/people/import"): "OPERATIONS",  # campus_operations.bulk_invites
    ("POST", "/invitations/{invite_id}/send-email"): "OPERATIONS",  # campus_operations.send_invitation
    ("GET", "/academics"): "ANY_MEMBER",  # campus_operations.academics
    ("POST", "/terms"): "OPERATIONS",  # campus_operations.term
    ("PUT", "/attendance"): "STAFF",  # campus_operations.attendance
    ("POST", "/assessments"): "STAFF",  # campus_operations.assessment
    ("PUT", "/assessments/{assessment_id}/scores"): "STAFF",  # campus_operations.scores
    ("PUT", "/assessments/{assessment_id}"): "STAFF",  # campus_operations.edit_assessment
    ("DELETE", "/assessments/{assessment_id}"): "STAFF",  # campus_operations.delete_assessment
    ("GET", "/resources"): "ANY_MEMBER",  # campus_operations.resources
    ("POST", "/resources"): "STAFF",  # campus_operations.upload_resource
    ("GET", "/resources/{resource_id}/download"): "ANY_MEMBER",  # campus_operations.download_resource
    ("DELETE", "/resources/{resource_id}"): "OPERATIONS",  # campus_operations.remove_resource
    ("GET", "/branding"): "ANY_MEMBER",  # campus_operations.branding
    ("PUT", "/branding"): "MANAGERS",  # campus_operations.save_branding
    ("PUT", "/branding/image"): "MANAGERS",  # campus_operations.banner_image
    ("GET", "/branding/image"): "ANY_MEMBER",  # campus_operations.get_banner_image
    ("DELETE", "/branding/image"): "MANAGERS",  # campus_operations.delete_banner_image
    ("GET", "/billing"): "MANAGERS",  # campus_billing.status
    ("GET", "/billing/plans/{plan}"): "MANAGERS",  # campus_billing.plan_details
    ("POST", "/billing/subscribe"): "OWNER",  # campus_billing.subscribe
    ("POST", "/billing/{subscription_id}/cancel"): "OWNER",  # campus_billing.cancel
    ("GET", "/billing/{subscription_id}/invoices"): "MANAGERS",  # campus_billing.invoices
    ("GET", "/today"): "ANY_MEMBER",  # campus_action_center.today
    ("GET", "/saved-views"): "ANY_MEMBER",  # campus_action_center.saved_views_list (own views only)
    ("POST", "/saved-views"): "ANY_MEMBER",  # campus_action_center.saved_views_create
    ("DELETE", "/saved-views/{view_id}"): "ANY_MEMBER",  # campus_action_center.saved_views_delete (own views only)
    ("GET", "/report-schedules"): "MANAGERS",  # campus_action_center.report_schedules_list
    ("POST", "/report-schedules"): "MANAGERS",  # campus_action_center.report_schedules_create
    ("PATCH", "/report-schedules/{schedule_id}"): "MANAGERS",  # campus_action_center.report_schedules_update
    ("POST", "/report-schedules/{schedule_id}/send-now"): "MANAGERS",  # campus_action_center.report_schedules_send_now
    ("DELETE", "/report-schedules/{schedule_id}"): "MANAGERS",  # campus_action_center.report_schedules_delete
    ("GET", "/dashboard"): "ANY_MEMBER",  # campus_action_center.dashboard: each role gets its own; owner/admin may preview a service role with ?role=
    ("POST", "/today/actions"): "STAFF",  # campus_action_center.create_action
    ("PATCH", "/today/actions/{action_id}"): "STAFF",  # campus_action_center.update_action
    ("GET", "/control-plane"): "PLATFORM",  # campus_control_plane.overview
    ("POST", "/control-plane/domains"): "PLATFORM",  # campus_control_plane.add_domain
    ("PUT", "/control-plane/integrations/{kind}"): "PLATFORM",  # campus_control_plane.save_integration
    ("PUT", "/control-plane/retention"): "PLATFORM",  # campus_control_plane.save_retention
    ("POST", "/privacy/requests"): "ANY_MEMBER",  # campus_control_plane.create_privacy_request
    ("GET", "/privacy/requests"): "ANY_MEMBER",  # campus_control_plane.list_privacy_requests
    ("PATCH", "/privacy/requests/{request_id}"): "MANAGERS",  # campus_control_plane.update_privacy_request
    ("PUT", "/privacy/consent"): "MANAGERS",  # campus_control_plane.update_consent
    ("GET", "/integrations/oneroster/export"): "STAFF",  # campus_control_plane.export_oneroster
    ("GET", "/admissions/summary"): "ADMISSIONS_VIEW",  # admissions.summary
    ("GET", "/admissions/programs"): "ADMISSIONS_VIEW",  # admissions.programs
    ("POST", "/admissions/programs"): "OPERATIONS",  # admissions.program_create
    ("PATCH", "/admissions/programs/{program_id}"): "OPERATIONS",  # admissions.program_update
    ("GET", "/admissions/intakes"): "ADMISSIONS_VIEW",  # admissions.intakes
    ("POST", "/admissions/intakes"): "OPERATIONS",  # admissions.intake_create
    ("PATCH", "/admissions/intakes/{intake_id}"): "OPERATIONS",  # admissions.intake_update
    ("GET", "/admissions/applications"): "ADMISSIONS_VIEW",  # admissions.applications
    ("POST", "/admissions/applications"): "OPERATIONS",  # admissions.application_create
    ("GET", "/admissions/applications/{application_id}"): "ADMISSIONS_VIEW",  # admissions.application_detail
    ("PATCH", "/admissions/applications/{application_id}"): "OPERATIONS",  # admissions.application_update
    ("PATCH", "/admissions/applications/{application_id}/stage"): "OPERATIONS",  # admissions.application_stage
    ("POST", "/admissions/applications/{application_id}/documents"): "OPERATIONS",  # admissions.document_create
    ("PATCH", "/admissions/applications/{application_id}/documents/{document_id}"): "OPERATIONS",  # admissions.document_update
    ("POST", "/admissions/applications/{application_id}/notes"): "OPERATIONS",  # admissions.note_create
    ("POST", "/admissions/applications/{application_id}/tasks"): "OPERATIONS",  # admissions.task_create
    ("PATCH", "/admissions/applications/{application_id}/tasks/{task_id}"): "OPERATIONS",  # admissions.task_update
    ("PUT", "/admissions/applications/{application_id}/offer"): "OPERATIONS",  # admissions.offer_update
    ("GET", "/admissions/applications/{application_id}/offer.pdf"): "ADMISSIONS_VIEW",  # admissions.offer_letter
    ("POST", "/admissions/applications/{application_id}/convert"): "OPERATIONS",  # admissions.application_convert
    ("GET", "/admissions/learners"): "OPERATIONS",  # admissions.learners
    ("GET", "/admissions/learners/{member_id}"): "ANY_MEMBER",  # admissions.learner_detail
    ("PATCH", "/admissions/learners/{member_id}/lifecycle"): "OPERATIONS",  # admissions.learner_lifecycle
    ("GET", "/fees/plans"): "FEE_OPS",  # tuition.list_fee_plans
    ("POST", "/fees/plans"): "FEE_OPS",  # tuition.create_fee_plan
    ("POST", "/fees/plans/{plan_id}/publish"): "FEE_OPS",  # tuition.publish_fee_plan
    ("GET", "/fees/assignments"): "FEE_OPS",  # tuition.list_fee_assignments
    ("POST", "/fees/assignments"): "FEE_OPS",  # tuition.create_fee_assignment
    ("GET", "/fees/assignments/{assignment_id}"): "PARTICIPANT",  # tuition.get_fee_assignment
    ("POST", "/fees/assignments/{assignment_id}/payments"): "FEE_OPS",  # tuition.record_fee_payment
    ("POST", "/fees/assignments/{assignment_id}/adjustments"): "FEE_OPS",  # tuition.record_fee_adjustment
    ("GET", "/fees/me"): "PARTICIPANT",  # tuition.my_tuition_accounts
    ("GET", "/fees/summary"): "FEE_OPS",  # tuition.tuition_summary
    ("GET", "/fees/aging"): "FEE_OPS",  # tuition.tuition_aging
    ("GET", "/fees/receipts/{receipt_id}"): "PARTICIPANT",  # tuition.tuition_receipt
    ("GET", "/learning-courses"): "ANY_MEMBER",  # campus_learning.courses
    ("POST", "/learning-courses"): "STAFF",  # campus_learning.create
    ("GET", "/learning-courses/{course_id}"): "ANY_MEMBER",  # campus_learning.detail
    ("POST", "/learning-courses/{course_id}/lessons"): "STAFF",  # campus_learning.add_lesson
    ("PUT", "/learning-courses/{course_id}/lessons/{lesson_id}"): "STAFF",  # campus_learning.edit_lesson
    ("PUT", "/learning-courses/{course_id}/publish"): "STAFF",  # campus_learning.publish
    ("PUT", "/learning-courses/{course_id}/lessons/{lesson_id}/complete"): "ANY_MEMBER",  # campus_learning.complete
    ("GET", "/learning-courses/{course_id}/progress"): "STAFF",  # campus_learning.progress
    ("GET", "/pilot/onboarding"): "OPERATIONS",  # campus_pilot.onboarding
    ("PATCH", "/pilot/onboarding"): "OPERATIONS",  # campus_pilot.onboarding_update
    ("GET", "/pilot/events"): "ANY_MEMBER",  # campus_pilot.events
    ("POST", "/pilot/events"): "STAFF",  # campus_pilot.event_create
    ("DELETE", "/pilot/events/{event_id}"): "STAFF",  # campus_pilot.event_delete
    ("GET", "/pilot/announcements"): "ANY_MEMBER",  # campus_pilot.announcements
    ("POST", "/pilot/announcements"): "STAFF",  # campus_pilot.announcement_create
    ("POST", "/pilot/announcements/{announcement_id}/read"): "ANY_MEMBER",  # campus_pilot.announcement_read
    ("GET", "/pilot/notifications"): "ANY_MEMBER",  # campus_pilot.notification_feed
    ("GET", "/pilot/goals"): "ANY_MEMBER",  # campus_pilot.goals
    ("POST", "/pilot/goals"): "STAFF",  # campus_pilot.goal_create
    ("PATCH", "/pilot/goals/{goal_id}"): "STAFF",  # campus_pilot.goal_update
    ("GET", "/pilot/grading-policy"): "ANY_MEMBER",  # campus_pilot.grading_policy
    ("PUT", "/pilot/grading-policy"): "OPERATIONS",  # campus_pilot.grading_policy_save
    ("GET", "/pilot/report-cards/{member_id:int}"): "ANY_MEMBER",  # campus_pilot.report_card
    ("PUT", "/pilot/report-cards/{member_id:int}/comment"): "STAFF",  # campus_pilot.report_comment
    ("GET", "/pilot/report-cards/{member_id:int}.pdf"): "ANY_MEMBER",  # campus_pilot.report_card_pdf
    ("GET", "/pilot/whatsapp/status"): "ANY_MEMBER",  # campus_pilot.whatsapp_status
    ("POST", "/pilot/whatsapp/opt-in"): "ANY_MEMBER",  # campus_pilot.whatsapp_opt_in
    ("DELETE", "/pilot/whatsapp/opt-in"): "ANY_MEMBER",  # campus_pilot.whatsapp_opt_out
    ("GET", "/pilot/whatsapp/contacts"): "OPERATIONS",  # campus_pilot.whatsapp_contacts
    ("GET", "/pilot/whatsapp/campaigns"): "OPERATIONS",  # campus_pilot.whatsapp_campaigns
    ("POST", "/pilot/whatsapp/campaigns"): "OPERATIONS",  # campus_pilot.whatsapp_campaign_create
    ("GET", "/exams"): "ANY_MEMBER",  # campus_exams.exams
    ("POST", "/exams"): "STAFF",  # campus_exams.exam_create
    ("PATCH", "/exams/{exam_id}"): "STAFF",  # campus_exams.exam_update
    ("POST", "/exams/{exam_id}/publish"): "OPERATIONS",  # campus_exams.exam_publish
    ("POST", "/exams/{exam_id}/unpublish"): "OPERATIONS",  # campus_exams.exam_unpublish
    ("POST", "/exams/{exam_id}/papers"): "STAFF",  # campus_exams.paper_create
    ("PATCH", "/exams/{exam_id}/papers/{paper_id}"): "STAFF",  # campus_exams.paper_update
    ("DELETE", "/exams/{exam_id}/papers/{paper_id}"): "STAFF",  # campus_exams.paper_delete
    ("GET", "/exams/{exam_id}/papers/{paper_id}/marks"): "STAFF",  # campus_exams.marks
    ("PUT", "/exams/{exam_id}/papers/{paper_id}/marks"): "STAFF",  # campus_exams.marks_put
    ("GET", "/exams/{exam_id}/hall-tickets"): "STAFF",  # campus_exams.hall_tickets
    ("GET", "/exams/{exam_id}/hall-tickets/me/pdf"): "STAFF",  # campus_exams.my_hall_ticket_pdf
    ("GET", "/exams/{exam_id}/hall-tickets/{member_id:int}/pdf"): "STAFF",  # campus_exams.hall_ticket_pdf
    ("GET", "/exams/{exam_id}/results"): "STAFF",  # campus_exams.results
    ("GET", "/exams/{exam_id}/results/me"): "STAFF",  # campus_exams.my_results
    ("GET", "/exams/{exam_id}/results/{member_id:int}/marksheet.pdf"): "STAFF",  # campus_exams.marksheet_pdf
    ("GET", "/fees/reminders/policy"): "FEE_OPS",  # tuition_reminders.policy
    ("PUT", "/fees/reminders/policy"): "FEE_OPS",  # tuition_reminders.policy_put
    ("GET", "/fees/reminders"): "FEE_OPS",  # tuition_reminders.reminders
    ("POST", "/fees/reminders/run-now"): "FEE_OPS",  # tuition_reminders.run_now
    ("POST", "/fees/reminders/{reminder_id}/retry"): "FEE_OPS",  # tuition_reminders.retry
    ("POST", "/fees/assignments/{assignment_id}/remind"): "FEE_OPS",  # tuition_reminders.remind
    ("POST", "/fees/payments/{payment_id}/verify"): "FEE_OPS",  # tuition_collection.verify_payment
    ("GET", "/fees/cash"): "FEE_OPS",  # tuition_collection.cash_desk
    ("GET", "/fees/cash/csv"): "FEE_OPS",  # tuition_collection.cash_desk_csv
    ("GET", "/fees/collection.csv"): "FEE_OPS",  # tuition_collection.collection_csv
    ("GET", "/fees/discounts.csv"): "FEE_OPS",  # tuition_collection.discounts_csv
    ("GET", "/fees/aging.csv"): "FEE_OPS",  # tuition_collection.aging_csv
    ("GET", "/fees/assignments/{assignment_id}/statement.pdf"): "PARTICIPANT",  # tuition_collection.statement_pdf
    ("GET", "/fees/receipts/{receipt_id}/pdf"): "PARTICIPANT",  # tuition_collection.receipt_pdf
    ("POST", "/fees/assignments/{assignment_id}/invoices"): "PARTICIPANT",  # tuition_collection.create_invoice
    ("GET", "/fees/assignments/{assignment_id}/invoices"): "PARTICIPANT",  # tuition_collection.list_invoices
    ("GET", "/fees/invoices/{invoice_id}"): "PARTICIPANT",  # tuition_collection.invoice_detail
    ("GET", "/fees/invoices/{invoice_id}/pdf"): "PARTICIPANT",  # tuition_collection.invoice_pdf
    ("GET", "/fees/online/status"): "PARTICIPANT",  # tuition_collection.online_status
    ("POST", "/fees/assignments/{assignment_id}/online-orders"): "PARTICIPANT",  # tuition_collection.create_online_order
    ("POST", "/fees/online-orders/{order_id}/verify"): "PARTICIPANT",  # tuition_collection.verify_online_order
    ("POST", "/fees/online-orders/{order_id}/reconcile"): "PARTICIPANT",  # tuition_collection.reconcile_online_order
    ("GET", "/staff/leave/types"): "STAFF",  # campus_staff.leave_types
    ("PUT", "/staff/leave/types"): "OPERATIONS",  # campus_staff.leave_types_put
    ("GET", "/staff/leave/balances"): "STAFF",  # campus_staff.leave_balances
    ("GET", "/staff/leave/report"): "OPERATIONS",  # campus_staff.leave_report
    ("GET", "/staff/leave"): "STAFF",  # campus_staff.leave_list
    ("POST", "/staff/leave"): "STAFF",  # campus_staff.leave_create
    ("POST", "/staff/leave/{leave_id}/approve"): "OPERATIONS",  # campus_staff.leave_approve
    ("POST", "/staff/leave/{leave_id}/reject"): "OPERATIONS",  # campus_staff.leave_reject
    ("POST", "/staff/leave/{leave_id}/cancel"): "STAFF",  # campus_staff.leave_cancel
    ("GET", "/staff/substitutions"): "STAFF",  # campus_staff.substitutions
    ("GET", "/staff/substitutions/{sub_id}/candidates"): "OPERATIONS",  # campus_staff.substitution_candidates
    ("POST", "/staff/substitutions/{sub_id}/assign"): "OPERATIONS",  # campus_staff.substitution_assign
    ("POST", "/staff/substitutions/{sub_id}/unassign"): "OPERATIONS",  # campus_staff.substitution_unassign
    ("GET", "/transport/routes"): "TRANSPORT_STAFF",  # campus_transport.routes
    ("POST", "/transport/routes"): "TRANSPORT_OPS",  # campus_transport.route_create
    ("PATCH", "/transport/routes/{route_id}"): "TRANSPORT_OPS",  # campus_transport.route_update
    ("GET", "/transport/routes/{route_id}/roster"): "TRANSPORT_STAFF",  # campus_transport.roster
    ("GET", "/transport/routes/{route_id}/roster.csv"): "TRANSPORT_STAFF",  # campus_transport.roster_csv
    ("GET", "/transport/routes/{route_id}/boarding.csv"): "TRANSPORT_STAFF",  # campus_transport.boarding_csv
    ("GET", "/transport/occupancy.csv"): "TRANSPORT_STAFF",  # campus_transport.occupancy_csv
    ("PUT", "/transport/routes/{route_id}/boarding"): "TRANSPORT_STAFF",  # campus_transport.boarding
    ("POST", "/transport/routes/{route_id}/assignments"): "TRANSPORT_OPS",  # campus_transport.assignment_create
    ("POST", "/transport/assignments/{assignment_id}/end"): "TRANSPORT_OPS",  # campus_transport.assignment_end
    ("GET", "/transport/me"): "ANY_MEMBER",  # campus_transport.me
    ("GET", "/transport/fleet/vehicles"): "FLEET_READ",  # campus_transport_fleet.vehicles
    ("POST", "/transport/fleet/vehicles"): "TRANSPORT_OPS",  # campus_transport_fleet.vehicle_create
    ("PATCH", "/transport/fleet/vehicles/{vehicle_id}"): "TRANSPORT_OPS",  # campus_transport_fleet.vehicle_update
    ("POST", "/transport/fleet/vehicles/{vehicle_id}/documents"): "TRANSPORT_OPS",  # campus_transport_fleet.vehicle_document_create
    ("GET", "/transport/fleet/staff"): "FLEET_READ",  # campus_transport_fleet.staff
    ("POST", "/transport/fleet/staff"): "TRANSPORT_OPS",  # campus_transport_fleet.staff_create
    ("PATCH", "/transport/fleet/staff/{staff_id}"): "TRANSPORT_OPS",  # campus_transport_fleet.staff_update
    ("POST", "/transport/assignments/{assignment_id}/transfer"): "TRANSPORT_OPS",  # campus_transport_fleet.assignment_transfer
    ("GET", "/transport/trips"): "FLEET_READ",  # campus_transport_fleet.trips
    ("POST", "/transport/trips"): "TRANSPORT_OPS",  # campus_transport_fleet.trip_create
    ("PATCH", "/transport/trips/{trip_id}"): "TRANSPORT_OPS",  # campus_transport_fleet.trip_update
    ("GET", "/transport/incidents"): "FLEET_READ",  # campus_transport_fleet.incidents
    ("POST", "/transport/incidents"): "TRANSPORT_OPS",  # campus_transport_fleet.incident_create
    ("POST", "/transport/incidents/{incident_id}/resolve"): "TRANSPORT_OPS",  # campus_transport_fleet.incident_resolve
    ("GET", "/transport/vehicles/{vehicle_id}/fuel"): "FLEET_READ",  # campus_transport_fleet.fuel_history
    ("POST", "/transport/vehicles/{vehicle_id}/fuel"): "TRANSPORT_OPS",  # campus_transport_fleet.fuel_create
    ("GET", "/transport/fleet/fuel"): "FLEET_READ",  # campus_transport_fleet.fuel_logs_all (T4)
    ("GET", "/transport/fleet/costs"): "FLEET_READ",  # campus_transport_fleet.fleet_costs (T4, finance visibility)
    ("GET", "/transport/maintenance"): "FLEET_READ",  # campus_transport_fleet.tickets
    ("POST", "/transport/maintenance"): "TRANSPORT_OPS",  # campus_transport_fleet.ticket_create
    ("PATCH", "/transport/maintenance/{ticket_id}"): "TRANSPORT_OPS",  # campus_transport_fleet.ticket_update
    ("GET", "/transport/my-route"): "ANY_MEMBER",  # campus_transport_fleet.my_route (own pass/route/notices)
    ("GET", "/finance/heads"): "FEE_OPS",  # campus_finance.heads
    ("POST", "/finance/heads"): "FEE_OPS",  # campus_finance.head_create
    ("GET", "/finance/structures"): "FEE_OPS",  # campus_finance.structure_list
    ("POST", "/finance/structures"): "FEE_OPS",  # campus_finance.structure_create
    ("GET", "/finance/invoices"): "FEE_OPS",  # campus_finance.invoices
    ("POST", "/finance/invoices"): "FEE_OPS",  # campus_finance.invoice_create
    ("POST", "/finance/invoices/{invoice_id}/void"): "FEE_OPS",  # campus_finance.invoice_void (superadmin checked in-handler)
    ("POST", "/finance/payments"): "FEE_OPS",  # campus_finance.payment_record
    ("POST", "/finance/payments/{receipt_id}/clear"): "FEE_OPS",  # campus_finance.payment_clear
    ("POST", "/finance/payments/{receipt_id}/bounce"): "FEE_OPS",  # campus_finance.payment_bounce
    ("POST", "/finance/payments/{receipt_id}/reverse"): "FEE_OPS",  # campus_finance.payment_reverse (Superadmin only, checked in-handler)
    ("POST", "/finance/concessions"): "FEE_OPS",  # campus_finance.concession_create
    ("POST", "/finance/concessions/{request_id}/approve"): "MANAGERS",  # campus_finance.concession_approve (owner+admin)
    ("POST", "/finance/concessions/{request_id}/reject"): "MANAGERS",  # campus_finance.concession_reject
    ("POST", "/finance/refunds"): "FEE_OPS",  # campus_finance.refund_create
    ("POST", "/finance/refunds/{request_id}/approve"): "MANAGERS",  # campus_finance.refund_approve
    ("POST", "/finance/refunds/{request_id}/pay"): "FEE_OPS",  # campus_finance.refund_pay
    ("POST", "/finance/vendors"): "FEE_OPS",  # campus_finance.vendor_create
    ("POST", "/finance/expenses"): "FEE_OPS",  # campus_finance.expense_create
    ("POST", "/finance/expenses/{expense_id}/review"): "MANAGERS",  # campus_finance.expense_review
    ("POST", "/finance/counter-close"): "FEE_OPS",  # campus_finance.counter_close
    ("POST", "/finance/overdue-sweep"): "FEE_OPS",  # campus_finance.overdue_sweep
    ("GET", "/finance/clearance/{student_member_id}"): "FIN_CLEAR",  # campus_finance.student_clearance (cross-module badge)
    ("GET", "/finance/my"): "ANY_MEMBER",  # campus_finance.my_finance (student self-only)
    ("GET", "/finance/students"): "FEE_OPS",  # campus_finance.finance_students (fee-desk search, F2)
    ("GET", "/finance/receipts"): "FEE_OPS",  # campus_finance.finance_receipts (F2)
    ("POST", "/finance/invoices/{invoice_id}/remind"): "FEE_OPS",  # campus_finance.invoice_remind (F2)
    ("POST", "/finance/reminders"): "FEE_OPS",  # campus_finance.reminders_bulk (F2)
    ("POST", "/finance/invoices/{invoice_id}/follow-ups"): "FEE_OPS",  # campus_finance.follow_up_create (F2)
    ("GET", "/finance/invoices/{invoice_id}/follow-ups"): "FEE_OPS",  # campus_finance.follow_up_list (F2)
    ("GET", "/finance/dues"): "FEE_OPS",  # campus_finance.finance_dues (defaulters roll-up, F2)
    ("GET", "/finance/counter-batches"): "FEE_OPS",  # campus_finance.counter_batches (F2)
    ("GET", "/finance/invoices/{invoice_id}"): "FEE_OPS",  # campus_finance.invoice_detail (F3)
    ("GET", "/finance/invoices"): "FEE_OPS",  # campus_finance.invoices_paginated (F3)
    ("POST", "/finance/bulk-billing/preview"): "FEE_OPS",  # campus_finance.bulk_billing_preview (F3)
    ("POST", "/finance/bulk-billing/generate"): "FEE_OPS",  # campus_finance.bulk_billing_generate (F3)
    ("POST", "/finance/invoices/adhoc"): "FEE_OPS",  # campus_finance.adhoc_invoice_create (F3)
    ("POST", "/finance/sync-logs"): "FEE_OPS",  # campus_finance.sync_log_create (F3)
    ("POST", "/finance/sync-logs/{sync_log_id}/generated"): "FEE_OPS",  # campus_finance.sync_log_generated (F3)
    ("GET", "/finance/sync-logs"): "FEE_OPS",  # campus_finance.sync_log_list (F3)
    ("POST", "/finance/scholarships"): "FEE_OPS",  # campus_finance.scholarship_scheme_create (F3)
    ("GET", "/finance/scholarships"): "FEE_OPS",  # campus_finance.scholarship_scheme_list (F3)
    ("GET", "/finance/concessions"): "FEE_OPS",  # campus_finance.concessions_list (F3)
    ("GET", "/finance/refunds"): "FEE_OPS",  # campus_finance.refunds_list (F3)
    ("POST", "/finance/vendors"): "FEE_OPS",  # campus_finance.vendor_create (F4)
    ("GET", "/finance/vendors"): "FEE_OPS",  # campus_finance.vendor_list (F4)
    ("POST", "/finance/vendors/{vendor_id}"): "FEE_OPS",  # campus_finance.vendor_update (F4)
    ("POST", "/finance/expenses"): "FEE_OPS",  # campus_finance.expense_create (F4)
    ("GET", "/finance/expenses"): "FEE_OPS",  # campus_finance.expense_list (F4)
    ("POST", "/finance/expenses/{expense_id}/review"): "MANAGERS",  # campus_finance.expense_review (F4, approval)
    ("POST", "/finance/expenses/{expense_id}/pay"): "FEE_OPS",  # campus_finance.expense_pay (finance pays an approved expense)
    ("POST", "/finance/petty-cash"): "FEE_OPS",  # campus_finance.petty_cash_upsert (F4)
    ("GET", "/finance/petty-cash"): "FEE_OPS",  # campus_finance.petty_cash_list (F4)
    ("GET", "/finance/cost-feed"): "FEE_OPS",  # campus_finance.cost_feed (F4)
    ("POST", "/finance/reports/collection-register"): "FEE_OPS",  # campus_finance.collection_register (F4)
    ("POST", "/finance/reports/fee-head-summary"): "FEE_OPS",  # campus_finance.fee_head_summary (F4)
    ("POST", "/finance/reports/income-expense"): "FEE_OPS",  # campus_finance.income_expense (F4)
    ("GET", "/finance/reports/audit-log"): "FEE_OPS",  # campus_finance.audit_log (F4)
    ("POST", "/transport/my-route/requests"): "ANY_MEMBER",  # campus_transport_fleet.rider_request_create (own)
    ("GET", "/transport/rider-requests"): "TRANSPORT_OPS",  # campus_transport_fleet.rider_requests (triage)
    ("POST", "/transport/rider-requests/{request_id}/resolve"): "TRANSPORT_OPS",  # campus_transport_fleet.rider_request_resolve
    ("GET", "/transport/assignments"): "TRANSPORT_STAFF",  # campus_transport.assignments (rider roster + fee badge)
    ("POST", "/transport/trips/generate"): "TRANSPORT_OPS",  # campus_transport.trips_generate (dispatch board)
    ("GET", "/transport/fleet/fee-zones"): "FLEET_READ",  # campus_transport_fleet.fee_zones
    ("POST", "/transport/fleet/fee-zones"): "TRANSPORT_OPS",  # campus_transport_fleet.fee_zone_create
    ("PATCH", "/transport/fleet/fee-zones/{zone_id}"): "TRANSPORT_OPS",  # campus_transport_fleet.fee_zone_update
    ("GET", "/hostel/blocks"): "HOSTEL_BLOCKS",  # campus_hostel.blocks
    ("POST", "/hostel/blocks"): "WARDEN_OPS",  # campus_hostel.block_create
    ("PATCH", "/hostel/blocks/{block_id}"): "WARDEN_OPS",  # campus_hostel.block_update
    ("PUT", "/hostel/blocks/{block_id}/rooms"): "WARDEN_OPS",  # campus_hostel.rooms_put
    ("GET", "/hostel/occupancy"): "HOSTEL_STAFF",  # campus_hostel.occupancy
    ("GET", "/hostel/occupancy.csv"): "HOSTEL_STAFF",  # campus_hostel.occupancy_csv
    ("GET", "/hostel/passes.csv"): "HOSTEL_STAFF",  # campus_hostel.passes_csv
    ("GET", "/hostel/visitors.csv"): "HOSTEL_STAFF",  # campus_hostel.visitors_csv
    ("POST", "/hostel/rooms/{room_id}/allocations"): "WARDEN_OPS",  # campus_hostel.allocate
    ("POST", "/hostel/allocations/{allocation_id}/checkout"): "WARDEN_OPS",  # campus_hostel.allocation_checkout
    ("GET", "/hostel/passes"): "ANY_MEMBER",  # campus_hostel.passes
    ("POST", "/hostel/passes"): "ANY_MEMBER",  # campus_hostel.pass_create
    ("POST", "/hostel/passes/{pass_id}/approve"): "HOSTEL_STAFF",  # campus_hostel.pass_approve
    ("POST", "/hostel/passes/{pass_id}/reject"): "HOSTEL_STAFF",  # campus_hostel.pass_reject
    ("POST", "/hostel/passes/{pass_id}/return"): "HOSTEL_STAFF",  # campus_hostel.pass_return
    ("GET", "/hostel/visitors"): "HOSTEL_STAFF",  # campus_hostel.visitors
    ("POST", "/hostel/visitors"): "HOSTEL_STAFF",  # campus_hostel.visitor_create
    # H1: residency lifecycle, gate pass, roll call, mess, complaints (routers/campus_hostel_ops.py)
    ("POST", "/hostel/allocations/{allocation_id}/transfer"): "WARDEN_OPS",  # campus_hostel_ops.allocation_transfer
    ("GET", "/hostel/transfers"): "WARDEN_OPS",  # campus_hostel_ops.transfers
    ("GET", "/hostel/allocations/{allocation_id}/clearance"): "HOSTEL_BLOCKS",  # campus_hostel_ops.clearance_get (finance reads for dues clearance)
    ("PUT", "/hostel/allocations/{allocation_id}/clearance"): "WARDEN_OPS",  # campus_hostel_ops.clearance_put
    ("PUT", "/hostel/residents/{member_id}/gender"): "WARDEN_OPS",  # campus_hostel_ops.resident_gender
    ("GET", "/hostel/candidates"): "WARDEN_OPS",  # campus_hostel_ops.allocation_candidates (students with no bed)
    ("GET", "/hostel/residents"): "HOSTEL_BLOCKS",  # campus_hostel_ops.residents (warden: own blocks; finance: read-only fee sync)
    ("GET", "/hostel/archive"): "WARDEN_OPS",  # campus_hostel_ops.vacated_archive
    ("POST", "/hostel/passes/{pass_id}/verify-guardian"): "HOSTEL_STAFF",  # campus_hostel_ops.pass_verify_guardian
    ("POST", "/hostel/passes/{pass_id}/check-out"): "HOSTEL_STAFF",  # campus_hostel_ops.pass_check_out
    ("POST", "/hostel/passes/{pass_id}/check-in"): "HOSTEL_STAFF",  # campus_hostel_ops.pass_check_in
    ("POST", "/hostel/passes/manual"): "HOSTEL_STAFF",  # campus_hostel_ops.pass_manual
    ("GET", "/hostel/passes/{pass_id}/slip"): "ANY_MEMBER",  # campus_hostel_ops.pass_slip (staff of the block; a resident only their own approved pass)
    ("GET", "/hostel/dashboard"): "WARDEN_OPS",  # campus_hostel_ops.hostel_dashboard
    ("POST", "/hostel/complaints/{complaint_id}/confirm"): "ANY_MEMBER",  # campus_hostel_ops.complaint_confirm (the resident who raised it)
    ("POST", "/hostel/complaints/{complaint_id}/reopen"): "ANY_MEMBER",  # campus_hostel_ops.complaint_reopen (the resident who raised it)
    ("GET", "/hostel/roll-calls/absences"): "WARDEN_OPS",  # campus_hostel_ops.roll_call_absences
    ("GET", "/hostel/roll-calls/me"): "ANY_MEMBER",  # campus_hostel_ops.my_roll_calls (resident's own attendance)
    ("GET", "/hostel/roll-calls/{call_id}.csv"): "WARDEN_OPS",  # campus_hostel_ops.roll_call_entries_csv (Excel: Mark, Lock & Export)
    ("GET", "/hostel/roll-calls"): "WARDEN_OPS",  # campus_hostel_ops.roll_calls
    ("POST", "/hostel/roll-calls"): "WARDEN_OPS",  # campus_hostel_ops.roll_call_open
    ("GET", "/hostel/roll-calls/{call_id}"): "WARDEN_OPS",  # campus_hostel_ops.roll_call_get
    ("PUT", "/hostel/roll-calls/{call_id}/entries"): "WARDEN_OPS",  # campus_hostel_ops.roll_call_entries
    ("POST", "/hostel/roll-calls/{call_id}/lock"): "WARDEN_OPS",  # campus_hostel_ops.roll_call_lock
    ("GET", "/hostel/mess/menu"): "ANY_MEMBER",  # campus_hostel_ops.mess_menu (residents read the menu)
    ("PUT", "/hostel/mess/menu"): "WARDEN_OPS",  # campus_hostel_ops.mess_menu_put
    ("GET", "/hostel/mess/plans"): "HOSTEL_STAFF",  # campus_hostel_ops.mess_plans
    ("PUT", "/hostel/mess/plans"): "WARDEN_OPS",  # campus_hostel_ops.mess_plans_bulk
    ("GET", "/hostel/applications"): "WARDEN_OPS",  # campus_hostel_ops.applications_list
    ("POST", "/hostel/applications"): "ANY_MEMBER",  # campus_hostel_ops.application_create (students only)
    ("GET", "/hostel/applications/blocks"): "ANY_MEMBER",  # campus_hostel_ops.application_blocks (students only)
    ("GET", "/hostel/applications/me"): "ANY_MEMBER",  # campus_hostel_ops.applications_mine
    ("POST", "/hostel/applications/{application_id}/withdraw"): "ANY_MEMBER",  # campus_hostel_ops.application_withdraw (own only)
    ("POST", "/hostel/applications/{application_id}/approve"): "WARDEN_OPS",  # campus_hostel_ops.application_approve
    ("POST", "/hostel/applications/{application_id}/reject"): "WARDEN_OPS",  # campus_hostel_ops.application_reject
    ("GET", "/hostel/mess/rate"): "WARDEN_OPS",  # campus_hostel_ops.mess_rate
    ("PUT", "/hostel/mess/rate"): "MANAGERS",  # campus_hostel_ops.mess_rate_set (owner or admin)
    ("GET", "/hostel/mess/feedback"): "HOSTEL_STAFF",  # campus_hostel_ops.mess_feedback
    ("POST", "/hostel/mess/feedback"): "ANY_MEMBER",  # campus_hostel_ops.mess_feedback_create (residents only)
    ("POST", "/hostel/complaints/{complaint_id}/bed-block"): "HOSTEL_STAFF",  # campus_hostel_ops.complaint_bed_block
    ("PUT", "/hostel/mess/plans/{member_id}"): "WARDEN_OPS",  # campus_hostel_ops.mess_plan_set
    ("GET", "/hostel/mess/me"): "ANY_MEMBER",  # campus_hostel_ops.mess_me (own plan and rebates)
    ("GET", "/hostel/mess/guests"): "HOSTEL_STAFF",  # campus_hostel_ops.mess_guests
    ("POST", "/hostel/mess/guests"): "WARDEN_OPS",  # campus_hostel_ops.mess_guest_create
    ("GET", "/hostel/mess/headcount"): "HOSTEL_STAFF",  # campus_hostel_ops.mess_headcount
    ("GET", "/hostel/mess/rebates"): "ANY_MEMBER",  # campus_hostel_ops.mess_rebates (own; staff all; finance read-only)
    ("POST", "/hostel/mess/rebates"): "ANY_MEMBER",  # campus_hostel_ops.mess_rebate_create (residents only)
    ("POST", "/hostel/mess/rebates/{rebate_id}/approve"): "WARDEN_OPS",  # campus_hostel_ops.mess_rebate_approve
    ("POST", "/hostel/mess/rebates/{rebate_id}/reject"): "WARDEN_OPS",  # campus_hostel_ops.mess_rebate_reject
    ("GET", "/hostel/complaints"): "ANY_MEMBER",  # campus_hostel_ops.complaint_list (own; staff all)
    ("POST", "/hostel/complaints"): "ANY_MEMBER",  # campus_hostel_ops.complaint_create (residents and hostel staff)
    ("POST", "/hostel/complaints/{complaint_id}/assign"): "WARDEN_OPS",  # campus_hostel_ops.complaint_assign
    ("POST", "/hostel/complaints/{complaint_id}/status"): "HOSTEL_STAFF",  # campus_hostel_ops.complaint_status
    ("POST", "/hostel/visitors/{visitor_id}/checkout"): "HOSTEL_STAFF",  # campus_hostel.visitor_checkout
    ("GET", "/hostel/me"): "ANY_MEMBER",  # campus_hostel.me
}
