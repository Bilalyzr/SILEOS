import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CampusFilterBar, type FilterControl } from "../CampusFilterBar";

afterEach(cleanup);

const DEFAULTS = { q: "", status: "pending" };
const CONTROLS: FilterControl[] = [
  { kind: "search", key: "q", label: "Search passes", placeholder: "Resident" },
  { kind: "select", key: "status", label: "Status", options: [{ value: "pending", label: "pending" }, { value: "approved", label: "approved" }] },
];

function Harness({ initial = DEFAULTS, onClear = () => {} }: { initial?: Record<string, string>; onClear?: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(initial);
  return (
    <CampusFilterBar
      controls={CONTROLS}
      values={values}
      defaults={DEFAULTS}
      onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
      onClear={() => {
        onClear();
        setValues(DEFAULTS);
      }}
      shown={2}
      total={9}
      noun="passes"
    />
  );
}

describe("CampusFilterBar", () => {
  it("shows no chips and no Clear all while everything is at its default", () => {
    render(<Harness />);
    expect(screen.queryByText("Clear all")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Showing 2 of 9 passes");
  });
  it("turns a changed filter into a chip that removes it", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "approved" } });
    const chip = screen.getByRole("button", { name: "Remove filter Status: approved" });
    fireEvent.click(chip);
    expect((screen.getByLabelText("Status") as HTMLSelectElement).value).toBe("pending");
    expect(screen.queryByRole("list", { name: "Active filters" })).toBeNull();
  });
  it("clears every filter with Clear all", () => {
    const onClear = vi.fn();
    render(<Harness initial={{ q: "asha", status: "approved" }} onClear={onClear} />);
    expect(screen.getAllByRole("button", { name: /Remove filter/ })).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    expect(onClear).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Remove filter/ })).toBeNull();
  });
  it("waits for typing to pause before it filters", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<CampusFilterBar controls={CONTROLS} values={DEFAULTS} defaults={DEFAULTS} onChange={onChange} onClear={() => {}} />);
    fireEvent.change(screen.getByLabelText("Search passes"), { target: { value: "as" } });
    fireEvent.change(screen.getByLabelText("Search passes"), { target: { value: "asha " } });
    expect(onChange).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(350);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ q: "asha" });
    vi.useRealTimers();
  });
});
