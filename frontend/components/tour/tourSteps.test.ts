import { describe, expect, it } from "vitest"
import { pageOf, stepForPage, stepsFor } from "./tourSteps"

const full = stepsFor(null)

describe("tour steps", () => {
  it("has 16 steps, and every click opens the page of the next step", () => {
    expect(full).toHaveLength(16)
    full.forEach((s, i) => {
      if (s.action === "click") expect(full[i + 1].page).not.toBe(s.page)
      else if (i + 1 < full.length) expect(full[i + 1].page).toBe(s.page)
    })
  })

  it("maps paths to pages", () => {
    expect(pageOf("/dashboard")).toBe("home")
    expect(pageOf("/dashboard/month/month-1")).toBe("month")
    expect(pageOf("/users/new")).toBeNull()
  })

  it("continues at the nearest step of the page the visitor went to", () => {
    const house = full.findIndex((s) => s.page === "house")
    expect(stepForPage(full, "house", house - 1)).toBe(house)
    expect(stepForPage(full, "analysis", 1)).toBe(full.findIndex((s) => s.page === "analysis"))
    expect(stepForPage(full, "home", 14)).toBe(0)
    expect(stepForPage(full, "home", 4)).toBe(4)
    expect(stepForPage(full, "users", 3)).toBe(-1)
  })

  it("explains each page with its own steps only", () => {
    for (const page of ["home", "house", "month", "analysis", "users"] as const) {
      const steps = stepsFor(page)
      expect(steps.length).toBeGreaterThan(0)
      expect(steps.every((s) => s.page === page && s.action !== "click")).toBe(true)
    }
  })
})
