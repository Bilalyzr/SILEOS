import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useAuthStore } from "@/store/auth";
import { profileRouteFor } from "@/utils/camp-roles";
import { ProfileEntry } from "../profile-entry";

afterEach(() => { cleanup(); useAuthStore.setState({ user: null } as never); });

const mount = (role: string) => {
  useAuthStore.setState({ user: { id: 1, role } } as never);
  return render(
    <MemoryRouter initialEntries={["/profile"]}>
      <Routes>
        <Route path="/profile" element={<ProfileEntry><p>shared account page</p></ProfileEntry>} />
        <Route path="/teacher/profile" element={<p>teacher profile page</p>} />
        <Route path="/parent/profile" element={<p>parent profile page</p>} />
        <Route path="/teacher/dashboard" element={<p>OLD DASHBOARD</p>} />
      </Routes>
    </MemoryRouter>,
  );
};

describe("profile routing for camp_teacher", () => {
  it("maps only camp_teacher to /teacher/profile", () => {
    expect(profileRouteFor("camp_teacher")).toBe("/teacher/profile");
    expect(profileRouteFor("Camp_Teacher ")).toBe("/teacher/profile");
    for (const r of ["camp_student", "camp_admin", "instructor", "student", undefined]) expect(profileRouteFor(r)).toBe("/profile");
  });
  it("sends a camp_teacher from /profile to their own profile page, never the dashboard", () => {
    mount("camp_teacher");
    expect(screen.getByText("teacher profile page")).toBeTruthy();
    expect(screen.queryByText("OLD DASHBOARD")).toBeNull();
    expect(screen.queryByText("shared account page")).toBeNull();
  });
});

describe("profile routing for camp_parent", () => {
  it("sends a camp_parent from /profile to the guardian profile, never a dashboard", () => {
    mount("camp_parent");
    expect(screen.getByText("parent profile page")).toBeTruthy();
    expect(screen.queryByText("shared account page")).toBeNull();
  });
});

describe("bottom-left account menu", () => {
  it("links Profile settings to /teacher/profile for a camp_teacher and /profile for a student", async () => {
    const { DashboardSidebar } = await import("@/components/dashboard/DashboardSidebar");
    const { fireEvent } = await import("@testing-library/react");
    const href = (role: string) => {
      cleanup();
      useAuthStore.setState({ user: { id: 1, role, email: "t@x.example" }, profile: { first_name: "Asha", last_name: "K" } } as never);
      render(<MemoryRouter initialEntries={["/teacher/courses"]}><DashboardSidebar items={[]} role={role as never} /></MemoryRouter>);
      fireEvent.click(screen.getByText("Asha"));
      return (screen.getByText(role === "camp_parent" ? "My Profile" : "Profile settings").closest("a") as HTMLAnchorElement).getAttribute("href");
    };
    expect(href("camp_teacher")).toBe("/teacher/profile");
    expect(href("camp_parent")).toBe("/parent/profile");
    expect(href("student")).toBe("/profile");
  });
});
