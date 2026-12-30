/** The two SILEOS sign-ins, where each keeps its session, and which one a page belongs to. */
export type Product = "CAMPUS_OS" | "SASHALMS"

export const PORTALS = {
  CAMPUS_OS: { slug: "campus", name: "Campus OS", storageKey: "sileos_campus_auth" },
  SASHALMS: { slug: "lms", name: "SashaLMS", storageKey: "sileos_lms_auth" },
} as const

const LEGACY_KEY = "auth-storage"
const TAB_KEY = "sileos_product"
const LAST_KEY = "sileos_last_portal"

export const otherProduct = (p: Product): Product => (p === "CAMPUS_OS" ? "SASHALMS" : "CAMPUS_OS")

const CAMPUS_ONLY = /^\/(login\/campus|signup\/campus|campus\/login|institutions|teacher|parent|finance|hostel|transport|executive|administration)(\/|$)/
const LMS_ONLY = /^\/(login\/lms|signup\/lms|checkout|wishlist|membership|instructor|spoc|company|student\/live-classes|student\/blog)(\/|$)/
/** Also used by LMS staff, but a signed-out visitor belongs at the Campus sign-in. */
const CAMPUS_BY_DEFAULT = /^\/(admin|superadmin|student|campus\/)(\/|$)?/

export const ownerOfPath = (path: string): Product | null =>
  CAMPUS_ONLY.test(path) ? "CAMPUS_OS" : LMS_ONLY.test(path) ? "SASHALMS" : null

export const signInProductFor = (path: string): Product =>
  ownerOfPath(path) ?? (CAMPUS_BY_DEFAULT.test(path) ? "CAMPUS_OS" : "SASHALMS")

/** Same-site paths only ("//host" would leave the site), and never the other product's pages. */
export function allowsReturnTo(path: string, product: Product): boolean {
  if (!path.startsWith("/") || path.startsWith("//")) return false
  const owner = ownerOfPath(path.split(/[?#]/)[0])
  return owner === null || owner === product
}

export function loginPathFor(path: string, returnUrl?: string): string {
  const base = `/login/${PORTALS[signInProductFor(path)].slug}`
  return returnUrl && returnUrl !== "/" ? `${base}?returnUrl=${encodeURIComponent(returnUrl)}` : base
}

const read = (store: () => Storage, key: string): string | null => {
  try { return store().getItem(key) } catch { return null }
}
const write = (store: () => Storage, key: string, value: string) => {
  try { store().setItem(key, value) } catch { /* private mode */ }
}
const local = () => localStorage
const tab = () => sessionStorage

export interface StoredState { accessToken?: string | null; refreshToken?: string | null; user?: { id?: number; role?: string } | null; [key: string]: unknown }

export function storedState(product: Product): StoredState | null {
  try { return JSON.parse(read(local, PORTALS[product].storageKey) || "null")?.state ?? null } catch { return null }
}
const hasSession = (p: Product) => Boolean(storedState(p)?.accessToken || storedState(p)?.refreshToken)

/** Move a session saved before the split into its product's key, once. */
export function migrateLegacySession(): void {
  const raw = read(local, LEGACY_KEY)
  if (!raw) return
  try {
    const state = JSON.parse(raw)?.state
    if (state?.accessToken || state?.refreshToken) {
      const product: Product = String(state.user?.role || "").startsWith("camp_") ? "CAMPUS_OS" : "SASHALMS"
      if (!read(local, PORTALS[product].storageKey)) write(local, PORTALS[product].storageKey, raw)
    }
    localStorage.removeItem(LEGACY_KEY)
  } catch { /* unreadable: leave it */ }
}

export const lastUsedPortal = (): Product | null => {
  const value = read(local, LAST_KEY)
  return value === "CAMPUS_OS" || value === "SASHALMS" ? value : null
}
export const rememberPortal = (p: Product) => write(local, LAST_KEY, p)

/** Which session this page should use, preferring the tab's current one. */
export function resolveProduct(path: string, preferred: Product | null): Product {
  const owner = ownerOfPath(path)
  if (owner) return owner
  const first = preferred ?? lastUsedPortal() ?? signInProductFor(path)
  if (hasSession(first)) return first
  return hasSession(otherProduct(first)) ? otherProduct(first) : signInProductFor(path)
}

let current: Product | null = null
export function activeProduct(): Product {
  if (!current) setActiveProduct(resolveProduct(window.location.pathname, read(tab, TAB_KEY) as Product | null))
  return current as Product
}
export function setActiveProduct(product: Product): void {
  current = product
  write(tab, TAB_KEY, product)
}
/** The session the tab is using, for code that reads storage directly. */
export const activeSession = (): StoredState | null => storedState(activeProduct())
