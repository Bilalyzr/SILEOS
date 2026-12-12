import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PlatformRollup } from "../PlatformRollup";

const get = vi.hoisted(() => vi.fn());
const role = vi.hoisted(() => ({ value: "superadmin" }));
vi.mock("@/api/axios", () => ({ api: { get } }));
vi.mock("@/auth/rbac/usePermission", () => ({ usePermission: () => ({ role: role.value }) }));

const mount = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PlatformRollup />
    </QueryClientProvider>,
  );

beforeEach(() => {
  get.mockReset();
  role.value = "superadmin";
});

describe("platform rollup", () => {
  it("shows activity, plan requests and the campuses close to their member limit", async () => {
    get.mockResolvedValue({
      data: { campuses: 4, members: 320, students: 250, staff: 60, pending_invites: 3, active_7d: 180, plan_requests: 2, near_limit_count: 1, near_limit: [{ id: 7, name: "Riverside College", plan: "starter", members: 96, limit: 100, rate: 96 }] },
    });
    mount();
    expect(await screen.findByText("Active this week")).toBeTruthy();
    expect(await screen.findByText("180")).toBeTruthy();
    expect(screen.getByText("Plan requests")).toBeTruthy();
    const list = await screen.findByRole("list", { name: "Campuses near their plan limit" });
    expect(list.textContent).toContain("Riverside College");
    expect(list.textContent).toContain("96 of 100 members on the starter plan (96%)");
  });

  it("is invisible to everyone but the superadmin, and asks nothing of the server", () => {
    role.value = "admin";
    const { container } = mount();
    expect(container.firstChild).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });
});
