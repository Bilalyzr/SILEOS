import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CreateInstitutionModal } from "../create/CreateInstitutionModal";
import { config } from "./provisioning-config.fixture";

const api = vi.hoisted(() => ({ config: vi.fn(), checkSlug: vi.fn(), ownerCandidates: vi.fn(), create: vi.fn(), addField: vi.fn(), updateField: vi.fn(), archiveField: vi.fn() }));
vi.mock("@/api/provisioning", () => ({ provisioningApi: api }));
vi.mock("@/api/upload", () => ({ uploadImage: vi.fn() }));

const close = vi.fn();
const created = vi.fn();
const mount = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
  <CreateInstitutionModal close={close} created={created} /></QueryClientProvider>);
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const onStep = (number: number) => waitFor(() => expect(screen.getByRole("button", { name: new RegExp(`^${number}\\.`) })).toHaveAttribute("aria-current", "step"));

async function toStep(number: number) {
  await screen.findByLabelText("Institution name");
  type("Institution name", "Greenwood College");
  await screen.findByText("Available.");
  for (let i = 1; i < number; i += 1) {
    press("Next");
    await onStep(i + 1);
  }
}

beforeEach(() => {
  vi.resetAllMocks();
  api.config.mockResolvedValue(config);
  api.checkSlug.mockImplementation(async (slug: string) => ({ slug, valid: true, available: slug !== "taken-name" }));
});
afterEach(cleanup);

describe("Create institution wizard", () => {
  it("will not leave a step until it is right", async () => {
    mount();
    await screen.findByLabelText("Institution name");
    press("Next");
    expect(screen.getByText("Enter the institution's name.")).toBeInTheDocument();
    type("Institution name", "Greenwood");
    type("Web address name", "taken-name");
    await waitFor(() => expect(api.checkSlug).toHaveBeenCalledWith("taken-name"));
    await screen.findByText("Already taken.");
    press("Next");
    expect(screen.getByText("This web address is already taken.")).toBeInTheDocument();
  });

  it("requires a custom field that the template requires", async () => {
    api.config.mockResolvedValue({ ...config, customFields: [{ id: 1, key: "board_no", label: "Board number", type: "TEXT", options: [], required: true,
      defaultValue: null, appliesToTypes: [], position: 0, archived: false }] });
    mount();
    await toStep(2);
    press("Next");
    expect(screen.getByText("Board number is required.")).toBeInTheDocument();
    type("Board number *", "CBSE-44");
    press("Next");
    await onStep(3);
  });

  it("marks edited quotas as customized, guards Online Payments and rewrites the summary", async () => {
    mount();
    await toStep(3);
    expect(screen.queryByText("Customized")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /Growth/ }));
    expect(screen.getByLabelText("Total members")).toHaveValue(1000);
    type("Total members", "1500");
    type("Batches", "25");
    expect(screen.getByText("Customized")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: /^Finance/ }));
    expect(screen.getByRole("checkbox", { name: /Online Payments/ })).toBeDisabled();
    press("Next");
    await onStep(4);
    type("Admin name", "Rina Admin");
    type("Admin email", "rina@example.com");
    press("Next");
    await onStep(5);
    const banner = screen.getByTestId("summary-banner");
    expect(banner).toHaveTextContent("Growth plan (customized) with space for 1,500 members, 25 batches and 200 connected courses");
    expect(banner).toHaveTextContent("Rina Admin will own it");
    expect(banner).not.toHaveTextContent("Finance");
  });

  it("sends exactly what was chosen and shows how the owner gets in", async () => {
    api.create.mockResolvedValue({
      institution: { id: 9, name: "Greenwood College" }, subscription: {}, seededItems: ["Academic year 2026-27"],
      ownerAccount: { name: "Rina Admin", email: "rina@example.com", status: "INVITED", inviteUrl: "https://x/reset-password?token=t", temporaryPassword: null, emailStatus: "queued" },
    });
    mount();
    await toStep(3);
    type("Total members", "500");
    type("Batches", "25");
    type("Connected courses", "60");
    press("Next");
    await onStep(4);
    press("Next");
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    type("Admin name", "Rina Admin");
    type("Admin email", "rina@example.com");
    press("Next");
    await onStep(5);
    press("Create institution");
    expect(await screen.findByText("Greenwood College is ready")).toBeInTheDocument();
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({
      slug: "greenwood-college", planPreset: "STARTER", ownerMode: "INVITE_NEW",
      quotas: expect.objectContaining({ maxMembers: 500, maxBatches: 25, maxCourses: 60 }),
      owner: expect.objectContaining({ email: "rina@example.com", sendInviteEmail: true, tempPassword: null }),
    }));
    expect(screen.getByRole("button", { name: "Copy setup link" })).toBeInTheDocument();
    press("View Institution");
    expect(created).toHaveBeenCalledWith(expect.objectContaining({ id: 9 }));
  });

  it("keeps the form and says why when the server refuses", async () => {
    api.create.mockRejectedValue({ response: { data: { detail: "An account with this email already exists." } } });
    mount();
    await toStep(4);
    type("Admin name", "Rina Admin");
    type("Admin email", "rina@example.com");
    press("Next");
    await onStep(5);
    press("Create institution");
    expect(await screen.findByRole("alert")).toHaveTextContent("already exists");
  });

  it("asks before throwing away what was typed", async () => {
    mount();
    await screen.findByLabelText("Institution name");
    type("Institution name", "Half done");
    press("Cancel");
    expect(close).not.toHaveBeenCalled();
    press("Discard");
    expect(close).toHaveBeenCalled();
    expect(within(screen.getByRole("dialog")).getByText("Discard what you have entered?")).toBeInTheDocument();
  });
});
