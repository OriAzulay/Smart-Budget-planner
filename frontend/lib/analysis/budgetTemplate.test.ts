import { describe, expect, it } from "vitest"
import { analyze } from "./analyze"
import { buildBudgetTemplate } from "./budgetTemplate"
import { HEBREW_MONTHS, parseBudgetBuffer } from "./parseWorkbook"
import type { Workbook, Worksheet } from "exceljs"

const toBuffer = async (wb: Workbook) => (await wb.xlsx.writeBuffer()) as ArrayBuffer

function rowOf(ws: Worksheet, name: string) {
  for (let row = 14; row <= ws.rowCount; row++) {
    if (ws.getCell(row, 2).value === name) return row
  }
  throw new Error(`no row for ${name}`)
}

/** The row of an empty spare line in a category, read from the template's category column. */
function spareRow(ws: Worksheet, category: string) {
  for (let row = 14; row <= ws.rowCount; row++) {
    if (ws.getCell(row, 5).value === category && !ws.getCell(row, 2).value) return row
  }
  throw new Error(`no spare row in ${category}`)
}

describe("budget template", () => {
  it("has the sheets both readers look for, one per month", async () => {
    const wb = await buildBudgetTemplate(2026)

    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "הוראות",
      "עמוד ראשי",
      "הוצאות בית",
      ...HEBREW_MONTHS.map((m) => `${m}_26`),
    ])
  })

  it("asks Excel to calculate the formulas on open", async () => {
    const wb = await buildBudgetTemplate(2026)

    expect(wb.calcProperties.fullCalcOnLoad).toBe(true)
  })

  it("uses the year it was asked for", async () => {
    const wb = await buildBudgetTemplate(2027)

    expect(wb.getWorksheet("ינואר_27")).toBeDefined()
    expect(wb.getWorksheet("עמוד ראשי")!.getCell("J5").value).toBe("דצמבר 2026")
  })

  it("parses an untouched template without warnings and finds nothing to analyze", async () => {
    const wb = await buildBudgetTemplate(2026)
    const parsed = await parseBudgetBuffer("template.xlsx", await toBuffer(wb))

    expect(parsed.warnings).toEqual([])
    expect(parsed.months).toHaveLength(12)
    expect(analyze([parsed], { now: new Date(2026, 10, 2) })).toBeNull()
  })

  it("reads a filled file the way Excel saves it, with calculated values and empty months", async () => {
    const wb = await buildBudgetTemplate(2026)
    const main = wb.getWorksheet("עמוד ראשי")!
    const march = wb.getWorksheet("מרץ_26")!
    march.getCell("B5").value = "משכורת"
    march.getCell("C5").value = 20000
    march.getCell("C11").value = 15000
    march.getCell(rowOf(march, "קניות סופר"), 3).value = 1500

    // What Excel stores after calculating: real results for March, 0 and "" for empty months.
    const withResult = (cell: { value: unknown }, result: number | string) => {
      cell.value = { formula: (cell.value as { formula: string }).formula, result } as never
    }
    for (let row = 22; row <= 33; row++) {
      const isMarch = row === 24
      withResult(main.getCell(row, 7), isMarch ? 18500 : 0)
      withResult(main.getCell(row, 8), isMarch ? 1500 : 0)
      withResult(main.getCell(row, 9), isMarch ? 20000 : 0)
    }
    for (let row = 6; row <= 17; row++) {
      const isMarch = row === 8
      withResult(main.getCell(row, 2), isMarch ? 15000 : "")
      withResult(main.getCell(row, 3), "")
      withResult(main.getCell(row, 4), isMarch ? 15000 : "")
    }

    const parsed = await parseBudgetBuffer("filled.xlsx", await toBuffer(wb))
    const a = analyze([parsed], { now: new Date(2026, 10, 2) })!

    expect(parsed.warnings).toEqual([])
    expect(parsed.balances.map((b) => b.month)).toEqual([3])
    expect(a.months.map((m) => m.label)).toEqual(["מרץ 2026"])
    expect(a.totals).toMatchObject({ income: 20000, expenses: 1500, balance: 18500 })
    expect(a.focus.closing).toBe(15000)
  })

  it("keeps a filled row in its category, including renamed and spare rows", async () => {
    const wb = await buildBudgetTemplate(2026)
    const ws = wb.getWorksheet("מרץ_26")!
    ws.getCell("B5").value = "משכורת"
    ws.getCell("C5").value = 20000
    ws.getCell(rowOf(ws, "שכר דירה / משכנתא"), 3).value = 4000
    ws.getCell(rowOf(ws, "קניות סופר"), 3).value = 1500
    const renamed = rowOf(ws, "בילויים")
    ws.getCell(renamed, 2).value = "הופעה"
    ws.getCell(renamed, 3).value = 300
    const spare = spareRow(ws, "חריג")
    ws.getCell(spare, 2).value = "תיקון מקרר"
    ws.getCell(spare, 3).value = 900

    const parsed = await parseBudgetBuffer("filled.xlsx", await toBuffer(wb))
    const a = analyze([parsed], { now: new Date(2026, 10, 2) })!
    const categoryOf = (source: string) => a.months[0].items.find((i) => i.source === source)?.category

    expect(a.months.map((m) => m.label)).toEqual(["מרץ 2026"])
    expect(a.months[0].income).toBe(20000)
    expect(a.months[0].fixed).toBe(4000)
    expect(a.months[0].variable).toBe(2700)
    expect(categoryOf("שכר דירה / משכנתא")).toBe("בית")
    expect(categoryOf("קניות סופר")).toBe("מזון וסופר")
    expect(categoryOf("הופעה")).toBe("מסעדות ובילויים")
    expect(categoryOf("תיקון מקרר")).toBe("חריג")
  })
})
