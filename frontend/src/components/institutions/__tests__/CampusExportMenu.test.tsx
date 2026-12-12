import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const open = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("@/api/campus-exams", () => ({ openBlob: open }));
vi.mock("react-hot-toast", () => ({ default: toast }));

import { CampusExportMenu } from "../CampusExportMenu";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("CampusExportMenu", () => {
  it("offers CSV, Excel and PDF and downloads the one chosen with its own extension", async () => {
    const blob = new Blob(["x"]);
    const fetch = vi.fn().mockResolvedValue(blob);
    render(<CampusExportMenu label="Export day sheet" filename="cash-desk-2026-12-12" fetch={fetch} />);
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Export day sheet" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["CSV .csv", "Excel .xlsx", "PDF .pdf"]);
    fireEvent.click(screen.getByRole("menuitem", { name: /Excel/ }));
    await waitFor(() => expect(open).toHaveBeenCalledWith(blob, "cash-desk-2026-12-12.xlsx"));
    expect(fetch).toHaveBeenCalledWith("xlsx");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("can offer fewer formats and closes on Escape", () => {
    render(<CampusExportMenu filename="x" formats={["csv", "pdf"]} fetch={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    expect(screen.getAllByRole("menuitem")).toHaveLength(2);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("shows the server's reason when a download is refused, even though it arrives as a file", async () => {
    const refusal = new Blob([JSON.stringify({ detail: "This report has 60,000 rows, too many for XLSX. Narrow the filters or choose CSV." })]);
    const fetch = vi.fn().mockRejectedValue({ response: { data: refusal } });
    render(<CampusExportMenu filename="x" fetch={fetch} />);
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Excel/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("too many for XLSX")));
    expect(open).not.toHaveBeenCalled();
  });

  it("falls back to a plain message when there is no reason", async () => {
    render(<CampusExportMenu filename="x" fetch={vi.fn().mockRejectedValue(new Error("Network Error"))} />);
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /CSV/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Network Error"));
  });
});
