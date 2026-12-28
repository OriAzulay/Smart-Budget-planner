import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { signIn, push } = vi.hoisted(() => ({
  signIn: vi.fn(),
  push: vi.fn(),
}))

vi.mock("next-auth/react", () => ({ signIn }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))

describe("LoginPage", () => {
  const originalDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE

  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
  })

  afterEach(() => {
    process.env.NEXT_PUBLIC_DEMO_MODE = originalDemoMode
  })

  it("logs in with the entered credentials and redirects to the dashboard", async () => {
    process.env.NEXT_PUBLIC_DEMO_MODE = "false"
    signIn.mockResolvedValue({ ok: true })
    const { default: LoginPage } = await import("./page")
    const user = userEvent.setup()

    render(<LoginPage />)
    await user.type(screen.getByPlaceholderText("your@email.com"), "user@example.com")
    await user.type(screen.getByPlaceholderText("••••••••"), "password123")
    await user.click(screen.getByRole("button", { name: /Sign In/ }))

    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith("credentials", {
        email: "user@example.com",
        password: "password123",
        redirect: false,
      })
    )
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"))
  })

  it("shows an error message when credentials are rejected", async () => {
    process.env.NEXT_PUBLIC_DEMO_MODE = "false"
    signIn.mockResolvedValue({ error: "Invalid email or password" })
    const { default: LoginPage } = await import("./page")
    const user = userEvent.setup()

    render(<LoginPage />)
    await user.type(screen.getByPlaceholderText("your@email.com"), "user@example.com")
    await user.type(screen.getByPlaceholderText("••••••••"), "wrongpassword")
    await user.click(screen.getByRole("button", { name: /Sign In/ }))

    expect(await screen.findByText("Invalid email or password")).toBeInTheDocument()
    expect(push).not.toHaveBeenCalled()
  })

  it("auto-signs-in once and redirects in demo mode", async () => {
    process.env.NEXT_PUBLIC_DEMO_MODE = "true"
    signIn.mockResolvedValue({ ok: true })
    const { default: LoginPage } = await import("./page")

    render(<LoginPage />)
    expect(screen.getByText(/נכנסים לגרסת הדמו/)).toBeInTheDocument()

    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith("credentials", {
        email: "demo@smart-budget.example",
        password: "demo",
        redirectTo: "/dashboard",
      })
    )
    expect(signIn).toHaveBeenCalledTimes(1)
  })
})
