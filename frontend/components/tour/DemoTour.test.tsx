import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { DemoTour } from "./DemoTour"
import { stepsFor } from "./tourSteps"

const nav = vi.hoisted(() => ({ path: "/dashboard", push: vi.fn() }))
const demo = vi.hoisted(() => ({ DEMO_MODE: true }))

vi.mock("next/navigation", () => {
  const router = { push: nav.push }
  return { usePathname: () => nav.path, useRouter: () => router }
})
vi.mock("@/lib/demo/config", () => ({
  get DEMO_MODE() {
    return demo.DEMO_MODE
  },
  DEMO_USER: {},
}))
vi.mock("@/lib/api", () => ({ monthsApi: { list: async () => ({ data: [{ id: "m1" }] }) } }))

const steps = stepsFor(null)
const TOTAL = steps.length

// Stands in for the real pages: every element the tour points at.
function App() {
  return (
    <>
      {steps.map((s) =>
        s.target === "grid-monthly_balances-cell" ? (
          <input key={s.target} data-tour={s.target} aria-label="cell" />
        ) : (
          s.target && <div key={s.target} data-tour={s.target} />
        )
      )}
      <DemoTour />
    </>
  )
}

const onStep = (n: number) => screen.findByText(`שלב ${n} מתוך ${TOTAL}`)
const noTour = () => waitFor(() => expect(document.querySelector(".driver-popover")).toBeNull())
const resumeAt = (n: number, path: string) => {
  localStorage.setItem("demo-tour-seen", "1")
  sessionStorage.setItem("demo-tour-step", String(n - 1))
  nav.path = path
}

describe("DemoTour", () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    nav.path = "/dashboard"
    nav.push.mockClear()
    demo.DEMO_MODE = true
    // Missing from jsdom.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true
    }
    HTMLDialogElement.prototype.close = function () {
      this.open = false
    }
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as any
    Element.prototype.getClientRects = () => [{}] as any
    Element.prototype.scrollIntoView = vi.fn()
  })

  it("renders nothing outside the demo", () => {
    demo.DEMO_MODE = false
    const { container } = render(<DemoTour />)
    expect(container).toBeEmptyDOMElement()
  })

  it("welcomes a first-time visitor once", async () => {
    const { unmount } = render(<App />)
    await userEvent.click(screen.getByRole("button", { name: /דלג, אני רוצה/ }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    unmount()

    render(<App />)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("moves forward and back, and arrow keys follow the right-to-left direction", async () => {
    render(<App />)
    await userEvent.click(screen.getByRole("button", { name: "התחל סיור" }))
    await onStep(1)
    expect(screen.queryByRole("button", { name: "הקודם" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "הבא" }))
    await onStep(2)
    await userEvent.click(screen.getByRole("button", { name: "הקודם" }))
    await onStep(1)
    await userEvent.keyboard("{ArrowLeft}")
    await onStep(2)
    await userEvent.keyboard("{ArrowRight}")
    await onStep(1)
  })

  it.each(steps.slice(0, -1).map((s, i) => [i + 1, s.page] as const))("can be skipped at step %i", async (n, page) => {
    resumeAt(n, { home: "/dashboard", house: "/dashboard/house-expenses", month: "/dashboard/month/m1", analysis: "/analysis", users: "/users" }[page])
    render(<App />)
    await onStep(n)
    await userEvent.click(screen.getByRole("button", { name: "דלג על ההדגמה" }))
    await noTour()
    expect(sessionStorage.getItem("demo-tour-step")).toBeNull()
  })

  it("closes with Escape and restarts from the help button", async () => {
    resumeAt(3, "/dashboard")
    render(<App />)
    await onStep(3)
    await userEvent.keyboard("{Escape}")
    await noTour()

    await userEvent.click(screen.getByRole("button", { name: "עזרה" }))
    await userEvent.click(screen.getByRole("button", { name: "סיור מלא מההתחלה" }))
    await onStep(1)
  })

  it("moves on when a number is entered in the cell, but not when it is empty", async () => {
    resumeAt(5, "/dashboard")
    render(<App />)
    await onStep(5)
    const cell = screen.getByLabelText("cell")
    await userEvent.type(cell, "{Enter}")
    await onStep(5)
    await userEvent.type(cell, "120{Enter}")
    await onStep(6)
  })

  it("waits for a click, then continues on the page it opened", async () => {
    resumeAt(7, "/dashboard")
    const { rerender } = render(<App />)
    await onStep(7)
    expect(screen.queryByRole("button", { name: "הבא" })).not.toBeInTheDocument()
    await userEvent.keyboard("{ArrowLeft}")
    await onStep(7)

    nav.path = "/dashboard/house-expenses"
    rerender(<App />)
    await onStep(8)
    expect(nav.push).not.toHaveBeenCalled()
  })

  it("opens the right page when going back", async () => {
    resumeAt(15, "/analysis")
    render(<App />)
    await onStep(15)
    await userEvent.click(screen.getByRole("button", { name: "הקודם" }))
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/dashboard/month/m1"))
  })

  it("offers a next button when the link to click is hidden, as on phones", async () => {
    Element.prototype.getClientRects = () => [] as any
    resumeAt(14, "/dashboard/month/m1")
    render(<App />)
    await onStep(14)
    await userEvent.click(screen.getByRole("button", { name: "הבא" }))
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/analysis"))
  })

  it("closes when the visitor leaves for a page without steps", async () => {
    resumeAt(2, "/dashboard")
    const { rerender } = render(<App />)
    await onStep(2)
    nav.path = "/users"
    await act(async () => rerender(<App />))
    await noTour()
  })
})
