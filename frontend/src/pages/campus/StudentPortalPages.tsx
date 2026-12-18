/**
 * Student portal pages: /student/{dashboard, academics, courses, exams,
 * progress, fees, services, requests, profile}. Each page lives in its own
 * module under pages/student/components; this file only re-exports them for
 * the router. Strictly self-scoped: every endpoint is the student's own.
 */
export { StudentDashboard } from "@/pages/student/components/dashboard/StudentDashboard";
export { StudentAcademics } from "@/pages/student/components/academics/StudentAcademics";
export { StudentCourses } from "@/pages/student/components/courses/StudentCourses";
export { StudentExams } from "@/pages/student/components/exams/StudentExams";
export { StudentProgress } from "@/pages/student/components/progress/StudentProgress";
export { StudentFees } from "@/pages/student/components/fees/StudentFees";
export { StudentServices } from "@/pages/student/components/services/StudentServices";
export { StudentRequests } from "@/pages/student/components/requests/StudentRequests";
export { StudentProfile } from "@/pages/student/components/profile/StudentProfile";
