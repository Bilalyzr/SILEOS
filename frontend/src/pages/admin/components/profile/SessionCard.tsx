import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/auth";

export function SessionCard() {
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  return (
    <section className="space-y-2 rounded-xl border border-ink-900/10 bg-white p-5" aria-label="Session">
      <h2 className="text-base font-semibold text-ink-900">Session</h2>
      <p className="text-sm text-ink-600">Signing out ends this session on this device.</p>
      <Button variant="outline" onClick={() => { logout(); navigate("/campus/login", { replace: true }); }}>Sign out</Button>
    </section>
  );
}
