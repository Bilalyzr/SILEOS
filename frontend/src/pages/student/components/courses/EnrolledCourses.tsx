/** Enrolled courses: the campus course builder (live syllabus completion) plus registrar enrolments when published. */
import { BookOpen } from "lucide-react";
import { combineQueries, EmptyState, QueryBoundary } from "../academics/student-ui";
import { useEnrolledCourses, useLearningCourses } from "./courses-shared";
import { LearningCourses } from "./LearningCourses";
import { RegistrarCourses } from "./RegistrarCourses";

export function EnrolledCourses({ institutionId }: { institutionId: number }) {
  const learning = useLearningCourses(institutionId);
  const registrar = useEnrolledCourses(institutionId);
  const learn = learning.data ?? [];
  const reg = Array.isArray(registrar.data) ? registrar.data : [];
  return (
    <QueryBoundary query={combineQueries(learning, registrar)} label="your courses">
      {learn.length === 0 && reg.length === 0 ? (
        <EmptyState icon={<BookOpen size={48} />} text="You are not enrolled in any courses yet." />
      ) : (
        <div className="space-y-8">
          {learn.length > 0 && (
            <section aria-label="Campus courses" className="space-y-3">
              <h3 className="font-semibold text-ink-900">Campus courses</h3>
              <LearningCourses institutionId={institutionId} courses={learn} />
            </section>
          )}
          {reg.length > 0 && (
            <section aria-label="Registrar enrolments" className="space-y-3">
              <h3 className="font-semibold text-ink-900">Registrar enrolments (faculty and credits)</h3>
              <RegistrarCourses courses={reg} />
            </section>
          )}
        </div>
      )}
    </QueryBoundary>
  );
}
