import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./student-test-harness";

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, post } }));

import { ProofField } from "../components/academics/ProofField";
import { ProofLink } from "../components/academics/ProofLink";
import { LibraryReservations } from "../components/services/LibraryReservations";

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
afterEach(() => { cleanup(); get.mockReset(); post.mockReset(); });

describe("leave proof upload", () => {
  it("uploads a file as multipart and hands the proof value to the form", async () => {
    post.mockResolvedValue({ data: { proof: "proof:9-abc.pdf" } });
    const onChange = vi.fn();
    wrap(<ProofField institutionId={5} value="" onChange={onChange} />);
    const file = new File(["%PDF-1.4"], "medical.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Proof (optional)"), { target: { files: [file] } });
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("proof:9-abc.pdf"));
    const [url, body] = post.mock.calls[0];
    expect(url).toBe("/institutions/5/student/leave/proof");
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get("file")).toBeTruthy();
  });
  it("refuses a file over 5 MB without calling the server, and shows server refusals inline", async () => {
    const onChange = vi.fn();
    wrap(<ProofField institutionId={5} value="" onChange={onChange} />);
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "huge.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Proof (optional)"), { target: { files: [big] } });
    expect((await screen.findByRole("alert")).textContent).toMatch(/larger than 5 MB/);
    expect(post).not.toHaveBeenCalled();
    post.mockRejectedValue({ response: { status: 415, data: { detail: "Upload a PDF, PNG, JPG or WEBP file." } } });
    fireEvent.change(screen.getByLabelText("Proof (optional)"), { target: { files: [new File(["x"], "a.exe")] } });
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/PDF, PNG, JPG or WEBP/));
  });
  it("shows the uploaded file with a remove button", () => {
    const onChange = vi.fn();
    wrap(<ProofField institutionId={5} value="proof:9-abc.pdf" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove proof" }));
    expect(onChange).toHaveBeenCalledWith("");
  });
  it("opens a stored proof through the authenticated API", async () => {
    get.mockResolvedValue({ data: new Blob(["x"]) });
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined }));
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    wrap(<ProofLink institutionId={5} proofFile="9-abc.pdf" />);
    fireEvent.click(screen.getByRole("button", { name: "View proof" }));
    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(get.mock.calls[0][0]).toBe("/institutions/5/student/leave/proof/9-abc.pdf");
    expect(get.mock.calls[0][1]).toMatchObject({ responseType: "blob" });
  });
});

describe("library reservations", () => {
  const rows = [
    { id: 1, book_title: "Engineering Mathematics", author: "K. Stroud", status: "READY", staff_note: "Collect at desk", created_at: "2026-12-10T00:00:00Z" },
    { id: 2, book_title: "Physics Vol 1", status: "FULFILLED", created_at: "2026-12-01T00:00:00Z" },
  ];
  it("lists reservations with status hints and cancels an open one", async () => {
    get.mockResolvedValue({ data: rows });
    post.mockResolvedValue({ data: {} });
    wrap(<LibraryReservations iid={5} />);
    expect(await screen.findByText("Engineering Mathematics")).toBeTruthy();
    expect(screen.getByText("Collect at desk")).toBeTruthy();
    expect(screen.getByText("Issued to you")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Cancel" })).toHaveLength(1); // only the open one
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/institutions/5/student/library/reservations/1/cancel"));
  });
  it("submits a reservation and shows the server's refusal inline", async () => {
    get.mockResolvedValue({ data: [] });
    post.mockRejectedValue({ response: { status: 409, data: { detail: "You already have an open reservation for this book." } } });
    wrap(<LibraryReservations iid={5} />);
    fireEvent.change(await screen.findByLabelText("Book title"), { target: { value: "Chemistry Basics" } });
    fireEvent.click(screen.getByRole("button", { name: "Reserve" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/institutions/5/student/library/reservations", { book_title: "Chemistry Basics", author: null, note: null }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/already have an open reservation/);
  });
  it("shows an error with Retry when the list cannot load", async () => {
    get.mockRejectedValue({ response: { status: 500, data: { detail: "boom" } } });
    wrap(<LibraryReservations iid={5} />);
    expect((await screen.findAllByRole("alert")).length).toBeGreaterThan(0);
  });
});
