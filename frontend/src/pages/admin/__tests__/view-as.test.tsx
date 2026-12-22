import { afterEach, describe, expect, it, vi } from "vitest";
import { configure, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

const ops = vi.hoisted(() => ({ viewAsAccounts: vi.fn(), viewAsSessions: vi.fn() }));
const imp = vi.hoisted(() => ({ start: vi.fn() }));
vi.mock("@/api/campus-admin-ops", () => ({ campusOps: ops }));
vi.mock("@/services/impersonationService", () => ({ campusImpersonationService: imp }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import { ViewAsTab } from "../components/people/ViewAsTab";
configure({ asyncUtilTimeout: 5000 });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const accounts = [
  { member_id: 11, user_id: 101, name: "Asha Rao", email: "asha@x.in", role: "student", detail: "Batch A" },
  { member_id: 12, user_id: 102, name: "Meera Iyer", email: "meera@x.in", role: "teacher", detail: "Maths" },
];
const mount = () => render(
  <MemoryRouter initialEntries={["/people/desk"]}><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <Routes><Route path="/people/desk" element={<ViewAsTab institutionId={5} />} /><Route path="/student/dashboard" element={<p>student home</p>} /></Routes>
  </QueryClientProvider></MemoryRouter>,
);

describe("View as (admin)", () => {
  it("lists campus accounts, warns about full access, and opens the session on the USER id", async () => {
    ops.viewAsAccounts.mockResolvedValue(accounts);
    ops.viewAsSessions.mockResolvedValue([{ id: 1, admin: "Admin", target: "Old Student", target_role: "camp_student", started_at: "2026-12-20T10:00:00Z", ended_at: null, open: true }]);
    imp.start.mockResolvedValue({ access_token: "tok", target: { id: 101, display_name: "Asha Rao", role: "camp_student", email: "asha@x.in" } });
    const start = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ user: { id: 1, role: "camp_admin" } as never, startCampusImpersonation: start } as never);
    mount();
    await screen.findByText("Asha Rao");
    expect(screen.getByText("Meera Iyer")).toBeTruthy();
    expect(screen.getByText("Recent sessions")).toBeTruthy();
    expect(screen.getByText(/Old Student/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "View as" })[0]);
    expect(await screen.findByText(/full access: anything you do is done as Asha Rao/)).toBeTruthy();
    expect(screen.getByText(/30-minute/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open session" }));
    await waitFor(() => expect(imp.start).toHaveBeenCalledWith(101)); // user_id, never member_id (11)
    await waitFor(() => expect(start).toHaveBeenCalled());
    expect(start.mock.calls[0][0]).toMatchObject({ id: 101, role: "camp_student" });
    expect(start.mock.calls[0][1]).toBe("tok");
    expect(await screen.findByText("student home")).toBeTruthy();
  });

  it("cancel opens nothing, and a refusal keeps the admin where they are", async () => {
    ops.viewAsAccounts.mockResolvedValue(accounts);
    ops.viewAsSessions.mockResolvedValue([]);
    imp.start.mockRejectedValue({ response: { data: { detail: "You can only open sessions inside your own campus." } } });
    useAuthStore.setState({ user: { id: 1, role: "camp_admin" } as never, startCampusImpersonation: vi.fn() } as never);
    mount();
    await screen.findByText("Asha Rao");
    expect(screen.getByText("No sessions yet.")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "View as" })[1]);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(imp.start).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole("button", { name: "View as" })[1]);
    fireEvent.click(await screen.findByRole("button", { name: "Open session" }));
    await waitFor(() => expect(imp.start).toHaveBeenCalledWith(102));
    expect(screen.queryByText("student home")).toBeNull();
  });
});
