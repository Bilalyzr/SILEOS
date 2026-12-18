/** Shapes of GET /institutions/{id}/fees/me (tuition, primary), /fees/online/* and /hostel/mess/rebates. */

export interface TuitionInstallment {
  id: number;
  name: string;
  sequence: number;
  due_on: string;
  amount_due: number;
  credited: number;
  balance: number;
  status: "paid" | "due" | "overdue" | "upcoming";
}

export interface TuitionPayment {
  id: number;
  amount: number;
  paid_at: string;
  method: string;
  reference: string;
  status: string;
  receipt: { id: number; receipt_number: string; issued_at: string } | null;
}

export interface TuitionAssignment {
  id: number;
  plan: { id: number; name: string; academic_year: string };
  currency: string;
  status: string;
  gross_amount: number;
  discounts_total: number;
  waivers_total: number;
  paid_total: number;
  balance: number;
  installments: TuitionInstallment[];
  payments: TuitionPayment[];
}

export interface TuitionAccounts {
  memberId: number | null;
  assignments: TuitionAssignment[];
}

export interface MessRebate {
  id: number;
  from_date: string;
  to_date: string;
  reason: string;
  status: string;
  amount: number | null;
  credited: number | null;
  credit_status: string;
}

/** Response of POST .../online-orders: the order row plus what the gateway window needs. */
export interface OnlineOrderResponse {
  order: { id: number };
  checkout: {
    key: string;
    order_id: string;
    amount_paise: number;
    currency: string;
    name: string;
    description: string;
    prefill?: { name?: string; email?: string };
  };
}
