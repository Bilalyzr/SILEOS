import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Subscription } from "@/types/subscription";
import { PlanForm } from "../PlanForm";

const tenant: Subscription = {
  institutionId: 5, name: "Demo College", planName: "Growth", tier: "GROWTH", billingCycle: "ANNUAL", status: "ACTIVE",
  renewalDate: null, graceEndsOn: null, daysToRenewal: null, price: 120000,
  limits: { maxStudents: 500, maxStaff: 40, maxStorageGb: 100, maxMonthlySms: 1000 },
  seats: { students: { used: 1, limit: 500, pct: 0, warning: false }, staff: { used: 1, limit: 40, pct: 2, warning: false } }, modules: [],
};
afterEach(cleanup);

describe("subscription plan form", () => {
  it("saves exact quotas", () => {
    const save = vi.fn();
    render(<PlanForm tenant={tenant} saving={false} onSave={save} />);
    fireEvent.change(screen.getByLabelText("Max students"), { target: { value: "750" } });
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ limits: expect.objectContaining({ maxStudents: 750, maxStaff: 40 }) }));
  });
  it("asks before suspending a campus", () => {
    const save = vi.fn();
    render(<PlanForm tenant={tenant} saving={false} onSave={save} />);
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "SUSPENDED" } });
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Suspend campus" }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ status: "SUSPENDED" }));
  });
});
