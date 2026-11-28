import { beforeEach, describe, expect, it } from "vitest"
import { analyze } from "@/lib/analysis/analyze"
import { parseBudgetBuffer } from "@/lib/analysis/parseWorkbook"
import { demoWorkbookBuffer, demoWorkbookFileName } from "./demoWorkbook"
import { handleDemoRequest, resetDemoStore } from "./mockApi"
import { DEMO_YEARS, demoMonths, monthTotals } from "./seed"

describe("demo API", () => {
  beforeEach(() => resetDemoStore())

  it("lists the current year's month tabs in order", () => {
    const [status, months] = handleDemoRequest("get", "/months") as [number, { name: string }[]]

    expect(status).toBe(200)
    expect(months.map((m) => m.name)).toEqual([
      "ינואר 2026", "פברואר 2026", "מרץ 2026", "אפריל 2026", "מאי 2026",
      "יוני 2026", "יולי 2026", "אוגוסט 2026", "ספטמבר 2026", "אוקטובר 2026",
    ])
  })

  it("starts every month empty, with generic income rows and five variable rows", () => {
    const [, months] = handleDemoRequest("get", "/months") as [number, { id: string }[]]
    for (const { id } of months) {
      const [, month] = handleDemoRequest("get", `/months/${id}`) as [number, any]
      const rows = (category: string) =>
        month.line_items.filter((i: { category: string }) => i.category === category).map((i: { source: string }) => i.source)

      expect(month.total_income).toBe(0)
      expect(month.total_expenses).toBe(0)
      expect(month.starting_balance).toBe(0)
      expect(month.ending_balance).toBe(0)
      expect(rows("income")).toEqual(["משכורת א'", "משכורת ב'"])
      expect(rows("fixed_expense")).toContain("שכר דירה / משכנתא")
      expect(rows("fixed_expense")).not.toContain("ביטוח דירה שנתי")
      expect(rows("variable_expense")).toEqual(["קניות סופר", "מסעדות", "בילויים", "דלק", "תחבורה ציבורית"])
    }
  })

  it("starts the dashboard tables with labels but no values", () => {
    for (const key of ["monthly_balances", "monthly_summary", "fixed_expenses"]) {
      const [, grid] = handleDemoRequest("get", `/grids/${key}`) as [number, any]
      expect(grid.rows.length).toBeGreaterThan(0)
      expect(grid.rows.every((r: { cells: unknown[] }) => r.cells.length === 0)).toBe(true)
    }
  })

  it("keeps edits in memory until reset", () => {
    const [, months] = handleDemoRequest("get", "/months") as [number, { id: string }[]]
    const id = months[0].id
    handleDemoRequest("post", `/months/${id}/line-items`, { category: "income", source: "מתנה", amount: 300 })
    const [, edited] = handleDemoRequest("get", `/months/${id}`) as [number, any]
    expect(edited.line_items.some((i: { source: string }) => i.source === "מתנה")).toBe(true)

    resetDemoStore()
    const [, fresh] = handleDemoRequest("get", "/months") as [number, { id: string }[]]
    const [, original] = handleDemoRequest("get", `/months/${fresh[0].id}`) as [number, any]
    expect(original.line_items.some((i: { source: string }) => i.source === "מתנה")).toBe(false)
  })

  it("updates grid cells and rejects cells from another grid", () => {
    const [, grid] = handleDemoRequest("get", "/grids/monthly_summary") as [number, any]
    const body = { row_id: grid.rows[0].id, column_id: grid.columns[0].id, value: 123 }

    expect(handleDemoRequest("put", "/grids/monthly_summary/cells", body)[1]).toMatchObject({ value: 123 })
    expect(handleDemoRequest("put", "/grids/fixed_expenses/cells", body)[0]).toBe(400)
  })

  it("answers unknown routes with 404 and deletes with 204", () => {
    expect(handleDemoRequest("get", "/nope")[0]).toBe(404)
    const [, months] = handleDemoRequest("get", "/months") as [number, { id: string }[]]
    expect(handleDemoRequest("delete", `/months/${months[0].id}`)[0]).toBe(204)
  })
})

describe("demo workbooks", () => {
  it("read back cleanly and give the analysis something to show", async () => {
    const workbooks = await Promise.all(
      DEMO_YEARS.map(async ({ year }) => parseBudgetBuffer(demoWorkbookFileName(year), await demoWorkbookBuffer(year)))
    )
    expect(workbooks.flatMap((w) => w.warnings)).toEqual([])

    const a = analyze(workbooks, { now: new Date(2026, 10, 23) })!
    expect(a.years).toEqual([2025, 2026])
    expect(a.focus.label).toBe("אוקטובר 2026")
    expect(a.months.every((m) => m.yoyExpenses !== null)).toBe(true)
    expect(a.months.find((m) => m.month === 8)?.unusualMonth).not.toBeNull()
    expect(a.growingCategories.map((c) => c.name)).toContain("מזון וסופר")
    expect(a.income.aboveTypical.map((m) => m.month)).toContain(3)

    const seed = monthTotals(demoMonths().find((m) => m.year === 2026 && m.month === 5)!)
    expect(a.months[4].income).toBeCloseTo(seed.income)
    expect(a.months[4].expenses).toBeCloseTo(seed.expenses)
  }, 30000)
})
