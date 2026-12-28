import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ParentFees from "@/pages/parent/ParentFees";
import ParentSafety from "@/pages/parent/ParentSafety";
import { parentService } from "@/api/parent";
import { openRazorpay } from "@/lib/razorpayCheckout";

vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/lib/razorpayCheckout", () => ({ openRazorpay: vi.fn() }));
vi.mock("@/api/parent", () => ({
  parentService: { children: vi.fn(), fees: vi.fn(), feeStatement: vi.fn(), checkout: vi.fn(), verifyOrder: vi.fn(), hostel: vi.fn(), consent: vi.fn(), transport: vi.fn() },
}));

const kid = (student_id: number, name: string) => ({
  student_id, name, institution_id: 4, institution_name: "Riverdale", suspended: false, batches: [], modules: { finance: true, hostel: true, transport: true },
});
const fees = (balance: number) => ({
  studentId: 11, canPayFees: true, onlinePayments: true, invoices: [],
  accounts: [{ id: 7, plan: { name: "Annual tuition" }, status: "active", balance, installments: balance ? [{ id: 3, name: "Term 1", due_on: "2030-01-01", amount_due: 5000, balance, status: "upcoming" }] : [] }],
  totals: { billed: 5000, paid: 5000 - balance, balance, overdue: 0 },
});
const statement = { relief: 0, receipts: [], ledger: [], concessions: [], refunds: [], rebates: [], deposit: null };
const pass = { id: 9, kind: "home_leave", reason: "Festival", destination: "Madurai", leaves_at: "2999-01-01T09:00:00Z", returns_at: "2999-01-03T09:00:00Z", status: "approved", guardian_verified: false, guardian_decision: "", guardian_decision_reason: "" };

const mount = (page: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter>{page}</MemoryRouter>
  </QueryClientProvider>,
);

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(parentService.children).mockResolvedValue([kid(11, "Asha"), kid(12, "Ravi")] as never);
  vi.mocked(parentService.feeStatement).mockResolvedValue(statement);
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("parent fees", () => {
  it("adds up every child when consolidated", async () => {
    vi.mocked(parentService.fees).mockImplementation(async (id: number) => fees(id === 11 ? 3000 : 2000) as never);
    mount(<ParentFees />);
    expect(await screen.findAllByText("₹3,000")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "All Children (Consolidated)" }));
    expect(await screen.findByText("₹10,000")).toBeTruthy(); // billed, both children
    expect(screen.getAllByRole("button", { name: "Pay Now" })).toHaveLength(2);
  });

  it("pays through the gateway and refreshes the balance", async () => {
    let left = 5000;
    vi.mocked(parentService.fees).mockImplementation(async () => fees(left) as never);
    vi.mocked(parentService.checkout).mockResolvedValue({ order: { id: 1 }, checkout: {} } as never);
    vi.mocked(parentService.verifyOrder).mockImplementation(async () => { left = 0; return { id: 1 }; });
    vi.mocked(openRazorpay).mockImplementation(async (_c, handlers) => handlers.onSuccess({ razorpay_order_id: "o", razorpay_payment_id: "p", razorpay_signature: "s" }));
    mount(<ParentFees />);
    fireEvent.click(await screen.findByRole("button", { name: "Pay Now" }));
    fireEvent.click(screen.getByRole("button", { name: "Proceed to pay" }));
    expect(await screen.findByText(/Payment received/)).toBeTruthy();
    expect(parentService.checkout).toHaveBeenCalledWith(11, 7, { installment_id: 3, amount: 5000 }, 4);
    expect(await screen.findByText("Nothing to pay")).toBeTruthy();
  });
});

describe("parent safety", () => {
  const hostel = { resident: false, can_approve_gate_pass: true, allocation: null, details: null, passes: [pass], roll_calls: [], mess: null };

  it("approves consent in one click and needs a reason to decline", async () => {
    vi.mocked(parentService.hostel).mockResolvedValue(hostel as never);
    vi.mocked(parentService.consent).mockResolvedValue(pass as never);
    mount(<ParentSafety />);
    fireEvent.click(await screen.findByRole("button", { name: "Decline" }));
    expect((screen.getByRole("button", { name: "Decline pass" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Verify & Approve Consent" }));
    await vi.waitFor(() => expect(parentService.consent).toHaveBeenCalledWith(11, 9, "VERIFIED", "", 4));
  });

  it("shows own commute for a child without a bus", async () => {
    vi.mocked(parentService.hostel).mockResolvedValue({ ...hostel, passes: [] } as never);
    vi.mocked(parentService.transport).mockResolvedValue({ assigned: false, route: null, stop: null, pass: null, incidents: [] });
    mount(<ParentSafety />);
    expect(await screen.findByText(/Day Scholar/)).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Transport & Commute Safety" }));
    expect(await screen.findByText(/Own Commute/)).toBeTruthy();
  });
});
