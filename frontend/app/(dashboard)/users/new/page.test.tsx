import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import NewUserPage from "./page"

const { register, push } = vi.hoisted(() => ({ register: vi.fn(), push: vi.fn() }))

vi.mock("@/lib/api", () => ({ authApi: { register } }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))

async function fill(password: string, confirm = password) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText("שם מלא"), "Dana")
  await user.type(screen.getByLabelText("אימייל"), "dana@example.com")
  await user.type(screen.getByLabelText(/^סיסמה/), password)
  await user.type(screen.getByLabelText("אימות סיסמה"), confirm)
  await user.click(screen.getByRole("button", { name: "הוספה" }))
}

describe("NewUserPage", () => {
  beforeEach(() => vi.clearAllMocks())

  it("creates the user and returns to the list", async () => {
    register.mockResolvedValue({})
    render(<NewUserPage />)
    await fill("a-long-password")

    expect(register).toHaveBeenCalledWith({ name: "Dana", email: "dana@example.com", password: "a-long-password" })
    await waitFor(() => expect(push).toHaveBeenCalledWith("/users"))
  })

  it("creates a separate household when asked", async () => {
    register.mockResolvedValue({})
    render(<NewUserPage />)
    await userEvent.click(screen.getByRole("checkbox", { name: "משק בית נפרד" }))
    await userEvent.type(screen.getByLabelText("שם משק הבית"), " משפחת כהן ")
    await fill("a-long-password")

    expect(register).toHaveBeenCalledWith(expect.objectContaining({ household_name: "משפחת כהן" }))
  })

  it("rejects short and mismatched passwords before calling the server", async () => {
    const { unmount } = render(<NewUserPage />)
    await fill("short")
    expect(screen.getByRole("alert")).toHaveTextContent("לפחות 12")
    unmount()

    render(<NewUserPage />)
    await fill("a-long-password", "another-password")
    expect(screen.getByRole("alert")).toHaveTextContent("לא זהות")
    expect(register).not.toHaveBeenCalled()
  })

  it("explains when the signed-in user is not an admin", async () => {
    register.mockRejectedValue({ response: { status: 403 } })
    render(<NewUserPage />)
    await fill("a-long-password")
    expect(await screen.findByRole("alert")).toHaveTextContent("רק מנהל")
  })
})
