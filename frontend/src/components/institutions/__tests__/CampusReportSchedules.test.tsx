import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CampusReportSchedules } from "../CampusReportSchedules";

const api = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), setActive: vi.fn(), sendNow: vi.fn(), remove: vi.fn() }));
vi.mock("@/api/campus-report-schedules", () => ({ reportSchedulesApi: api }));

const people = [
  { member_id: 1, name: "Asha Owner", role: "owner" },
  { member_id: 2, name: "Farid Finance", role: "finance" },
];
const schedule = { id: 7, report: "aging", report_label: "Outstanding fees by age", frequency: "weekly", when: "every Monday", format: "xlsx", recipients: [people[1]], active: true, next_run_at: "2027-01-04T01:30:00+00:00", last_run_at: null, last_status: "", last_note: "" };
const mount = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CampusReportSchedules institutionId={3} />
    </QueryClientProvider>,
  );

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.list.mockResolvedValue({ schedules: [], recipients: people });
  api.create.mockResolvedValue(schedule);
});

describe("scheduled reports", () => {
  it("offers only the campus members the server listed, and needs at least one", async () => {
    mount();
    expect(await screen.findByText("Nothing is scheduled yet.")).toBeTruthy();
    expect(screen.getByLabelText(/Farid Finance/)).toBeTruthy();
    expect(screen.queryByLabelText(/email/i)).toBeNull(); // no way to type an address
    expect((screen.getByRole("button", { name: "Schedule" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("creates a schedule for the chosen people", async () => {
    mount();
    fireEvent.click(await screen.findByLabelText(/Farid Finance/));
    fireEvent.change(screen.getByLabelText("Send"), { target: { value: "monthly" } });
    fireEvent.change(screen.getByLabelText("Format"), { target: { value: "pdf" } });
    fireEvent.click(screen.getByRole("button", { name: "Schedule" }));
    await waitFor(() => expect(api.create).toHaveBeenCalledWith(3, { report: "aging", frequency: "monthly", format: "pdf", member_ids: [2] }));
  });

  it("stops at five recipients", async () => {
    api.list.mockResolvedValue({ schedules: [], recipients: Array.from({ length: 6 }, (_, i) => ({ member_id: i + 1, name: `Person ${i + 1}`, role: "finance" })) });
    mount();
    for (let i = 1; i <= 5; i++) fireEvent.click(await screen.findByLabelText(new RegExp(`Person ${i}\\b`)));
    expect((screen.getByLabelText(/Person 6/) as HTMLInputElement).disabled).toBe(true);
  });

  it("shows the last outcome and lets the owner send now, pause and delete", async () => {
    api.list.mockResolvedValue({ schedules: [{ ...schedule, last_status: "failed", last_note: "Email is not set up on this server, so nothing was sent." }], recipients: people });
    api.sendNow.mockResolvedValue(schedule);
    api.setActive.mockResolvedValue({ ...schedule, active: false });
    api.remove.mockResolvedValue({});
    mount();
    expect(await screen.findByText(/Not sent: Email is not set up/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Send now" }));
    await waitFor(() => expect(api.sendNow).toHaveBeenCalledWith(3, 7));
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    await waitFor(() => expect(api.setActive).toHaveBeenCalledWith(3, 7, false));
    fireEvent.click(screen.getByRole("button", { name: "Delete Outstanding fees by age schedule" }));
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith(3, 7));
  });

  it("shows the server's reason when it refuses", async () => {
    api.create.mockRejectedValue({ response: { data: { detail: "A campus can have 5 scheduled reports. Delete one first." } } });
    mount();
    fireEvent.click(await screen.findByLabelText(/Farid Finance/));
    fireEvent.click(screen.getByRole("button", { name: "Schedule" }));
    expect((await screen.findByRole("alert")).textContent).toContain("A campus can have 5");
  });
});
