/** "New campus" links to /institutions?new=1, which must open the create form for the Superadmin only. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const session = vi.hoisted(() => ({ role: "camp_superadmin" }));
vi.mock("@/api/institutions", () => ({ institutionApi: { list: vi.fn().mockResolvedValue([]), invitations: vi.fn().mockResolvedValue([]), overview: vi.fn() } }));
vi.mock("@/api/provisioning", () => ({ provisioningApi: { config: () => new Promise(() => {}) } }));
vi.mock("@/api/axios", () => { const http = { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }; return { api: http, default: http }; });
vi.mock("@/store/auth", () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: { id: 1, role: session.role } }) }));
vi.mock("@/components/dashboard/DashboardWorkspace", () => ({ DashboardWorkspace: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));
import InstitutionsPage from "../institutions";

const mount = (role: string) => {
  session.role = role;
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={["/institutions?new=1"]}><Routes><Route path="/institutions" element={<InstitutionsPage />} /></Routes></MemoryRouter></QueryClientProvider>);
};
afterEach(cleanup);

describe("?new=1", () => {
  it("opens the create form for the Superadmin", async () => {
    mount("camp_superadmin");
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("does nothing for anyone else", () => {
    mount("camp_admin");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
