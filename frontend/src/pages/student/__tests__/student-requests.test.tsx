import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { mountStudent } from "./student-test-harness";

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, post } }));
vi.mock("@/api/institutions", () => ({
  institutionApi: { list: async () => [{ id: 5, name: "Demo Campus" }], overview: async () => ({ institution: { name: "Demo Campus" } }) },
}));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import { StudentRequests } from "../components/requests/StudentRequests";
import { orderNotices, type Announcement } from "../components/requests/NoticesTab";

afterEach(() => { cleanup(); get.mockReset(); post.mockReset(); });

const n = (id: number, read: string | null, created: string): Announcement => ({ id, title: `Notice ${id}`, body: `Body ${id}`, audience: "institution", batch_name: null, created_at: created, read_at: read });
const rows = [n(1, "2026-12-02T00:00:00Z", "2026-12-01T00:00:00Z"), n(2, null, "2026-12-03T00:00:00Z"), n(3, null, "2026-12-05T00:00:00Z")];

describe("orderNotices", () => {
  it("puts unread first, newest first, and filters", () => {
    expect(orderNotices(rows, "all").map((r) => r.id)).toEqual([3, 2, 1]);
    expect(orderNotices(rows, "unread").map((r) => r.id)).toEqual([3, 2]);
    expect(orderNotices(rows, "read").map((r) => r.id)).toEqual([1]);
  });
});

describe("StudentRequests", () => {
  it("reads announcements from the pilot feed and marks one read", async () => {
    get.mockImplementation(async (url: string) => ({ data: /pilot\/announcements/.test(url) ? rows : [] }));
    post.mockResolvedValue({ data: { ...rows[2], read_at: "2026-12-06T00:00:00Z" } });
    mountStudent(StudentRequests);
    expect(await screen.findByText("Notice 3")).toBeTruthy();
    expect(get.mock.calls.some(([u]) => /student\/notices/.test(String(u)))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Mark Notice 3 as read" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/institutions/5/pilot/announcements/3/read"));
    fireEvent.click(screen.getByRole("tab", { name: /Unread/ }));
    expect(screen.getByText("Notice 2")).toBeTruthy();
  });

  it("shows a download button for a ready certificate", async () => {
    get.mockImplementation(async (url: string) => ({
      data: /service-requests/.test(url) ? [{ id: 8, request_type: "BONAFIDE", purpose: "Visa", status: "READY", document_url: "https://x/doc.pdf", created_at: "2026-12-01T00:00:00Z" }] : [],
    }));
    mountStudent(StudentRequests);
    const tab = await screen.findByRole("tab", { name: /Certificates/ });
    fireEvent.mouseDown(tab, { button: 0 });
    fireEvent.click(tab);
    expect(await screen.findByRole("button", { name: "Download document for request 8" })).toBeTruthy();
    expect(screen.getByText("Visa")).toBeTruthy();
  });

  it("shows an inline error with retry when announcements fail", async () => {
    get.mockRejectedValue({ response: { status: 500, data: { detail: "boom" } } });
    mountStudent(StudentRequests);
    expect((await screen.findAllByRole("button", { name: /try again/i })).length).toBeGreaterThan(0);
  });
});
