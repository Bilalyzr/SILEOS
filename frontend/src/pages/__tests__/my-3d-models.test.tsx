import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import My3DModelsPage from "../my-3d-models";
import * as api from "@/api/threeD";

vi.mock("@/components/design-system/PageLayout", () => ({ PageLayout: ({ header, children }: { header: React.ReactNode; children: React.ReactNode }) => <div>{header}{children}</div> }));
vi.mock("@/components/design-system/PageBanner", () => ({ PageBanner: ({ title }: { title: string }) => <h1>{title}</h1> }));
vi.mock("@/components/three-d/ThreeDViewer", () => ({ default: ({ modelId }: { modelId: number }) => <div data-testid="viewer">viewer {modelId}</div> }));
vi.mock("@/api/threeD", async () => {
  const actual = await vi.importActual<typeof api>("@/api/threeD");
  return { ...actual, threeDAPI: { ...actual.threeDAPI, purchases: vi.fn() } };
});
const purchases = api.threeDAPI.purchases as unknown as ReturnType<typeof vi.fn>;

afterEach(() => cleanup());
const renderPage = () => render(<MemoryRouter><My3DModelsPage /></MemoryRouter>);

describe("My 3D models", () => {
  it("lists what the user bought with the amount paid, and opens a model", async () => {
    purchases.mockResolvedValue({ purchases: [
      { model_id: 3, title: "Heart", granted_at: "2026-12-02T10:00:00Z", source: "purchase", order_id: 8, amount_inr: 400 },
      { model_id: 4, title: "Lung", granted_at: null, source: "admin", order_id: null, amount_inr: null },
    ] });
    renderPage();
    const heart = await screen.findByTestId("purchase-3");
    expect(heart).toHaveTextContent("Heart");
    expect(heart).toHaveTextContent("Paid ₹400");
    expect(screen.getByTestId("purchase-4")).toHaveTextContent("Given by an administrator");
    expect(screen.queryByTestId("viewer")).toBeNull();
    fireEvent.click(heart.querySelector("button")!);
    expect(await screen.findByTestId("viewer")).toHaveTextContent("viewer 3");
    fireEvent.click(heart.querySelector("button")!);
    await waitFor(() => expect(screen.queryByTestId("viewer")).toBeNull());
  });

  it("shows a model opened through a campus licence, with the campus and the end date", async () => {
    purchases.mockResolvedValue({ purchases: [
      { model_id: 5, title: "Kidney", granted_at: "2026-12-02T10:00:00Z", source: "campus_license", order_id: null, amount_inr: null, campus: "Greenwood College", valid_until: "2027-12-01" },
      { model_id: 6, title: "Eye", granted_at: null, source: "campus_license", order_id: null, amount_inr: null, campus: "Greenwood College", valid_until: null },
    ] });
    renderPage();
    const kidney = await screen.findByTestId("purchase-note-5");
    expect(kidney).toHaveTextContent("Included with the Greenwood College licence, until");
    expect(kidney).not.toHaveTextContent("Paid");
    expect(screen.getByTestId("purchase-note-6")).toHaveTextContent("Included with the Greenwood College licence");
    expect(screen.getByTestId("purchase-note-6")).not.toHaveTextContent("until");
  });

  it("explains an empty list", async () => {
    purchases.mockResolvedValue({ purchases: [] });
    renderPage();
    expect(await screen.findByTestId("no-models")).toHaveTextContent("not bought any 3D models");
  });

  it("shows the server's reason when the list cannot load", async () => {
    purchases.mockRejectedValue({ response: { data: { detail: "Not authenticated" } } });
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Not authenticated");
  });
});
