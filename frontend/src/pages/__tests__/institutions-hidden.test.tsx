import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { InstitutionOverview } from "@/api/institutions";

const mocks = vi.hoisted(() => ({
  institution: { overview: vi.fn(), list: vi.fn(), invitations: vi.fn() },
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  branding: vi.fn(),
  dashboard: vi.fn(),
}));
vi.mock("@/api/institutions", () => ({ institutionApi: mocks.institution }));
vi.mock("@/api/axios", () => ({ api: mocks.http, default: mocks.http }));
vi.mock("@/api/campus", () => ({ campusApi: { branding: mocks.branding, billing: vi.fn() } }));
vi.mock("@/api/campus-dashboard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/campus-dashboard")>()),
  campusDashboardApi: { get: mocks.dashboard },
}));
vi.mock("@/store/auth", () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: { id: 1, role: "camp_teacher" } }),
}));
vi.mock("@/components/dashboard/DashboardWorkspace", () => ({
  DashboardWorkspace: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));
import InstitutionsPage, { sectionsForRole } from "../institutions";

const ROLES = ["owner", "admin", "teacher", "parent", "student", "finance", "warden", "transport"];
const ALL = [...new Set(ROLES.flatMap((role) => sectionsForRole(role).map((s) => s.key)))];

const overview = (role: string): InstitutionOverview =>
  ({
    institution: { id: 1, name: "Greenwood", slug: "greenwood", kind: "college", academic_year: "2026-27", timezone: "Asia/Kolkata", description: "", plan: "starter", role },
    members: [],
    courses: [],
    batches: [],
    invites: [],
    activity: [],
    plan_requests: [],
    report: [],
    usage: { members: 1, reserved_seats: 0, batches: 0, courses: 0, limits: { members: 100, batches: 10, courses: 20 } },
  }) as unknown as InstitutionOverview;

function mount(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/institutions/:institutionId/*" element={<InstitutionsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  Object.values(mocks.http).forEach((fn) => fn.mockReset().mockResolvedValue({ data: {} }));
  mocks.institution.list.mockReset().mockResolvedValue([]);
  mocks.institution.invitations.mockReset().mockResolvedValue([]);
  mocks.branding.mockReset().mockResolvedValue({ title: "Greenwood", subtitle: "", has_image: false });
  mocks.dashboard.mockReset().mockResolvedValue({ role: "owner", preview: false, days: 30, as_of: "2026-12-05", tiles: [], bars: [], tables: [] });
});
afterEach(cleanup);

describe("pages a role cannot open", () => {
  it.each(ROLES)("%s: every hidden URL shows the panel and asks the server for nothing", async (role) => {
    const visible = sectionsForRole(role).map((s) => s.key);
    const hidden = [...ALL.filter((key) => !visible.includes(key)), "no-such-page"];
    for (const key of hidden) {
      mocks.institution.overview.mockReset().mockResolvedValue(overview(role));
      mount(`/institutions/1/${key}`);
      await screen.findByText("This section isn’t available");
      // Only the campus itself is fetched (to learn the role) and the campus list for the switcher.
      expect(mocks.institution.overview, `${role} ${key}`).toHaveBeenCalledTimes(1);
      expect(mocks.http.get, `${role} ${key}`).not.toHaveBeenCalled();
      expect(mocks.http.post, `${role} ${key}`).not.toHaveBeenCalled();
      expect(mocks.branding, `${role} ${key}`).not.toHaveBeenCalled();
      expect(mocks.dashboard, `${role} ${key}`).not.toHaveBeenCalled();
      expect(mocks.institution.invitations, `${role} ${key}`).not.toHaveBeenCalled();
      expect(screen.queryByRole("link", { name: new RegExp(`^${key}$`, "i") })).toBeNull();
      cleanup();
    }
  });

  it("lists the same pages in the tab bar as the role may open", async () => {
    for (const role of ROLES) {
      mocks.institution.overview.mockReset().mockResolvedValue(overview(role));
      mount("/institutions/1/no-such-page");
      await screen.findByText("This section isn’t available");
      const tabs = screen.getByRole("navigation", { name: "Institution sections" });
      expect(tabs.querySelectorAll("a").length, role).toBe(sectionsForRole(role).length);
      cleanup();
    }
  });
});

describe("opening a campus without a page", () => {
  it.each(ROLES)("%s lands on Overview, where their dashboard is", async (role) => {
    mocks.institution.overview.mockReset().mockResolvedValue(overview(role));
    mount("/institutions/1");
    await waitFor(() => expect(mocks.dashboard).toHaveBeenCalled());
    expect(mocks.dashboard.mock.calls[0][0]).toBe(1);
    expect(screen.queryByText("This section isn’t available")).toBeNull();
  });
});
