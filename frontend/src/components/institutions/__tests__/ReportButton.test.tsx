import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

const open = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() => ({ error: vi.fn() }))
vi.mock("@/api/campus-exams", () => ({ openBlob: open }))
vi.mock("react-hot-toast", () => ({ default: toast }))
import { ReportButton } from "../ReportButton"

describe("ReportButton", () => {
  it("opens the file the server returns", async () => {
    const blob = new Blob(["a,b"])
    const fetch = vi.fn().mockResolvedValue(blob)
    render(<ReportButton label="Download log" filename="log.csv" fetch={fetch} />)
    fireEvent.click(screen.getByRole("button", { name: "Download log" }))
    await waitFor(() => expect(open).toHaveBeenCalledWith(blob, "log.csv"))
  })
  it("says so when the server refuses", async () => {
    const fetch = vi.fn().mockRejectedValue(new Error("nope"))
    render(<ReportButton label="Download log" filename="log.csv" fetch={fetch} />)
    fireEvent.click(screen.getByRole("button", { name: "Download log" }))
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(screen.getByRole("button", { name: "Download log" })).not.toBeDisabled()
  })
})
