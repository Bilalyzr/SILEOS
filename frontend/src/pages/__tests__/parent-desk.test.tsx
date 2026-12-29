import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { parentDeskService, type GuardianLink } from "@/api/parent-desk";
import { DeskGuardians } from "@/pages/parent-desk/DeskGuardians";
import { AttendanceCalendar } from "@/pages/parent/components/AttendanceCalendar";
import { itemsForRole } from "@/components/layout/CampusWorkspaceShell";
import { hasPermission } from "@/config/permissions";

const LINK: GuardianLink = {
  parent_member_id: 1, student_member_id: 2, parent_name: "Meena", student_name: "Arun", parent_email: "m@example.com", parent_phone: "9000000000",
  relation: "MOTHER", is_primary_contact: true, can_approve_gate_pass: false, can_pay_fees: true, pickup_persons: [],
};
const show = (node: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider>);
const menu = (role: Parameters<typeof itemsForRole>[0]) => JSON.stringify(itemsForRole(role, 1, (p) => hasPermission(role, p)).map((i) => ({ ...i, icon: undefined, children: "children" in i ? i.children?.map((c) => ("to" in c ? c.to : "")) : undefined })));

describe("parent desk", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("lets the office grant gate pass approval to one guardian", async () => {
    vi.spyOn(parentDeskService, "links").mockResolvedValue([LINK]);
    const save = vi.spyOn(parentDeskService, "saveLink").mockResolvedValue({ ...LINK, can_approve_gate_pass: true });
    show(<DeskGuardians iid={5} />);
    await userEvent.click(await screen.findByRole("checkbox", { name: "May approve gate passes and pickup people: Meena for Arun" }));
    expect(save).toHaveBeenCalledWith(5, expect.objectContaining({ parent_member_id: 1, can_approve_gate_pass: true, can_pay_fees: true }));
  });

  it("is in the staff menus and never in a parent's or a student's", () => {
    for (const role of ["admin", "camp_teacher", "hostel", "manager"] as const) {
      expect(menu(role), role).toContain("/guardian-desk");
    }
    for (const role of ["parent", "camp_student", "finance"] as const) {
      expect(menu(role), role).not.toContain("/guardian-desk");
      expect(hasPermission(role, "parent.desk.view"), role).toBe(false);
    }
  });

  it("shows the register as a month and moves between months", async () => {
    render(<AttendanceCalendar records={[{ day: "2026-12-07", status: "absent" }, { day: "2026-11-02", status: "excused" }]} />);
    expect(screen.getByRole("heading", { name: "December 2026" })).toBeInTheDocument();
    expect(screen.getByLabelText("7 December 2026: Absent")).toHaveTextContent("7A");
    await userEvent.click(screen.getByRole("button", { name: "Previous month" }));
    expect(screen.getByLabelText("2 November 2026: On duty")).toHaveTextContent("2OD");
  });
});
