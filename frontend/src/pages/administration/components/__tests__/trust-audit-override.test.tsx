import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { governanceApi } from "@/api/governance";
import { AuditDrawer } from "../AuditDrawer";
import { diffRows } from "../auditDiff";
import { OVERRIDE_ACTIONS } from "../overrideActions";
import { OverridePanel } from "../OverridePanel";
import { IntegrationDrawer } from "../IntegrationDrawer";
import { CONNECTORS } from "../connectors";

vi.mock("@/api/governance", () => ({ governanceApi: { lookup: vi.fn(), executeOverride: vi.fn() } }));
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

beforeEach(() => {
  vi.mocked(governanceApi.lookup).mockResolvedValue([{ id: 7, label: "RCPT-7", detail: "Main" }]);
  vi.mocked(governanceApi.executeOverride).mockResolvedValue({} as never);
});

describe("audit drawer", () => {
  it("shows before and after as field rows, never raw JSON", () => {
    wrap(<AuditDrawer onClose={() => {}} entry={{ id: 1, actorId: 1, actorName: "Sam", actorRole: "superadmin", module: "SETTINGS", action: "x", severity: "INFO",
      targetType: "", targetId: "", targetLabel: "Policy", beforeSummary: '{"minimumLength": 8}', afterSummary: '{"minimumLength": 12}', reason: null, ipAddress: "", createdAt: "2026-01-01T00:00:00Z" }} />);
    expect(screen.getByRole("rowheader", { name: "Minimum length" })).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('{"');
  });

  it("gives up on a cut-off summary instead of guessing", () => {
    expect(diffRows('{"a": "xx', null)).toBeNull();
  });
});

describe("override panel", () => {
  it("needs a target, a 15 character reason and the typed phrase", async () => {
    wrap(<OverridePanel action={OVERRIDE_ACTIONS[0]} onDone={() => {}} />);
    const review = screen.getByRole("button", { name: "Review override" });
    fireEvent.change(screen.getByLabelText("Receipt number"), { target: { value: "RCPT" } });
    fireEvent.click(await screen.findByRole("button", { name: /RCPT-7/ }));
    expect(review).toBeDisabled();
    const reason = screen.getByLabelText(/Justification/);
    fireEvent.change(reason, { target: { value: "                    " } });
    expect(review).toBeDisabled();
    fireEvent.change(reason, { target: { value: "Posted twice by mistake" } });
    fireEvent.click(review);
    const run = screen.getByRole("button", { name: "Execute override" });
    expect(run).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Type REVERSE RECEIPT/), { target: { value: "REVERSE RECEIPT" } });
    fireEvent.click(run);
    await waitFor(() => expect(governanceApi.executeOverride).toHaveBeenCalledWith({ overrideType: "RECEIPT_REVERSAL", targetId: 7, reason: "Posted twice by mistake" }));
  });
});

describe("connector drawer", () => {
  it("shows the mask and leaves the secret field empty", () => {
    wrap(<IntegrationDrawer connector={CONNECTORS[1]} onClose={() => {}} onSave={async () => true}
      saved={{ id: 1, providerType: "SMTP_EMAIL", providerName: "SMTP", isEnabled: false, publicConfigJson: {}, maskedSecretPreview: "••••1234", lastTestedAt: null, lastTestStatus: "UNTESTED", lastTestError: null }} />);
    expect(screen.getByLabelText(/saved: ••••1234/)).toHaveValue("");
  });
});
