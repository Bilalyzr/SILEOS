import { useAuthStore } from "@/store/auth";

export function SubscriptionSuspended() {
  const logout = useAuthStore((s) => s.logout);
  return (
    <main className="flex min-h-screen items-center justify-center px-6 text-center">
      <div className="max-w-md space-y-3">
        <h1 className="text-2xl font-semibold text-ink-900">SILEOS Subscription Suspended</h1>
        <p className="text-sm text-ink-600">Campus OS is locked for your institution. Your records are kept. Ask your campus admin to contact SILEOS to restore access.</p>
        <button type="button" className="rounded-lg border border-ink-900/15 px-4 py-2 text-sm" onClick={() => void logout()}>Sign out</button>
      </div>
    </main>
  );
}
