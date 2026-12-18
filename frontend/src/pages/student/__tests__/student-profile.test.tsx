import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, put: vi.fn() } }));
vi.mock("@/api/institutions", () => ({
  institutionApi: { list: async () => [{ id: 5, name: "Demo Campus" }], overview: async () => ({ institution: { name: "Demo Campus" } }) },
}));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import { StudentProfile } from "../components/profile/StudentProfile";

const record = {
  member_id: 9, name: "Sona R", email: "sona@example.test", role: "student", department: "Mechanical",
  phone: "9000000001", address: "", date_of_birth: null, blood_group: "O+", medical_notes: "",
  guardian_name: "R. Kumar", guardian_relation: "Father", guardian_phone: "9000000002", guardian_verified: true,
  emergency_contact: "", notify_email: true, notify_sms: false, notify_push: true,
  id_qr_payload: "campus-os:student:5:9", id_qr: "data:image/svg+xml;base64,AAA",
};
const mount = () => {
  useAuthStore.setState({ user: { id: 1, role: "camp_student", display_name: "Sona" } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
  render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><StudentProfile /></QueryClientProvider></MemoryRouter>);
};
afterEach(() => cleanup());

describe("student profile", () => {
  it("shows the verified guardian record, blood group and a scannable ID", async () => {
    get.mockResolvedValue({ data: record });
    mount();
    await waitFor(() => expect(screen.getByText("R. Kumar")).toBeTruthy());
    expect(screen.getByText("Verified")).toBeTruthy();
    expect(screen.getByText("O+")).toBeTruthy();
    expect(screen.getByAltText("Student ID QR code")).toBeTruthy();
    expect(screen.getByText("Save changes")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/NaN|undefined|\[object/);
  });
  it("shows a retry state when the profile cannot load", async () => {
    get.mockRejectedValue({ response: { status: 500, data: { detail: "boom" } } });
    mount();
    expect((await screen.findAllByRole("alert")).length).toBeGreaterThan(0);
  });
});
