import { fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"
import SileosAuthGateway from "@/pages/auth/portal/SileosAuthGateway"
import { WrongPortalCallout } from "@/pages/auth/portal/WrongPortalCallout"
import { switchProduct } from "@/auth-portal/ProductSessionSync"
import { PORTALS, allowsReturnTo, loginPathFor, migrateLegacySession, resolveProduct, setActiveProduct } from "@/auth-portal/product"
import { usePortalState } from "@/auth-portal/portal-state"
import { authAPI } from "@/api/auth"
import { useAuthStore } from "@/store/auth"

const CAMPUS = PORTALS.CAMPUS_OS.storageKey
const LMS = PORTALS.SASHALMS.storageKey
const saved = (role: string, token: string) =>
  JSON.stringify({ state: { accessToken: token, refreshToken: `${token}-r`, isAuthenticated: true, user: { id: 1, role } }, version: 0 })

function Here() {
  const { pathname, search } = useLocation()
  return <p data-testid="at">{pathname + search}</p>
}
const at = (entry: string, element: React.ReactElement) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path={entry.split("?")[0]} element={element} />
        <Route path="*" element={<Here />} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  usePortalState.setState({ refusal: null })
  vi.restoreAllMocks()
  vi.spyOn(useAuthStore.getState(), "checkAuth").mockResolvedValue(undefined)
})

describe("gateway", () => {
  it.each([["Campus OS", "/login/campus"], ["SashaLMS", "/login/lms"]])("opens %s keeping the return address", (name, path) => {
    at("/login?redirect=%2Fx", <SileosAuthGateway />)
    fireEvent.click(screen.getByRole("link", { name: new RegExp(`Continue to ${name === "Campus OS" ? "Campus" : name} Login`) }))
    expect(screen.getByTestId("at").textContent).toBe(`${path}?redirect=%2Fx`)
  })

  it("marks the portal used last", () => {
    localStorage.setItem("sileos_last_portal", "SASHALMS")
    at("/login", <SileosAuthGateway />)
    expect(screen.getByText("Last used").closest("a")?.getAttribute("href")).toBe("/login/lms")
  })
})

it("switches portal in one click and carries the email", () => {
  usePortalState.setState({ refusal: { code: "WRONG_PORTAL", suggestedPortal: "SASHALMS", message: "This account is registered for SashaLMS." } })
  at("/login/campus", <WrongPortalCallout product="CAMPUS_OS" email={() => "a@b.co"} />)
  fireEvent.click(screen.getByRole("link", { name: /Continue to SashaLMS Login/ }))
  expect(screen.getByTestId("at").textContent).toBe("/login/lms?email=a%40b.co")
})

it("drops a return address that belongs to the other product or another site", () => {
  expect(allowsReturnTo("/institutions", "SASHALMS")).toBe(false)
  expect(allowsReturnTo("/checkout/1?x=1", "CAMPUS_OS")).toBe(false)
  expect(allowsReturnTo("//evil.example", "SASHALMS")).toBe(false)
  expect(allowsReturnTo("/courses/x", "SASHALMS")).toBe(true)
})

describe("separate sessions", () => {
  it("sends signed-out visitors to the right sign-in", () => {
    for (const path of ["/institutions", "/admin/dashboard", "/parent/dashboard", "/finance", "/student/fees"]) {
      expect(loginPathFor(path)).toBe("/login/campus")
    }
    for (const path of ["/dashboard", "/courses/x", "/student/live-classes", "/membership"]) {
      expect(loginPathFor(path)).toBe("/login/lms")
    }
    expect(loginPathFor("/finance", "/finance?a=1")).toBe("/login/campus?returnUrl=%2Ffinance%3Fa%3D1")
  })

  it("signing out of Campus leaves the SashaLMS session", () => {
    const logout = vi.spyOn(authAPI, "logout").mockResolvedValue(undefined)
    localStorage.setItem(CAMPUS, saved("camp_teacher", "campus-token"))
    localStorage.setItem(LMS, saved("student", "lms-token"))
    switchProduct("CAMPUS_OS")
    expect(useAuthStore.getState().accessToken).toBe("campus-token")
    useAuthStore.getState().logout()
    expect(logout).toHaveBeenCalledWith("campus-token", "campus-token-r", "CAMPUS_OS")
    expect(JSON.parse(localStorage.getItem(CAMPUS)!).state.accessToken).toBeNull()
    expect(JSON.parse(localStorage.getItem(LMS)!).state.accessToken).toBe("lms-token")
    switchProduct("SASHALMS")
    expect(useAuthStore.getState().accessToken).toBe("lms-token")
  })

  it("moves a session saved before the split to its product, once", () => {
    localStorage.setItem("auth-storage", saved("camp_admin", "old"))
    migrateLegacySession()
    expect(localStorage.getItem("auth-storage")).toBeNull()
    expect(JSON.parse(localStorage.getItem(CAMPUS)!).state.accessToken).toBe("old")
    setActiveProduct("CAMPUS_OS")
    expect(resolveProduct("/courses", "CAMPUS_OS")).toBe("CAMPUS_OS")
    expect(resolveProduct("/checkout/1", "CAMPUS_OS")).toBe("SASHALMS")
  })
})
