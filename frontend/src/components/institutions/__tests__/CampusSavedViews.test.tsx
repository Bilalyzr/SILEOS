import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { CampusSavedViews, viewQuery } from "../CampusSavedViews";

const api = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), remove: vi.fn() }));
vi.mock("@/api/campus-saved-views", () => ({ savedViewsApi: api }));

const DEFAULTS = { status: "pending", q: "", period: "30" };
const mount = (props: Partial<React.ComponentProps<typeof CampusSavedViews>> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CampusSavedViews institutionId={3} page="hostel" values={{ status: "approved", q: "raj", period: "30" }} defaults={DEFAULTS} onApply={vi.fn()} {...props} />
    </QueryClientProvider>,
  );

beforeEach(() => {
  api.list.mockReset().mockResolvedValue([]);
  api.create.mockReset().mockResolvedValue({ id: 1 });
  api.remove.mockReset().mockResolvedValue({});
});

describe("saved views", () => {
  it("stores only the filters that differ from the defaults, and none that are skipped", () => {
    expect(viewQuery({ status: "approved", q: "raj", period: "30", view: "finance" }, { ...DEFAULTS, view: "own" }, ["view"])).toBe("status=approved&q=raj");
    expect(viewQuery(DEFAULTS, DEFAULTS)).toBe("");
  });

  it("saves the current filters under a name", async () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Saved views" }));
    expect(await screen.findByText("Nothing saved for this page yet.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("View name"), { target: { value: "Late passes" } });
    fireEvent.click(screen.getByRole("button", { name: "Save view" }));
    await waitFor(() => expect(api.create).toHaveBeenCalledWith(3, { page: "hostel", name: "Late passes", query: "status=approved&q=raj", shared: false }));
  });

  it("will not save when no filter is set", async () => {
    mount({ values: DEFAULTS });
    fireEvent.click(screen.getByRole("button", { name: "Saved views" }));
    fireEvent.change(screen.getByLabelText("View name"), { target: { value: "Nothing" } });
    expect((screen.getByRole("button", { name: "Save view" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("applies a view by resetting every filter, so nothing from the screen is left over", async () => {
    api.list.mockResolvedValue([{ id: 9, page: "hostel", name: "Returned", query: "status=returned", shared: false, mine: true }]);
    const onApply = vi.fn();
    mount({ onApply });
    fireEvent.click(screen.getByRole("button", { name: "Saved views" }));
    fireEvent.click(await screen.findByRole("button", { name: "Returned" }));
    expect(onApply).toHaveBeenCalledWith({ status: "returned", q: "", period: "30" });
  });

  it("offers sharing and deleting a shared view only to those who may", async () => {
    api.list.mockResolvedValue([{ id: 2, page: "hostel", name: "Campus view", query: "q=a", shared: true, mine: false }]);
    const first = mount();
    fireEvent.click(screen.getByRole("button", { name: "Saved views" }));
    expect(await screen.findByText(/shared/)).toBeTruthy();
    expect(screen.queryByLabelText(/Share with the campus/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete view Campus view" })).toBeNull();
    first.unmount();
    mount({ canShare: true });
    fireEvent.click(screen.getByRole("button", { name: "Saved views" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete view Campus view" }));
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith(3, 2));
    expect(screen.getByLabelText(/Share with the campus/)).toBeTruthy();
  });
});
