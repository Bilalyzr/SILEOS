import { ArrowRight, Building2, GraduationCap } from "lucide-react"
import { Link, useLocation } from "react-router-dom"
import { PORTALS, lastUsedPortal, type Product } from "@/auth-portal/product"

const CARDS: { product: Product; icon: typeof Building2; blurb: string; cta: string }[] = [
  { product: "CAMPUS_OS", icon: Building2, cta: "Continue to Campus Login",
    blurb: "Institutions, admins, faculty, students, parents and campus operations." },
  { product: "SASHALMS", icon: GraduationCap, cta: "Continue to SashaLMS Login",
    blurb: "Online courses, learners and instructors." },
]

/** /login: choose a product. The query and return state travel to the chosen sign-in. */
export default function SileosAuthGateway() {
  const { search, state } = useLocation()
  const last = lastUsedPortal()
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] bg-[radial-gradient(#CBD5E1_1px,transparent_1px)] px-5 py-10 [background-size:22px_22px]">
      <p className="text-sm font-bold uppercase tracking-[0.3em] text-[#EA580C]">SILEOS</p>
      <h1 className="mt-3 text-center text-3xl font-semibold tracking-tight !text-[#0F172A]">Where would you like to sign in?</h1>
      <div className="mt-8 grid w-full max-w-3xl gap-5 md:grid-cols-2">
        {CARDS.map(({ product, icon: Icon, blurb, cta }) => (
          <Link
            key={product}
            to={{ pathname: `/login/${PORTALS[product].slug}`, search }}
            state={state}
            className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-colors hover:border-[#EA580C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EA580C]"
          >
            <span className="flex items-center justify-between">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F172A] text-white">
                <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
              </span>
              {last === product && (
                <span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-medium text-[#C2410C]">Last used</span>
              )}
            </span>
            <span className="mt-5 text-xl font-semibold text-[#0F172A]">{PORTALS[product].name}</span>
            <span className="mt-2 flex-1 text-sm leading-6 text-slate-600">{blurb}</span>
            <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#C2410C]">
              {cta} <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </main>
  )
}
