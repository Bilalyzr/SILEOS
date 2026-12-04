import { useCallback, useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { institutionApi, type CampStudent } from "@/api/institutions";
import { apiError } from "./InstitutionDialog";
import { Button } from "@/components/ui/button";

/**
 * Student Camp IDs a Camp-Teacher or Camp-Parent may manage (2026-12-03 role
 * structure). The backend scopes the list: teachers see the institution's
 * students, a parent only its own linked children. "Manage" = issue a fresh
 * one-time password; it is shown once, here, exactly like Camp ID creation.
 */
export function CampStudentsPanel({ id }: { id: number }) {
  const [students, setStudents] = useState<CampStudent[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [issued, setIssued] = useState<{ email: string; password: string } | null>(
    null,
  );
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      setStudents(await institutionApi.students(id));
    } catch (err) {
      setError(apiError(err));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function reset(memberId: number) {
    setError("");
    setBusy(memberId);
    setCopied(false);
    try {
      const result = await institutionApi.resetStudentPassword(id, memberId);
      setIssued({ email: result.email, password: result.temporary_password });
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="campus-panel" aria-label="My students">
      <div className="campus-panel-heading">
        <div>
          <h2>My students</h2>
          <p className="campus-muted">
            Student Camp IDs you may manage. A reset password is shown once — hand
            it to the student personally.
          </p>
        </div>
      </div>
      {error && (
        <p role="alert" className="campus-error">
          {error}
        </p>
      )}
      {issued && (
        <p className="campus-notice" data-testid="issued-password">
          New password for {issued.email}: <strong>{issued.password}</strong>
          <Button
            type="button"
            variant="outline"
            className="ml-2"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(`Login: ${issued.email}\nPassword: ${issued.password}`)
                .then(() => setCopied(true));
            }}
          >
            {copied ? "Copied" : "Copy"}
          </Button>
        </p>
      )}
      {students === null ? (
        <p className="campus-muted">Loading…</p>
      ) : students.length === 0 ? (
        <p className="campus-muted">
          No students yet. Use “Create Camp IDs” above to mint a student ID.
        </p>
      ) : (
        <div className="campus-table-wrap">
          <table className="campus-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Department</th>
                <th>Access</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.member_id}>
                  <td>{s.full_name}</td>
                  <td>{s.email}</td>
                  <td>{s.department || "—"}</td>
                  <td>
                    <Button
                      type="button"
                      variant="outline"
                      leftIcon={<KeyRound size={14} />}
                      disabled={busy === s.member_id}
                      onClick={() => void reset(s.member_id)}
                    >
                      {busy === s.member_id ? "Working…" : "Reset password"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
