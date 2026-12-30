import { Link, useLocation } from "react-router-dom"
import { PORTALS, otherProduct, type Product } from "@/auth-portal/product"

/** "SILEOS · product" with the way across to the other sign-in. */
export function PortalHeader({ product }: { product: Product }) {
  const { search, state } = useLocation()
  const other = PORTALS[otherProduct(product)]
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-sm">
      <span className="font-semibold tracking-wide">SILEOS · {PORTALS[product].name}</span>
      <Link to={{ pathname: `/login/${other.slug}`, search }} state={state} className="ag-link">
        Switch to {other.name}
      </Link>
    </div>
  )
}
