import { Workbook } from "exceljs"
import { describe, expect, it } from "vitest"
import { alertSummaryText, analyze, categoryAlerts, defaultBudgets } from "./analyze"
import { BudgetWorkbookError, parseBudgetBuffer } from "./parseWorkbook"

type Row = [string, number, string?]

interface MonthFixture {
  sheet: string
  income: Row[]
  fixed: Row[]
  variable: Row[]
}

const set = (ws: ReturnType<Workbook["addWorksheet"]>, address: string, value: unknown) => {
  ws.getCell(address).value = value as never
}

// Same layout as a real RiseUp month sheet: fixed cells for labels, formulas with cached results.
function addMonth(wb: Workbook, m: MonthFixture) {
  const ws = wb.addWorksheet(m.sheet)
  set(ws, "B4", "מקור הכנסה")
  set(ws, "C4", "סכום")
  m.income.forEach(([name, amount], i) => {
    set(ws, `B${5 + i}`, name)
    set(ws, `C${5 + i}`, amount)
  })
  set(ws, "B10", 'סכום עו"ש התחלתי')
  set(ws, "C10", 1000)
  set(ws, "B11", 'סכום עו"ש סופי')
  set(ws, "C11", 2000)
  set(ws, "B13", "מקור הוצאה")
  set(ws, "C13", "סכום")

  const write = (rows: Row[], start: number) =>
    rows.forEach(([name, amount, ], i) => {
      set(ws, `B${start + i}`, name)
      set(ws, `C${start + i}`, amount)
    })
  const fixedStart = 14
  const variableStart = fixedStart + m.fixed.length
  write(m.fixed, fixedStart)
  write(m.variable, variableStart)
  const total = (rows: Row[]) => rows.reduce((a, r) => a + r[1], 0)

  set(ws, "G8", "הוצאות קבועות")
  set(ws, "H8", "הוצאות משתנות")
  set(ws, "G9", { formula: `SUM(C${fixedStart}:C${variableStart - 1})`, result: total(m.fixed) })
  set(ws, "H9", {
    formula: `SUM(C${variableStart}:C${variableStart + m.variable.length - 1})`,
    result: total(m.variable),
  })

  // Category table: row references for variable items, one hard-coded total for rent.
  set(ws, "F13", "מקור ההוצאה")
  set(ws, "G13", "סכום")
  set(ws, "F14", "בית")
  set(ws, "G14", m.fixed[0][1])
  set(ws, "F15", "מזון וסופר")
  set(ws, "G15", { formula: `C${variableStart}`, result: m.variable[0][1] })
}

function addMain(wb: Workbook, summaries: [string, number, number][], extra?: (ws: ReturnType<Workbook["addWorksheet"]>) => void) {
  const ws = wb.addWorksheet("עמוד ראשי")
  ;["סה''כ", "עו''ש התחלתי (תחילת חודש)", "עו''ש (סוף חודש)", "פיקדון"].forEach((h, i) => {
    ws.getCell(4, 2 + i).value = h
  })
  summaries.forEach(([name], i) => {
    ws.getCell(5 + i, 2).value = 100000 + i
    ws.getCell(5 + i, 4).value = 5000 + i
    ws.getCell(5 + i, 5).value = 1000
    ws.getCell(5 + i, 6).value = name
  })
  const top = 5 + summaries.length + 3
  ws.getCell(top, 2).value = "חסכון חודשי"
  ws.getCell(top, 3).value = "הוצאות "
  ws.getCell(top, 4).value = "הכנסות"
  summaries.forEach(([name, expenses, income], i) => {
    ws.getCell(top + 1 + i, 3).value = expenses
    ws.getCell(top + 1 + i, 4).value = income
    ws.getCell(top + 1 + i, 6).value = name
  })
  extra?.(ws)
}

const toBuffer = async (wb: Workbook) => (await wb.xlsx.writeBuffer()) as ArrayBuffer

const rent: Row = ["שכר דירה", 4000]
const month = (sheet: string, supermarket: number, extra: Row[] = []): MonthFixture => ({
  sheet,
  income: [["Salary", 30000]],
  fixed: [rent, ["נטפליקס", 55]],
  variable: [["קניות סופר", supermarket], ...extra],
})

async function workbook2026() {
  const wb = new Workbook()
  addMain(wb, [
    ["ינואר", 5055 + 1000, 30000],
    ["פברואר", 5155 + 1000, 30000],
    ["מרץ", 5255 + 1000 + 3000, 45000],
    ["אפריל", 5355 + 1000, 30000],
  ])
  addMonth(wb, month("ינואר_26", 1000))
  addMonth(wb, month("פברואר_26", 1100))
  addMonth(wb, month("מרץ_26", 1200, [["תיקון מזגן", 3000]]))
  addMonth(wb, month("אפריל_26", 1300))
  return parseBudgetBuffer("RiseUp2026.xlsx", await toBuffer(wb))
}

const may2026 = new Date(2026, 4, 20)

describe("parseBudgetBuffer", () => {
  it("reads month sheets, the main sheet and the user's categories", async () => {
    const parsed = await workbook2026()

    expect(parsed.warnings).toEqual([])
    expect(parsed.months).toHaveLength(4)
    expect(parsed.summaries[2]).toEqual({ year: 2026, month: 3, income: 45000, expenses: 9255 })
    expect(parsed.balances[0]).toMatchObject({ year: 2026, month: 1, total: 100000, deposit: 1000 })

    const march = parsed.months[2]
    expect(march.expenses.map((e) => e.source)).toEqual(["שכר דירה", "נטפליקס", "קניות סופר", "תיקון מזגן"])
    expect(march.expenses.find((e) => e.source === "קניות סופר")?.category).toBe("מזון וסופר")
    expect(march.categoryValues).toEqual([{ category: "בית", value: 4000 }])
  })

  it("rejects a workbook that is not in the budget format", async () => {
    const wb = new Workbook()
    wb.addWorksheet("Sheet1").getCell("A1").value = "hello"

    await expect(parseBudgetBuffer("other.xlsx", await toBuffer(wb))).rejects.toThrow(BudgetWorkbookError)
  })

  it("rejects a file that is not an Excel file", async () => {
    await expect(parseBudgetBuffer("bad.xlsx", new TextEncoder().encode("nope").buffer as ArrayBuffer)).rejects.toThrow(
      BudgetWorkbookError
    )
  })
})

describe("analyze", () => {
  it("computes totals, averages and the savings rate from the main sheet", async () => {
    const a = analyze([await workbook2026()], { now: may2026 })!

    expect(a.months.map((m) => m.shortLabel)).toEqual(["ינואר", "פברואר", "מרץ", "אפריל"])
    expect(a.totals.income).toBe(135000)
    expect(a.totals.expenses).toBe(6055 + 6155 + 9255 + 6355)
    expect(a.averages.income).toBe(33750)
    expect(a.months[0].savingsRate).toBeCloseTo((30000 - 6055) / 30000)
    expect(a.months[3].cumulative).toBe(a.totals.balance)
  })

  it("focuses on the latest month when the current month has no data", async () => {
    const a = analyze([await workbook2026()], { now: may2026 })!

    expect(a.focus.label).toBe("אפריל 2026")
    expect(a.focusIsCurrentMonth).toBe(false)
  })

  it("treats the running month as partial and leaves it out of the averages", async () => {
    const a = analyze([await workbook2026()], { now: new Date(2026, 3, 10) })!

    expect(a.focus.label).toBe("אפריל 2026")
    expect(a.focus.isPartial).toBe(true)
    expect(a.focusIsCurrentMonth).toBe(true)
    expect(a.completeCount).toBe(3)
    expect(a.averages.income).toBe(35000)
  })

  it("ignores months after today", async () => {
    const a = analyze([await workbook2026()], { now: new Date(2026, 1, 15) })!

    expect(a.months.map((m) => m.month)).toEqual([1, 2])
    expect(a.futureMonthsIgnored).toBe(2)
  })

  it("flags one-off expenses above the threshold, not regular ones", async () => {
    const a = analyze([await workbook2026()], { now: may2026 })!
    const march = a.months[2]

    expect(march.unusualItems.map((i) => [i.source, i.reason])).toEqual([["תיקון מזגן", "one_off"]])
    expect(a.months[0].unusualItems).toEqual([])
    expect(analyze([await workbook2026()], { now: may2026, threshold: 5000 })!.months[2].unusualItems).toEqual([])
  })

  it("marks months well above the typical month", async () => {
    const a = analyze([await workbook2026()], { now: may2026 })!

    expect(a.months.filter((m) => m.unusualMonth).map((m) => m.shortLabel)).toEqual(["מרץ"])
  })

  it("does not read a season out of a word that merely contains a keyword", async () => {
    const a = analyze([await workbook2026()], { now: may2026 })!

    // "תיקון מזגן" contains "תיק", which must not suggest back-to-school.
    expect(a.months[2].unusualMonth?.hints).toEqual([])
  })

  it("reads a season from a whole word, with or without the keyword inside a longer one", async () => {
    const wb = new Workbook()
    addMonth(wb, month("ינואר_26", 1000))
    addMonth(wb, month("פברואר_26", 1000, [["אירוח חג", 3000]]))
    addMonth(wb, month("מרץ_26", 1000))
    addMonth(wb, month("מאי_26", 1000, [["חגיגות נישואין", 3000]]))
    const a = analyze([await parseBudgetBuffer("x.xlsx", await toBuffer(wb))], { now: new Date(2026, 5, 20) })!
    const hints = (m: number) => a.months.find((x) => x.month === m)?.unusualMonth?.hints

    expect(hints(2)).toEqual(["חגים"])
    expect(hints(5)).toEqual([])
  })

  it("categorizes short keywords only when they stand as whole words", async () => {
    const wb = new Workbook()
    addMonth(wb, {
      sheet: "ינואר_26",
      income: [["Salary", 30000]],
      fixed: [rent],
      variable: [["קניות סופר", 500], ["מי רמת גן", 180], ["מועדון", 90]],
    })
    const a = analyze([await parseBudgetBuffer("x.xlsx", await toBuffer(wb))], { now: may2026 })!
    const categoryOf = (source: string) => a.months[0].items.find((i) => i.source === source)?.category

    expect(categoryOf("מי רמת גן")).toBe("מיסים ותשתיות")
    expect(categoryOf("מועדון")).toBe("אחר")
  })

  it("resolves categories from formulas, typed totals and keywords", async () => {
    const a = analyze([await workbook2026()], { now: may2026 })!
    const names = a.categories.map((c) => c.name)

    expect(names).toEqual(expect.arrayContaining(["בית", "מזון וסופר", "מנויים", "אחר"]))
    expect(a.categories.find((c) => c.name === "בית")?.average).toBe(4000)
    expect(a.categories.find((c) => c.name === "מנויים")?.total).toBe(220)
  })

  it("detects a category that grows over the year", async () => {
    const a = analyze([await workbook2026()], { now: may2026 })!

    expect(a.growingCategories.map((c) => c.name)).toEqual(["מזון וסופר"])
  })

  it("computes fixed vs variable, housing ratio, emergency fund and forecast", async () => {
    const a = analyze([await workbook2026()], { now: may2026 })!

    expect(a.averages.fixed).toBe(4055)
    expect(a.metrics.housingRatio).toBeCloseTo(4000 / 33750)
    expect(a.emergency.target3).toBe(4055 * 3)
    expect(a.emergency.target6).toBe(4055 * 6)
    expect(a.forecast.remainingMonths).toBe(8)
    expect(a.forecast.income).toBe(135000 + 33750 * 8)
    expect(a.metrics.surplusMonths).toBe(4)
    expect(a.metrics.deficitMonths).toBe(0)
  })

  it("does not count a deposit redemption as income when falling back to month sheets", async () => {
    const wb = new Workbook()
    addMonth(wb, {
      sheet: "ינואר_26",
      income: [["Salary", 30000], ["פרעון פיקדון", 700000]],
      fixed: [rent],
      variable: [["קניות סופר", 500]],
    })
    const a = analyze([await parseBudgetBuffer("x.xlsx", await toBuffer(wb))], { now: may2026 })!

    expect(a.months[0].income).toBe(30000)
    expect(a.months[0].expenses).toBe(4500)
  })

  it("compares with the same month last year across workbooks", async () => {
    const lastYear = new Workbook()
    addMonth(lastYear, { sheet: "ינואר_25", income: [["Salary", 20000]], fixed: [rent], variable: [["קניות סופר", 1000]] })
    const a = analyze(
      [await parseBudgetBuffer("RiseUp2025.xlsx", await toBuffer(lastYear)), await workbook2026()],
      { now: may2026 }
    )!

    expect(a.years).toEqual([2025, 2026])
    expect(a.year).toBe(2026)
    expect(a.months[0].yoyExpenses).toBeCloseTo((6055 - 5000) / 5000)
    expect(a.months[0].yoyIncome).toBeCloseTo(0.5)
    expect(a.months[1].yoyExpenses).toBeNull()
  })

  it("returns null when there is nothing to analyze", async () => {
    expect(analyze([], { now: may2026 })).toBeNull()
  })
})

describe("budget alerts", () => {
  it("warns about a category over budget and its unusual expenses", async () => {
    const a = analyze([await workbook2026()], { now: may2026 })!
    const budgets = { ...defaultBudgets(a.categories), "מזון וסופר": 1000 }
    const alerts = categoryAlerts(a, budgets)
    const food = alerts.find((x) => x.category === "מזון וסופר")!

    expect(food.messages[0]).toContain("מהתקציב")
    expect(alertSummaryText(a, alerts, "מזון וסופר")).toContain("מזון וסופר:")
    expect(alertSummaryText(a, alerts, "בית")).toContain("אין התראות")
  })

  it("starts from the average plus ten percent", async () => {
    const a = analyze([await workbook2026()], { now: may2026 })!

    expect(defaultBudgets(a.categories)["בית"]).toBe(4400)
  })
})
