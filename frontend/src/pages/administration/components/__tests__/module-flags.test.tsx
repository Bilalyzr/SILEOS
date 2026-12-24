import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useModuleEnabled, usePermission } from "@/auth/rbac/usePermission";
import { hasPermission, setDisabledModules } from "@/config/permissions";
import { useAuthStore } from "@/store/auth";
import { quotaTone } from "../QuotaMeters";

afterEach(() => act(() => setDisabledModules([])));

describe("module feature flags", () => {
  it("hide a module from members and show it again", () => {
    useAuthStore.setState({ user: { id: 1, role: "camp_admin" } as never });
    const { result } = renderHook(() => ({ can: usePermission().can, notices: useModuleEnabled("NOTICES") }));
    expect(result.current.can("hostel.blocks.view")).toBe(true);
    act(() => setDisabledModules(["HOSTEL", "NOTICES"]));
    expect(result.current.can("hostel.blocks.view")).toBe(false);
    expect(result.current.can("admissions.applications.view")).toBe(true);
    expect(result.current.notices).toBe(false);
    act(() => setDisabledModules([]));
    expect(result.current.can("hostel.blocks.view")).toBe(true);
    expect(result.current.notices).toBe(true);
  });

  it("never limit the Superadmin", () => {
    act(() => setDisabledModules(["HOSTEL"]));
    expect(hasPermission("superadmin", "administration.plan.manage")).toBe(true);
  });
});

describe("quota colours", () => {
  it("are green below 75, amber to 90, red above", () => {
    expect([74.9, 75, 90, 90.1].map(quotaTone)).toEqual(["emerald", "amber", "amber", "rose"]);
  });
});
