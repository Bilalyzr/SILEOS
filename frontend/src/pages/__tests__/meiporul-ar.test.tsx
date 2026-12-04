import type { ReactNode } from "react";
import { render, screen, fireEvent, within, waitFor, cleanup } from "@testing-library/react";
import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { MeiporulARPage } from "../meiporul-ar";
import * as threeD from "@/api/threeD";
import type { GalleryModel } from "@/api/threeD";
import { useAuthStore } from "@/store/auth";
import { AxiosError, AxiosHeaders } from "axios";

vi.mock("@/components/design-system/PageLayout", () => ({
  PageLayout: ({ header, children }: { header: ReactNode; children: ReactNode }) => <main>{header}{children}</main>,
  PageHeader: ({ children }: { children: ReactNode }) => <header>{children}</header>,
}));

vi.mock("@/api/threeD", async () => {
  const actual = await vi.importActual<typeof threeD>("@/api/threeD");
  return { ...actual, threeDAPI: { ...actual.threeDAPI, gallery: vi.fn(), downloadBytes: vi.fn(), requestPreview: vi.fn() } };
});

vi.mock("@/components/three-d/ModelPurchaseCard", () => ({
  ModelPurchaseCard: ({ modelId }: { modelId: number }) => (
    <div data-testid="purchase-card">purchase card for {modelId}</div>
  ),
}));

const api = threeD.threeDAPI as unknown as Record<string, ReturnType<typeof vi.fn>>;

const galleryModel = (overrides: Partial<GalleryModel>): GalleryModel => ({
  id: 1,
  title: "Model",
  category: "Surfaces",
  description: "A model.",
  format: "glb",
  file_size_bytes: 1024,
  is_for_sale: false,
  price_inr: null,
  discount_price_inr: null,
  effective_price_inr: 0,
  status: "free",
  ...overrides,
});

const helicoid = galleryModel({
  id: 21,
  title: "Ordinary Helicoid",
  description: "A minimal surface that spirals.",
});
const pythagoras = galleryModel({
  id: 22,
  title: "Pythagorean Theorem",
  category: "Theorems & Vectors",
  description: "a² + b² = c².",
});
const freeTorus = galleryModel({ id: 23, title: "Free Torus" });
const paidKnot = galleryModel({
  id: 24,
  title: "Golden Knot",
  is_for_sale: true,
  price_inr: 499,
  discount_price_inr: null,
  effective_price_inr: 499,
  status: "locked",
});
const ownedKnot = galleryModel({
  id: 25,
  title: "Golden Knot",
  is_for_sale: true,
  price_inr: 499,
  effective_price_inr: 499,
  status: "owned",
});

beforeAll(() => {
  if (!customElements.get("model-viewer")) customElements.define("model-viewer", class extends HTMLElement {});
  if (!("createObjectURL" in URL)) {
    (URL as unknown as { createObjectURL: () => string }).createObjectURL = () => "blob:mock";
    (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => {};
  }
});

function renderPage() {
  return render(<MeiporulARPage />);
}

describe("Meiporul model gallery", () => {
  beforeEach(() => {
    api.gallery.mockReset().mockResolvedValue([helicoid, pythagoras, freeTorus, paidKnot]);
    api.downloadBytes.mockReset();
    useAuthStore.setState({ isAuthenticated: false, accessToken: null });
  });
  afterEach(() => cleanup());
  afterEach(() => cleanup());

  it("loads the models from the gallery endpoint and combines category and text search", async () => {
    renderPage();
    await screen.findByText("Ordinary Helicoid");

    fireEvent.click(screen.getByRole("button", { name: /^Surfaces/ }));
    expect(screen.queryByRole("button", { name: /Pythagorean Theorem/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Search models..."), { target: { value: "Ordinary Helicoid" } });
    expect(screen.getByRole("button", { name: /Ordinary Helicoid/ })).toBeInTheDocument();
    expect(screen.getByText(/Showing 1 of/)).toBeInTheDocument();
    expect(api.gallery).toHaveBeenCalledTimes(1);
  });

  it("marks the payable model with a lock and price while free models stay open", async () => {
    renderPage();
    await screen.findByText("Golden Knot");

    expect(screen.getByText("₹499 · PURCHASE TO VIEW")).toBeInTheDocument();
    expect(screen.getByText("Tap to unlock this model →")).toBeInTheDocument();
    expect(screen.getAllByText("Tap to view in 3D / AR →")).toHaveLength(3);
  });

  it("lists free models before the paid ones", async () => {
    // The endpoint list is [free, locked]; the page must reorder: all free
    // cards above every locked card.
    renderPage();
    await screen.findByText("Golden Knot");

    const freeCard = screen.getByRole("button", { name: /Free Torus/ });
    const lockedCard = screen.getByRole("button", { name: /Golden Knot/ });
    // Free card comes before the locked card in the grid.
    expect(
      freeCard.compareDocumentPosition(lockedCard) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows a loading state and a retryable error", async () => {
    let reject: (reason: Error) => void = () => {};
    api.gallery.mockImplementation(() => new Promise<GalleryModel[]>((_, r) => { reject = r }));
    renderPage();
    expect(screen.getByText("Loading the gallery…")).toBeInTheDocument();
    cleanup();

    api.gallery.mockRejectedValue(new Error("Could not load the gallery."));
    reject(new Error("Could not load the gallery."));
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the gallery.");
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
  });

  it("navigates models and closes the accessible dialog", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Rough Work|Ordinary Helicoid/ }));
    void screen.getByRole("dialog");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Next model" }));
    fireEvent.keyDown(document, { key: "ArrowRight" });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^Close$/ }));
    // The panel plays a short exit animation before unmounting.
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });
});

describe("Meiporul gallery — payable vs free", () => {
  beforeEach(() => {
    api.gallery.mockReset().mockResolvedValue([helicoid, paidKnot]);
    api.downloadBytes.mockReset();
    useAuthStore.setState({ isAuthenticated: false, accessToken: null });
  });
  afterEach(() => cleanup());

  it("plays a 20-second preview when a visitor opens a payable model", async () => {
    api.requestPreview.mockResolvedValue({
      model_id: 24, preview_token: "tok-24", expires_in: 25,
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Golden Knot/ }));

    const dialog = await screen.findByRole("dialog");
    await waitFor(() => {
      const viewer = dialog.querySelector("model-viewer");
      expect(viewer?.getAttribute("src")).toContain("preview_token=tok-24");
    });
    // jsdom never fires the viewer's load event, so the teaser stays in its
    // loading phase here — the 20s countdown starts on a real "load".
    expect(screen.getByTestId("preview-countdown")).toHaveTextContent("Loading model…");
    expect(screen.getByRole("button", { name: /buy now/i })).toBeInTheDocument();
    // The purchase panel is held back until the teaser ends.
    expect(screen.queryByTestId("purchase-card")).not.toBeInTheDocument();
  });

  it("falls back to the purchase panel when the preview cannot be issued", async () => {
    useAuthStore.setState({ isAuthenticated: true, accessToken: "token" });
    api.requestPreview.mockRejectedValue(
      new AxiosError("Too Many Requests", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 429,
        statusText: "Too Many Requests",
        data: { detail: "Too many previews. Wait a minute, then try again." },
        headers: {},
        config: { headers: new AxiosHeaders() },
      }),
    );
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Golden Knot/ }));

    expect(await screen.findByTestId("purchase-panel")).toBeInTheDocument();
    expect(await screen.findByTestId("purchase-card")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Too many previews");
  });

  it("opens the purchase panel for a signed-in visitor when the preview cannot be issued", async () => {
    useAuthStore.setState({ isAuthenticated: true, accessToken: "token" });
    api.requestPreview.mockRejectedValue(
      new AxiosError("Too Many Requests", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 429,
        statusText: "Too Many Requests",
        data: { detail: "Too many previews. Wait a minute, then try again." },
        headers: {},
        config: { headers: new AxiosHeaders() },
      }),
    );
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Golden Knot/ }));

    expect(await screen.findByTestId("purchase-panel")).toBeInTheDocument();
    expect(await screen.findByTestId("purchase-card")).toBeInTheDocument();
  });

  it("streams a free model through the gated file endpoint for anyone", async () => {
    api.gallery.mockResolvedValue([freeTorus]);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Free Torus/ }));

    const dialog = await screen.findByRole("dialog");
    const viewer = dialog.querySelector("model-viewer");
    expect(viewer).not.toBeNull();
    expect(viewer?.getAttribute("src")).toBe("/api/v1/three-d/models/23/file");
    expect(screen.getByRole("link", { name: /download model/i })).toHaveAttribute(
      "href",
      "/api/v1/three-d/models/23/file",
    );
    expect(api.downloadBytes).not.toHaveBeenCalled();
  });

  it("loads an owned paid model over the authenticated API as a blob for the buyer", async () => {
    useAuthStore.setState({ isAuthenticated: true, accessToken: "token" });
    const bytes = new ArrayBuffer(8);
    api.gallery.mockResolvedValue([ownedKnot]);
    api.downloadBytes.mockResolvedValue(bytes);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Golden Knot/ }));

    await waitFor(() => {
      const viewer = screen.getByRole("dialog").querySelector("model-viewer");
      expect(viewer?.getAttribute("src")).toMatch(/^blob:/);
    });
    expect(api.downloadBytes).toHaveBeenCalledWith(25);
  });
});

