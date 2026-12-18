import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, post } }));
vi.mock("@/api/institutions", () => ({
  institutionApi: { list: async () => [{ id: 5, name: "Demo Campus" }], overview: async () => ({ institution: { name: "Demo Campus" } }) },
}));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
const ensure = vi.hoisted(() => vi.fn());
vi.mock("@/utils/razorpay", () => ({ ensureRazorpayLoaded: ensure }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import { StudentFees } from "../components/fees/StudentFees";
import { mergeTotals, normalizeTuition } from "../components/fees/fees-helpers";

const tuition = {
  student: { member_id: 77, user_id: 1, name: "Sona", email: "s@x.in" },
  assignments: [{
    id: 9, plan: { id: 1, name: "Tuition 2026", academic_year: "2026-27" }, currency: "INR", status: "active",
    gross_amount: 100000, discounts_total: 5000, waivers_total: 0, paid_total: 40000, balance: 55000,
    installments: [
      { id: 21, name: "Term 1", sequence: 1, due_on: "2026-06-01", amount_due: 50000, credited: 40000, balance: 10000, status: "overdue" },
      { id: 22, name: "Term 2", sequence: 2, due_on: "2027-01-01", amount_due: 45000, credited: 0, balance: 45000, status: "upcoming" },
    ],
    payments: [{ id: 3, amount: 40000, paid_at: "2026-05-01T10:00:00Z", method: "cash", reference: "", status: "verified", receipt: { id: 8, receipt_number: "R-8", issued_at: "2026-05-01T10:00:00Z" } }],
  }],
};
const wire = (ready: boolean) => get.mockImplementation(async (url: string) => {
  if (url.endsWith("/fees/me")) return { data: tuition };
  if (url.endsWith("/fees/online/status")) return { data: { ready } };
  if (url.endsWith("/hostel/mess/rebates")) return { data: [] };
  if (url.endsWith("/finance/my")) return { data: {} };
  throw new Error(`unexpected ${url}`);
});
const mount = () => {
  useAuthStore.setState({ user: { id: 1, role: "camp_student", display_name: "Sona" } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
  render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><StudentFees /></QueryClientProvider></MemoryRouter>);
};
afterEach(() => { cleanup(); get.mockReset(); post.mockReset(); ensure.mockReset(); });

describe("student fees", () => {
  it("merges totals from tuition accounts and tolerates an empty finance ledger", () => {
    const t = mergeTotals(normalizeTuition(tuition), undefined);
    expect(t).toMatchObject({ billed: 95000, paid: 40000, balance: 55000, scholarshipCount: 1, scholarshipAmount: 5000 });
    expect(normalizeTuition([]).assignments).toEqual([]);
  });

  it("shows totals, plan, installments, receipts and statement from /fees/me", async () => {
    wire(true);
    mount();
    expect(await screen.findByText("Tuition 2026")).toBeTruthy();
    expect(screen.getByText("Total billed")).toBeTruthy();
    expect(screen.getByText("Active scholarships")).toBeTruthy();
    expect(screen.getByText("Term 1")).toBeTruthy();
    expect(screen.getByText("R-8")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Statement/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Official receipt/ })).toBeTruthy();
    expect(document.body.textContent ?? "").not.toMatch(/NaN|undefined|\[object Object\]/);
  });

  it("starts checkout, opens the gateway and verifies the payment", async () => {
    wire(true);
    ensure.mockResolvedValue(undefined);
    post.mockImplementation(async (url: string) => url.endsWith("/online-orders")
      ? { data: { order: { id: 4 }, checkout: { key: "k", order_id: "order_1", amount_paise: 1000000, currency: "INR", name: "Demo", description: "d" } } }
      : { data: { status: "paid" } });
    const open = vi.fn();
    class Gateway { constructor(public o: { handler: (r: unknown) => void }) { (window as unknown as { __g: Gateway }).__g = this; } open = open; }
    (window as unknown as { Razorpay: unknown }).Razorpay = Gateway;
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Pay ₹10,000 online" }));
    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(post.mock.calls[0]).toEqual(["/institutions/5/fees/assignments/9/online-orders", { installment_id: 21 }]);
    (window as unknown as { __g: { o: { handler: (r: unknown) => void } } }).__g.o.handler({ razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "sig" });
    await waitFor(() => expect(post).toHaveBeenCalledWith("/institutions/5/fees/online-orders/4/verify", { razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "sig" }));
    expect(await screen.findByText(/Payment received/)).toBeTruthy();
    delete (window as unknown as { Razorpay?: unknown }).Razorpay;
  });

  it("disables Pay and explains when online payment is not ready", async () => {
    wire(false);
    mount();
    expect(await screen.findByText(/Online payment is not available right now/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Pay ₹10,000 online" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows an inline error with Retry when the tuition ledger fails", async () => {
    get.mockRejectedValue({ response: { status: 500, data: { detail: "boom" } } });
    mount();
    expect(await screen.findByText("boom")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /retry|try again/i }).length).toBeGreaterThan(0);
  });
});
