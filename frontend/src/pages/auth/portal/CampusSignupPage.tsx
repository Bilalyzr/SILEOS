import * as React from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import toast from "react-hot-toast"
import { api } from "@/api/axios"
import { PortalHeader } from "./PortalHeader"

const FIELD = "mt-1 w-full rounded-lg border border-slate-400/50 bg-transparent px-3 py-2"

/** Activation from an emailed invitation (…/signup/campus#token=…). There is no open sign-up. */
export default function CampusSignupPage() {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const [token, setToken] = React.useState(() => new URLSearchParams(hash.slice(1)).get("token") ?? "")
  const [name, setName] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [problem, setProblem] = React.useState("")
  const [busy, setBusy] = React.useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setProblem("")
    try {
      const { data } = await api.post("/auth/campus/signup", { token: token.trim(), full_name: name, password })
      toast.success(data.message)
      navigate(`/login/campus?email=${encodeURIComponent(data.email)}`, { replace: true })
    } catch (error: any) {
      const detail = error?.response?.data?.detail
      setProblem(typeof detail === "string" ? detail : "Check the invitation code, your name and a password of 8 or more characters.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PortalHeader product="CAMPUS_OS" />
      <form onSubmit={submit} className="space-y-4 text-sm">
        <h2 className="text-xl font-semibold !text-white">Activate your campus account</h2>
        <p>Open the link in your invitation email, or paste its code here.</p>
        <label className="block">Invitation code
          <input className={FIELD} required value={token} onChange={(e) => setToken(e.target.value)} />
        </label>
        <label className="block">Full name
          <input className={FIELD} required minLength={2} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block">Password (8 or more characters)
          <input className={FIELD} required minLength={8} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {problem && <p role="alert" className="text-red-500">{problem}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#EA580C] px-4 py-2.5 font-semibold text-white disabled:opacity-60">
          {busy ? "Creating…" : "Create account"}
        </button>
        <p>Already have an account? <Link to="/login/campus" className="ag-link">Sign in</Link></p>
      </form>
    </>
  )
}
