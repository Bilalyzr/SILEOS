import { useState } from "react";
import toast from "react-hot-toast";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { contentLibraryAdmin, type LibraryModel } from "@/api/labs";
import {
  describePrice,
  formFromModel,
  formatInr,
  validatePricingForm,
  type PricingFormValues,
} from "@/utils/model-pricing";

function serverMessage(err: unknown): string {
  const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  return (err as Error)?.message || "Could not save the price";
}

/**
 * Sets the price, discount, campus price and on-sale switch of one library 3D
 * model. The same rules the server enforces are checked here first, so the
 * admin sees the problem before saving. Buyers keep their access whatever the
 * new price is.
 */
export function ModelPricingDialog({
  model,
  close,
  saved,
}: {
  model: LibraryModel;
  close: () => void;
  saved: () => Promise<void> | void;
}) {
  const [values, setValues] = useState<PricingFormValues>(formFromModel(model));
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const buyers = model.sales?.buyers ?? 0;

  const set = <K extends keyof PricingFormValues>(key: K, value: PricingFormValues[K]) => {
    setError("");
    setValues((current) => {
      const next = { ...current, [key]: value };
      // With no price there is nothing to sell, so clearing it also switches the sale off.
      if (key === "price" && String(value).trim() === "") next.forSale = false;
      return next;
    });
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const { body, error: problem } = validatePricingForm(values, model.is_library);
    if (!body) {
      setError(problem || "Check the prices");
      return;
    }
    setPending(true);
    try {
      await contentLibraryAdmin.setModelPricing(model.id, body);
      toast.success(body.price_inr ? "Price saved" : "Model is now free");
      await saved();
      close();
    } catch (err) {
      setError(serverMessage(err));
    } finally {
      setPending(false);
    }
  }

  const field = "mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm";
  return (
    <GlassDialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
      title={`Price for “${model.title}”`}
      description={`Now: ${describePrice(model)}. Amounts are whole rupees and include GST. No coupons apply to models.`}
    >
      <form onSubmit={submit} className="space-y-3" aria-label="Model pricing">
        <label className="block text-sm font-medium text-gray-800">
          Price (₹)
          <input
            inputMode="numeric"
            value={values.price}
            onChange={(e) => set("price", e.target.value)}
            placeholder="Leave empty for a free model"
            className={field}
          />
        </label>
        <label className="block text-sm font-medium text-gray-800">
          Discount price (₹)
          <input
            inputMode="numeric"
            value={values.discount}
            onChange={(e) => set("discount", e.target.value)}
            placeholder="Optional, lower than the price"
            className={field}
          />
        </label>
        <label className="block text-sm font-medium text-gray-800">
          Campus licence price (₹)
          <input
            inputMode="numeric"
            value={values.campus}
            onChange={(e) => set("campus", e.target.value)}
            placeholder="Optional, for institutions"
            className={field}
          />
        </label>
        <label className="flex items-start gap-2 text-sm text-gray-800">
          <input
            type="checkbox"
            checked={values.forSale}
            onChange={(e) => set("forSale", e.target.checked)}
            className="mt-1"
          />
          <span>
            On sale
            <span className="block text-xs text-gray-500">
              Turn off to stop new purchases. The model stays locked for people who have not bought it, and buyers keep access.
            </span>
          </span>
        </label>
        {buyers > 0 && (
          <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800" data-testid="pricing-buyers-note">
            {buyers} {buyers === 1 ? "person has" : "people have"} bought this model. They keep access, and a new price only applies to new purchases.
            {values.price.trim() === "" && " Removing the price makes the model free for everyone."}
          </p>
        )}
        {values.price.trim() !== "" && validatePricingForm(values, model.is_library).body && (
          <p className="text-xs text-gray-500" data-testid="pricing-preview">
            Buyers will pay{" "}
            {formatInr(Number(values.discount.trim() || values.price))}
            {values.discount.trim() ? ` (list price ${formatInr(Number(values.price))})` : ""}.
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={close} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save price"}
          </Button>
        </div>
      </form>
    </GlassDialog>
  );
}
