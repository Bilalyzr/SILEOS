import * as React from "react"
import { useLocation } from "react-router-dom"
import { useAuthStore } from "@/store/auth"
import { activeProduct, resolveProduct, setActiveProduct, storedState, type Product } from "./product"

const SIGNED_OUT = {
  user: null, profile: null, instructorProfile: null, accessToken: null, refreshToken: null,
  isAuthenticated: false, isLoading: false, error: null,
}

/** Load the other product's saved session into the store. */
export function switchProduct(product: Product): void {
  const saved = storedState(product)
  setActiveProduct(product)
  useAuthStore.setState({ ...SIGNED_OUT, ...(saved as object), hasResolvedAuth: false })
  void useAuthStore.getState().checkAuth()
}

/** Keeps the store on the session that the current page belongs to, before the page renders. */
export function ProductSessionSync({ children, onSwitch }: { children: React.ReactNode; onSwitch?: () => void }) {
  const { pathname } = useLocation()
  const wanted = resolveProduct(pathname, activeProduct())
  const [, rerender] = React.useReducer((n: number) => n + 1, 0)
  React.useLayoutEffect(() => {
    if (wanted !== activeProduct()) {
      onSwitch?.()
      switchProduct(wanted)
      rerender()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted])
  return wanted === activeProduct() ? <>{children}</> : null
}
