/** The child every /parent page is showing: kept in the URL (?child=) and sessionStorage, checked against the linked list. */
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { useAuthStore } from "@/store/auth";
import type { ParentChild } from "@/types/parent";

const STORE = "parent.child";
export const childKey = (c: Pick<ParentChild, "student_id" | "institution_id">) => `${c.student_id}-${c.institution_id}`;

interface ParentChildState {
  children: ParentChild[];
  child: ParentChild | undefined;
  select: (key: string) => void;
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
}

const Ctx = createContext<ParentChildState | null>(null);

export function ParentChildProvider({ children: content }: { children: ReactNode }) {
  const userId = useAuthStore((s) => s.user?.id);
  const [params, setParams] = useSearchParams();
  const list = useQuery({ queryKey: ["parent-children", userId], queryFn: parentService.children, staleTime: 5 * 60_000 });
  const children = list.data ?? [];
  const find = (key: string | null) => children.find((c) => childKey(c) === key);
  const child = find(params.get("child")) ?? find(sessionStorage.getItem(STORE)) ?? children.find((c) => !c.suspended) ?? children[0];
  const current = child ? childKey(child) : "";

  useEffect(() => {
    if (current) sessionStorage.setItem(STORE, current);
  }, [current]);

  const select = (key: string) => {
    sessionStorage.setItem(STORE, key);
    setParams((p) => { p.set("child", key); return p; }, { replace: true });
  };
  const value = { children, child, select, isLoading: list.isLoading, isError: list.isError, retry: () => void list.refetch() };
  return <Ctx.Provider value={value}>{content}</Ctx.Provider>;
}

export function useParentChild() {
  const state = useContext(Ctx);
  if (!state) throw new Error("useParentChild needs a ParentChildProvider");
  return state;
}
