import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ModelPurchaseCard } from "../ModelPurchaseCard";
import * as api from "@/api/threeD";
import type { ModelOffer } from "@/api/threeD";
import { useAuthStore } from "@/store/auth";

const navigate = vi.fn();
vi.mock("react-router-dom", async () => ({ ...(await vi.importActual<object>("react-router-dom")), useNavigate: () => navigate }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/utils/razorpay", () => ({ ensureRazorpayLoaded: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/api/threeD", async () => {
  const actual = await vi.importActual<typeof api>("@/api/threeD");
  return { ...actual, threeDAPI: { ...actual.threeDAPI, offer: vi.fn(), createOrder: vi.fn(), verifyPayment: vi.fn() } };
});
const threeD = api.threeDAPI as unknown as Record<string, ReturnType<typeof vi.fn>>;

const offer = (over: Partial<ModelOffer> = {}): ModelOffer => ({
  model_id: 5, title: "Heart", is_paid: true, price_inr: 500, discount_price_inr: 400, effective_price_inr: 400,
  has_access: false, access_reason: null, can_buy_now: true, ...over,
});

type CheckoutOptions = { key: string; amount: number; order_id: string; handler: (r: Record<string, string>) => Promise<void>; modal: { ondismiss: () => void } };
let opened: CheckoutOptions | null = null;

beforeEach(() => {
  opened = null;
  [threeD.offer, threeD.createOrder, threeD.verifyPayment].forEach((fn) => fn.mockReset());
  navigate.mockReset();
  (window as unknown as { Razorpay: unknown }).Razorpay = class {
    constructor(options: CheckoutOptions) { opened = options; }
    open() {}
    on() {}
  };
  useAuthStore.setState({ isAuthenticated: true, user: { id: 9, display_name: "Asha", user_email: "asha@example.com" } as never });
});
afterEach(() => cleanup());

const renderCard = (onUnlocked = vi.fn()) => ({
  onUnlocked,
  ...render(<MemoryRouter><ModelPurchaseCard modelId={5} onUnlocked={onUnlocked} /></MemoryRouter>),
});

describe("ModelPurchaseCard", () => {
  it("shows the price, the old price and a Buy button", async () => {
    threeD.offer.mockResolvedValue(offer());
    renderCard();
    expect(await screen.findByTestId("model-purchase-card")).toHaveTextContent("“Heart” is a paid 3D model");
    expect(screen.getByTestId("model-price")).toHaveTextContent("₹400");
    expect(screen.getByTestId("model-purchase-card")).toHaveTextContent("was ₹500");
    expect(screen.getByTestId("model-purchase-card")).toHaveTextContent("GST included");
    expect(screen.getByRole("button", { name: "Buy · ₹400" })).toBeEnabled();
  });

  it("pays through Razorpay, verifies on the server, and only then unlocks", async () => {
    threeD.offer.mockResolvedValue(offer());
    threeD.createOrder.mockResolvedValue({ order_id: "order_1", amount: 40000, currency: "INR", key_id: "rzp_test_x" });
    threeD.verifyPayment.mockResolvedValue({ success: true, message: "ok" });
    const { onUnlocked } = renderCard();
    fireEvent.click(await screen.findByRole("button", { name: /^Buy/ }));
    await waitFor(() => expect(opened).not.toBeNull());
    expect(threeD.createOrder).toHaveBeenCalledWith(5);
    expect(opened).toMatchObject({ key: "rzp_test_x", amount: 40000, order_id: "order_1" });
    expect(onUnlocked).not.toHaveBeenCalled();                    // nothing is unlocked by opening the window
    expect(threeD.verifyPayment).not.toHaveBeenCalled();
    await opened!.handler({ razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "sig" });
    expect(threeD.verifyPayment).toHaveBeenCalledWith(5, { razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "sig" });
    expect(onUnlocked).toHaveBeenCalledTimes(1);
  });

  it("stays locked and shows the reason when verification fails", async () => {
    threeD.offer.mockResolvedValue(offer());
    threeD.createOrder.mockResolvedValue({ order_id: "order_1", amount: 40000, currency: "INR", key_id: "k" });
    threeD.verifyPayment.mockRejectedValue({ response: { data: { detail: "Invalid payment signature" } } });
    const { onUnlocked } = renderCard();
    fireEvent.click(await screen.findByRole("button", { name: /^Buy/ }));
    await waitFor(() => expect(opened).not.toBeNull());
    await opened!.handler({ razorpay_order_id: "o", razorpay_payment_id: "p", razorpay_signature: "s" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid payment signature");
    expect(onUnlocked).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /^Buy/ })).toBeEnabled();     // can try again
  });

  it("shows the server's reason when the order cannot be created", async () => {
    threeD.offer.mockResolvedValue(offer());
    threeD.createOrder.mockRejectedValue({ response: { data: { detail: "You already have access to this 3D model" } } });
    renderCard();
    fireEvent.click(await screen.findByRole("button", { name: /^Buy/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You already have access");
    expect(opened).toBeNull();
  });

  it("tells a campus member what a campus licence costs, and nobody else", async () => {
    threeD.offer.mockResolvedValue(offer({ campus_price_inr: 4999, campuses: ["Greenwood College"] }));
    renderCard();
    const note = await screen.findByTestId("model-campus-note");
    expect(note).toHaveTextContent("Greenwood College");
    expect(note).toHaveTextContent("₹4,999");
    expect(note).toHaveTextContent("Ask your campus administrator");
    cleanup();
    threeD.offer.mockResolvedValue(offer({ campus_price_inr: null, campuses: [] }));
    renderCard();
    await screen.findByTestId("model-purchase-card");
    expect(screen.queryByTestId("model-campus-note")).toBeNull();
  });

  it("shows a clear message, not another service's error page, when the payment service is down", async () => {
    threeD.offer.mockResolvedValue(offer());
    threeD.createOrder.mockRejectedValue({ message: "Request failed with status code 502", response: { status: 502, data: "<html>The origin web server returned an invalid or incomplete response to Cloudflare.</html>" } });
    renderCard();
    fireEvent.click(await screen.findByRole("button", { name: /^Buy/ }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("payment service is not available right now");
    expect(alert).toHaveTextContent("Nothing was charged");
    expect(alert).not.toHaveTextContent("Cloudflare");
    expect(screen.getByRole("button", { name: /^Buy/ })).toBeEnabled();
  });

  it("recognises Cloudflare's JSON error body and keeps our own server messages", async () => {
    threeD.offer.mockResolvedValue(offer());
    threeD.createOrder.mockRejectedValue({ response: { status: 502, data: {
      type: "https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-502/",
      title: "Error 502: Bad gateway", status: 502, detail: "The origin web server returned an invalid or incomplete response to Cloudflare." } } });
    renderCard();
    fireEvent.click(await screen.findByRole("button", { name: /^Buy/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("payment service is not available right now");
    cleanup();

    threeD.createOrder.mockRejectedValue({ response: { status: 502, data: { detail: "Could not reach the payment gateway." } } });
    renderCard();
    fireEvent.click(await screen.findByRole("button", { name: /^Buy/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not reach the payment gateway.");
    cleanup();

    // A paid-but-not-yet-recorded payment must keep its own warning not to pay twice.
    threeD.createOrder.mockResolvedValue({ order_id: "order_1", amount: 40000, currency: "INR", key_id: "k" });
    threeD.verifyPayment.mockRejectedValue({ response: { status: 500, data: { detail: "Your payment was received. Access to the model will complete automatically within a few minutes — do not pay again." } } });
    renderCard();
    fireEvent.click(await screen.findByRole("button", { name: /^Buy/ }));
    await waitFor(() => expect(opened).not.toBeNull());
    await opened!.handler({ razorpay_order_id: "o", razorpay_payment_id: "p", razorpay_signature: "s" });
    expect(await screen.findByRole("alert")).toHaveTextContent("do not pay again");
  });

  it("re-enables Buy when the payment window is closed", async () => {
    threeD.offer.mockResolvedValue(offer());
    threeD.createOrder.mockResolvedValue({ order_id: "order_1", amount: 40000, currency: "INR", key_id: "k" });
    renderCard();
    fireEvent.click(await screen.findByRole("button", { name: /^Buy/ }));
    await waitFor(() => expect(opened).not.toBeNull());
    expect(screen.getByRole("button", { name: "Processing…" })).toBeDisabled();
    opened!.modal.ondismiss();
    await waitFor(() => expect(screen.getByRole("button", { name: /^Buy/ })).toBeEnabled());
  });

  it("says when a model is not on sale and offers no Buy button", async () => {
    threeD.offer.mockResolvedValue(offer({ can_buy_now: false }));
    renderCard();
    expect(await screen.findByTestId("model-not-on-sale")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Buy/ })).toBeNull();
  });

  it("lets the viewer retry when the user already has access", async () => {
    threeD.offer.mockResolvedValue(offer({ has_access: true, access_reason: "purchased", can_buy_now: false }));
    const { onUnlocked } = renderCard();
    fireEvent.click(await screen.findByRole("button", { name: "Open it" }));
    expect(onUnlocked).toHaveBeenCalled();
  });

  it("sends a signed-out visitor to sign in instead of the payment window", async () => {
    useAuthStore.setState({ isAuthenticated: false, user: null });
    renderCard();
    fireEvent.click(await screen.findByRole("button", { name: "Sign in" }));
    expect(navigate).toHaveBeenCalledWith(expect.stringContaining("/login/lms?redirect="));
    expect(threeD.offer).not.toHaveBeenCalled();
    expect(threeD.createOrder).not.toHaveBeenCalled();
  });
});
