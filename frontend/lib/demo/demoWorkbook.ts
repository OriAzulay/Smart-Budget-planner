import type { Cell, Workbook, Worksheet } from "exceljs"
import { buildBudgetTemplate } from "@/lib/analysis/budgetTemplate"
import { HEBREW_MONTHS } from "@/lib/analysis/parseWorkbook"
import { DemoMonth, demoMonths, monthTotals } from "./seed"

// Fills the Excel template with the demo family's numbers. Formula cells get cached results,
// as if the file had been saved by Excel, so the analysis page reads it like a real export.

const sheetName = (m: { year: number; month: number }) => `${HEBREW_MONTHS[m.month - 1]}_${String(m.year).slice(-2)}`

function setResult(cell: Cell, result: number) {
  const value = cell.value as { formula?: string } | null
  cell.value = (value?.formula ? { formula: value.formula, result } : result) as never
}

function fillMonth(ws: Worksheet, m: DemoMonth) {
  m.income.forEach((item, i) => {
    ws.getCell(5 + i, 2).value = item.source
    ws.getCell(5 + i, 3).value = item.amount
    if (item.notes) ws.getCell(5 + i, 4).value = item.notes
  })
  setResult(ws.getCell("C10"), m.opening)
  ws.getCell("C11").value = m.closing

  // Each expense goes to its named row, or to a free row of its category.
  const categoryTotals = new Map<string, number>()
  for (const e of m.expenses) {
    let row = 0
    for (let r = 14; r <= ws.rowCount && !row; r++) {
      if (ws.getCell(r, 2).value === e.source) row = r
    }
    for (let r = 14; r <= ws.rowCount && !row; r++) {
      if (ws.getCell(r, 5).value === e.category && !ws.getCell(r, 2).value) row = r
    }
    if (!row) throw new Error(`No template row for ${e.source} (${e.category})`)
    ws.getCell(row, 2).value = e.source
    ws.getCell(row, 3).value = e.amount
    if (e.notes) ws.getCell(row, 4).value = e.notes
    categoryTotals.set(e.category, (categoryTotals.get(e.category) ?? 0) + e.amount)
  }

  const t = monthTotals(m)
  setResult(ws.getCell("G5"), t.income)
  setResult(ws.getCell("G7"), t.expenses)
  setResult(ws.getCell("G9"), t.fixed)
  setResult(ws.getCell("H9"), t.variable)
  setResult(ws.getCell("G11"), t.income - t.expenses)
  for (let r = 14; ws.getCell(r, 7).value; r++) {
    setResult(ws.getCell(r, 8), categoryTotals.get(String(ws.getCell(r, 7).value)) ?? 0)
  }
}

function fillMain(ws: Worksheet, months: DemoMonth[], previousDecember: DemoMonth | undefined) {
  // Balances: opening December, then January to December.
  ;[previousDecember, ...HEBREW_MONTHS.map((_, i) => months[i])].forEach((m, i) => {
    if (!m) return
    const row = 5 + i
    if (i === 0) {
      ws.getCell(row, 3).value = m.opening
      ws.getCell(row, 4).value = m.closing
    } else {
      setResult(ws.getCell(row, 3), m.opening)
      setResult(ws.getCell(row, 4), m.closing)
    }
    ws.getCell(row, 5).value = m.deposit
    ws.getCell(row, 6).value = m.investments[0]
    ws.getCell(row, 7).value = m.investments[1]
    setResult(ws.getCell(row, 2), m.closing + m.deposit + m.investments[0] + m.investments[1])
  })

  months.forEach((m, i) => {
    const row = 22 + i
    const t = monthTotals(m)
    setResult(ws.getCell(row, 7), t.income - t.expenses)
    setResult(ws.getCell(row, 8), t.expenses)
    setResult(ws.getCell(row, 9), t.income)
  })
}

export async function buildDemoWorkbook(year: number): Promise<Workbook> {
  const all = demoMonths()
  const months = all.filter((m) => m.year === year)
  const wb = await buildBudgetTemplate(year)
  // Excel recalculates on open; the cached results are what the analysis reads.
  wb.calcProperties.fullCalcOnLoad = true
  for (const m of months) fillMonth(wb.getWorksheet(sheetName(m))!, m)
  fillMain(wb.getWorksheet("עמוד ראשי")!, months, all.find((m) => m.year === year - 1 && m.month === 12))
  return wb
}

export const demoWorkbookFileName = (year: number) => `budget-demo-${year}.xlsx`

export async function demoWorkbookBuffer(year: number): Promise<ArrayBuffer> {
  const wb = await buildDemoWorkbook(year)
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer
}
