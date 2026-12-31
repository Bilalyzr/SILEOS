"""
Models package - Import all models to register them with SQLAlchemy
"""
from app.core.database import Base
from app.models.user import User, UserProfile, InstructorProfile, AdminImpersonationLog
from app.models.course import Course, Lesson, CourseCategory, CourseTag, CourseReview
from app.models.enrollment import (
    Enrollment,
    LessonProgress,
    StudentCourseActivity,
    CourseAnnouncement,
    WishlistItem,
    WatchSession,
)
from app.models.quiz import (
    Quiz,
    QuizQuestion,
    QuizQuestionAnswer,
    QuizAttempt,
    QuizAttemptAnswer,
)
from app.models.assignment import Assignment, AssignmentSubmission
from app.models.certificate import (
    Certificate,
    IssuedCertificate,
    CertificateElementTemplate,
)
from app.models.payment import Payment, Order, OrderItem
from app.models.instructor_review import InstructorReview
from app.models.blog import BlogPost, BlogComment
from app.models.coupon import Coupon, CouponUsage
from app.models.page_view import PageView
from app.models.internship import Internship, InternshipVoucher
from app.models.candidate import CandidateProfile, CandidateEligibility
from app.models.cohort import (
    College,
    Cohort,
    ReferralCode,
    CohortMembership,
    Session,
    SessionAttendance,
)
from app.models.company import Company, CompanyInterest
from app.models.company_dashboard import (
    CompanyManager,
    DailyWorkLog,
    InternshipAnnouncement,
    InternshipPerformanceReview,
)
from app.models.internship_request import InternshipRequest
from app.models.notification import Notification
from app.models.hall_of_fame import HallOfFameMember
from app.models.webhook_event import WebhookEvent, WebhookEventStatus
from app.models.membership import (
    Membership,
    MembershipPlan,
    MembershipPlanCourse,
    MembershipStatus,
)
from app.models.bundle import Bundle, BundleCourse
from app.models.company_invoice import (
    CompanyInvoice,
    CompanyInvoiceItem,
    CompanySeatPool,
    CompanySeatAssignment,
    InvoiceCounter,
    InvoiceStatus,
)
from app.models.live_class import (
    LiveClassSchedule,
    LiveClass,
    LiveClassJoinToken,
    LiveClassAttendance,
    LiveClassPoll,
    LiveClassPollVote,
    LiveClassEvent,
    LiveClassStatus,
    RecordingStatus,
    PollStatus,
    AttendanceSource,
)
from app.models.h5p import H5PContent, H5PResult
from app.models.gamification import XpEvent, UserGameStats, Badge, UserBadge
from app.models.game import Game, GameResult
from app.models.ebook import Ebook, EbookGrant  # noqa

__all__ = [
    "Base",
    "User",
    "UserProfile",
    "InstructorProfile",
    "AdminImpersonationLog",
    "Course",
    "Lesson",
    "CourseCategory",
    "CourseTag",
    "CourseReview",
    "Enrollment",
    "LessonProgress",
    "StudentCourseActivity",
    "WatchSession",
    "CourseAnnouncement",
    "WishlistItem",
    "Quiz",
    "QuizQuestion",
    "QuizQuestionAnswer",
    "QuizAttempt",
    "QuizAttemptAnswer",
    "Assignment",
    "AssignmentSubmission",
    "Certificate",
    "IssuedCertificate",
    "CertificateElementTemplate",
    "Payment",
    "Order",
    "OrderItem",
    "InstructorReview",
    "BlogPost",
    "BlogComment",
    "Coupon",
    "CouponUsage",
    "PageView",
    "Internship",
    "InternshipVoucher",
    "CandidateProfile",
    "CandidateEligibility",
    "College",
    "Cohort",
    "ReferralCode",
    "CohortMembership",
    "Session",
    "SessionAttendance",
    "Company",
    "CompanyInterest",
    "CompanyManager",
    "DailyWorkLog",
    "InternshipAnnouncement",
    "InternshipPerformanceReview",
    "InternshipRequest",
    "Notification",
    "HallOfFameMember",
    "WebhookEvent",
    "WebhookEventStatus",
    "Membership",
    "MembershipPlan",
    "MembershipPlanCourse",
    "MembershipStatus",
    "Bundle",
    "BundleCourse",
    "CompanyInvoice",
    "CompanyInvoiceItem",
    "CompanySeatPool",
    "CompanySeatAssignment",
    "InvoiceCounter",
    "InvoiceStatus",
    "LiveClassSchedule",
    "LiveClass",
    "LiveClassJoinToken",
    "LiveClassAttendance",
    "LiveClassPoll",
    "LiveClassPollVote",
    "LiveClassEvent",
    "LiveClassStatus",
    "RecordingStatus",
    "PollStatus",
    "AttendanceSource",
    "H5PContent",
    "H5PResult",
    "XpEvent",
    "UserGameStats",
    "Badge",
    "UserBadge",
    "Game",
    "GameResult",
    "Ebook",
    "EbookGrant",
]

# --- SILEOS feature pack (docs/SILEOS_FEATURES.md) ---
from .geogebra import GeoGebraApplet  # noqa: E402,F401
from .three_d import ThreeDModel, ThreeDModelGrant  # noqa: E402,F401
from .content_library import VirtualLabCatalog, VirtualLabResult  # noqa: E402,F401
from .three_d_task import ThreeDTask, ThreeDTaskAttempt  # noqa: E402,F401
from .mastery import (
    ConceptLink,
    ConceptPrerequisite,
    CourseOutcome,
    LearnerMastery,
    MasteryEvidence,
)  # noqa: E402,F401
from .tag_cluster import TagCluster  # noqa: E402,F401
from .live_class_report import ClassReport, RecordingAudit  # noqa: E402,F401
from .course_settings import CourseStudioSettings  # noqa: E402,F401
from .ai_layer import ContentErrorReport, TutorEscalation  # noqa: E402,F401
from .flywheel import TeachBack, TeachBackRating  # noqa: E402,F401
from .funnel import FunnelEvent  # noqa: E402,F401
from .course_ops import CourseCollaborator  # noqa: E402,F401
from .learning_signals import (
    AdaptiveSession,
    LearningSignal,
    LessonConceptMarker,
)  # noqa: E402,F401
from .sileos_pack import (  # noqa: E402,F401
    AiJob,
    BankQuestion,
    CoursePrerequisite,
    LearningPath,
    QuestionBank,
    StudentRiskFlag,
    XapiStatement,
)

from .learning_planner import (
    LearningGoal,
    LearningIntervention,
    LearningPlanTask,
)  # noqa: E402,F401

from .assessment_studio import StudioQuestion  # noqa: F401

from .recording_lesson import RecordingLesson  # noqa: F401

from .lab_notebook import LabNotebook  # noqa: F401
from .operations import ServiceHeartbeat, CourseTransfer  # noqa: F401

from .exam_paper import ExamPriceSlab, ExamPaper  # noqa: F401
from .learning_release import LabInvestigationAttempt, OfflineSyncReceipt  # noqa: F401
from .product_membership import ProductMembership  # noqa: F401
from .document_export_log import DocumentExportLog  # noqa: F401
from .institution import (
    Institution,
    InstitutionMember,
    InstitutionInvite,
    InstitutionBatch,
    InstitutionBatchMember,
    InstitutionCourse,
    InstitutionAssignment,
    InstitutionAudit,
    InstitutionPlanRequest,
)  # noqa: F401
from .platform_tenant import (  # noqa: F401
    PlatformTenant,
    PlatformTenantMembership,
    PlatformTenantDomain,
    PlatformTenantEntitlement,
    PlatformAuditEvent,
    PlatformOutboxEvent,
)
from .commercial import (  # noqa: F401
    CommercialInvoiceCounter,
    CommercialOffer,
    CommercialContract,
    CommercialInvoice,
    RevenueLedgerEvent,
)
from .coding_assessment import (  # noqa: F401
    CodingChallenge,
    CodingTestCase,
    CodingSubmission,
    CodingCaseResult,
    CodingJudgeJob,
    LessonCodingBlock,
    CodingDraft,
)
from .coding_live import (  # noqa: F401
    LiveCodingChallenge,
    LiveCodingSubmission,
)
from .coding_review import (  # noqa: F401
    CodingReviewComment,
    CodingReviewRequest,
)
from .coding_collab import (  # noqa: F401
    CodingCollabRoom,
    CodingCollabMember,
)
from .meiporul_operations import (  # noqa: F401
    ImmersiveLabSite,
    ImmersiveDevice,
    ImmersiveSafetyInspection,
    ImmersiveDeploymentMilestone,
    ImmersiveServiceTicket,
)
from .ai_provider import AiProviderCredential  # noqa: F401
from .ai_provider_usage import AiProviderUsageEvent  # noqa: F401
from .tutor_learning_signal import TutorLearningSignal  # noqa: F401

from .campus_operations import (
    CampusTerm,
    CampusAttendance,
    CampusAssessment,
    CampusScore,
    CampusResource,
    CampusBranding,
    CampusMailJob,
    ParentLinkRequest,
    CampusSubscription,
)
from .campus_pilot import (  # noqa: F401
    CampusAnnouncement,
    CampusEvent,
    CampusGoal,
    CampusGradePolicy,
    CampusNoticeRead,
    CampusOnboardingState,
    CampusReportComment,
    CampusWhatsAppCampaign,
    CampusWhatsAppContact,
    CampusWhatsAppMessage,
    CampusWhatsAppWebhookEvent,
)
from .whatsapp import (  # noqa: F401
    WhatsAppCampaign,
    WhatsAppContact,
    WhatsAppMessage,
    WhatsAppStatusReceipt,
)
from .communication_automation import (  # noqa: F401
    AutomationDispatch,
    CommunicationOutbox,
    CommunicationProfile,
    CommunicationTopicPreference,
    InstitutionAutomationRule,
)
from .campus_growth import CampusLead  # noqa: F401
from .campus_action_center import CampusActionItem, CampusReportSchedule, CampusSavedView  # noqa: F401
from .campus_control_plane import (  # noqa: F401
    CampusConsentReceipt,
    CampusDomain,
    CampusIntegration,
    CampusPrivacyRequest,
    CampusRetentionPolicy,
)
from .admissions import (  # noqa: F401
    AdmissionProgram,
    AdmissionIntake,
    AdmissionApplication,
    AdmissionDocument,
    AdmissionNote,
    AdmissionTask,
    AdmissionStageHistory,
    CampusLearnerProfile,
    CampusLearnerLifecycleHistory,
)
from .tuition import (  # noqa: F401
    TuitionFeePlan,
    TuitionFeeComponent,
    TuitionInstallmentTemplate,
    TuitionFeeAssignment,
    TuitionInstallment,
    TuitionPayment,
    TuitionAdjustment,
    TuitionLedgerEntry,
    TuitionReceipt,
)
from .campus_exams import (  # noqa: F401
    CampusExam,
    CampusExamPaper,
    CampusExamMark,
    CampusHallTicket,
)
from .tuition_reminders import TuitionReminderPolicy, TuitionReminder  # noqa: F401
from .campus_staff import CampusLeaveType, CampusLeaveRequest, CampusSubstitution  # noqa: F401
from .campus_transport_fleet import (  # noqa: F401  (Phase T1 fleet domain)
    CampusTransportVehicle,
    CampusTransportVehicleDocument,
    CampusTransportStaff,
    CampusTransportFeeZone,
    CampusTransportTripLog,
    CampusTransportTripIncident,
    CampusTransportFuelLog,
    CampusTransportMaintenanceTicket,
)

from .campus_transport import (  # noqa: F401
    CampusTransportRoute,
    CampusTransportStop,
    CampusTransportAssignment,
    CampusTransportLog,
)
from .campus_hostel import (  # noqa: F401
    CampusHostelBlock,
    CampusHostelRoom,
    CampusHostelAllocation,
    CampusHostelPass,
    CampusHostelVisitor,
    CampusHostelBed,
    CampusHostelClearance,
    CampusHostelTransfer,
    CampusHostelRollCall,
    CampusHostelRollCallEntry,
    CampusHostelMessMenu,
    CampusHostelMealPlan,
    CampusHostelGuestMeal,
    CampusHostelMessRebate,
    CampusHostelMessFeedback,
    CampusHostelSettings,
    CampusHostelApplication,
    CampusHostelComplaint,
)
from .tuition_collection import TuitionInvoice, TuitionOnlineOrder  # noqa: F401
from .runtime import RuntimeJob, RuntimeRun  # noqa: F401
from .growth import (BillingPolicy, BillingOccurrence, CommercialDelivery, PartnerAccrual, PartnerSettlement,
    GrowthLead, GrowthTask, MarketingSpend, GrowthTouch, GrowthExperiment, GrowthAssignment,
    GrowthRecommendation, GrowthValidation)  # noqa: F401
from .math_pilot import MathPilotPolicy, MathPilotSession, MathPilotEvent  # noqa: F401
from .curriculum_workspace import CurriculumChapter, CurriculumCourseLink  # noqa: F401

from .campus_transport_rider_requests import CampusTransportRiderRequest  # noqa: F401

from .campus_finance import (  # noqa: F401  (Phase F1 finance ledger)
    FeeHead,
    FeeStructure,
    StudentInvoice,
    FinanceLedgerEntry,
    PaymentReceipt,
    CounterClosingBatch,
    ScholarshipScheme,
    ConcessionRequest,
    RefundRequest,
    FinanceVendor,
    ExpenseRecord,
    FinanceReminder,  # Phase F2 collection desk
    FinanceFollowUp,  # Phase F2 promise-to-pay
    FinanceSyncLog,  # Phase F3 cross-module sync
    PettyCashBook,  # Phase F4 petty cash tracking
)

from .campus_student import (  # noqa: F401  (Phase S1 student domain)
    AttendanceStatus,
    LeaveType,
    LeaveStatus,
    TimetableStatus,
    AssignmentStatus,
    SubmissionStatus,
    LeaveRequestStatus,
    ServiceRequestStatus,
    ServiceRequestType,
    AttendanceStatusEnum,
    TimetableSlot,
    StudentAttendanceSummary,
    StudentLeaveRequest,
    EnrolledCourse,
    CourseMaterial,
    CampusSyllabusUnit,
    CampusAssignment,
    CampusAssignmentSubmission,
    StudentExamSchedule,
    HallTicketStatus,
    StudentResult,
    ReevaluationRequest,
    StudentProgressSnapshot,
    ExamCycle,
    CampusNotice,
    StudentServiceRequest,
    StudentLibraryBorrow,
)

from app.models.campus_teacher_ops import (  # noqa: E402,F401
    CampusIntervention,
    CampusRoom,
    CampusRoomBooking,
    CampusInvigilation,
    CampusStaffProfile,
    CampusLeaveHandover,
    CampusLectureLog,
)

from .campus_admin import (  # noqa: F401  (Phase A1 admin domain)
    CampusAcademicYear,
    CampusDepartment,
    CampusMasterSlot,
    CampusCondonation,
    CampusGradingRule,
    CampusExamSlot,
    CampusFacility,
    CampusLibraryBook,
    CampusLibraryTxn,
)

from app.models import campus_parent  # noqa: E402,F401  (parent portal tables)
from app.models import campus_governance  # noqa: E402,F401  (registers the governance tables and guards)
from app.models import campus_subscription  # noqa: E402,F401
from app.services import subscription as _seat_guard  # noqa: E402,F401  (registers the seat limit guard)
