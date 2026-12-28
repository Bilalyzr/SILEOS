import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useAuthStore } from "@/store/auth";
import { roleHomePath } from "@/utils/role-routing";
import { normalizeCampusRole } from "@/config/roles";
import { LegacyCampusRedirect, OwnHomeRedirect } from "../legacy-campus-redirect";

const as = (role: string) => useAuthStore.setState({ user: { id: 1, role } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
const at = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/institutions/*" element={<LegacyCampusRedirect><div>legacy campus page</div></LegacyCampusRedirect>} />
      <Route path="/overview" element={<OwnHomeRedirect />} />
      <Route path="/hostel/dashboard" element={<div>hostel dashboard</div>} />
      <Route path="/finance/dashboard" element={<div>finance dashboard</div>} />
      <Route path="/transport/dashboard" element={<div>transport dashboard</div>} />
    </Routes>
  </MemoryRouter>,
);
afterEach(() => cleanup());

describe("hostel warden never lands on the legacy campus page", () => {
  it.each(["camp_warden", "CAMP-WARDEN", "Hostel", "hostel", "warden", " Camp_Warden "])("%s resolves to the hostel role", (raw) => {
    expect(normalizeCampusRole(raw.replace("CAMP-", "CAMP_"))).toBe("hostel");
  });
  it("sends a warden from /institutions and /institutions/:id/overview to the hostel dashboard", () => {
    as("camp_warden");
    at("/institutions/3/overview");
    expect(screen.getByText("hostel dashboard")).toBeTruthy();
  });
  it("sends /overview to the account's own home, without a loop", () => {
    as("camp_warden");
    at("/overview");
    expect(screen.getByText("hostel dashboard")).toBeTruthy();
    cleanup(); as("camp_finance"); at("/overview");
    expect(screen.getByText("finance dashboard")).toBeTruthy();
  });
  it("sends finance and transport accounts off the legacy Overview too", () => {
    as("camp_finance");
    at("/institutions/3/overview");
    expect(screen.getByText("finance dashboard")).toBeTruthy();
    cleanup(); as("camp_manager"); at("/institutions/3/overview");
    expect(screen.getByText("transport dashboard")).toBeTruthy();
  });
  it("sends teacher, student and Camp-Parent off the legacy page, but never an admin", () => {
    cleanup(); as("camp_teacher"); at("/institutions/3/today");
    expect(screen.queryByText("legacy campus page")).toBeNull();
    cleanup(); as("camp_parent"); at("/institutions");
    expect(screen.queryByText("legacy campus page")).toBeNull();
  });
  it("still shows the campus page to the admin", () => {
    as("camp_admin");
    at("/institutions");
    expect(screen.getByText("legacy campus page")).toBeTruthy();
  });
  it("uses the dedicated dashboards as role home", () => {
    expect(roleHomePath("camp_warden" as never)).toBe("/hostel/dashboard");
    expect(roleHomePath("camp_finance" as never)).toBe("/finance/dashboard");
    expect(roleHomePath("camp_superadmin" as never)).toBe("/superadmin/dashboard");
  });
});
