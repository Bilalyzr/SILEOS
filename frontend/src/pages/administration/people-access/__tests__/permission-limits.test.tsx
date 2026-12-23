import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { usePermission } from "@/auth/rbac/usePermission";
import { hasPermission, setRevokedPermissions } from "@/config/permissions";
import { useAuthStore } from "@/store/auth";
import { gridFor, toggle } from "../permissionGrid";

afterEach(() => act(() => setRevokedPermissions("admin", [])));

describe("saved role limits", () => {
  it("reach a mounted usePermission() and are undone by reset", () => {
    useAuthStore.setState({ user: { id: 1, role: "camp_admin" } as never });
    const { result } = renderHook(() => usePermission());
    expect(result.current.can("admissions.applications.view")).toBe(true);
    act(() => setRevokedPermissions("admin", ["admissions.applications.view"]));
    expect(result.current.can("admissions.applications.view")).toBe(false);
    act(() => setRevokedPermissions("admin", []));
    expect(result.current.can("admissions.applications.view")).toBe(true);
  });

  it("never touch the Superadmin", () => {
    act(() => setRevokedPermissions("superadmin", ["admissions.applications.view"]));
    expect(hasPermission("superadmin", "admissions.applications.view")).toBe(true);
  });

  it("switching view off switches the page off, and switching back on restores view", () => {
    const row = gridFor("admin")[0].rows.find((r) => r.actions.includes("view") && r.actions.length > 1)!;
    const off = toggle(new Set(), row, "view", false);
    expect(off.size).toBe(row.actions.length);
    const other = row.actions.find((a) => a !== "view")!;
    const back = toggle(off, row, other, true);
    expect(back.has(`${row.page}.view`)).toBe(false);
    expect(back.has(`${row.page}.${other}`)).toBe(false);
  });
});
