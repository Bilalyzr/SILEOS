/** Online fee payment: create an order, open the gateway window, then verify the signed result. */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/axios";
import { ensureRazorpayLoaded } from "@/utils/razorpay";
import type { OnlineOrderResponse } from "./fees-types";

interface GatewayResult { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
interface GatewayOptions {
  key: string; order_id: string; amount: number; currency: string; name: string; description: string;
  prefill?: { name?: string; email?: string };
  handler: (result: GatewayResult) => void;
  modal: { ondismiss: () => void };
}
type GatewayCtor = new (options: GatewayOptions) => { open: () => void };

const detailOf = (error: unknown, fallback: string): string => {
  const detail = (error as { response?: { data?: { detail?: unknown } }; message?: string } | null)?.response?.data?.detail;
  if (typeof detail === "string" && detail) return detail;
  const message = (error as { message?: string } | null)?.message;
  return message && !/status code/i.test(message) ? message : fallback;
};

export function useCheckout(iid: number) {
  const queryClient = useQueryClient();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["student-tuition", iid] });
    void queryClient.invalidateQueries({ queryKey: ["student-fees", iid] });
  };

  const pay = async (assignmentId: number, installmentId: number | null, key: string) => {
    setBusyKey(key);
    setMessage(null);
    try {
      const created = (
        await api.post<OnlineOrderResponse>(`/institutions/${iid}/fees/assignments/${assignmentId}/online-orders`, installmentId ? { installment_id: installmentId } : {})
      ).data;
      await ensureRazorpayLoaded();
      const Gateway = (window as unknown as { Razorpay?: GatewayCtor }).Razorpay;
      if (!Gateway) throw new Error("The payment window did not start. Turn off ad blockers and try again.");
      const c = created.checkout;
      const verify = async (result: GatewayResult) => {
        try {
          await api.post(`/institutions/${iid}/fees/online-orders/${created.order.id}/verify`, result);
          setMessage({ tone: "ok", text: "Payment received. Your receipt is available below." });
          refresh();
        } catch (error) {
          setMessage({ tone: "error", text: detailOf(error, "We could not confirm the payment yet. If money was deducted it will be reconciled automatically.") });
        } finally {
          setBusyKey(null);
        }
      };
      new Gateway({
        key: c.key, order_id: c.order_id, amount: c.amount_paise, currency: c.currency, name: c.name, description: c.description, prefill: c.prefill,
        handler: (result) => void verify(result),
        modal: { ondismiss: () => setBusyKey(null) },
      }).open();
    } catch (error) {
      setMessage({ tone: "error", text: detailOf(error, "Checkout could not start. Nothing was charged.") });
      setBusyKey(null);
    }
  };
  return { pay, busyKey, message };
}
