import * as React from "react"
import { useParams } from "react-router-dom"
import { usePortalState } from "@/auth-portal/portal-state"

/** Optional institution code, filled from /login/campus/:slug. */
export function InstitutionField() {
  const { slug = "" } = useParams()
  const value = usePortalState((s) => s.institutionSlug)
  const [open, setOpen] = React.useState(Boolean(slug))
  React.useEffect(() => {
    usePortalState.setState({ institutionSlug: slug })
    return () => usePortalState.setState({ institutionSlug: "" })
  }, [slug])

  return (
    <div className="mb-4 text-sm">
      <button type="button" className="ag-link" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        Institution code (optional)
      </button>
      {open && (
        <input
          aria-label="Institution code"
          value={value}
          onChange={(e) => usePortalState.setState({ institutionSlug: e.target.value.trim() })}
          placeholder="for example ui-college"
          className="mt-2 w-full rounded-lg border border-slate-400/50 bg-transparent px-3 py-2"
        />
      )}
    </div>
  )
}
