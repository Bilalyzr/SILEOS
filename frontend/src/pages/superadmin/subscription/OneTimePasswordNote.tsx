import type { OneTimePassword } from "@/types/subscription";

export function OneTimePasswordNote({ value, onClose }: { value: OneTimePassword | null; onClose: () => void }) {
  if (!value) return null;
  return (
    <div role="status" className="rounded-lg border border-amber-500 bg-amber-50 p-4 text-sm">
      <p>Temporary password for <strong>{value.email}</strong>: <code className="font-mono">{value.temporaryPassword}</code></p>
      <p>It is shown only once. Hand it over now.</p>
      <button type="button" className="mt-2 underline" onClick={onClose}>I have copied it</button>
    </div>
  );
}
