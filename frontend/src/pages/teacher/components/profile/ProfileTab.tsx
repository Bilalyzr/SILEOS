/** Tab 1 — Profile & Workload. */
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { useAuthStore } from "@/store/auth";
import { ContactForm } from "./ContactForm";
import { IdentityCard } from "./IdentityCard";
import { NotificationsCard } from "./NotificationsCard";
import { PasswordCard } from "./PasswordCard";
import { fetchProfile, keys } from "./profile-api";

export function ProfileTab({ iid }: { iid: number }) {
  const profile = useQuery({ queryKey: keys.profile(iid), queryFn: () => fetchProfile(iid) });
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  if (profile.isLoading) return <CampusOsLoading label="Loading your profile" />;
  if (profile.isError || !profile.data) return <CampusOsError message={errorMessage(profile.error, "Your profile could not be loaded.")} retry={() => void profile.refetch()} />;
  const p = profile.data;
  return (
    <div className="space-y-4">
      <IdentityCard p={p} />
      <div className="grid gap-4 lg:grid-cols-2">
        <ContactForm iid={iid} p={p} />
        <div className="space-y-4"><NotificationsCard iid={iid} p={p} /><PasswordCard /></div>
      </div>
      <Button type="button" variant="outline" onClick={() => { logout(); navigate("/campus/login", { replace: true }); }}><LogOut size={14} aria-hidden="true" /> Sign out</Button>
    </div>
  );
}
