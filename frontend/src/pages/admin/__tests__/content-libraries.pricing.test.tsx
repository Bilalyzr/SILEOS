import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, within, waitFor } from "@testing-library/react";
import ContentLibrariesPage from "../content-libraries";
import * as api from "@/api/labs";
import type { LibraryModel } from "@/api/labs";

vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/design-system/PageLayout", () => ({
  PageLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
vi.mock("@/components/labs/VirtualLabPlayer", () => ({ VirtualLabPlayer: () => null }));
vi.mock("@/api/labs", async () => {
  const actual = await vi.importActual<typeof api>("@/api/labs");
  return {
    ...actual,
    contentLibraryAdmin: {
      ...actual.contentLibraryAdmin,
      listLabs: vi.fn().mockResolvedValue({ labs: [], builtin: [] }),
      listPrebuiltGames: vi.fn().mockResolvedValue({ games: [] }),
      listLibraryModels: vi.fn(),
      patchModel: vi.fn(),
      setModelPricing: vi.fn(),
    },
  };
});
const admin = api.contentLibraryAdmin as unknown as Record<string, ReturnType<typeof vi.fn>>;

const base = { format: "glb", file_size_bytes: 2097152, created_at: "2026-12-02", owner_id: 1, is_library: true };
const free: LibraryModel = { ...base, id: 1, title: "Free cube", price_inr: null };
const priced: LibraryModel = {
  ...base, id: 2, title: "Heart", price_inr: 500, discount_price_inr: 400, effective_price_inr: 400, is_paid: true, is_for_sale: true,
  sales: { buyers: 2, hand_grants: 1, orders: 2, revenue_inr: 800, refunded: 1, refunded_inr: 400, licences: 2 },
};

async function openThreeD() {
  admin.listLibraryModels.mockResolvedValue({ models: [free, priced] });
  render(<ContentLibrariesPage />);
  fireEvent.click(await screen.findByRole("tab", { name: /3D Assets/ }));
  await screen.findByText("Heart");
}

afterEach(() => cleanup());

describe("Admin 3D library pricing", () => {
  it("shows each model's price, sale state and sales", async () => {
    await openThreeD();
    expect(screen.getByTestId("model-price-1")).toHaveTextContent("Free");
    expect(screen.getByTestId("model-price-2")).toHaveTextContent("₹400 (was ₹500)");
    expect(screen.getByTestId("model-price-2")).toHaveTextContent("On sale");
    expect(screen.getByTestId("model-sales-1")).toHaveTextContent("None yet");
    const sales = screen.getByTestId("model-sales-2");
    expect(sales).toHaveTextContent("2 buyers");
    expect(sales).toHaveTextContent("₹800");
    expect(sales).toHaveTextContent("1 refunded (₹400)");
    expect(sales).toHaveTextContent("1 given by hand");
    expect(sales).toHaveTextContent("2 campus licences");
  });

  it("will not unshare a priced model, but will unshare a free one", async () => {
    await openThreeD();
    const rows = screen.getAllByRole("row");
    expect(within(rows[1]).getByRole("button", { name: "Unshare" })).toBeEnabled();      // free cube
    expect(within(rows[2]).getByRole("button", { name: "Unshare" })).toBeDisabled();     // priced heart
  });

  it("opens the pricing dialog from the row and reloads after saving", async () => {
    await openThreeD();
    admin.setModelPricing.mockResolvedValue(free);
    const rows = screen.getAllByRole("row");
    fireEvent.click(within(rows[1]).getByRole("button", { name: /Set price/ }));
    fireEvent.change(await screen.findByLabelText(/^Price \(/), { target: { value: "250" } });
    fireEvent.click(screen.getByRole("button", { name: "Save price" }));
    await waitFor(() => expect(admin.setModelPricing).toHaveBeenCalledWith(1, expect.objectContaining({ price_inr: 250 })));
    await waitFor(() => expect(admin.listLibraryModels.mock.calls.length).toBeGreaterThan(1));
  });

  it("offers Edit price for a priced model", async () => {
    await openThreeD();
    expect(within(screen.getAllByRole("row")[2]).getByRole("button", { name: /Edit price/ })).toBeInTheDocument();
  });

  it("renames a model in place and keeps the row in sync", async () => {
    await openThreeD();
    admin.patchModel.mockResolvedValue({ ...free, title: "Rounded cube" });

    const row = screen.getAllByRole("row")[1];
    fireEvent.click(within(row).getByRole("button", { name: "Rename" }));

    const input = await screen.findByLabelText("Rename model #1");
    fireEvent.change(input, { target: { value: "Rounded cube" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(admin.patchModel).toHaveBeenCalledWith(1, { title: "Rounded cube" }),
    );
    expect(screen.getByText("Rounded cube")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
  });
});
