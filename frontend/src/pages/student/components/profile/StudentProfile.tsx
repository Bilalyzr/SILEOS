/** /student/profile: personal and academic profile, guardian, medical, preferences and the digital ID. */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/axios";
import { usePermission } from "@/auth/rbac/usePermission";
import { WorkspaceFrame, useWorkspace } from "@/pages/campus/workspace-helpers";
import { useAuthStore } from "@/store/auth";
import { QueryBoundary } from "@/pages/student/components/academics/student-ui";
import { DigitalIdCard } from "./DigitalIdCard";
import { ProfileDetails } from "./ProfileDetails";
import { ProfilePreferences } from "./ProfilePreferences";
import type { ProfileRecord } from "./profile-types";

export function StudentProfile() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const user = useAuthStore((s) => s.user);
  const iid = ws?.institutionId;
  const q = useQuery({ queryKey: ["student-profile", iid], enabled: !!iid, queryFn: async () => (await api.get<ProfileRecord>(`/institutions/${iid}/student/profile`)).data });
  const p = q.data;
  const name = p?.name || user?.display_name || [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "Student";
  const since = user?.created_at ? new Date(user.created_at).toLocaleDateString() : undefined;
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission="profile.view.view" title="My profile" subtitle="Your details, guardian record and digital ID.">
      <QueryBoundary query={q} label="your profile">
        {p && iid ? (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              <DigitalIdCard name={name} email={p.email || user?.user_email || ""} campus={ws?.institutionName ?? "Campus"} role={user?.role ?? "camp_student"} since={since} qr={p.id_qr} code={p.id_qr_payload} />
              <ProfilePreferences key={p.member_id} iid={iid} p={p} />
            </div>
            <ProfileDetails p={p} />
          </div>
        ) : null}
      </QueryBoundary>
    </WorkspaceFrame>
  );
}
