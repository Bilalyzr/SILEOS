import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/store/auth";
import { NotFoundPage } from "@/pages/not-found";
import { isOutageFailure } from "..";

const mount = (role: string | null) => {
  useAuthStore.setState({ user: role ? ({ id: 1, role } as never) : null, isAuthenticated: !!role, isLoading: false, hasResolvedAuth: true } as never);
  render(<MemoryRouter><NotFoundPage /></MemoryRouter>);
};
beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null); });
afterEach(() => cleanup());

// The seven Campus OS accounts and where each lands (CAMPUS_LANDING_ROUTE).
const LANDING: [string, string][] = [
  ["camp_superadmin", "/superadmin/dashboard"],
  ["camp_admin", "/executive/dashboard"],
  ["camp_teacher", "/teacher/dashboard"],
  ["camp_student", "/student/dashboard"],
  ["camp_finance", "/finance/dashboard"],
  ["camp_warden", "/hostel/dashboard"],
  ["camp_manager", "/transport/dashboard"],
];

describe("404 catch-all in Campus OS", () => {
  it.each(LANDING)("%s returns to its own dashboard %s", (role, route) => {
    mount(role);
    expect(screen.getByRole("link", { name: "Return to My Dashboard" }).getAttribute("href")).toBe(route);
  });
  it("sends a signed-out visitor to /login", () => {
    mount(null);
    expect(screen.getByRole("link", { name: "Sign in to SILEOS" }).getAttribute("href")).toBe("/login");
  });
});

describe("outage detection never swallows normal answers", () => {
  it.each([400, 401, 403, 404, 409, 422, 429, 500])("status %i is not an outage", (s) => expect(isOutageFailure(s, true)).toBe(false));
  it.each([502, 503, 504])("status %i is an outage", (s) => expect(isOutageFailure(s, true)).toBe(true));
  it("a request with no response at all is an outage", () => expect(isOutageFailure(undefined, false)).toBe(true));
});
