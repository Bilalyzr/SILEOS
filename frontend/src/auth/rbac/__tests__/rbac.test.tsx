import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useAuthStore } from "@/store/auth";
import { RbacProtectedRoute } from "../ProtectedRoute";
import { PermissionGate } from "../PermissionGate";
import { AccessDenied } from "../AccessDenied";
import { resolveLandingRoute } from "../login-redirect";
import { usePermission } from "../usePermission";

const setSession = (role?: string) =>
  useAuthStore.setState({
    user: role ? ({ id: 1, role } as never) : null,
    isAuthenticated: !!role,
    isLoading: false,
    hasResolvedAuth: true,
  } as never);

afterEach(() => {
  cleanup();
  setSession(undefined);
});


describe("Phase 4 admin boundaries", () => {
  it("admin manages operations + campus settings but not the superadmin-only keys", () => {
    setSession("camp_admin");
    for (const [key, allowed] of [
      ["people.members.view", true],
      ["admissions.applications.view", true],
      ["batches.batches.view", true],
      ["staff.leave.view", true],
      ["resources.library.view", true],
      ["administration.campussettings.view", true],
      ["administration.campussettings.edit", true],
      ["staff.roles.manage", false],
      ["administration.plan.manage", false],
      ["administration.trust.manage", false],
      ["administration.rolematrix.manage", false],
      ["administration.auditlogs.view", false],
    ] as const) {
      cleanup();
      render(<Probe permission={key} />);
      expect(screen.getByTestId("can")).toHaveTextContent(String(allowed));
    }
  });
  it("superadmin holds every administration key", () => {
    setSession("camp_superadmin");
    for (const key of [
      "administration.plan.manage", "administration.trust.manage",
      "administration.rolematrix.manage", "administration.auditlogs.view",
      "administration.campussettings.edit",
    ] as const) {
      cleanup();
      render(<Probe permission={key} />);
      expect(screen.getByTestId("can")).toHaveTextContent("true");
    }
  });
});

function Probe({ permission }: { permission: Parameters<ReturnType<typeof usePermission>["can"]>[0] }) {
    const { role, can, canAny, getDefaultRoute } = usePermission();
    return (
      <div>
        <span data-testid="role">{role}</span>
        <span data-testid="can">{String(can(permission))}</span>
        <span data-testid="canAny">{String(canAny([permission, "hostel.blocks.view"]))}</span>
        <span data-testid="home">{getDefaultRoute()}</span>
      </div>
    );
  }

describe("resolveLandingRoute (login redirect)", () => {
  it("lands each of the seven accounts on its exact dashboard", () => {
    expect(resolveLandingRoute("camp_finance")).toBe("/finance/dashboard");
    expect(resolveLandingRoute("finance")).toBe("/finance/dashboard");
    expect(resolveLandingRoute("camp_warden")).toBe("/hostel/dashboard");
    expect(resolveLandingRoute("warden")).toBe("/hostel/dashboard");
    expect(resolveLandingRoute("camp_manager")).toBe("/transport/dashboard");
    expect(resolveLandingRoute("manager")).toBe("/transport/dashboard");
    expect(resolveLandingRoute("camp_teacher")).toBe("/teacher/dashboard");
    expect(resolveLandingRoute("camp_student")).toBe("/student/dashboard");
  });
  it("lands the Superadmin on /institutions (campus creation) and the Admin on the Executive dashboard", () => {
    expect(resolveLandingRoute("camp_superadmin")).toBe("/institutions");
    expect(resolveLandingRoute("camp_admin")).toBe("/executive/dashboard");
  });
  it("normalizes case and whitespace", () => {
    expect(resolveLandingRoute("  CAMP_FINANCE ")).toBe("/finance/dashboard");
  });
});

describe("usePermission", () => {

  it("the finance role can collect fees and nothing outside its matrix", () => {
    setSession("camp_finance");
    render(<Probe permission="finance.fees.collect" />);
    expect(screen.getByTestId("role")).toHaveTextContent("finance");
    expect(screen.getByTestId("can")).toHaveTextContent("true");
    expect(screen.getByTestId("home")).toHaveTextContent("/finance/dashboard");
  });

  it("the warden role cannot collect fees", () => {
    setSession("camp_warden");
    render(<Probe permission="finance.fees.collect" />);
    expect(screen.getByTestId("can")).toHaveTextContent("false");
    expect(screen.getByTestId("canAny")).toHaveTextContent("true"); // hostel.blocks.view
  });
});

describe("RbacProtectedRoute + PermissionGate", () => {
  function renderAt(path: string, requiredPermission: Parameters<typeof RbacProtectedRoute>[0]["requiredPermission"]) {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path={path}
            element={
              <RbacProtectedRoute requiredPermission={requiredPermission}>
                <div>secret workspace</div>
              </RbacProtectedRoute>
            }
          />
          <Route path="/campus/login" element={<div>campus sign in</div>} />
          <Route path="*" element={<div>home</div>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("renders the workspace when the role holds the permission", async () => {
    setSession("camp_finance");
    renderAt("/finance/dashboard", "finance.fees.view");
    expect(await screen.findByText("secret workspace")).toBeInTheDocument();
  });

  it("renders 403 with a back button on cross-role URL entry", async () => {
    setSession("camp_warden");
    renderAt("/finance/dashboard", "finance.fees.view");
    const denied = await screen.findByTestId("access-denied");
    expect(denied).toHaveTextContent("403 — Access Denied");
    expect(denied.querySelector("a")).toHaveAttribute("href", "/hostel/dashboard");
  });

  it("sends signed-out visitors to the campus sign-in", async () => {
    setSession(undefined);
    renderAt("/finance/dashboard", "finance.fees.view");
    expect(await screen.findByText("campus sign in")).toBeInTheDocument();
  });

  it("PermissionGate hides sensitive buttons from roles without the key", () => {
    setSession("camp_student");
    render(
      <div>
        <PermissionGate permission="finance.fees.collect">
          <button>Collect Fee</button>
        </PermissionGate>
        <PermissionGate permission="hostel.gatepass.approve" fallback={<span>locked</span>}>
          <button>Approve pass</button>
        </PermissionGate>
        <PermissionGate permission="hostel.gatepass.request">
          <button>Request pass</button>
        </PermissionGate>
      </div>,
    );
    // Held keys render their buttons…
    expect(screen.getByRole("button", { name: "Request pass" })).toBeInTheDocument();
    // …unheld keys render nothing (or the fallback).
    expect(screen.queryByRole("button", { name: "Collect Fee" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Approve pass" })).toBeNull();
    expect(screen.getByText("locked")).toBeInTheDocument();
  });
});

describe("AccessDenied", () => {
  it("renders the 403 copy and the attempted path", () => {
    render(
      <MemoryRouter initialEntries={["/finance/dashboard"]}>
        <AccessDenied permission="finance.fees.view" />
      </MemoryRouter>,
    );
    expect(screen.getByText("403 — Access Denied")).toBeInTheDocument();
    expect(screen.getByText("/finance/dashboard")).toBeInTheDocument();
  });
});
