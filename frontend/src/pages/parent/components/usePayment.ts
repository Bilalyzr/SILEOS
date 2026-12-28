/** Online payment of one installment: order, gateway window, verification, then a refresh of that child. */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { openRazorpay } from "@/lib/razorpayCheckout";
import { childKey } from "../context/ParentChildContext";
import type { FeeRow } from "./fee-rows";

export interface PayNotice { ok: boolean; text: string; recheck?: () => void }

export function usePayment() {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<PayNotice | null>(null);

  const pay = async (row: FeeRow, amount: number) => {
    if (!row.pay) return;
    const { student_id: student, institution_id: campus } = row.child;
    const refresh = () => client.invalidateQueries({ queryKey: ["parent-child", childKey(row.child)] });
    setBusy(true);
    setNotice(null);
    try {
      const started = await parentService.checkout(student, row.pay.assignmentId, { installment_id: row.pay.installmentId, amount }, campus);
      const recheck = async () => {
        try {
          const order = await parentService.reconcileOrder(student, campus, started.order.id);
          await refresh();
          setNotice(order.status === "created" ? { ok: false, text: "The payment has not been confirmed yet.", recheck } : { ok: true, text: "Payment confirmed. Your receipt is under Receipts." });
        } catch (error) {
          setNotice({ ok: false, text: errorMessage(error, "Could not check the payment. Do not pay again yet."), recheck });
        }
      };
      await openRazorpay(started.checkout, {
        onDismiss: () => setBusy(false),
        onSuccess: (result) => {
          void parentService
            .verifyOrder(student, campus, started.order.id, result)
            .then(async () => {
              await refresh();
              setNotice({ ok: true, text: "Payment received. Your receipt is under Receipts." });
            })
            .catch((error) => setNotice({ ok: false, text: errorMessage(error, "We could not confirm the payment yet. Do not pay again."), recheck }))
            .finally(() => setBusy(false));
        },
      });
    } catch (error) {
      setNotice({ ok: false, text: errorMessage(error, "Checkout could not start. Nothing was charged.") });
      setBusy(false);
    }
  };
  return { pay, busy, notice };
}
