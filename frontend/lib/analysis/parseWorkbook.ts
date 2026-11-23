// Reads a RiseUp-style budget workbook in the browser. Follows the layout rules of
// .claude/skills/upload_xml/scripts/import_excel.py: tables are found by their header
// text, never by fixed cell positions. Nothing here touches the network or the backend.

export const HEBREW_MONTHS = [
  "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני",
  "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר",
]

const MAIN_SHEET = "עמוד ראשי"
const MONTH_SHEET_RE = new RegExp(`^(${HEBREW_MONTHS.join("|")})_(\\d{2})$`)
const SUM_RE = /^=?\s*SUM\(\s*\$?([A-Z]+)\$?(\d+)\s*:\s*\$?([A-Z]+)\$?(\d+)\s*\)$/i
const MAX_FILE_BYTES = 25 * 1024 * 1024

export type ExpenseSection = "fixed" | "variable"

export interface LineItem {
  row: number
  source: string
  amount: number
  notes: string | null
  section: ExpenseSection
  category: string | null
}

export interface IncomeItem {
  source: string
  amount: number
  notes: string | null
}

export interface ParsedMonth {
  year: number
  month: number
  income: IncomeItem[]
  /** Income total typed on the sheet, for older sheets that have no income rows. */
  incomeTotal: number | null
  expenses: LineItem[]
  opening: number | null
  closing: number | null
  /** Hard-coded totals in the category table, which point at no specific row. */
  categoryValues: { category: string; value: number }[]
}

export interface MainRow {
  year: number
  month: number
}

export interface BalanceRow extends MainRow {
  total: number | null
  opening: number | null
  closing: number | null
  deposit: number | null
}

export interface SummaryRow extends MainRow {
  income: number | null
  expenses: number | null
}

export interface ParsedWorkbook {
  fileName: string
  months: ParsedMonth[]
  balances: BalanceRow[]
  summaries: SummaryRow[]
  warnings: string[]
}

export class BudgetWorkbookError extends Error {}

// ---------- sheet model ----------

export type CellValue = string | number | Date | null

export interface CellData {
  value: CellValue
  formula?: string
}

export interface SheetData {
  name: string
  cells: Map<string, CellData>
  maxRow: number
  maxCol: number
}

const cellKey = (row: number, col: number) => `${row}:${col}`
const cellAt = (s: SheetData, row: number, col: number) => s.cells.get(cellKey(row, col))
const valueAt = (s: SheetData, row: number, col: number) => cellAt(s, row, col)?.value ?? null

// ---------- cell helpers ----------

/** Number or null. Blank cells and '-' stay empty. */
function num(v: CellValue): number | null {
  if (v === null || v instanceof Date) return null
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 100) / 100 : null
  const s = v.trim().replace(/,/g, "").replace(/₪/g, "")
  if (s === "" || s === "-" || s === "—") return null
  const n = Number(s)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null
}

function text(v: CellValue): string | null {
  if (v === null) return null
  if (v instanceof Date) return v.toLocaleDateString("he-IL", { timeZone: "UTC" })
  const s = String(v).trim()
  return s === "" || s === "-" || s === "—" ? null : s
}

/** Normalize Hebrew labels: '' -> ", collapse spaces. */
export function norm(v: CellValue): string {
  if (v === null || v instanceof Date) return ""
  return String(v).replace(/''/g, '"').replace(/״/g, '"').replace(/\s+/g, " ").trim()
}

const monthIndex = (label: string) => HEBREW_MONTHS.indexOf(label.split(" ")[0]) + 1

function findCell(s: SheetData, match: (label: string) => boolean, maxRow = 60, maxCol = 30) {
  for (let row = 1; row <= Math.min(maxRow, s.maxRow); row++) {
    for (let col = 1; col <= Math.min(maxCol, s.maxCol); col++) {
      const v = valueAt(s, row, col)
      if (typeof v === "string" && match(norm(v))) return { row, col }
    }
  }
  return null
}

function columnIndex(letters: string) {
  return letters.toUpperCase().split("").reduce((acc, ch) => acc * 26 + ch.charCodeAt(0) - 64, 0)
}

function columnLetters(index: number) {
  let out = ""
  for (let n = index; n > 0; n = Math.floor((n - 1) / 26)) {
    out = String.fromCharCode(65 + ((n - 1) % 26)) + out
  }
  return out
}

/** First column to the right of `from` whose header says "סכום". */
function amountColumn(s: SheetData, row: number, from: number) {
  for (let col = from + 1; col <= from + 4; col++) {
    if (norm(valueAt(s, row, col)) === "סכום") return col
  }
  return from + 1
}

// ---------- month sheets ----------

function parseMonth(s: SheetData, warnings: string[]): ParsedMonth | null {
  const match = MONTH_SHEET_RE.exec(s.name.trim())!
  const month = HEBREW_MONTHS.indexOf(match[1]) + 1
  const year = 2000 + Number(match[2])

  // Sheets from older workbooks have no income table, only the summary total.
  const income = findCell(s, (l) => l.startsWith("מקור הכנסה"))
  const start = findCell(s, (l) => l.startsWith('סכום עו"ש התחלתי'))
  const end = findCell(s, (l) => l.startsWith('סכום עו"ש סופי'))
  const incomeAmount = income ? amountColumn(s, income.row, income.col) : 0
  const incomeItems: IncomeItem[] = []
  if (income && start) {
    for (let row = income.row + 1; row < start.row; row++) {
      const source = text(valueAt(s, row, income.col))
      const amount = num(valueAt(s, row, incomeAmount))
      if (source && amount !== null) {
        incomeItems.push({ source: norm(source), amount, notes: text(valueAt(s, row, incomeAmount + 1)) })
      }
    }
  }
  const incomeLabel = findCell(s, (l) => l === "הכנסה חודשית כוללת", 30)
  let incomeTotal: number | null = null
  for (let offset = 1; incomeLabel && offset <= 3 && incomeTotal === null; offset++) {
    incomeTotal = num(valueAt(s, incomeLabel.row + offset, incomeLabel.col))
  }

  const expenses: LineItem[] = []
  const expenseHeader = findCell(s, (l) => l === "מקור הוצאה")
  const nameCol = expenseHeader?.col ?? income?.col ?? 2
  let amountCol: number | null = null

  for (const [section, label] of [["fixed", "הוצאות קבועות"], ["variable", "הוצאות משתנות"]] as const) {
    const labelCell = findCell(s, (l) => l === label, 30)
    let range: RegExpExecArray | null = null
    let total: number | null = null
    // The =SUM(Cx:Cy) sits just under the label, one to two rows down depending on the sheet.
    for (let offset = 1; labelCell && offset <= 3 && !range; offset++) {
      const cell = cellAt(s, labelCell.row + offset, labelCell.col)
      range = SUM_RE.exec(cell?.formula ?? "")
      total = cell ? num(cell.value) : null
    }
    if (!range) {
      warnings.push(`${s.name}: לא נמצא טווח "${label}", ההוצאות בקטגוריה זו לא נכללו בפירוט`)
      continue
    }

    const col = columnIndex(range[1])
    amountCol = col
    let sum = 0
    for (let row = Number(range[2]); row <= Number(range[4]); row++) {
      const source = text(valueAt(s, row, nameCol))
      const amount = num(valueAt(s, row, col))
      if (amount === null || amount === 0) continue
      sum += amount
      expenses.push({
        row,
        source: source ? norm(source) : "ללא שם",
        amount,
        notes: text(valueAt(s, row, col + 1)),
        section,
        category: null,
      })
    }
    if (total !== null && Math.abs(total - sum) > 0.01) {
      warnings.push(`${s.name}: סכום "${label}" (${Math.round(sum)}) שונה מהסכום בקובץ (${Math.round(total)})`)
    }
  }

  const categoryValues = amountCol ? assignSheetCategories(s, expenses, amountCol) : []

  // A month with the income table but no numbers is simply not filled in yet.
  if (!income && incomeTotal === null && !expenses.length) {
    warnings.push(`${s.name}: לא נמצא פירוט בגיליון, החודש נותח לפי העמוד הראשי בלבד`)
    return null
  }

  return {
    year,
    month,
    income: incomeItems,
    incomeTotal,
    expenses,
    opening: start ? num(valueAt(s, start.row, incomeAmount)) : null,
    closing: end ? num(valueAt(s, end.row, incomeAmount)) : null,
    categoryValues,
  }
}

/**
 * The "מקור ההוצאה" table names the user's own categories, and each total's formula
 * lists the rows that belong to it (=C15, =SUM(C20:C25), =C42+C43).
 */
function assignSheetCategories(s: SheetData, expenses: LineItem[], amountCol: number) {
  const header = findCell(s, (l) => l === "מקור ההוצאה")
  if (!header) return []
  const valueCol = amountColumn(s, header.row, header.col)
  const letter = columnLetters(amountCol)
  const refRe = new RegExp(`(?<![A-Z])\\$?${letter}\\$?(\\d+)(?::\\$?${letter}\\$?(\\d+))?`, "g")
  const categoryValues: { category: string; value: number }[] = []

  let blanks = 0
  for (let row = header.row + 1; row <= header.row + 40 && blanks < 4; row++) {
    const label = text(valueAt(s, row, header.col))
    if (!label) {
      blanks++
      continue
    }
    blanks = 0
    const category = normalizeCategory(label)
    const cell = cellAt(s, row, valueCol)
    const formula = cell?.formula
    if (!formula) {
      const value = cell ? num(cell.value) : null
      if (value) categoryValues.push({ category, value })
      continue
    }
    for (const ref of Array.from(formula.matchAll(refRe))) {
      const from = Number(ref[1])
      const to = ref[2] ? Number(ref[2]) : from
      for (const item of expenses) {
        if (item.row >= from && item.row <= to) item.category = category
      }
    }
  }
  return categoryValues
}

function normalizeCategory(label: string) {
  return norm(label).replace(/^מסעדת /, "מסעדות ")
}

// ---------- main sheet ----------

/** The month-name column: the rightmost one holding a month name in the rows below `headerRow`. */
function labelColumn(s: SheetData, headerRow: number) {
  let found = 0
  for (let col = 1; col <= s.maxCol; col++) {
    for (let row = headerRow + 1; row <= headerRow + 3; row++) {
      if (monthIndex(norm(valueAt(s, row, col))) > 0) found = col
    }
  }
  return found
}

function headerColumns(s: SheetData, row: number) {
  const headers: { label: string; col: number }[] = []
  for (let col = 1; col <= s.maxCol; col++) {
    const label = norm(valueAt(s, row, col))
    if (label) headers.push({ label, col })
  }
  return headers
}

function parseMain(s: SheetData, year: number, warnings: string[]) {
  const balances: BalanceRow[] = []
  const summaries: SummaryRow[] = []

  const depositHeader = findCell(s, (l) => l === "פיקדון")
  if (depositHeader) {
    const headers = headerColumns(s, depositHeader.row)
    const col = (match: (label: string) => boolean) => headers.find((h) => match(h.label))?.col
    const label = labelColumn(s, depositHeader.row)
    const totalCol = col((l) => l.startsWith('סה"כ'))
    const openingCol = col((l) => l.includes("התחלתי"))
    const closingCol = col((l) => l.includes("סוף"))
    const pick = (row: number, c?: number) => (c ? num(valueAt(s, row, c)) : null)

    for (let row = depositHeader.row + 1; row <= s.maxRow; row++) {
      const name = norm(valueAt(s, row, label))
      const month = monthIndex(name)
      if (!month) break
      const explicitYear = /\b(20\d{2})\b/.exec(name)
      const entry: BalanceRow = {
        year: explicitYear ? Number(explicitYear[1]) : year,
        month,
        total: pick(row, totalCol),
        opening: pick(row, openingCol),
        closing: pick(row, closingCol),
        deposit: pick(row, depositHeader.col),
      }
      if (entry.total !== null || entry.closing !== null) balances.push(entry)
    }
  } else {
    warnings.push(`${MAIN_SHEET}: טבלת היתרות לא נמצאה`)
  }

  const summaryHeader = findCell(s, (l) => l === "חסכון חודשי")
  if (summaryHeader) {
    const headers = headerColumns(s, summaryHeader.row)
    const expensesCol = headers.find((h) => h.label.startsWith("הוצאות"))?.col
    const incomeCol = headers.find((h) => h.label.startsWith("הכנסות"))?.col
    const label = labelColumn(s, summaryHeader.row)

    for (let row = summaryHeader.row + 1; row <= s.maxRow; row++) {
      const month = monthIndex(norm(valueAt(s, row, label)))
      if (!month) break
      const income = incomeCol ? num(valueAt(s, row, incomeCol)) : null
      const expenses = expensesCol ? num(valueAt(s, row, expensesCol)) : null
      if (income !== null || expenses !== null) summaries.push({ year, month, income, expenses })
    }
  } else {
    warnings.push(`${MAIN_SHEET}: טבלת הסיכום החודשי לא נמצאה, הסיכומים חושבו מגיליונות החודשים`)
  }

  return { balances, summaries }
}

// ---------- workbook ----------

export function parseSheets(fileName: string, sheets: SheetData[]): ParsedWorkbook {
  const warnings: string[] = []
  const monthSheets = sheets.filter((s) => MONTH_SHEET_RE.test(s.name.trim()))
  const main = sheets.find((s) => s.name.trim() === MAIN_SHEET)

  if (!main && monthSheets.length === 0) {
    throw new BudgetWorkbookError(
      `בקובץ "${fileName}" אין גיליון "${MAIN_SHEET}" או גיליונות חודש כמו "ינואר_26". זה לא נראה כמו קובץ תקציב בפורמט RiseUp.`
    )
  }

  const year = workbookYear(fileName, monthSheets)
  const months = monthSheets
    .map((s) => parseMonth(s, warnings))
    .filter((m): m is ParsedMonth => m !== null)

  const { balances, summaries } = main
    ? parseMain(main, year, warnings)
    : { balances: [], summaries: [] }
  if (!main) warnings.push(`לא נמצא גיליון "${MAIN_SHEET}", הסיכומים חושבו מגיליונות החודשים`)

  return { fileName, months, balances, summaries, warnings }
}

function workbookYear(fileName: string, monthSheets: SheetData[]) {
  const counts = new Map<number, number>()
  for (const s of monthSheets) {
    const y = 2000 + Number(MONTH_SHEET_RE.exec(s.name.trim())![2])
    counts.set(y, (counts.get(y) ?? 0) + 1)
  }
  const top = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]
  if (top) return top[0]
  const fromName = /20\d{2}/.exec(fileName)
  return fromName ? Number(fromName[0]) : new Date().getFullYear()
}

/** Cached formula result or plain value, as a plain cell value. */
function cellValueOf(raw: unknown): CellValue {
  if (raw === null || raw === undefined) return null
  if (typeof raw === "string" || typeof raw === "number" || raw instanceof Date) return raw
  if (typeof raw === "object") {
    const o = raw as { result?: unknown; richText?: { text: string }[]; text?: unknown; formula?: unknown; sharedFormula?: unknown }
    if ("formula" in o || "sharedFormula" in o) return cellValueOf(o.result)
    if (o.richText) return o.richText.map((t) => t.text).join("")
    if (typeof o.text === "string") return o.text
  }
  return null
}

export async function readBudgetWorkbook(file: File): Promise<ParsedWorkbook> {
  if (!/\.xlsx$/i.test(file.name)) {
    throw new BudgetWorkbookError(`"${file.name}" אינו קובץ .xlsx`)
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new BudgetWorkbookError(`"${file.name}" גדול מדי (עד 25MB)`)
  }
  return parseBudgetBuffer(file.name, await file.arrayBuffer())
}

export async function parseBudgetBuffer(fileName: string, buffer: ArrayBuffer): Promise<ParsedWorkbook> {
  const exceljs = await import("exceljs")
  const { Workbook } = (exceljs as unknown as { default?: typeof exceljs }).default ?? exceljs
  const workbook = new Workbook()
  try {
    await workbook.xlsx.load(buffer)
  } catch {
    throw new BudgetWorkbookError(`לא הצלחנו לקרוא את "${fileName}". ודא שזה קובץ Excel תקין ושאינו מוגן בסיסמה.`)
  }

  const sheets = workbook.worksheets.map((ws): SheetData => {
    const cells = new Map<string, CellData>()
    let maxRow = 0
    let maxCol = 0
    ws.eachRow((row, rowNumber) => {
      row.eachCell((cell, colNumber) => {
        if (cell.isMerged && cell.master.address !== cell.address) return
        const value = cellValueOf(cell.value)
        const formula = typeof cell.formula === "string" ? cell.formula : undefined
        if (value === null && !formula) return
        cells.set(cellKey(rowNumber, colNumber), { value, formula })
        maxRow = Math.max(maxRow, rowNumber)
        maxCol = Math.max(maxCol, colNumber)
      })
    })
    return { name: ws.name, cells, maxRow, maxCol }
  })

  return parseSheets(fileName, sheets)
}
