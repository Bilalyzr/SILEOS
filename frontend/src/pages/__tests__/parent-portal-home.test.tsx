import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ParentPortalHome from "@/pages/parent/portal/ParentPortalHome";
import { parentService } from "@/api/parent";

vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/api/parent", () => ({ parentService: { dashboard: vi.fn(), children: vi.fn() } }));

const kid = (student_id: number, name: string) => ({ student_id, name, institution_id: 4, institution_name: "Riverdale", suspended: false });
const payload = (selected: number) => ({
  children: [kid(11, "Asha"), kid(12, "Ravi")], selected_student_id: selected, institution_id: 4,
  kpis: { attendance_percent: 0, attendance_recorded: false, latest_score: { value: 0, kind: "NONE" }, pending_fee_balance: 0, urgent_alerts: 0 },
  alerts: [], subject_attendance: [], term_performance: [], pending_actions: [], today: [],
});

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(parentService.children).mockResolvedValue([kid(11, "Asha"), kid(12, "Ravi")].map((c) => ({ ...c, batches: [] })) as never);
});

const mount = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><ParentPortalHome /></MemoryRouter>
  </QueryClientProvider>,
);

afterEach(() => { cleanup(); vi.mocked(parentService.dashboard).mockReset(); });

describe("parent portal home", () => {
  it("switches between children", async () => {
    vi.mocked(parentService.dashboard).mockImplementation(async (id?: number) => payload(id ?? 11) as never);
    mount();
    expect(await screen.findByRole("heading", { name: "Asha" })).toBeTruthy();
    expect(await screen.findByText("Not recorded")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Choose a child" }), { target: { value: "12-4" } });
    expect(await screen.findByRole("heading", { name: "Ravi" })).toBeTruthy();
    expect(parentService.dashboard).toHaveBeenLastCalledWith(12, 4);
  });

  it("explains when no child is linked, and when loading fails", async () => {
    vi.mocked(parentService.children).mockResolvedValueOnce([]);
    vi.mocked(parentService.dashboard).mockResolvedValueOnce({ ...payload(0), children: [], selected_student_id: 0 } as never);
    mount();
    expect(await screen.findByText(/No student is linked/)).toBeTruthy();
    cleanup();
    vi.mocked(parentService.dashboard).mockRejectedValueOnce(new Error("down"));
    mount();
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
});
