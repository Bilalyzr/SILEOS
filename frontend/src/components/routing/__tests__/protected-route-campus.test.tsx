import { render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { describe, expect, it, vi } from "vitest"
import { ProtectedRoute } from "../protected-route"

let auth: any
vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => auth,
  useAuthContext: () => ({
    hasRole: (role: string) => auth.user?.role === role,
    hasPermission: () => true,
  }),
}))
vi.mock("@/components/loading/InfinityTrace", () => ({ InfinityTrace: () => <div>loading</div> }))

const CAMP_ROLES = [
  "camp_superadmin", "camp_admin", "camp_teacher", "camp_parent", "camp_student",
  "camp_finance", "camp_warden", "camp_transport",
]

const renderAt = (guard: (children: React.ReactNode) => React.ReactNode) =>
  render(
    <MemoryRouter initialEntries={["/my-courses"]}>
      <Routes>
        <Route path="/my-courses" element={guard(<div>lms page</div>)} />
        <Route path="/institutions" element={<div>campus workspace</div>} />
      </Routes>
    </MemoryRouter>,
  )
const as = (role: string) => {
  auth = { isAuthenticated: true, isLoading: false, hasResolvedAuth: true, user: { role } }
}

describe("ProtectedRoute and Campus accounts", () => {
  it.each(CAMP_ROLES)("sends %s from a plain LMS page to Campus", (role) => {
    as(role)
    renderAt((children) => <ProtectedRoute>{children}</ProtectedRoute>)
    expect(screen.getByText("campus workspace")).toBeInTheDocument()
    expect(screen.queryByText("lms page")).toBeNull()
  })
  it.each(CAMP_ROLES)("lets %s open a page that opts in (profile, settings)", (role) => {
    as(role)
    renderAt((children) => <ProtectedRoute allowCampus>{children}</ProtectedRoute>)
    expect(screen.getByText("lms page")).toBeInTheDocument()
  })
  it.each(["student", "instructor", "parent", "admin"])("leaves LMS %s untouched", (role) => {
    as(role)
    renderAt((children) => <ProtectedRoute>{children}</ProtectedRoute>)
    expect(screen.getByText("lms page")).toBeInTheDocument()
  })
})
