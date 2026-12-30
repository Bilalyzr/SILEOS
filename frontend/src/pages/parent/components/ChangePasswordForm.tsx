/** Changing the password ends every session, so the parent signs in again. */
import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { authAPI } from "@/api/auth";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/auth";

const FIELD = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2";

export function ChangePasswordForm() {
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const change = useMutation({
    mutationFn: () => authAPI.changePassword({ currentPassword: current, newPassword: next }),
    onSuccess: () => { logout(); navigate("/login/campus", { replace: true }); },
  });
  const mismatch = !!again && next !== again;
  const submit = (e: FormEvent) => { e.preventDefault(); if (next === again) change.mutate(); };
  return (
    <form onSubmit={submit} className="space-y-3 text-sm text-slate-700">
      <h3 className="font-semibold text-[#0F172A]">Change Password</h3>
      <label className="block">Current password<input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} className={FIELD} /></label>
      <label className="block">New password<input type="password" autoComplete="new-password" required minLength={8} pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{8,}" title="At least 8 characters with a capital letter, a small letter and a number" value={next} onChange={(e) => setNext(e.target.value)} className={FIELD} /></label>
      <label className="block">Repeat new password<input type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} className={FIELD} /></label>
      {mismatch && <p role="alert" className="text-red-600">The new passwords do not match.</p>}
      {change.isError && <p role="alert" className="text-red-600">{errorMessage(change.error, "Could not change the password.")}</p>}
      <p className="text-xs text-slate-500">Use 8 or more characters with a capital letter, a small letter and a number.</p>
      <p className="text-xs text-slate-500">You will be signed out everywhere and asked to sign in again.</p>
      <Button type="submit" disabled={change.isPending || mismatch}>Change password</Button>
    </form>
  );
}
