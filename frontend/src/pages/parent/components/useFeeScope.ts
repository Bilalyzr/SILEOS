/** Fees and statements of the children in scope, each under that child's own cache key. */
import { useQueries } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import type { ChildFees, FeeStatement, ParentChild } from "@/types/parent";
import { childKey } from "../context/ParentChildContext";

export interface ChildMoney { child: ParentChild; fees: ChildFees; statement: FeeStatement }

export function useFeeScope(children: ParentChild[]) {
  const fees = useQueries({
    queries: children.map((c) => ({ queryKey: ["parent-child", childKey(c), "fees"], queryFn: () => parentService.fees(c.student_id, c.institution_id) })),
  });
  const statements = useQueries({
    queries: children.map((c) => ({ queryKey: ["parent-child", childKey(c), "fee-statement"], queryFn: () => parentService.feeStatement(c.student_id, c.institution_id) })),
  });
  const all = [...fees, ...statements];
  const ready = all.every((q) => q.data !== undefined);
  const money: ChildMoney[] = ready ? children.map((child, i) => ({ child, fees: fees[i].data as ChildFees, statement: statements[i].data as FeeStatement })) : [];
  return { money, ready, isError: all.some((q) => q.isError), retry: () => all.forEach((q) => void q.refetch()) };
}
