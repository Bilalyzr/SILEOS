import { ProductSessionSync } from "@/auth-portal/ProductSessionSync";
import { lazyPage } from "@/components/routing/lazy-page";
import { PermissionSync } from "@/auth/rbac/PermissionSync";
import { StudentLiveProvider } from '@/components/live/StudentLiveClasses';
import { AstraRouteTheme } from "@/components/design-system/AstraRouteTheme";
import React from "react";
const LabsPage = lazyPage(() => import("@/pages/labs"));
import { LegacyCampusRedirect, OwnHomeRedirect } from "@/components/routing/legacy-campus-redirect";
import { ProfileEntry } from "@/components/routing/profile-entry";
import { HomeEntry } from "@/components/routing/home-entry";
import { TeacherRedirect } from "@/components/routing/teacher-redirect";
const InstitutionsPage = lazyPage(() => import("@/pages/institutions"));
// Phase 3: dedicated Finance / Hostel / Transport workspaces.
const FinanceCollection = lazyPage(() => import("@/pages/campus/FinanceWorkspace").then((m) => ({ default: m.FinanceCollection })));
const FinanceInvoices = lazyPage(() => import("@/pages/campus/FinanceWorkspace").then((m) => ({ default: m.FinanceInvoices })));
const FinanceDues = lazyPage(() => import("@/pages/campus/FinanceWorkspace").then((m) => ({ default: m.FinanceDues })));
const FinanceScholarships = lazyPage(() => import("@/pages/campus/FinanceWorkspace").then((m) => ({ default: m.FinanceScholarships })));
const FinanceExpenses = lazyPage(() => import("@/pages/campus/FinanceWorkspace").then((m) => ({ default: m.FinanceExpenses })));
const FinanceReports = lazyPage(() => import("@/pages/campus/FinanceWorkspace").then((m) => ({ default: m.FinanceReports })));
const HostelBuildingsRooms = lazyPage(() => import("@/pages/campus/HostelWorkspace").then((m) => ({ default: m.HostelBuildingsRooms })));
const HostelAllocation = lazyPage(() => import("@/pages/campus/HostelWorkspace").then((m) => ({ default: m.HostelAllocation })));
const HostelResidents = lazyPage(() => import("@/pages/campus/HostelWorkspace").then((m) => ({ default: m.HostelResidents })));
const HostelRollCall = lazyPage(() => import("@/pages/campus/HostelWorkspace").then((m) => ({ default: m.HostelRollCall })));
const HostelGatePasses = lazyPage(() => import("@/pages/campus/HostelWorkspace").then((m) => ({ default: m.HostelGatePasses })));
const HostelMess = lazyPage(() => import("@/pages/campus/HostelWorkspace").then((m) => ({ default: m.HostelMess })));
const HostelComplaints = lazyPage(() => import("@/pages/campus/HostelWorkspace").then((m) => ({ default: m.HostelComplaints })));
const TransportRoutesPage = lazyPage(() => import("@/pages/campus/TransportWorkspace").then((m) => ({ default: m.TransportRoutes })));
const TransportVehicles = lazyPage(() => import("@/pages/campus/TransportWorkspace").then((m) => ({ default: m.TransportVehicles })));
const TransportDrivers = lazyPage(() => import("@/pages/campus/TransportWorkspace").then((m) => ({ default: m.TransportDrivers })));
const TransportAllocation = lazyPage(() => import("@/pages/campus/TransportWorkspace").then((m) => ({ default: m.TransportAllocation })));
const TransportTripLogs = lazyPage(() => import("@/pages/campus/TransportWorkspace").then((m) => ({ default: m.TransportTripLogs })));
const TransportMaintenance = lazyPage(() => import("@/pages/campus/TransportWorkspace").then((m) => ({ default: m.TransportMaintenance })));
// Phase 5: academic workspaces + portals.
const CoursesDashboard = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.CoursesDashboard })));
const CoursesCatalog = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.CoursesCatalog })));
const CoursesSyllabus = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.CoursesSyllabus })));
const CoursesFacultyMapping = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.CoursesFacultyMapping })));
const CoursesMaterials = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.CoursesMaterials })));
const CoursesCreditsPrerequisites = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.CoursesCreditsPrerequisites })));
const AcademicsDashboard = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.AcademicsDashboard })));
const AcademicsCalendar = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.AcademicsCalendar })));
const AcademicsTimetables = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.AcademicsTimetables })));
const AcademicsAttendanceLogs = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.AcademicsAttendanceLogs })));
const AcademicsSessionLogs = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.AcademicsSessionLogs })));
const AcademicsDepartments = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.AcademicsDepartments })));
const ExamsDashboard = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.ExamsDashboard })));
const ExamsSchedulesSeating = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.ExamsSchedulesSeating })));
const ExamsHallTicketsInvigilation = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.ExamsHallTicketsInvigilation })));
const ExamsMarksGrading = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.ExamsMarksGrading })));
const ExamsResultsReportCards = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.ExamsResultsReportCards })));
const ExamsReevaluation = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.ExamsReevaluation })));
const ProgressDashboard = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.ProgressDashboard })));
const ProgressAnalytics = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.ProgressAnalytics })));
const ProgressGrowth = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.ProgressGrowth })));
const ProgressAtRisk = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.ProgressAtRisk })));
const ProgressOutcomeTracking = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.ProgressOutcomeTracking })));
const ProgressReports = lazyPage(() => import("@/pages/campus/AcademicWorkspaces").then((m) => ({ default: m.ProgressReports })));
const TeacherDashboard = lazyPage(() => import("@/pages/campus/TeacherPortalPages").then((m) => ({ default: m.TeacherDashboardPage })));
const TeacherAcademics = lazyPage(() => import("@/pages/campus/TeacherPortalPages").then((m) => ({ default: m.TeacherAcademics })));
const TeacherCourses = lazyPage(() => import("@/pages/campus/TeacherPortalPages").then((m) => ({ default: m.TeacherCourses })));
const TeacherBatches = lazyPage(() => import("@/pages/campus/TeacherPortalPages").then((m) => ({ default: m.TeacherBatches })));
const TeacherExams = lazyPage(() => import("@/pages/campus/TeacherPortalPages").then((m) => ({ default: m.TeacherExams })));
const TeacherProgress = lazyPage(() => import("@/pages/campus/TeacherPortalPages").then((m) => ({ default: m.TeacherProgress })));
const TeacherResources = lazyPage(() => import("@/pages/campus/TeacherPortalPages").then((m) => ({ default: m.TeacherResources })));
const TeacherProfile = lazyPage(() => import("@/pages/campus/TeacherPortalPages").then((m) => ({ default: m.TeacherProfile })));
const StudentDashboard = lazyPage(() => import("@/pages/campus/StudentPortalPages").then((m) => ({ default: m.StudentDashboard })));
const StudentAcademics = lazyPage(() => import("@/pages/campus/StudentPortalPages").then((m) => ({ default: m.StudentAcademics })));
const StudentCourses = lazyPage(() => import("@/pages/campus/StudentPortalPages").then((m) => ({ default: m.StudentCourses })));
const StudentExams = lazyPage(() => import("@/pages/campus/StudentPortalPages").then((m) => ({ default: m.StudentExams })));
const StudentProgress = lazyPage(() => import("@/pages/campus/StudentPortalPages").then((m) => ({ default: m.StudentProgress })));
const StudentFees = lazyPage(() => import("@/pages/campus/StudentPortalPages").then((m) => ({ default: m.StudentFees })));
const StudentRequests = lazyPage(() => import("@/pages/campus/StudentPortalPages").then((m) => ({ default: m.StudentRequests })));
const StudentProfile = lazyPage(() => import("@/pages/campus/StudentPortalPages").then((m) => ({ default: m.StudentProfile })));
const StudentServices = lazyPage(() => import("@/pages/campus/StudentPortalPages").then((m) => ({ default: m.StudentServices })));
// Phase 4: admin core workspaces.
const AdmissionsDashboard = lazyPage(() => import("@/pages/campus/AdmissionsWorkspace").then((m) => ({ default: m.AdmissionsDashboard })));
const AdmissionsInquiries = lazyPage(() => import("@/pages/campus/AdmissionsWorkspace").then((m) => ({ default: m.AdmissionsInquiries })));
const AdmissionsApplications = lazyPage(() => import("@/pages/campus/AdmissionsWorkspace").then((m) => ({ default: m.AdmissionsApplications })));
const AdmissionsInterviews = lazyPage(() => import("@/pages/campus/AdmissionsWorkspace").then((m) => ({ default: m.AdmissionsInterviews })));
const AdmissionsDesk = lazyPage(() => import("@/pages/admin/AdmissionsDesk"));
const AcademicsDesk = lazyPage(() => import("@/pages/admin/AcademicsDesk"));
const ExamsDesk = lazyPage(() => import("@/pages/admin/ExamsDesk"));
const ApprovalsDesk = lazyPage(() => import("@/pages/admin/ApprovalsDesk"));
const ResourcesDesk = lazyPage(() => import("@/pages/admin/ResourcesDesk"));
const SettingsDesk = lazyPage(() => import("@/pages/admin/SettingsDesk"));
const PeopleDesk = lazyPage(() => import("@/pages/admin/PeopleDesk"));
const BatchesDesk = lazyPage(() => import("@/pages/admin/BatchesDesk"));
const StaffDesk = lazyPage(() => import("@/pages/admin/StaffDesk"));
const AdmissionsEnrollment = lazyPage(() => import("@/pages/campus/AdmissionsWorkspace").then((m) => ({ default: m.AdmissionsEnrollment })));
const AdmissionsSettings = lazyPage(() => import("@/pages/campus/AdmissionsWorkspace").then((m) => ({ default: m.AdmissionsSettings })));
const PeopleDashboard = lazyPage(() => import("@/pages/campus/PeopleWorkspace").then((m) => ({ default: m.PeopleDashboard })));
const PeopleDirectory = lazyPage(() => import("@/pages/campus/PeopleWorkspace").then((m) => ({ default: m.PeopleDirectory })));
const PeopleAttendanceConduct = lazyPage(() => import("@/pages/campus/PeopleWorkspace").then((m) => ({ default: m.PeopleAttendanceConduct })));
const PeopleDocuments = lazyPage(() => import("@/pages/campus/PeopleWorkspace").then((m) => ({ default: m.PeopleDocuments })));
const PeopleGuardians = lazyPage(() => import("@/pages/campus/PeopleWorkspace").then((m) => ({ default: m.PeopleGuardians })));
const PeopleTransfersAlumni = lazyPage(() => import("@/pages/campus/PeopleWorkspace").then((m) => ({ default: m.PeopleTransfersAlumni })));
const BatchesDashboardPage = lazyPage(() => import("@/pages/campus/BatchesStaffWorkspaces").then((m) => ({ default: m.BatchesDashboard })));
const BatchesActive = lazyPage(() => import("@/pages/campus/BatchesStaffWorkspaces").then((m) => ({ default: m.BatchesActive })));
const BatchesAllocation = lazyPage(() => import("@/pages/campus/BatchesStaffWorkspaces").then((m) => ({ default: m.BatchesAllocation })));
const BatchesMentors = lazyPage(() => import("@/pages/campus/BatchesStaffWorkspaces").then((m) => ({ default: m.BatchesMentors })));
const BatchesSectioning = lazyPage(() => import("@/pages/campus/BatchesStaffWorkspaces").then((m) => ({ default: m.BatchesSectioning })));
const BatchesPromotions = lazyPage(() => import("@/pages/campus/BatchesStaffWorkspaces").then((m) => ({ default: m.BatchesPromotions })));
const StaffDashboardPage = lazyPage(() => import("@/pages/campus/BatchesStaffWorkspaces").then((m) => ({ default: m.StaffDashboard })));
const StaffDirectory = lazyPage(() => import("@/pages/campus/BatchesStaffWorkspaces").then((m) => ({ default: m.StaffDirectory })));
const StaffRolesAccess = lazyPage(() => import("@/pages/campus/BatchesStaffWorkspaces").then((m) => ({ default: m.StaffRolesAccess })));
const StaffAttendanceLeave = lazyPage(() => import("@/pages/campus/BatchesStaffWorkspaces").then((m) => ({ default: m.StaffAttendanceLeave })));
const StaffWorkload = lazyPage(() => import("@/pages/campus/BatchesStaffWorkspaces").then((m) => ({ default: m.StaffWorkload })));
const StaffPayrollInfo = lazyPage(() => import("@/pages/campus/BatchesStaffWorkspaces").then((m) => ({ default: m.StaffPayrollInfo })));
const ResourcesDashboardPage = lazyPage(() => import("@/pages/campus/ResourcesAdministrationWorkspaces").then((m) => ({ default: m.ResourcesDashboard })));
const ResourcesLibraryPage = lazyPage(() => import("@/pages/campus/ResourcesAdministrationWorkspaces").then((m) => ({ default: m.ResourcesLibrary })));
const ResourcesBookingsPage = lazyPage(() => import("@/pages/campus/ResourcesAdministrationWorkspaces").then((m) => ({ default: m.ResourcesBookings })));
const ResourcesInventory = lazyPage(() => import("@/pages/campus/ResourcesAdministrationWorkspaces").then((m) => ({ default: m.ResourcesInventory })));
const ResourcesIssueReturn = lazyPage(() => import("@/pages/campus/ResourcesAdministrationWorkspaces").then((m) => ({ default: m.ResourcesIssueReturn })));
const ResourcesProcurement = lazyPage(() => import("@/pages/campus/ResourcesAdministrationWorkspaces").then((m) => ({ default: m.ResourcesProcurement })));
const PlanUsageRoute = lazyPage(() => import("@/pages/administration/subscription/PlanUsageRoute").then((m) => ({ default: m.PlanUsageRoute })));
const SubscriptionsPage = lazyPage(() => import("@/pages/superadmin/subscription/SubscriptionsPage").then((m) => ({ default: m.SubscriptionsPage })));
const CampusAdminsPage = lazyPage(() => import("@/pages/superadmin/subscription/CampusAdminsPage").then((m) => ({ default: m.CampusAdminsPage })));
const BillingPage = lazyPage(() => import("@/pages/superadmin/subscription/BillingPage").then((m) => ({ default: m.BillingPage })));
const AdminHome = lazyPage(() => import("@/pages/superadmin/subscription/AdminHome").then((m) => ({ default: m.AdminHome })));
const InstitutionWorkspace = lazyPage(() => import("@/pages/administration/InstitutionWorkspace").then((m) => ({ default: m.InstitutionWorkspace })));
const TrustIntegrationsWorkspace = lazyPage(() => import("@/pages/administration/TrustIntegrationsWorkspace").then((m) => ({ default: m.TrustIntegrationsWorkspace })));
const PeopleAccessWorkspace = lazyPage(() => import("@/pages/administration/people-access/PeopleAccessWorkspace").then((m) => ({ default: m.PeopleAccessWorkspace })));
const AuditLogsWorkspace = lazyPage(() => import("@/pages/administration/AuditLogsWorkspace").then((m) => ({ default: m.AuditLogsWorkspace })));
const OverridesWorkspace = lazyPage(() => import("@/pages/administration/OverridesWorkspace").then((m) => ({ default: m.OverridesWorkspace })));
const ImpersonationAuditPage = lazyPage(() => import("@/pages/campus/ImpersonationAudit").then((m) => ({ default: m.ImpersonationAudit })));
const BusinessServicesPage = lazyPage(() => import("@/pages/business-services"));
// 2026-09-27 release: Adaptive Math Pilot + Connected CBSE Workspace
const MathPilotPage = lazyPage(() => import("@/pages/student/math-pilot"));
const SchoolWorkspace = lazyPage(() => import("@/pages/school-workspace"));
const MathPilotTeacher = lazyPage(() => import("@/pages/instructor/math-pilot"));
const MathDiscovery = lazyPage(() => import("@/pages/math-discovery"));
// Restored routes lost in the dev-branch merge (pages existed unrouted)
const LearnWithSashaPage = lazyPage(() => import("@/pages/learn-with-sasha"));
const CodingStudioPage = lazyPage(() => import("@/pages/instructor/coding-studio"));
const CodePracticePage = lazyPage(() => import("@/pages/student/code-practice"));
const CodingWorkspacePage = lazyPage(() => import("@/pages/student/coding-workspace"));
const InstructorPayoutsPage = lazyPage(() => import("@/pages/instructor/payouts"));
const AdminPayoutsPage = lazyPage(() => import("@/pages/admin/payouts"));
const AdminAiProvidersPage = lazyPage(() => import("@/pages/admin/ai-providers"));
const CampusForInstitutionsPage = lazyPage(() => import("@/pages/campus-for-institutions"));
const CampusLoginPage = lazyPage(() => import("@/pages/auth/portal/CampusLoginPage"));
const CampusSignupPage = lazyPage(() => import("@/pages/auth/portal/CampusSignupPage"));
const LmsLoginPage = lazyPage(() => import("@/pages/auth/portal/LmsLoginPage"));
const LmsSignupPage = lazyPage(() => import("@/pages/auth/portal/LmsSignupPage"));
const SileosAuthGateway = lazyPage(() => import("@/pages/auth/portal/SileosAuthGateway"));
const HelpPage = lazyPage(() => import("@/pages/help"));
const AccessibilityPage = lazyPage(() => import("@/pages/accessibility"));
const LabWorkspace = lazyPage(() => import("@/pages/lab-workspace"));
const LabStudioPage = lazyPage(() => import("@/pages/instructor/lab-studio"));
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  QueryCache,
  MutationCache,
} from "@tanstack/react-query";
import { AuthProvider } from "@/hooks/use-auth";
import { CartProvider } from "@/contexts/CartContext";
import { ConfirmProvider } from "@/components/ui/confirm";
import {
  ProtectedRoute,
  StudentRoute,
} from "@/components/routing/protected-route";
import { CampusRoute } from "@/components/routing/campus-route";
import { RbacProtectedRoute } from "@/auth/rbac/ProtectedRoute"
import { ParentEntry } from "@/components/routing/ParentEntry"
// Phase 6 perf: the five role dashboards are lazy — non-active role
// dashboards never bloat the initial bundle.
const ExecutiveDashboard = lazyPage(() => import("@/pages/admin/ExecutiveDashboard"));
const FinanceDashboard = lazyPage(() => import("@/pages/campus/CampusRoleDashboard").then((m) => ({ default: m.FinanceDashboard })));
const HostelDashboard = lazyPage(() => import("@/pages/hostel/Dashboard").then((m) => ({ default: m.HostelDashboard })));
const TransportDashboard = lazyPage(() => import("@/pages/campus/TransportWorkspace").then((m) => ({ default: m.TransportDashboard })));
const StudentPortal = lazyPage(() => import("@/pages/campus/CampusRoleDashboard").then((m) => ({ default: m.StudentPortal })));
import { ProfileCompletionGuard } from "@/components/auth/ProfileCompletionGuard";
import { MainLayout } from "@/components/layout/main-layout";
import {
  StudentLayout,
  InstructorLayout,
  SpocLayout,
  AutoRoleLayout,
} from "@/components/dashboard/RoleLayouts";
import { AuthLayout } from "@/components/layout/auth-layout";
const LinkedInCallbackPage = lazyPage(() =>
  import("@/pages/auth/linkedin-callback").then((m) => ({
    default: m.LinkedInCallbackPage,
  })),
);
import { Toaster } from "react-hot-toast";
import ScrollToTop from "@/components/common/scroll-to-top";
import { AppErrorBoundary } from "@/components/common/AppErrorBoundary";
import { OutageGate } from "@/pages/status";
import { usePageViewTracker } from "@/hooks/use-page-view-tracker";

// Pages
const HomePage = lazyPage(() =>
  import("@/pages/Home").then((m) => ({ default: m.HomePage })),
);
const CoursesPage = lazyPage(() =>
  import("@/pages/courses").then((m) => ({ default: m.CoursesPage })),
);
const CourseDetailPage = lazyPage(() =>
  import("@/pages/course-detail").then((m) => ({
    default: m.CourseDetailPage,
  })),
);
const CategoriesPage = lazyPage(() =>
  import("@/pages/categories").then((m) => ({ default: m.CategoriesPage })),
);
const VerifyEmailPage = lazyPage(() =>
  import("@/pages/auth/verify-email").then((m) => ({
    default: m.VerifyEmailPage,
  })),
);
const ForgotPasswordPage = lazyPage(() =>
  import("@/pages/auth/forgot-password").then((m) => ({
    default: m.ForgotPasswordPage,
  })),
);
const ResetPasswordPage = lazyPage(() =>
  import("@/pages/auth/reset-password").then((m) => ({
    default: m.ResetPasswordPage,
  })),
);
const DashboardPage = lazyPage(() =>
  import("@/pages/dashboard").then((m) => ({ default: m.DashboardPage })),
);
const StudentAnalyticsPage = lazyPage(() =>
  import("@/pages/dashboard/analytics").then((m) => ({
    default: m.StudentAnalyticsPage,
  })),
);
const LeaderboardPage = lazyPage(() =>
  import("@/pages/leaderboard").then((m) => ({ default: m.LeaderboardPage })),
);
const GamePlayPage = lazyPage(() => import("@/pages/game-play"));
const MyCoursesPage = lazyPage(() =>
  import("@/pages/my-courses").then((m) => ({ default: m.MyCoursesPage })),
);
const WishlistPage = lazyPage(() =>
  import("@/pages/wishlist").then((m) => ({ default: m.WishlistPage })),
);
const CartPage = lazyPage(() =>
  import("@/pages/cart").then((m) => ({ default: m.CartPage })),
);
const CheckoutPage = lazyPage(() =>
  import("@/pages/checkout").then((m) => ({ default: m.CheckoutPage })),
);
const MembershipPage = lazyPage(() => import("@/pages/membership"));
const BundlesPage = lazyPage(() => import("@/pages/bundles"));
const BundleDetailPage = lazyPage(() => import("@/pages/bundle-detail"));
const ProfilePage = lazyPage(() =>
  import("@/pages/profile").then((m) => ({ default: m.ProfilePage })),
);
const SettingsPage = lazyPage(() =>
  import("@/pages/settings").then((m) => ({ default: m.SettingsPage })),
);
const CommunicationPreferencesPage = lazyPage(() =>
  import("@/pages/communication-preferences").then((m) => ({
    default: m.CommunicationPreferencesPage,
  })),
);
const AdminCommunicationsPage = lazyPage(() =>
  import("@/pages/admin/communications").then((m) => ({
    default: m.AdminCommunicationsPage,
  })),
);
const LessonPageRedesigned = lazyPage(() =>
  import("@/pages/lesson-redesigned").then((m) => ({
    default: m.LessonPageRedesigned,
  })),
);
const CertificatePage = lazyPage(() =>
  import("@/pages/certificate").then((m) => ({ default: m.CertificatePage })),
);
const QuizTaking = lazyPage(() => import("@/pages/quiz-taking"));
const AssignmentSubmission = lazyPage(
  () => import("@/pages/assignment-submission"),
);
const SearchPage = lazyPage(() =>
  import("@/pages/search").then((m) => ({ default: m.SearchPage })),
);
const AboutPage = lazyPage(() =>
  import("@/pages/About").then((m) => ({ default: m.AboutPage })),
);
const ContactPage = lazyPage(() =>
  import("@/pages/Contact").then((m) => ({ default: m.ContactPage })),
);
const Status503Preview = lazyPage(() =>
  import("@/pages/status-preview").then((m) => ({ default: m.Status503Preview })),
);
const Status404Preview = lazyPage(() =>
  import("@/pages/status-preview").then((m) => ({ default: m.Status404Preview })),
);
const ServerDownPage = lazyPage(() =>
  import("@/pages/server-down").then((m) => ({ default: m.ServerDownPage })),
);
const NotFoundPage = lazyPage(() =>
  import("@/pages/not-found").then((m) => ({ default: m.NotFoundPage })),
);
const VerifyCertificate = lazyPage(() => import("@/pages/verify-certificate"));
const VerifyReport = lazyPage(() => import("@/pages/verify-report"));
const DocumentDesignSystem = lazyPage(() => import("@/pages/design-system/documents"));
const BlogPage = lazyPage(() =>
  import("@/pages/blog").then((m) => ({ default: m.BlogPage })),
);
const BlogDetailPage = lazyPage(() =>
  import("@/pages/blog-detail").then((m) => ({ default: m.BlogDetailPage })),
);
const UtporulPage = lazyPage(() =>
  import("@/pages/category-utporul").then((m) => ({ default: m.UtporulPage })),
);
const MeiporulPage = lazyPage(() =>
  import("@/pages/category-meiporul").then((m) => ({
    default: m.MeiporulPage,
  })),
);
const MeiporulARPage = lazyPage(() =>
  import("@/pages/meiporul-ar").then((m) => ({ default: m.MeiporulARPage })),
);
const SeyappaduporulPage = lazyPage(() =>
  import("@/pages/category-seyappaduporul").then((m) => ({
    default: m.SeyappaduporulPage,
  })),
);
const RefundPolicyPage = lazyPage(() =>
  import("@/pages/refund-policy").then((m) => ({
    default: m.RefundPolicyPage,
  })),
);
const TermsPage = lazyPage(() =>
  import("@/pages/terms").then((m) => ({ default: m.TermsPage })),
);
const PrivacyPage = lazyPage(() =>
  import("@/pages/privacy").then((m) => ({ default: m.PrivacyPage })),
);
const ShippingPage = lazyPage(() =>
  import("@/pages/shipping").then((m) => ({ default: m.ShippingPage })),
);
const InstructorProfilePage = lazyPage(() =>
  import("@/pages/instructor-profile").then((m) => ({
    default: m.InstructorProfilePage,
  })),
);
const PublicProfilePage = lazyPage(() =>
  import("@/pages/public-profile").then((m) => ({
    default: m.PublicProfilePage,
  })),
);

// Instructor Pages
const InstructorBlogPage = lazyPage(() =>
  import("@/pages/instructor/blog").then((m) => ({
    default: m.InstructorBlogPage,
  })),
);
const BlogEditorPage = lazyPage(() =>
  import("@/pages/instructor/blog-editor").then((m) => ({
    default: m.BlogEditorPage,
  })),
);
const InstructorDashboard = lazyPage(() =>
  import("@/pages/instructor/dashboard").then((m) => ({
    default: m.InstructorDashboard,
  })),
);
const InstructorCourses = lazyPage(() =>
  import("@/pages/instructor/courses").then((m) => ({
    default: m.InstructorCourses,
  })),
);
const CourseStartPage = lazyPage(
  () => import("@/pages/instructor/course-start"),
);
const PastClassesPage = lazyPage(
  () => import("@/pages/instructor/past-classes"),
);
const MyGradesPage = lazyPage(() => import("@/pages/student/my-grades"));
const MyMasteryPage = lazyPage(() => import("@/pages/student/my-mastery"));
const LearningPlanPage = lazyPage(
  () => import("@/pages/student/learning-plan"),
);
const InterventionsPage = lazyPage(
  () => import("@/pages/instructor/interventions"),
);
const AssessmentStudio = lazyPage(
  () => import("@/pages/instructor/assessment-studio"),
);
const RecordingLessons = lazyPage(
  () => import("@/pages/instructor/recording-lessons"),
);
const ExamPapers = lazyPage(() => import("@/pages/exam-papers"));
const ExamPricing = lazyPage(() => import("@/pages/admin/exam-pricing"));
const CoursePackages = lazyPage(
  () => import("@/pages/instructor/course-packages"),
);
const OperationsCenter = lazyPage(() => import("@/pages/admin/operations"));
const RecordingLessonPage = lazyPage(() => import("@/pages/recording-lesson"));
const CourseCoveragePage = lazyPage(
  () => import("@/pages/instructor/course-coverage"),
);
const InsightsPage = lazyPage(() => import("@/pages/instructor/insights"));
const ParentDashboard = lazyPage(() => import("@/pages/parent/dashboard"));
const ParentPortalHome = lazyPage(() => import("@/pages/parent/portal/ParentPortalHome"));
const ParentAcademics = lazyPage(() => import("@/pages/parent/ParentAcademics"));
const ParentExams = lazyPage(() => import("@/pages/parent/ParentExams"));
const ParentFees = lazyPage(() => import("@/pages/parent/ParentFees"));
const ParentSafety = lazyPage(() => import("@/pages/parent/ParentSafety"));
const ParentCommunication = lazyPage(() => import("@/pages/parent/ParentCommunication"));
const ParentProfile = lazyPage(() => import("@/pages/parent/ParentProfile"));
const ParentDesk = lazyPage(() => import("@/pages/parent-desk/ParentDesk"));
const EditCourse = lazyPage(() =>
  import("@/pages/instructor/edit-course").then((m) => ({
    default: m.EditCourse,
  })),
);
const InstructorStudents = lazyPage(() =>
  import("@/pages/instructor/students").then((m) => ({
    default: m.InstructorStudents,
  })),
);
const InstructorAnalytics = lazyPage(() =>
  import("@/pages/instructor/analytics").then((m) => ({
    default: m.InstructorAnalytics,
  })),
);
const QuizBuilder = lazyPage(() => import("@/pages/instructor/quiz-builder"));
const AssignmentBuilder = lazyPage(
  () => import("@/pages/instructor/assignment-builder"),
);
const AssignmentGrading = lazyPage(
  () => import("@/pages/instructor/assignment-grading"),
);
const InstructorGradebookPage = lazyPage(
  () => import("@/pages/instructor/gradebook"),
);
const InstructorGradingQueuePage = lazyPage(
  () => import("@/pages/instructor/grading-queue"),
);
const InstructorGradingPickerPage = lazyPage(
  () => import("@/pages/instructor/grading"),
);
const InstructorLiveClassesPage = lazyPage(() =>
  import("@/pages/instructor/live-classes").then((m) => ({
    default: m.InstructorLiveClassesPage,
  })),
);
const InstructorLiveClassNewPage = lazyPage(() =>
  import("@/pages/instructor/live-class-new").then((m) => ({
    default: m.InstructorLiveClassNewPage,
  })),
);
const InstructorLiveClassConsolePage = lazyPage(() =>
  import("@/pages/instructor/live-class-console").then((m) => ({
    default: m.InstructorLiveClassConsolePage,
  })),
);
const InstructorLiveClassReportPage = lazyPage(() =>
  import("@/pages/instructor/live-class-report").then((m) => ({
    default: m.InstructorLiveClassReportPage,
  })),
);
const InstructorCertificateDesignerPage = lazyPage(
  () => import("@/pages/instructor/certificate-designer"),
);
const InstructorGamesPage = lazyPage(() => import("@/pages/instructor/games"));
const InstructorThreeDTasksPage = lazyPage(
  () => import("@/pages/instructor/three-d-tasks"),
);
const ReviewQueuePage = lazyPage(
  () => import("@/pages/instructor/review-queue"),
);
const InstructorH5PLibraryPage = lazyPage(
  () => import("@/pages/instructor/h5p-library"),
);
const LibraryPage = lazyPage(() => import("@/pages/library"));
const LibraryDetailPage = lazyPage(() => import("@/pages/library-detail"));
const MyLibraryPage = lazyPage(() => import("@/pages/my-library"));
const My3DModelsPage = lazyPage(() => import("@/pages/my-3d-models"));
const InstructorEbooksPage = lazyPage(
  () => import("@/pages/instructor/ebooks"),
);
const GameBuilderPage = lazyPage(
  () => import("@/pages/instructor/game-builder"),
);

// Student Pages
const StudentBlogCreate = lazyPage(() =>
  import("@/pages/student/blog-create").then((m) => ({
    default: m.StudentBlogCreate,
  })),
);
const StudentLiveClassesPage = lazyPage(() =>
  import("@/pages/student/live-classes").then((m) => ({
    default: m.StudentLiveClassesPage,
  })),
);
const StudentLiveClassJoinPage = lazyPage(() =>
  import("@/pages/student/live-class-join").then((m) => ({
    default: m.StudentLiveClassJoinPage,
  })),
);
const StudentLiveClassRecordingPage = lazyPage(() =>
  import("@/pages/student/live-class-recording").then((m) => ({
    default: m.StudentLiveClassRecordingPage,
  })),
);

// Admin Pages
import { AdminLayout } from "@/components/layout/admin/admin-layout";
import { SuperAdminLayout } from "@/components/layout/admin/superadmin-layout";
const AdminDashboard = lazyPage(() =>
  import("@/pages/admin/dashboard").then((m) => ({
    default: m.AdminDashboard,
  })),
);
const AdminCourses = lazyPage(() =>
  import("@/pages/admin/courses").then((m) => ({ default: m.AdminCourses })),
);
const AdminStudentActivity = lazyPage(() =>
  import("@/pages/admin/student-activity").then((m) => ({
    default: m.AdminStudentActivity,
  })),
);
const AdminCourseReviews = lazyPage(() =>
  import("@/pages/admin/reviews").then((m) => ({
    default: m.AdminCourseReviews,
  })),
);
const AdminNewCourse = lazyPage(() =>
  import("@/pages/admin/new-course").then((m) => ({
    default: m.AdminNewCourse,
  })),
);
const AdminStudents = lazyPage(() =>
  import("@/pages/admin/students").then((m) => ({ default: m.AdminStudents })),
);
const AdminApprovals = lazyPage(() =>
  import("@/pages/admin/approvals").then((m) => ({
    default: m.AdminApprovals,
  })),
);
const AdminInstructors = lazyPage(() =>
  import("@/pages/admin/instructors").then((m) => ({
    default: m.AdminInstructors,
  })),
);
const AdminManage = lazyPage(() =>
  import("@/pages/admin/manage").then((m) => ({ default: m.AdminManage })),
);
const AdminEnrollments = lazyPage(() =>
  import("@/pages/admin/enrollments").then((m) => ({
    default: m.AdminEnrollments,
  })),
);
const AdminCategories = lazyPage(() =>
  import("@/pages/admin/categories").then((m) => ({
    default: m.AdminCategories,
  })),
);
const AdminTags = lazyPage(() =>
  import("@/pages/admin/tags").then((m) => ({ default: m.AdminTags })),
);
const AdminAnalytics = lazyPage(() =>
  import("@/pages/admin/analytics").then((m) => ({
    default: m.AdminAnalytics,
  })),
);
const AdminOrders = lazyPage(() =>
  import("@/pages/admin/orders").then((m) => ({ default: m.AdminOrders })),
);
const AdminLessons = lazyPage(() =>
  import("@/pages/admin/lessons").then((m) => ({ default: m.AdminLessons })),
);
const AdminQuizzes = lazyPage(() =>
  import("@/pages/admin/quizzes").then((m) => ({ default: m.AdminQuizzes })),
);
const AdminCertificates = lazyPage(() =>
  import("@/pages/admin/certificates").then((m) => ({
    default: m.AdminCertificates,
  })),
);
const AdminSettings = lazyPage(() =>
  import("@/pages/admin/settings").then((m) => ({ default: m.AdminSettings })),
);
const CouponsPage = lazyPage(() =>
  import("@/pages/admin/coupons").then((m) => ({ default: m.CouponsPage })),
);
const MembershipsPage = lazyPage(() =>
  import("@/pages/admin/memberships").then((m) => ({
    default: m.MembershipsPage,
  })),
);
const AdminBundlesPage = lazyPage(() =>
  import("@/pages/admin/bundles").then((m) => ({ default: m.BundlesPage })),
);
const AdminContentLibrariesPage = lazyPage(() =>
  import("@/pages/admin/content-libraries").then((m) => ({
    default: m.AdminContentLibrariesPage,
  })),
);
const AdminCompanyInvoicesPage = lazyPage(() =>
  import("@/pages/admin/company-invoices").then((m) => ({
    default: m.CompanyInvoicesPage,
  })),
);
const AdminBlogs = lazyPage(() =>
  import("@/pages/admin/blogs").then((m) => ({ default: m.AdminBlogs })),
);
const AdminHallOfFame = lazyPage(() =>
  import("@/pages/admin/hall-of-fame").then((m) => ({
    default: m.AdminHallOfFame,
  })),
);
const AdminBlogTemplates = lazyPage(() =>
  import("@/pages/admin/blog-templates").then((m) => ({
    default: m.AdminBlogTemplates,
  })),
);
const AdminInternships = lazyPage(() =>
  import("@/pages/admin/internships").then((m) => ({
    default: m.AdminInternships,
  })),
);
const AdminInternshipRequests = lazyPage(() =>
  import("@/pages/admin/internship-requests").then((m) => ({
    default: m.AdminInternshipRequests,
  })),
);
const AdminColleges = lazyPage(() =>
  import("@/pages/admin/colleges").then((m) => ({ default: m.AdminColleges })),
);
const AdminCohorts = lazyPage(() =>
  import("@/pages/admin/cohorts").then((m) => ({ default: m.AdminCohorts })),
);
const AdminSpocs = lazyPage(() =>
  import("@/pages/admin/spocs").then((m) => ({ default: m.AdminSpocs })),
);

// SPOC Pages
const SpocDashboard = lazyPage(() =>
  import("@/pages/spoc/dashboard").then((m) => ({ default: m.SpocDashboard })),
);
const SpocCohortDetail = lazyPage(() =>
  import("@/pages/spoc/cohort").then((m) => ({ default: m.SpocCohortDetail })),
);
const SpocInternshipDetail = lazyPage(() =>
  import("@/pages/spoc/internship").then((m) => ({
    default: m.SpocInternshipDetail,
  })),
);
const SpocBlogPage = lazyPage(() =>
  import("@/pages/spoc/blog").then((m) => ({ default: m.SpocBlogPage })),
);
const SpocProfilePage = lazyPage(() =>
  import("@/pages/spoc/profile").then((m) => ({ default: m.SpocProfilePage })),
);

// Internship Pages (public)
const InternshipsPage = lazyPage(() =>
  import("@/pages/internships").then((m) => ({ default: m.InternshipsPage })),
);
const InternshipDetailPage = lazyPage(() =>
  import("@/pages/internship-detail").then((m) => ({
    default: m.InternshipDetailPage,
  })),
);

// Candidate / Internship profile (SS2)
const InternshipProfilePage = lazyPage(() =>
  import("@/pages/dashboard/internship-profile").then((m) => ({
    default: m.InternshipProfilePage,
  })),
);
const MyVouchersPage = lazyPage(() =>
  import("@/pages/dashboard/my-vouchers").then((m) => ({
    default: m.MyVouchersPage,
  })),
);
const MyInternshipsPage = lazyPage(() =>
  import("@/pages/dashboard/my-internships").then((m) => ({
    default: m.MyInternshipsPage,
  })),
);
const MyInternshipDetailPage = lazyPage(() =>
  import("@/pages/dashboard/my-internship-detail").then((m) => ({
    default: m.MyInternshipDetailPage,
  })),
);

// SS3 — Company portal + marketplace
const ForCompaniesPage = lazyPage(() =>
  import("@/pages/for-companies").then((m) => ({
    default: m.ForCompaniesPage,
  })),
);
const ForCompaniesSignupPage = lazyPage(() =>
  import("@/pages/for-companies/signup").then((m) => ({
    default: m.ForCompaniesSignupPage,
  })),
);
const CompanyDashboardPage = lazyPage(() =>
  import("@/pages/company/dashboard").then((m) => ({
    default: m.CompanyDashboardPage,
  })),
);
const InternshipInboxPage = lazyPage(() =>
  import("@/pages/dashboard/internship-inbox").then((m) => ({
    default: m.InternshipInboxPage,
  })),
);
const StudentMessagesPage = lazyPage(() =>
  import("@/pages/dashboard/messages").then((m) => ({
    default: m.StudentMessagesPage,
  })),
);
const AdminCompaniesPage = lazyPage(() =>
  import("@/pages/admin/companies").then((m) => ({
    default: m.AdminCompaniesPage,
  })),
);
const AdminMessagesPage = lazyPage(() =>
  import("@/pages/admin/messages").then((m) => ({
    default: m.AdminMessagesPage,
  })),
);
const SuperadminHome = lazyPage(() => import("@/pages/superadmin/command/SuperadminHome").then((m) => ({ default: m.SuperadminHome })));
const SuperAdminDashboard = lazyPage(() =>
  import("@/pages/superadmin/dashboard").then((m) => ({
    default: m.SuperAdminDashboard,
  })),
);
const SuperAdminStudents = lazyPage(() =>
  import("@/pages/superadmin/students").then((m) => ({
    default: m.SuperAdminStudents,
  })),
);
const SuperAdminInstructors = lazyPage(() =>
  import("@/pages/superadmin/instructors").then((m) => ({
    default: m.SuperAdminInstructors,
  })),
);
const SuperAdminAdmins = lazyPage(() =>
  import("@/pages/superadmin/admins").then((m) => ({
    default: m.SuperAdminAdmins,
  })),
);
const SuperAdminAudit = lazyPage(() =>
  import("@/pages/superadmin/audit").then((m) => ({
    default: m.SuperAdminAudit,
  })),
);
const HallOfFamePage = lazyPage(() =>
  import("@/pages/hall-of-fame").then((m) => ({ default: m.HallOfFamePage })),
);

// Import global styles
import "@/styles/globals.css";

// Create a client for React Query
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 1,
    },
  },
  queryCache: new QueryCache({
    onError: (error, query) => {
      // Log query errors with context (queryKey) for debugging
      console.error("Query error:", {
        queryKey: query.queryKey,
        error,
      });
    },
  }),
  mutationCache: new MutationCache({
    onError: (error, variables) => {
      // Log mutation errors with context for debugging
      console.error("Mutation error:", {
        variables,
        error,
      });
    },
  }),
});

function PageViewTracker() {
  usePageViewTracker();
  return null;
}

// Guard for /company/dashboard. Allows the company role + company_manager,
// AND allows admin when the mock "view as company" flag is set in
// sessionStorage. Anything else falls back to the standard ProtectedRoute
// 403 screen.
function CompanyDashboardGuard({ children }: { children: React.ReactNode }) {
  const isImpersonating =
    typeof window !== "undefined" &&
    !!sessionStorage.getItem("mock_view_as_company");
  return (
    <ProtectedRoute requiredRole={isImpersonating ? "admin" : "company"}>
      {children}
    </ProtectedRoute>
  );
}

// Guard for /spoc routes. Allows the spoc role,
// AND allows admin when the mock "view as spoc" flag is set in
// sessionStorage. Anything else falls back to the standard ProtectedRoute
// 403 screen.
function SpocDashboardGuard({ children }: { children: React.ReactNode }) {
  const isImpersonating =
    typeof window !== "undefined" &&
    !!sessionStorage.getItem("mock_view_as_spoc");
  return (
    <ProtectedRoute requiredRole={isImpersonating ? "admin" : "spoc"}>
      {children}
    </ProtectedRoute>
  );
}

/**
 * Scopes the error boundary to the active route, so a page that throws during
 * render shows a recoverable fallback instead of blanking the whole app — and
 * navigating elsewhere clears it.
 */
function RouteErrorBoundary({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  return <AppErrorBoundary resetKey={location.pathname}>{children}</AppErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppErrorBoundary>
        <OutageGate healthEndpoint="/health">
        <Router>
          <ProductSessionSync onSwitch={() => queryClient.clear()}>
          <AuthProvider>
            <StudentLiveProvider><CartProvider>
              <ConfirmProvider>
                <ProfileCompletionGuard>
                  <div className="App">
                    <AstraRouteTheme />
                    <ScrollToTop />
                    <PageViewTracker />
                    <PermissionSync />
                    <RouteErrorBoundary>
                      <Routes>
                        {/* Auth Routes - No Layout */}
                        <Route
                          path="/campus"
                          element={
                            <MainLayout>
                              <CampusForInstitutionsPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/accessibility"
                          element={
                            <MainLayout>
                              <AccessibilityPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/help"
                          element={
                            <MainLayout>
                              <HelpPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/labs"
                          element={
                            <MainLayout>
                              <LabsPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/labs/:slug"
                          element={
                            <MainLayout>
                              <LabWorkspace />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/instructor/lab-studio"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <LabStudioPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/lab-studio"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <LabStudioPage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/auth/linkedin/callback"
                          element={<LinkedInCallbackPage />}
                        />
                        <Route path="/login" element={<SileosAuthGateway />} />
                        <Route path="/campus/login" element={<Navigate to="/login/campus" replace />} />
                        <Route path="/register" element={<Navigate to="/signup/lms" replace />} />
                        <Route
                          path="/login/campus"
                          element={
                            <AuthLayout>
                              <CampusLoginPage />
                            </AuthLayout>
                          }
                        />
                        <Route
                          path="/login/campus/:slug"
                          element={
                            <AuthLayout>
                              <CampusLoginPage />
                            </AuthLayout>
                          }
                        />
                        <Route
                          path="/signup/campus"
                          element={
                            <AuthLayout>
                              <CampusSignupPage />
                            </AuthLayout>
                          }
                        />
                        <Route
                          path="/login/lms"
                          element={
                            <AuthLayout>
                              <LmsLoginPage />
                            </AuthLayout>
                          }
                        />
                        <Route
                          path="/signup/lms"
                          element={
                            <AuthLayout>
                              <LmsSignupPage />
                            </AuthLayout>
                          }
                        />
                        <Route
                          path="/verify-email"
                          element={
                            <AuthLayout>
                              <VerifyEmailPage />
                            </AuthLayout>
                          }
                        />
                        <Route
                          path="/forgot-password"
                          element={
                            <AuthLayout>
                              <ForgotPasswordPage />
                            </AuthLayout>
                          }
                        />
                        <Route
                          path="/reset-password"
                          element={
                            <AuthLayout>
                              <ResetPasswordPage />
                            </AuthLayout>
                          }
                        />

                        {/* Public Routes - With Main Layout */}
                        <Route
                          path="/"
                          element={
                            <HomeEntry>
                              <MainLayout>
                                <HomePage />
                              </MainLayout>
                            </HomeEntry>
                          }
                        />
                        <Route
                          path="/hall-of-fame"
                          element={
                            <MainLayout>
                              <HallOfFamePage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/courses"
                          element={
                            <MainLayout>
                              <CoursesPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/courses/:id"
                          element={
                            <MainLayout>
                              <CourseDetailPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/categories"
                          element={
                            <MainLayout>
                              <CategoriesPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/membership"
                          element={
                            <MainLayout>
                              <MembershipPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/bundles"
                          element={
                            <MainLayout>
                              <BundlesPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/bundles/:slug"
                          element={
                            <MainLayout>
                              <BundleDetailPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/search"
                          element={
                            <MainLayout>
                              <SearchPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/about"
                          element={
                            <MainLayout>
                              <AboutPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/contact"
                          element={
                            <MainLayout>
                              <ContactPage />
                            </MainLayout>
                          }
                        />
                        <Route path="/verify/:reportId" element={<VerifyReport />} />
                        <Route
                          path="/design-system/documents"
                          element={
                            <ProtectedRoute allowCampus>
                              <DocumentDesignSystem />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/verify-certificate"
                          element={
                            <MainLayout>
                              <VerifyCertificate />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/verify-certificate/:certificateId"
                          element={
                            <MainLayout>
                              <VerifyCertificate />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/blog"
                          element={
                            <MainLayout>
                              <BlogPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/blog/:slug"
                          element={
                            <MainLayout>
                              <BlogDetailPage />
                            </MainLayout>
                          }
                        />

                        {/* Category Pages */}
                        <Route
                          path="/utporul"
                          element={
                            <MainLayout>
                              <UtporulPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/meiporul"
                          element={
                            <MainLayout>
                              <MeiporulPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/seyappaduporul"
                          element={
                            <MainLayout>
                              <SeyappaduporulPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/courses/utporul"
                          element={
                            <MainLayout>
                              <UtporulPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/meiporul-ar"
                          element={
                            <MainLayout>
                              <MeiporulARPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/courses/meiporul"
                          element={
                            <MainLayout>
                              <MeiporulPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/courses/seyappaduporul"
                          element={
                            <MainLayout>
                              <SeyappaduporulPage />
                            </MainLayout>
                          }
                        />

                        {/* Policy Pages */}
                        <Route
                          path="/refund-policy"
                          element={
                            <MainLayout>
                              <RefundPolicyPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/terms"
                          element={
                            <MainLayout>
                              <TermsPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/privacy"
                          element={
                            <MainLayout>
                              <PrivacyPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/shipping"
                          element={
                            <MainLayout>
                              <ShippingPage />
                            </MainLayout>
                          }
                        />

                        {/* Public Instructor Profile */}
                        <Route
                          path="/instructor/:id"
                          element={
                            <MainLayout>
                              <InstructorProfilePage />
                            </MainLayout>
                          }
                        />

                        {/* Public, read-only user profile (shareable). Separate from the
                  protected /profile route so it opens for anyone. */}
                        <Route
                          path="/u/:username"
                          element={
                            <MainLayout>
                              <PublicProfilePage />
                            </MainLayout>
                          }
                        />

                        {/* Public Internships */}
                        <Route
                          path="/internships"
                          element={
                            <MainLayout>
                              <InternshipsPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/internships/:slug"
                          element={
                            <MainLayout>
                              <InternshipDetailPage />
                            </MainLayout>
                          }
                        />

                        {/* Protected Student Routes — wrapped in StudentLayout (sidebar + workspace) */}
                        <Route
                          path="/dashboard"
                          element={
                            <ProtectedRoute>
                              <StudentRoute>
                                <StudentLayout>
                                  <DashboardPage />
                                </StudentLayout>
                              </StudentRoute>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/dashboard/analytics"
                          element={
                            <ProtectedRoute>
                              <StudentRoute>
                                <StudentLayout>
                                  <StudentAnalyticsPage />
                                </StudentLayout>
                              </StudentRoute>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/leaderboard"
                          element={
                            <ProtectedRoute>
                              <StudentLayout>
                                <LeaderboardPage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/games/:id/play"
                          element={
                            <ProtectedRoute>
                              <StudentLayout>
                                <GamePlayPage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/my-courses"
                          element={
                            <ProtectedRoute>
                              <StudentLayout>
                                <MyCoursesPage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/wishlist"
                          element={
                            <ProtectedRoute>
                              <StudentLayout>
                                <WishlistPage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/student/blog/create"
                          element={
                            <ProtectedRoute requiredRole="student">
                              <StudentLayout>
                                <StudentBlogCreate />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/student/blog/create/:id"
                          element={
                            <ProtectedRoute requiredRole="student">
                              <StudentLayout>
                                <StudentBlogCreate />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/student/live-classes"
                          element={
                            <ProtectedRoute requiredRole="student">
                              <StudentLayout>
                                <StudentLiveClassesPage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/student/live-classes/:id/join"
                          element={
                            <ProtectedRoute requiredRole="student">
                              <StudentLayout>
                                <StudentLiveClassJoinPage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/student/live-classes/:id/recording"
                          element={
                            <ProtectedRoute requiredRole="student">
                              <StudentLayout>
                                <StudentLiveClassRecordingPage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        {/* Cart + checkout stay on the public marketing layout — buying flow comes from listing pages. */}
                        <Route
                          path="/cart"
                          element={
                            <MainLayout>
                              <CartPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/checkout"
                          element={
                            <ProtectedRoute>
                              <MainLayout>
                                <CheckoutPage />
                              </MainLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/checkout/:courseId"
                          element={
                            <ProtectedRoute>
                              <MainLayout>
                                <CheckoutPage />
                              </MainLayout>
                            </ProtectedRoute>
                          }
                        />
                        {/* /profile and /settings are shared across roles — use AutoRoleLayout
                  so an instructor sees the instructor sidebar, etc. */}
                        <Route
                          path="/exam-papers"
                          element={
                            <ProtectedRoute>
                              <AutoRoleLayout>
                                <ExamPapers />
                              </AutoRoleLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/exam-pricing"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <ExamPricing />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/profile"
                          element={
                            <ProtectedRoute allowCampus>
                              <ProfileEntry>
                                <ProfilePage />
                              </ProfileEntry>
                            </ProtectedRoute>
                          }
                        />
                        {/* Phase 3: Finance / Hostel / Transport workspaces.
                           CampusRoute bounces LMS roles; RbacProtectedRoute
                           enforces the module permission per page. */}
                        <Route path="/services/finance" element={<Navigate to="/finance/dashboard" replace />} />
                        <Route path="/services/hostel" element={<Navigate to="/hostel/dashboard" replace />} />
                        <Route path="/services/transport" element={<Navigate to="/transport/dashboard" replace />} />
                        <Route path="/finance" element={<Navigate to="/finance/dashboard" replace />} />
                        <Route path="/finance/collection" element={<CampusRoute><RbacProtectedRoute requiredPermission="finance.fees.collect"><FinanceCollection /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/finance/invoices" element={<CampusRoute><RbacProtectedRoute requiredPermission="finance.invoices.view"><FinanceInvoices /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/finance/dues" element={<CampusRoute><RbacProtectedRoute requiredPermission="finance.dues.view"><FinanceDues /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/finance/scholarships" element={<CampusRoute><RbacProtectedRoute requiredPermission="finance.scholarships.view"><FinanceScholarships /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/finance/expenses" element={<CampusRoute><RbacProtectedRoute requiredPermission="finance.expenses.view"><FinanceExpenses /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/finance/reports" element={<CampusRoute><RbacProtectedRoute requiredPermission="finance.reports.export"><FinanceReports /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/hostel" element={<Navigate to="/hostel/dashboard" replace />} />
                        <Route path="/hostel/buildings-rooms" element={<CampusRoute><RbacProtectedRoute requiredPermission="hostel.blocks.view"><HostelBuildingsRooms /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/hostel/allocation" element={<CampusRoute><RbacProtectedRoute requiredPermission="hostel.rooms.allocate"><HostelAllocation /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/hostel/residents" element={<CampusRoute><RbacProtectedRoute requiredPermission="hostel.residents.view"><HostelResidents /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/hostel/roll-call" element={<CampusRoute><RbacProtectedRoute requiredPermission="hostel.rollcall.view"><HostelRollCall /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/hostel/gate-passes" element={<CampusRoute><RbacProtectedRoute requiredPermission="hostel.gatepass.view"><HostelGatePasses /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/hostel/mess" element={<CampusRoute><RbacProtectedRoute requiredPermission="hostel.mess.view"><HostelMess /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/hostel/complaints" element={<CampusRoute><RbacProtectedRoute requiredPermission="hostel.complaints.view"><HostelComplaints /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/transport" element={<Navigate to="/transport/dashboard" replace />} />
                        <Route path="/transport/routes" element={<CampusRoute><RbacProtectedRoute requiredPermission="transport.routes.view"><TransportRoutesPage /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/transport/vehicles" element={<CampusRoute><RbacProtectedRoute requiredPermission="transport.vehicles.view"><TransportVehicles /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/transport/drivers" element={<CampusRoute><RbacProtectedRoute requiredPermission="transport.drivers.view"><TransportDrivers /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/transport/allocation" element={<CampusRoute><RbacProtectedRoute requiredPermission="transport.assignments.view"><TransportAllocation /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/transport/trip-logs" element={<CampusRoute><RbacProtectedRoute requiredPermission="transport.trips.view"><TransportTripLogs /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/transport/maintenance" element={<CampusRoute><RbacProtectedRoute requiredPermission="transport.maintenance.view"><TransportMaintenance /></RbacProtectedRoute></CampusRoute>} />
                        {/* Phase 5: academic workspaces + portals. */}
                        <Route path="/academics/academics" element={<Navigate to="/academics/calendar" replace />} />
                        <Route path="/courses" element={<Navigate to="/courses/dashboard" replace />} />
                        <Route path="/courses/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="courses.courses.view"><CoursesDashboard /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/courses/catalog" element={<CampusRoute><RbacProtectedRoute requiredPermission="courses.catalog.view"><CoursesCatalog /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/courses/syllabus" element={<CampusRoute><RbacProtectedRoute requiredPermission="courses.syllabus.view"><CoursesSyllabus /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/courses/faculty" element={<CampusRoute><RbacProtectedRoute requiredPermission="courses.faculty.view"><CoursesFacultyMapping /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/courses/materials" element={<CampusRoute><RbacProtectedRoute requiredPermission="courses.materials.view"><CoursesMaterials /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/courses/credits" element={<CampusRoute><RbacProtectedRoute requiredPermission="courses.credits.view"><CoursesCreditsPrerequisites /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/academics" element={<Navigate to="/academics/dashboard" replace />} />
                        <Route path="/academics/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="academics.timetable.view"><TeacherRedirect to="/teacher/academics"><AcademicsDashboard /></TeacherRedirect></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/academics/calendar" element={<CampusRoute><RbacProtectedRoute requiredPermission="academics.calendar.view"><AcademicsCalendar /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/academics/timetables" element={<CampusRoute><RbacProtectedRoute requiredPermission="academics.timetable.manage"><AcademicsTimetables /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/academics/attendance-logs" element={<CampusRoute><RbacProtectedRoute requiredPermission="academics.attendance_logs.view"><AcademicsAttendanceLogs /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/academics/session-logs" element={<CampusRoute><RbacProtectedRoute requiredPermission="academics.sessions.view"><AcademicsSessionLogs /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/academics/departments" element={<CampusRoute><RbacProtectedRoute requiredPermission="academics.departments.view"><AcademicsDepartments /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/exams" element={<Navigate to="/exams/dashboard" replace />} />
                        <Route path="/exams/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="exams.schedule.view"><ExamsDashboard /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/exams/schedules-seating" element={<CampusRoute><RbacProtectedRoute requiredPermission="exams.seating.view"><ExamsSchedulesSeating /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/exams/hall-tickets" element={<CampusRoute><RbacProtectedRoute requiredPermission="exams.invigilation.view"><ExamsHallTicketsInvigilation /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/exams/marks-grading" element={<CampusRoute><RbacProtectedRoute requiredPermission="exams.marks.view"><ExamsMarksGrading /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/exams/results-report-cards" element={<CampusRoute><RbacProtectedRoute requiredPermission="exams.results.view"><ExamsResultsReportCards /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/exams/re-evaluation" element={<CampusRoute><RbacProtectedRoute requiredPermission="exams.reevaluation.view"><ExamsReevaluation /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/progress" element={<Navigate to="/progress/dashboard" replace />} />
                        <Route path="/progress/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="progress.progress.view"><ProgressDashboard /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/progress/analytics" element={<CampusRoute><RbacProtectedRoute requiredPermission="progress.analytics.view"><ProgressAnalytics /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/progress/growth" element={<CampusRoute><RbacProtectedRoute requiredPermission="progress.growth.view"><ProgressGrowth /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/progress/at-risk" element={<CampusRoute><RbacProtectedRoute requiredPermission="progress.atrisk.view"><ProgressAtRisk /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/progress/outcome-tracking" element={<CampusRoute><RbacProtectedRoute requiredPermission="progress.outcomes.view"><ProgressOutcomeTracking /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/progress/reports" element={<CampusRoute><RbacProtectedRoute requiredPermission="progress.reports.view"><ProgressReports /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/teacher" element={<Navigate to="/teacher/dashboard" replace />} />
                        <Route path="/teacher/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="academics.timetable.view"><TeacherDashboard /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/teacher/academics" element={<CampusRoute><RbacProtectedRoute requiredPermission="academics.attendance.mark"><TeacherAcademics /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/teacher/courses" element={<CampusRoute><RbacProtectedRoute requiredPermission="courses.courses.view"><TeacherCourses /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/teacher/batches" element={<CampusRoute><RbacProtectedRoute requiredPermission="batches.students.view"><TeacherBatches /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/teacher/exams" element={<CampusRoute><RbacProtectedRoute requiredPermission="exams.marks.enter"><TeacherExams /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/teacher/progress" element={<CampusRoute><RbacProtectedRoute requiredPermission="progress.mentees.view"><TeacherProgress /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/teacher/resources" element={<CampusRoute><RbacProtectedRoute requiredPermission="resources.bookings.view"><TeacherResources /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/teacher/profile" element={<CampusRoute><RbacProtectedRoute requiredPermission="staff.leave.view"><TeacherProfile /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/guardian-desk" element={<CampusRoute><RbacProtectedRoute requiredPermission="parent.desk.view"><ParentDesk /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/student" element={<Navigate to="/student/dashboard" replace />} />
                        <Route path="/student/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="academics.timetable.view"><StudentDashboard /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/student/academics" element={<CampusRoute><RbacProtectedRoute requiredPermission="academics.timetable.view"><StudentAcademics /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/student/courses" element={<CampusRoute><RbacProtectedRoute requiredPermission="courses.courses.view"><StudentCourses /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/student/exams" element={<CampusRoute><RbacProtectedRoute requiredPermission="exams.schedule.view"><StudentExams /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/student/progress" element={<CampusRoute><RbacProtectedRoute requiredPermission="progress.growth.view"><StudentProgress /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/student/fees" element={<CampusRoute><RbacProtectedRoute requiredPermission="finance.fees.view"><StudentFees /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/student/requests" element={<CampusRoute><RbacProtectedRoute requiredPermission="services.requests.view"><StudentRequests /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/parent/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="parent.portal.view"><ParentPortalHome /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/parent/academics" element={<CampusRoute><RbacProtectedRoute requiredPermission="parent.portal.view"><ParentAcademics /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/parent/exams" element={<CampusRoute><RbacProtectedRoute requiredPermission="parent.portal.view"><ParentExams /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/parent/fees" element={<CampusRoute><RbacProtectedRoute requiredPermission="parent.portal.view"><ParentFees /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/parent/safety" element={<CampusRoute><RbacProtectedRoute requiredPermission="parent.portal.view"><ParentSafety /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/parent/communication" element={<CampusRoute><RbacProtectedRoute requiredPermission="parent.portal.view"><ParentCommunication /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/parent/profile" element={<CampusRoute><RbacProtectedRoute requiredPermission="parent.portal.view"><ParentProfile /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/student/profile" element={<CampusRoute><RbacProtectedRoute requiredPermission="profile.view.view"><StudentProfile /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/student/services" element={<CampusRoute><RbacProtectedRoute requiredPermission="hostel.gatepass.view"><StudentServices /></RbacProtectedRoute></CampusRoute>} />
                        {/* Phase 4: admin core workspaces. */}
                        <Route path="/admissions" element={<Navigate to="/admissions/dashboard" replace />} />
                        <Route path="/admissions/desk" element={<CampusRoute><RbacProtectedRoute requiredPermission="admissions.applications.view"><AdmissionsDesk /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/academics/desk" element={<CampusRoute><RbacProtectedRoute requiredPermission="academics.timetable.manage"><AcademicsDesk /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/exams/desk" element={<CampusRoute><RbacProtectedRoute requiredPermission="exams.schedule.manage"><ExamsDesk /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/approvals/desk" element={<CampusRoute><RbacProtectedRoute requiredPermission="administration.campussettings.view"><ApprovalsDesk /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/resources/desk" element={<CampusRoute><RbacProtectedRoute requiredPermission="resources.bookings.manage"><ResourcesDesk /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/administration/desk" element={<CampusRoute><RbacProtectedRoute requiredPermission="administration.campussettings.view"><SettingsDesk /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/admissions/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="admissions.applications.view"><AdmissionsDashboard /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/admissions/inquiries" element={<CampusRoute><RbacProtectedRoute requiredPermission="admissions.inquiries.view"><AdmissionsInquiries /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/admissions/applications" element={<CampusRoute><RbacProtectedRoute requiredPermission="admissions.applications.view"><AdmissionsApplications /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/admissions/interviews" element={<CampusRoute><RbacProtectedRoute requiredPermission="admissions.interviews.view"><AdmissionsInterviews /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/admissions/enrollment" element={<CampusRoute><RbacProtectedRoute requiredPermission="admissions.enrollment.view"><AdmissionsEnrollment /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/admissions/settings" element={<CampusRoute><RbacProtectedRoute requiredPermission="admissions.settings.view"><AdmissionsSettings /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/people" element={<Navigate to="/people/dashboard" replace />} />
                        <Route path="/people/people" element={<Navigate to="/people/directory" replace />} />
                        <Route path="/people/desk" element={<CampusRoute><RbacProtectedRoute requiredPermission="people.members.view"><PeopleDesk /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/people/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="people.members.view"><PeopleDashboard /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/people/directory" element={<CampusRoute><RbacProtectedRoute requiredPermission="people.members.view"><PeopleDirectory /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/people/attendance-conduct" element={<CampusRoute><RbacProtectedRoute requiredPermission="people.conduct.view"><PeopleAttendanceConduct /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/people/documents" element={<CampusRoute><RbacProtectedRoute requiredPermission="people.documents.view"><PeopleDocuments /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/people/guardians" element={<CampusRoute><RbacProtectedRoute requiredPermission="people.guardians.view"><PeopleGuardians /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/people/transfers-alumni" element={<CampusRoute><RbacProtectedRoute requiredPermission="people.transfers.view"><PeopleTransfersAlumni /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/batches" element={<Navigate to="/batches/dashboard" replace />} />
                        <Route path="/batches/desk" element={<CampusRoute><RbacProtectedRoute requiredPermission="batches.batches.view"><BatchesDesk /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/batches/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="batches.batches.view"><BatchesDashboardPage /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/batches/active" element={<CampusRoute><RbacProtectedRoute requiredPermission="batches.batches.view"><BatchesActive /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/batches/allocation" element={<CampusRoute><RbacProtectedRoute requiredPermission="batches.students.assign"><BatchesAllocation /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/batches/mentors" element={<CampusRoute><RbacProtectedRoute requiredPermission="batches.mentors.view"><BatchesMentors /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/batches/sectioning" element={<CampusRoute><RbacProtectedRoute requiredPermission="batches.sectioning.view"><BatchesSectioning /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/batches/promotions" element={<CampusRoute><RbacProtectedRoute requiredPermission="batches.promotions.view"><BatchesPromotions /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/staff" element={<Navigate to="/staff/dashboard" replace />} />
                        <Route path="/staff/desk" element={<CampusRoute><RbacProtectedRoute requiredPermission="staff.directory.view"><StaffDesk /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/staff/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="staff.leave.view"><TeacherRedirect to="/teacher/profile"><StaffDashboardPage /></TeacherRedirect></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/staff/directory" element={<CampusRoute><RbacProtectedRoute requiredPermission="staff.directory.view"><StaffDirectory /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/staff/roles-access" element={<CampusRoute><RbacProtectedRoute requiredPermission="staff.roles.manage"><StaffRolesAccess /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/staff/attendance-leave" element={<CampusRoute><RbacProtectedRoute requiredPermission="staff.leave.view"><TeacherRedirect to="/teacher/profile"><StaffAttendanceLeave /></TeacherRedirect></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/staff/workload" element={<CampusRoute><RbacProtectedRoute requiredPermission="staff.workload.view"><StaffWorkload /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/staff/payroll-info" element={<CampusRoute><RbacProtectedRoute requiredPermission="staff.payroll.view"><StaffPayrollInfo /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/resources/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="resources.library.view"><ResourcesDashboardPage /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/resources/library" element={<CampusRoute><RbacProtectedRoute requiredPermission="resources.library.view"><ResourcesLibraryPage /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/resources/bookings" element={<CampusRoute><RbacProtectedRoute requiredPermission="resources.bookings.view"><ResourcesBookingsPage /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/resources/inventory" element={<CampusRoute><RbacProtectedRoute requiredPermission="resources.inventory.view"><ResourcesInventory /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/resources/issue-return" element={<CampusRoute><RbacProtectedRoute requiredPermission="resources.issuereturn.view"><ResourcesIssueReturn /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/resources/procurement" element={<CampusRoute><RbacProtectedRoute requiredPermission="resources.procurement.view"><ResourcesProcurement /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/administration" element={<Navigate to="/administration/desk" replace />} />
                        <Route path="/administration/settings" element={<Navigate to="/administration/desk" replace />} />
                        <Route path="/administration/plan-usage" element={<CampusRoute><RbacProtectedRoute requiredPermission="administration.plan.view"><PlanUsageRoute /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/superadmin/subscriptions" element={<CampusRoute><RbacProtectedRoute requiredPermission="administration.plan.manage"><SubscriptionsPage /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/superadmin/campus-admins" element={<CampusRoute><RbacProtectedRoute requiredPermission="administration.plan.manage"><CampusAdminsPage /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/superadmin/billing" element={<CampusRoute><RbacProtectedRoute requiredPermission="administration.plan.manage"><BillingPage /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/administration/institution" element={<CampusRoute><RbacProtectedRoute requiredPermission="administration.campussettings.edit"><InstitutionWorkspace /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/administration/trust-integrations" element={<CampusRoute><RbacProtectedRoute requiredPermission="administration.trust.manage"><TrustIntegrationsWorkspace /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/administration/people-access" element={<CampusRoute><RbacProtectedRoute requiredPermission="administration.rolematrix.manage"><PeopleAccessWorkspace /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/administration/role-matrix" element={<Navigate to="/administration/people-access?tab=roles" replace />} />
                        <Route path="/administration/overrides" element={<CampusRoute><RbacProtectedRoute requiredPermission="administration.trust.manage"><OverridesWorkspace /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/administration/audit-logs" element={<CampusRoute><RbacProtectedRoute requiredPermission="administration.auditlogs.view"><AuditLogsWorkspace /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/administration/impersonation-audit" element={<CampusRoute><RbacProtectedRoute requiredPermission="administration.impersonation.view"><ImpersonationAuditPage /></RbacProtectedRoute></CampusRoute>} />
                        <Route
                          path="/institutions"
                          element={<CampusRoute><LegacyCampusRedirect adminToDashboard><InstitutionsPage /></LegacyCampusRedirect></CampusRoute>}
                        />
                        {/* Retired legacy home pages: always go to the account's own home. */}
                        {["/overview", "/today", "/daily-campus", "/campus-dashboard"].map((path) => (
                          <Route key={path} path={path} element={<CampusRoute><OwnHomeRedirect /></CampusRoute>} />
                        ))}
                        <Route
                          path="/institutions/:institutionId/*"
                          element={<CampusRoute><LegacyCampusRedirect><InstitutionsPage /></LegacyCampusRedirect></CampusRoute>}
                        />
                        {/* Phase 2: dedicated per-role Campus dashboards. CampusRoute
                           bounces LMS roles; RbacProtectedRoute enforces the permission
                           and renders the 403 screen on cross-role URL entry. */}
                        <Route path="/executive/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="administration.campussettings.view"><ExecutiveDashboard /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/finance/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="finance.reports.view"><FinanceDashboard /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/hostel/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="hostel.blocks.view"><HostelDashboard /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/transport/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="transport.routes.view"><TransportDashboard /></RbacProtectedRoute></CampusRoute>} />
                        <Route path="/student/dashboard" element={<CampusRoute><RbacProtectedRoute requiredPermission="academics.timetable.view"><StudentPortal /></RbacProtectedRoute></CampusRoute>} />
                        <Route
                          path="/settings"
                          element={
                            <ProtectedRoute allowCampus>
                              <AutoRoleLayout>
                                <SettingsPage />
                              </AutoRoleLayout>
                            </ProtectedRoute>
                          }
                        />
                        {/* Growth OS (2026-09-20 rc1): customer-facing services,
                            agreements and billing. Same protection shape as
                            /settings above. */}
                        <Route
                          path="/business-services"
                          element={<ProtectedRoute><AutoRoleLayout><BusinessServicesPage /></AutoRoleLayout></ProtectedRoute>}
                        />
                        {/* 2026-09-27 release: CBSE workspace + Adaptive Math Pilot */}
                        <Route path="/school" element={<ProtectedRoute><SchoolWorkspace /></ProtectedRoute>} />
                        <Route path="/math-pilot" element={<ProtectedRoute><MathPilotPage /></ProtectedRoute>} />
                        <Route
                          path="/instructor/math-pilot"
                          element={<ProtectedRoute requiredRole="instructor"><InstructorLayout><MathPilotTeacher /></InstructorLayout></ProtectedRoute>}
                        />
                        <Route path="/discover/volume" element={<MathDiscovery />} />
                        {/* Restored routes lost in the dev-branch merge */}
                        <Route
                          path="/learn-with-sasha"
                          element={
                            <ProtectedRoute>
                              <AutoRoleLayout>
                                <LearnWithSashaPage />
                              </AutoRoleLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/coding"
                          element={
                            <ProtectedRoute>
                              <StudentLayout>
                                <CodePracticePage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/coding/:slug"
                          element={
                            <ProtectedRoute>
                              <CodingWorkspacePage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/coding-studio"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <CodingStudioPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/payouts"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorPayoutsPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/payouts"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminPayoutsPage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/ai-providers"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminAiProvidersPage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/communication-preferences"
                          element={
                            <ProtectedRoute>
                              <AutoRoleLayout>
                                <CommunicationPreferencesPage />
                              </AutoRoleLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/communications"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AutoRoleLayout>
                                <AdminCommunicationsPage />
                              </AutoRoleLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/dashboard/my-vouchers"
                          element={
                            <ProtectedRoute>
                              <StudentLayout>
                                <MyVouchersPage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/dashboard/my-internships"
                          element={
                            <ProtectedRoute>
                              <StudentLayout>
                                <MyInternshipsPage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/dashboard/my-internships/:slug"
                          element={
                            <ProtectedRoute>
                              <StudentLayout>
                                <MyInternshipDetailPage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/dashboard/internship-profile"
                          element={
                            <ProtectedRoute>
                              <StudentLayout>
                                <InternshipProfilePage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/dashboard/internship-inbox"
                          element={
                            <ProtectedRoute>
                              <StudentLayout>
                                <InternshipInboxPage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/dashboard/messages"
                          element={
                            <ProtectedRoute>
                              <StudentLayout>
                                <StudentMessagesPage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />

                        {/* SS3 — public company marketing + signup/setup */}
                        <Route
                          path="/for-companies"
                          element={
                            <MainLayout>
                              <ForCompaniesPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/for-companies/signup"
                          element={
                            <MainLayout>
                              <ForCompaniesSignupPage />
                            </MainLayout>
                          }
                        />

                        {/* SS3 — company dashboard (full-width private workspace, no public site chrome).
                  Allow admin too so the "View as company" mockup can render this page. */}
                        <Route
                          path="/company/dashboard"
                          element={
                            <CompanyDashboardGuard>
                              <CompanyDashboardPage />
                            </CompanyDashboardGuard>
                          }
                        />

                        {/* Learning Experience Routes */}
                        <Route
                          path="/courses/:id/learn"
                          element={
                            <ProtectedRoute>
                              <LessonPageRedesigned />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/courses/:courseId/lessons/:lessonId"
                          element={
                            <ProtectedRoute>
                              <LessonPageRedesigned />
                            </ProtectedRoute>
                          }
                        />
                        {/* Dead-path removal (plan Task 3 / spec A1.10): this used to
                  render pages/quiz.tsx (QuizPage), which called endpoints
                  that don't exist on the backend. Repointed to the working
                  quiz-taking page — same component /quiz/:quizId already
                  uses. pages/quiz.tsx, store/quiz.ts and api/quiz.ts were
                  the only files depending on the dead path and are deleted. */}
                        <Route
                          path="/courses/:courseId/quizzes/:quizId"
                          element={
                            <ProtectedRoute>
                              <QuizTaking />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/quiz/:quizId"
                          element={
                            <ProtectedRoute>
                              <QuizTaking />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/courses/:courseId/assignments/:assignmentId"
                          element={
                            <ProtectedRoute>
                              <AssignmentSubmission />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/assignment/:assignmentId"
                          element={
                            <ProtectedRoute>
                              <AssignmentSubmission />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/courses/:courseId/certificate"
                          element={
                            <ProtectedRoute>
                              <CertificatePage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/certificates/:courseId"
                          element={
                            <ProtectedRoute>
                              <CertificatePage />
                            </ProtectedRoute>
                          }
                        />

                        {/* Instructor Routes */}
                        <Route
                          path="/instructor"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <Navigate to="/instructor/dashboard" replace />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/dashboard"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorDashboard />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/courses"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorCourses />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/parent"
                          element={
                            <ProtectedRoute>
                              <ParentEntry>
                                <ParentDashboard />
                              </ParentEntry>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/my-grades"
                          element={
                            <ProtectedRoute>
                              <MyGradesPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/my-plan"
                          element={
                            <ProtectedRoute>
                              <StudentLayout>
                                <LearningPlanPage />
                              </StudentLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/operations"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <OperationsCenter />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/course-packages"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <CoursePackages />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/course-packages"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <CoursePackages />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/recording-lessons"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <RecordingLessons />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/recordings/:classId"
                          element={
                            <ProtectedRoute>
                              <RecordingLessonPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/assessment-studio"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <AssessmentStudio />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/interventions"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InterventionsPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/my-mastery"
                          element={
                            <ProtectedRoute>
                              <MyMasteryPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/insights"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InsightsPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/past-classes"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <PastClassesPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/past-classes"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <PastClassesPage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/courses/create"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <CourseStartPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/courses/:id/edit"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <EditCourse />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/courses/:id/coverage"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <CourseCoveragePage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/live-classes"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorLiveClassesPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/live-classes/new"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorLiveClassNewPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/live-classes/:id/console"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorLiveClassConsolePage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/live-classes/:id/report"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorLiveClassReportPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/students"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorStudents />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/analytics"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorAnalytics />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/courses/:courseId/quiz-builder/:quizId"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <QuizBuilder />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/courses/:courseId/quiz-builder"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <QuizBuilder />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/courses/:courseId/assignment-builder/:assignmentId"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <AssignmentBuilder />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/courses/:courseId/assignment-builder"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <AssignmentBuilder />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/assignments/:assignmentId/grade"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <AssignmentGrading />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/grading"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorGradingPickerPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/library"
                          element={
                            <MainLayout>
                              <LibraryPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/library/:slug"
                          element={
                            <MainLayout>
                              <LibraryDetailPage />
                            </MainLayout>
                          }
                        />
                        <Route
                          path="/my-library"
                          element={
                            <ProtectedRoute>
                              <MyLibraryPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/my-3d-models"
                          element={
                            <ProtectedRoute>
                              <My3DModelsPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/courses/:id/gradebook"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorGradebookPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/courses/:id/grading-queue"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorGradingQueuePage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/certificate-designer"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorCertificateDesignerPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/games"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorGamesPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/three-d-tasks"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorThreeDTasksPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/review-queue"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <ReviewQueuePage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/games/new"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <GameBuilderPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/games/:id/edit"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <GameBuilderPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/h5p"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorH5PLibraryPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/ebooks"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorEbooksPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/blog"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <InstructorBlogPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/blog/create"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <BlogEditorPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/instructor/blog/edit/:id"
                          element={
                            <ProtectedRoute requiredRole="instructor">
                              <InstructorLayout>
                                <BlogEditorPage />
                              </InstructorLayout>
                            </ProtectedRoute>
                          }
                        />

                        {/* Admin Routes */}
                        <Route
                          path="/admin"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <Navigate to="/admin/dashboard" replace />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/dashboard"
                          element={<AdminHome campus={<CampusRoute><RbacProtectedRoute requiredPermission="administration.campussettings.view"><ExecutiveDashboard /></RbacProtectedRoute></CampusRoute>} lms={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminDashboard />
                              </AdminLayout>
                            </ProtectedRoute>
                          } />}
                        />
                        <Route
                          path="/admin/courses"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminCourses />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/courses/new"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminNewCourse />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/courses/:courseId/activity"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminStudentActivity />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/courses/categories"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminCategories />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/courses/tags"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminTags />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/course-reviews"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminCourseReviews />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/students"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminStudents />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/approvals"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminApprovals />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/manage"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminManage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/courses/:id/edit"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <EditCourse />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/courses/:courseId/quiz-builder/:quizId"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <QuizBuilder />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/courses/:courseId/quiz-builder"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <QuizBuilder />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/courses/:courseId/assignment-builder/:assignmentId"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AssignmentBuilder />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/courses/:courseId/assignment-builder"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AssignmentBuilder />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/courses/create"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <CourseStartPage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/instructors"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminInstructors />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/enrollments"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminEnrollments />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/analytics"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminAnalytics />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/internships"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminInternships />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/internship-requests"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminInternshipRequests />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/orders"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminOrders />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/lessons"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminLessons />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/quizzes"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminQuizzes />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/certificates"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminCertificates />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/blogs"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminBlogs />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/hall-of-fame"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminHallOfFame />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/blogs/create"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <BlogEditorPage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/blogs/edit/:id"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <BlogEditorPage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/blog-templates"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminBlogTemplates />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/settings"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminSettings />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/coupons"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <CouponsPage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/memberships"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <MembershipsPage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/bundles"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminBundlesPage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/content-libraries"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminContentLibrariesPage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/company-invoices"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminCompanyInvoicesPage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/companies"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminCompaniesPage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/messages"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminMessagesPage />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />

                        {/* SS1 — Admin: colleges + cohorts */}
                        <Route
                          path="/admin/colleges"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminColleges />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/cohorts"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminCohorts />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/admin/spocs"
                          element={
                            <ProtectedRoute requiredRole="admin">
                              <AdminLayout>
                                <AdminSpocs />
                              </AdminLayout>
                            </ProtectedRoute>
                          }
                        />

                        {/* SS1 — SPOC, all wrapped in SpocLayout */}
                        <Route
                          path="/spoc/dashboard"
                          element={
                            <SpocDashboardGuard>
                              <SpocLayout>
                                <SpocDashboard />
                              </SpocLayout>
                            </SpocDashboardGuard>
                          }
                        />
                        <Route
                          path="/spoc/cohort/:id"
                          element={
                            <SpocDashboardGuard>
                              <SpocLayout>
                                <SpocCohortDetail />
                              </SpocLayout>
                            </SpocDashboardGuard>
                          }
                        />
                        <Route
                          path="/spoc/internship/:id"
                          element={
                            <SpocDashboardGuard>
                              <SpocLayout>
                                <SpocInternshipDetail />
                              </SpocLayout>
                            </SpocDashboardGuard>
                          }
                        />
                        <Route
                          path="/spoc/blog"
                          element={
                            <SpocDashboardGuard>
                              <SpocLayout>
                                <SpocBlogPage />
                              </SpocLayout>
                            </SpocDashboardGuard>
                          }
                        />
                        <Route
                          path="/spoc/blog/create"
                          element={
                            <SpocDashboardGuard>
                              <SpocLayout>
                                <BlogEditorPage />
                              </SpocLayout>
                            </SpocDashboardGuard>
                          }
                        />
                        <Route
                          path="/spoc/blog/edit/:id"
                          element={
                            <SpocDashboardGuard>
                              <SpocLayout>
                                <BlogEditorPage />
                              </SpocLayout>
                            </SpocDashboardGuard>
                          }
                        />
                        <Route
                          path="/spoc/:spocId/profile"
                          element={
                            <SpocDashboardGuard>
                              <SpocLayout>
                                <SpocProfilePage />
                              </SpocLayout>
                            </SpocDashboardGuard>
                          }
                        />

                        {/* SuperAdmin Routes — supervisory role above admin.
                  SuperAdmin can ALSO reach /admin/* (hasRole bypass), but
                  these /superadmin/* routes are superadmin-exclusive. */}
                        <Route
                          path="/superadmin"
                          element={<SuperadminHome lms={<ProtectedRoute requiredRole="superadmin"><Navigate to="/superadmin/dashboard" replace /></ProtectedRoute>} />}
                        />
                        <Route
                          path="/superadmin/dashboard"
                          element={<SuperadminHome lms={<ProtectedRoute requiredRole="superadmin"><SuperAdminLayout><SuperAdminDashboard /></SuperAdminLayout></ProtectedRoute>} />}
                        />
                        <Route
                          path="/superadmin/students"
                          element={
                            <ProtectedRoute requiredRole="superadmin">
                              <SuperAdminLayout>
                                <SuperAdminStudents />
                              </SuperAdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/superadmin/instructors"
                          element={
                            <ProtectedRoute requiredRole="superadmin">
                              <SuperAdminLayout>
                                <SuperAdminInstructors />
                              </SuperAdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/superadmin/admins"
                          element={
                            <ProtectedRoute requiredRole="superadmin">
                              <SuperAdminLayout>
                                <SuperAdminAdmins />
                              </SuperAdminLayout>
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/superadmin/audit"
                          element={
                            <ProtectedRoute requiredRole="superadmin">
                              <SuperAdminLayout>
                                <SuperAdminAudit />
                              </SuperAdminLayout>
                            </ProtectedRoute>
                          }
                        />

                        {/* 404 Route */}
                        <Route path="/server-down" element={<ServerDownPage />} />
                        <Route path="/status/503-preview" element={<Status503Preview />} />
                        <Route path="/status/404-preview" element={<Status404Preview />} />
                        <Route path="*" element={<NotFoundPage />} />
                      </Routes>
                    </RouteErrorBoundary>

                    {/* Global Toast Notifications */}
                    <Toaster
                      position="top-right"
                      toastOptions={{
                        duration: 4000,
                        // 2026-09-05 UI system: frosted toasts that match the glass dialogs
                        style: {
                          background: "rgba(255,255,255,0.78)",
                          backdropFilter: "blur(16px)",
                          WebkitBackdropFilter: "blur(16px)",
                          color: "#1f2937",
                          border: "1px solid rgba(255,255,255,0.8)",
                          borderRadius: "0.9rem",
                          boxShadow:
                            "0 12px 32px rgba(249, 115, 22, 0.14), 0 1px 0 rgba(255,255,255,0.9) inset",
                          fontWeight: 500,
                        },
                        success: {
                          iconTheme: { primary: "#f97316", secondary: "#fff" },
                          style: { borderLeft: "4px solid #f97316" },
                        },
                        error: { style: { borderLeft: "4px solid #ef4444" } },
                      }}
                    />
                  </div>
                </ProfileCompletionGuard>
              </ConfirmProvider>
            </CartProvider></StudentLiveProvider>
          </AuthProvider>
          </ProductSessionSync>
        </Router>
        </OutageGate>
      </AppErrorBoundary>
    </QueryClientProvider>
  );
}

export default App;
