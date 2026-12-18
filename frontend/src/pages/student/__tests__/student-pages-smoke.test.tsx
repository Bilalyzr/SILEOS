import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, post: vi.fn() } }));
vi.mock("@/api/institutions", () => ({
  institutionApi: { list: async () => [{ id: 5, name: "Demo Campus" }], overview: async () => ({ institution: { name: "Demo Campus" } }) },
}));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import { StudentAcademics } from "../components/academics/StudentAcademics";
import { StudentCourses } from "../components/courses/StudentCourses";
import { StudentExams } from "../components/exams/StudentExams";
import { StudentFees } from "../components/fees/StudentFees";
import { StudentProgress } from "../components/progress/StudentProgress";
import { StudentRequests } from "../components/requests/StudentRequests";
import { StudentServices } from "../components/services/StudentServices";

// Object-shaped endpoints answer {}, every list endpoint answers [].
const OBJECT_ENDPOINTS = /finance\/my|student\/progress|hostel\/|transport\//;
const wire = () => get.mockImplementation(async (url: string) => ({ data: OBJECT_ENDPOINTS.test(url) ? {} : [] }));

const mount = (Page: () => React.JSX.Element) => {
  useAuthStore.setState({ user: { id: 1, role: "camp_student", display_name: "Sona" } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
  render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider></MemoryRouter>);
};
afterEach(() => { cleanup(); get.mockReset(); });

const pages: Array<[string, () => React.JSX.Element, string]> = [
  ["StudentAcademics", StudentAcademics, "My Academics"],
  ["StudentCourses", StudentCourses, "My Courses"],
  ["StudentExams", StudentExams, "Exams & Results"],
  ["StudentProgress", StudentProgress, "My Progress"],
  ["StudentFees", StudentFees, "My Fees"],
  ["StudentServices", StudentServices, "Campus services"],
  ["StudentRequests", StudentRequests, "Notices & Requests"],
];

describe("student portal pages", () => {
  it.each(pages)("%s mounts with empty data and shows its title", async (_name, Page, title) => {
    wire();
    mount(Page);
    await waitFor(() => expect(screen.getByRole("heading", { name: title })).toBeTruthy());
    await waitFor(() => expect(document.body.textContent ?? "").not.toMatch(/NaN|undefined|\[object Object\]/));
  });

  it.each(pages)("%s shows an inline error with a retry button when the API fails", async (_name, Page, title) => {
    get.mockRejectedValue({ response: { status: 500, data: { detail: "boom" } } });
    mount(Page);
    await waitFor(() => expect(screen.getByRole("heading", { name: title })).toBeTruthy());
    expect((await screen.findAllByRole("button", { name: /try again|retry/i })).length).toBeGreaterThan(0);
  });
});
