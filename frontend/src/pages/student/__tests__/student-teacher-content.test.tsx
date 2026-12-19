import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./student-test-harness";

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, post } }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import { Assignments } from "../components/courses/Assignments";
import { OpenMaterial } from "../components/courses/OpenMaterial";

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
afterEach(() => { cleanup(); get.mockReset(); post.mockReset(); });

describe("materials a teacher uploaded", () => {
  it("opens an uploaded file through the authenticated API, never as a raw href", async () => {
    get.mockResolvedValue({ data: new Blob(["x"]) });
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined }));
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    wrap(<OpenMaterial institutionId={5} fileUrl={`material:${"a".repeat(32)}.pdf`} type="PDF" />);
    expect(document.querySelector("a")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /download/i }));
    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(get.mock.calls[0][0]).toBe(`/institutions/5/course-materials/files/${"a".repeat(32)}.pdf`);
    expect(get.mock.calls[0][1]).toMatchObject({ responseType: "blob" });
  });
  it("keeps https links as plain links", () => {
    wrap(<OpenMaterial institutionId={5} fileUrl="https://example.com/s" type="LINK" />);
    expect((screen.getByRole("link", { name: /open/i }) as HTMLAnchorElement).href).toBe("https://example.com/s");
  });
});

describe("assignments the teacher returned or closed", () => {
  const base = { id: 4, course_id: 1, title: "Lab 1", instructions: "Do it", due_at: "2020-01-01T10:00:00Z", max_marks: 20, allow_late: false };
  const wire = (rows: unknown[]) => get.mockImplementation(async (url: string) => ({ data: /assignments/.test(url) ? rows : [] }));
  it("shows returned work with the teacher's feedback and lets the student resubmit even past the deadline", async () => {
    wire([{ ...base, status: "PUBLISHED", submission: { status: "ASSIGNED", submitted_at: "2019-12-30T10:00:00Z", marks_obtained: null, faculty_feedback: "Show the steps", needs_revision: true } }]);
    post.mockResolvedValue({ data: {} });
    wrap(<Assignments institutionId={5} />);
    fireEvent.click(await screen.findByRole("button", { name: "Open Lab 1" }));
    expect(await screen.findByText("Returned for revision")).toBeTruthy();
    expect(screen.getByText("Show the steps")).toBeTruthy();
    expect(screen.queryByText(/Deadline has passed/)).toBeNull();
    fireEvent.change(screen.getByPlaceholderText("https://..."), { target: { value: "https://x.example/v2" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit assignment" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/institutions/5/student/assignments/4/submit", { file_url: "https://x.example/v2", student_note: null }));
  });
  it("offers no submit form on a closed assignment", async () => {
    wire([{ ...base, status: "CLOSED", due_at: "2099-01-01T10:00:00Z", submission: null }]);
    wrap(<Assignments institutionId={5} />);
    fireEvent.click(await screen.findByRole("button", { name: "Open Lab 1" }));
    expect(await screen.findByText(/closed and no longer accepts submissions/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Submit assignment" })).toBeNull();
  });
});

describe("class notices from a teacher", () => {
  it("opens an uploaded notice file through the authenticated API and keeps https links as links", async () => {
    const { NoticeAttachment } = await import("../components/requests/NoticeAttachment");
    get.mockResolvedValue({ data: new Blob(["x"]) });
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined }));
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    wrap(<NoticeAttachment institutionId={5} value={`notice:${"b".repeat(32)}.pdf`} />);
    expect(document.querySelector("a")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /open attachment/i }));
    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(get.mock.calls[0][0]).toBe(`/institutions/5/notice-files/${"b".repeat(32)}.pdf`);
    cleanup();
    wrap(<NoticeAttachment institutionId={5} value="https://x.example/a" />);
    expect((screen.getByRole("link", { name: /open attachment/i }) as HTMLAnchorElement).href).toBe("https://x.example/a");
  });
});
