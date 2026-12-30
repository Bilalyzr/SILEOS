/** What a portal page needs from a sign-in attempt, outside the auth store. */
import { create } from "zustand"
import type { Product } from "./product"

export interface PortalRefusal { code: string; message: string; suggestedPortal?: Product }

export const usePortalState = create<{ refusal: PortalRefusal | null; institutionSlug: string }>(() => ({
  refusal: null,
  institutionSlug: "",
}))

/** The server's refusal object, or a plain message, from a failed auth call. */
export function refusalFrom(error: unknown): PortalRefusal | null {
  const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail
  return detail && typeof detail === "object" && "code" in detail ? (detail as PortalRefusal) : null
}
