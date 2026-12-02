import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { ModelPricingDialog } from "../ModelPricingDialog";
import * as api from "@/api/labs";
import type { LibraryModel } from "@/api/labs";

vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/api/labs", async () => {
  const actual = await vi.importActual<typeof api>("@/api/labs");
  return { ...actual, contentLibraryAdmin: { ...actual.contentLibraryAdmin, setModelPricing: vi.fn(), createLicenceOffer: vi.fn() } };
});
const setModelPricing = api.contentLibraryAdmin.setModelPricing as unknown as ReturnType<typeof vi.fn>;
const createLicenceOffer = api.contentLibraryAdmin.createLicenceOffer as unknown as ReturnType<typeof vi.fn>;

const model = (over: Partial<LibraryModel> = {}): LibraryModel => ({
  id: 7, title: "Heart", format: "glb", file_size_bytes: 1000, created_at: "2026-12-02", owner_id: 1, is_library: true, ...over,
});

const renderDialog = (m: LibraryModel = model(), props: Partial<{ close: () => void; saved: () => Promise<void> }> = {}) =>
  render(<ModelPricingDialog model={m} close={props.close ?? (() => undefined)} saved={props.saved ?? (async () => undefined)} />);

const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  setModelPricing.mockReset();
  createLicenceOffer.mockReset();
});
afterEach(() => cleanup());

describe("ModelPricingDialog", () => {
  it("saves a valid price set as whole rupees and closes", async () => {
    setModelPricing.mockResolvedValue(model());
    const close = vi.fn();
    const saved = vi.fn().mockResolvedValue(undefined);
    renderDialog(model(), { close, saved });
    type(/^Price \(/, "499");
    type(/^Discount price/, "299");
    type(/^Campus licence price/, "4999");
    fireEvent.click(screen.getByRole("checkbox", { name: /On sale/ }));
    expect(screen.getByTestId("pricing-preview")).toHaveTextContent("₹299");
    fireEvent.click(screen.getByRole("button", { name: "Save price" }));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(setModelPricing).toHaveBeenCalledWith(7, { price_inr: 499, discount_price_inr: 299, campus_price_inr: 4999, is_for_sale: true });
    expect(saved).toHaveBeenCalled();
  });

  it("starts from the model's current price", () => {
    renderDialog(model({ price_inr: 499, discount_price_inr: 299, is_for_sale: true }));
    expect(screen.getByLabelText(/^Price \(/)).toHaveValue("499");
    expect(screen.getByLabelText(/^Discount price/)).toHaveValue("299");
    expect(screen.getByRole("checkbox", { name: /On sale/ })).toBeChecked();
  });

  it.each([
    ["12.5", "", "whole rupees"],
    ["100", "100", "lower than the price"],
    ["", "50", "Set a price before"],
  ])("explains a bad price (%s / %s) without calling the server", async (price, discount, message) => {
    renderDialog();
    type(/^Price \(/, price);
    type(/^Discount price/, discount);
    fireEvent.click(screen.getByRole("button", { name: "Save price" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(setModelPricing).not.toHaveBeenCalled();
  });

  it("cannot put a model on sale without a price", async () => {
    renderDialog();
    fireEvent.click(screen.getByRole("checkbox", { name: /On sale/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save price" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("needs a price");
    expect(setModelPricing).not.toHaveBeenCalled();
  });

  it("clearing the price makes the model free", async () => {
    setModelPricing.mockResolvedValue(model());
    renderDialog(model({ price_inr: 499, is_for_sale: true }));
    type(/^Price \(/, "");
    fireEvent.click(screen.getByRole("button", { name: "Save price" }));
    await waitFor(() => expect(setModelPricing).toHaveBeenCalled());
    expect(setModelPricing).toHaveBeenCalledWith(7, { price_inr: null, discount_price_inr: null, campus_price_inr: null, is_for_sale: false });
  });

  it("shows the server's reason when saving fails and stays open", async () => {
    setModelPricing.mockRejectedValue({ response: { data: { detail: "Only library models can have a price." } } });
    const close = vi.fn();
    renderDialog(model(), { close });
    type(/^Price \(/, "499");
    fireEvent.click(screen.getByRole("button", { name: "Save price" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Only library models can have a price.");
    expect(close).not.toHaveBeenCalled();
  });

  it("tells the admin that buyers keep access", () => {
    renderDialog(model({ price_inr: 499, sales: { buyers: 3, hand_grants: 0, orders: 3, revenue_inr: 1497, refunded: 0, refunded_inr: 0 } }));
    expect(screen.getByTestId("pricing-buyers-note")).toHaveTextContent("3 people have bought this model");
    type(/^Price \(/, "");
    expect(screen.getByTestId("pricing-buyers-note")).toHaveTextContent("free for everyone");
  });

  it("shows no buyer note for a model nobody has bought", () => {
    renderDialog(model({ price_inr: 499 }));
    expect(screen.queryByTestId("pricing-buyers-note")).toBeNull();
  });

  it("offers the campus licence offer only when a campus price is saved", () => {
    const { unmount } = renderDialog(model({ price_inr: 499 }));
    expect(screen.queryByTestId("licence-offer-box")).toBeNull();
    unmount();
    renderDialog(model({ price_inr: 499, campus_price_inr: 4999 }));
    expect(screen.getByTestId("licence-offer-box")).toHaveTextContent("₹4,999");
    expect(screen.getByTestId("licence-offer-box")).toHaveTextContent("asset_license");
    expect(screen.getByRole("button", { name: "Create campus licence offer" })).toBeEnabled();
  });

  it("creates the licence offer and says whether it is new", async () => {
    createLicenceOffer.mockResolvedValueOnce({ id: 3, sku: "MODEL-7-CAMPUS-4999", name: "x", unit_amount: 4999, billing_model: "one_time", created: true });
    renderDialog(model({ price_inr: 499, campus_price_inr: 4999 }));
    fireEvent.click(screen.getByRole("button", { name: "Create campus licence offer" }));
    expect(await screen.findByTestId("licence-offer-note")).toHaveTextContent("Offer MODEL-7-CAMPUS-4999 created at ₹4,999");
    expect(createLicenceOffer).toHaveBeenCalledWith(7);
    createLicenceOffer.mockResolvedValueOnce({ id: 3, sku: "MODEL-7-CAMPUS-4999", name: "x", unit_amount: 4999, billing_model: "one_time", created: false });
    fireEvent.click(screen.getByRole("button", { name: "Create campus licence offer" }));
    await waitFor(() => expect(screen.getByTestId("licence-offer-note")).toHaveTextContent("already exists"));
  });

  it("shows the server's reason when the licence offer cannot be created", async () => {
    createLicenceOffer.mockRejectedValue({ response: { data: { detail: "Set a campus licence price on this library model first." } } });
    renderDialog(model({ price_inr: 499, campus_price_inr: 4999 }));
    fireEvent.click(screen.getByRole("button", { name: "Create campus licence offer" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Set a campus licence price");
  });
});
