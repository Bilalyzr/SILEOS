import * as React from "react"
import { Link, useLocation } from "react-router-dom"
import { PORTALS, type Product } from "@/auth-portal/product"
import { usePortalState } from "@/auth-portal/portal-state"

/** Shown when the account belongs to the other product; keeps the email for the next form. */
export function WrongPortalCallout({ product, email }: { product: Product; email: () => string }) {
  const refusal = usePortalState((s) => s.refusal)
  const { search, state } = useLocation()
  React.useEffect(() => () => usePortalState.setState({ refusal: null }), [product])

  if (refusal?.code !== "WRONG_PORTAL" || !refusal.suggestedPortal) return null
  const target = PORTALS[refusal.suggestedPortal]
  const params = new URLSearchParams(search)
  params.set("email", email())
  return (
    <div role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <p>{refusal.message}</p>
      <Link to={{ pathname: `/login/${target.slug}`, search: `?${params}` }} state={state} className="mt-1 inline-block font-semibold underline">
        Continue to {target.name} Login →
      </Link>
    </div>
  )
}
