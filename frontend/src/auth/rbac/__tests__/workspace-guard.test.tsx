import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useAuthStore } from "@/store/auth";
import { RbacProtectedRoute } from "../ProtectedRoute";

const at = (path: string, role: string, permission: Parameters<typeof RbacProtectedRoute>[0]["requiredPermission"]) => {
  useAuthStore.setState({ isAuthenticated: true, isLoading: false, hasResolvedAuth: true, user: { id: 1, role } as never });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={path} element={<RbacProtectedRoute requiredPermission={permission}><p>the page</p></RbacProtectedRoute>} />
        <Route path="*" element={<p>sent home</p>} />
      </Routes>
    </MemoryRouter>,
  );
};

describe("workspace guard", () => {
  afterEach(cleanup);

  it.each([["/student/dashboard"], ["/teacher/dashboard"]])("sends a campus admin who types %s back home", (path) => {
    at(path, "camp_admin", "academics.timetable.view");
    expect(screen.getByText("sent home")).toBeInTheDocument();
  });

  it("lets a student open their own workspace", () => {
    at("/student/dashboard", "camp_student", "academics.timetable.view");
    expect(screen.getByText("the page")).toBeInTheDocument();
  });

  it.each([["/hostel/dashboard", "hostel.blocks.view"], ["/transport/dashboard", "transport.routes.view"], ["/finance/dashboard", "finance.reports.view"]] as const)(
    "refuses a teacher on %s", (path, permission) => {
      at(path, "camp_teacher", permission);
      expect(screen.queryByText("the page")).not.toBeInTheDocument();
    });
});
