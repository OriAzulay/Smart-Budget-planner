import type { Cell, Workbook, Worksheet } from "exceljs"
import { DEMO_MODE } from "@/lib/demo/config"
import { HEBREW_MONTHS } from "./parseWorkbook"

// Builds an empty budget workbook in the browser, in the layout parseWorkbook.ts and
// .claude/skills/upload_xml/scripts/import_excel.py read. Formulas carry no cached results:
// Excel calculates them on open, and the saved file then holds the values.

interface ExpenseGroup {
  category: string
  items: string[]
  /** Empty rows the user can name, which still count toward this category. */
  spareRows: number
}

const FIXED_GROUPS: ExpenseGroup[] = [
  { category: "בית", items: ["שכר דירה / משכנתא"], spareRows: 0 },
  { category: "ביטוחים ובריאות", items: ["ביטוח רכב חובה", "ביטוח רכב מקיף", "קופת חולים"], spareRows: 2 },
  { category: "מיסים ותשתיות", items: ["ארנונה", "מים", "חשמל", "גז", "אינטרנט", "ועד בית"], spareRows: 1 },
  { category: "מנויים", items: ["חדר כושר", "נטפליקס", "ספוטיפיי"], spareRows: 3 },
]

const VARIABLE_GROUPS: ExpenseGroup[] = [
  { category: "מזון וסופר", items: ["קניות סופר"], spareRows: 3 },
  { category: "מסעדות ובילויים", items: ["מסעדות", "בילויים"], spareRows: 3 },
  { category: "רכב ותחבורה", items: ["דלק", "תחבורה ציבורית", "חניה", "טיפול לרכב"], spareRows: 2 },
  { category: "קניות ואלקטרוניקה", items: ["קניות"], spareRows: 3 },
  { category: "קוסמטיקה ותרופות", items: ["סופרפארם", "תרופות"], spareRows: 1 },
  { category: "חריג", items: [], spareRows: 5 },
  { category: "שונות", items: [], spareRows: 5 },
]

// Row on the "הוצאות בית" sheet, and the month-sheet item it mirrors.
const HOUSE_ROWS: [string, string][] = [
  ["שכ''ד", "שכר דירה / משכנתא"],
  ["ועד", "ועד בית"],
  ["חשמל", "חשמל"],
  ["ארנונה", "ארנונה"],
  ["גז", "גז"],
  ["מים", "מים"],
  ["אינטרנט", "אינטרנט"],
]

const INSTRUCTIONS = [
  "איך ממלאים את התבנית",
  "1. בכל גיליון חודש (למשל ינואר_26) ממלאים את התאים הצהובים: הכנסות, עו\"ש ובהוצאות עמודת הסכום.",
  "2. אפשר לשנות שם של הוצאה. השורה נשארת באותה קטגוריה, כפי שמצוין בעמודה E.",
  "3. בשורות הריקות כותבים גם שם וגם סכום. אם צריך עוד שורה, מוסיפים אותה באמצע הקבוצה ולא בסופה.",
  "4. חודש שעוד לא הגיע משאירים ריק. הוא לא ייכנס לניתוח.",
  "5. פירעון פיקדון או העברה בין חשבונות אינם הכנסה, ולכן לא רושמים אותם בטבלת ההכנסות.",
  "6. בגיליון עמוד ראשי ממלאים בכל חודש את יתרות הפיקדון וההשקעות. שאר הסיכומים מתעדכנים לבד.",
  "7. שומרים את הקובץ כ-xlsx ומעלים אותו בעמוד ניתוח תוצאות.",
]

// The import skill looks for "השקעות ניצן"; the public demo uses neutral names instead.
const SAVINGS_HEADERS = DEMO_MODE
  ? ["השקעות 1", "השקעות 2", "חיסכון נוסף", "חשבון נוסף"]
  : ["השקעות אורי", "השקעות ניצן", "אוצר החייל", "בנק לאומי"]

const NUMBER_FORMAT = "#,##0.00"
const fill = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } })
const HEADER_FILL = fill("FF1F4E5F")
const SECTION_FILL = fill("FFFFE7D6")
const INPUT_FILL = fill("FFFFF9DB")
const THIN = { style: "thin" as const, color: { argb: "FFE5D5C5" } }

function header(cell: Cell, value: string) {
  cell.value = value
  cell.fill = HEADER_FILL
  cell.font = { bold: true, color: { argb: "FFFFFFFF" } }
  cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true }
}

function section(cell: Cell, value: string) {
  cell.value = value
  cell.fill = SECTION_FILL
  cell.font = { bold: true }
}

function input(cell: Cell) {
  cell.fill = INPUT_FILL
  cell.numFmt = NUMBER_FORMAT
  cell.border = { top: THIN, bottom: THIN, left: THIN, right: THIN }
}

const formula = (cell: Cell, text: string) => {
  cell.value = { formula: text } as never
  cell.numFmt = NUMBER_FORMAT
}

/** Shows an empty cell instead of a misleading zero when the source was left blank. */
const linked = (ref: string) => `IF(${ref}="","",${ref})`

const sheetName = (monthIndex: number, year: number) => `${HEBREW_MONTHS[monthIndex]}_${String(year).slice(-2)}`

function addMonthSheet(wb: Workbook, year: number, monthIndex: number) {
  const ws = wb.addWorksheet(sheetName(monthIndex, year), { views: [{ rightToLeft: true }] })

  ws.getCell("A2").value = "תקציב משפחתי חודשי"
  ws.getCell("A2").font = { bold: true, size: 14 }
  section(ws.getCell("B3"), "הכנסה חודשית")
  section(ws.getCell("G3"), "סיכום")
  ;["מקור הכנסה", "סכום", "הערות"].forEach((h, i) => header(ws.getCell(4, 2 + i), h))
  for (let row = 5; row <= 9; row++) {
    input(ws.getCell(row, 2))
    input(ws.getCell(row, 3))
  }

  ws.getCell("B10").value = 'סכום עו"ש התחלתי'
  input(ws.getCell("C10"))
  if (monthIndex > 0) formula(ws.getCell("C10"), linked(`'${sheetName(monthIndex - 1, year)}'!C11`))
  ws.getCell("B11").value = 'סכום עו"ש סופי'
  input(ws.getCell("C11"))
  section(ws.getCell("B12"), "הוצאות חודשיות")
  ;["מקור הוצאה", "סכום", "הערות", "קטגוריה"].forEach((h, i) => header(ws.getCell(13, 2 + i), h))

  // Every category is one contiguous block, so its total is a plain range and a renamed or
  // spare row stays in its category.
  let row = 14
  const blocks: { category: string; from: number; to: number }[] = []
  const writeGroups = (groups: ExpenseGroup[]) => {
    const first = row
    for (const group of groups) {
      const from = row
      for (const name of [...group.items, ...Array(group.spareRows).fill(null)]) {
        if (name) ws.getCell(row, 2).value = name
        input(ws.getCell(row, 3))
        ws.getCell(row, 5).value = group.category
        ws.getCell(row, 5).font = { color: { argb: "FF7A8B91" } }
        row++
      }
      blocks.push({ category: group.category, from, to: row - 1 })
    }
    return { first, last: row - 1 }
  }
  const fixed = writeGroups(FIXED_GROUPS)
  const variable = writeGroups(VARIABLE_GROUPS)

  section(ws.getCell("G4"), "הכנסה חודשית כוללת")
  formula(ws.getCell("G5"), "SUM(C5:C9)")
  section(ws.getCell("G6"), "הוצאות חודשיות כוללות")
  formula(ws.getCell("G7"), "SUM(H9+G9)")
  section(ws.getCell("G8"), "הוצאות קבועות")
  section(ws.getCell("H8"), "הוצאות משתנות")
  formula(ws.getCell("G9"), `SUM(C${fixed.first}:C${fixed.last})`)
  formula(ws.getCell("H9"), `SUM(C${variable.first}:C${variable.last})`)
  section(ws.getCell("G10"), "קיזוז הוצאות מול הכנסות")
  formula(ws.getCell("G11"), "G5-G7")

  header(ws.getCell("G13"), "מקור ההוצאה")
  header(ws.getCell("H13"), "סכום")
  blocks.forEach((block, i) => {
    ws.getCell(14 + i, 7).value = block.category
    formula(ws.getCell(14 + i, 8), `SUM(C${block.from}:C${block.to})`)
  })

  ;[[1, 3], [2, 26], [3, 13], [4, 24], [5, 18], [6, 3], [7, 24], [8, 16]].forEach(([col, width]) => {
    ws.getColumn(col).width = width
  })
  ws.views = [{ rightToLeft: true, state: "frozen", ySplit: 13 }]
  return ws
}

function rowOfItem(ws: Worksheet, name: string) {
  for (let row = 14; row <= ws.rowCount; row++) {
    if (ws.getCell(row, 2).value === name) return row
  }
  throw new Error(`Template item not found: ${name}`)
}

function fillMainSheet(ws: Worksheet, year: number) {
  ;["סה''כ", "עו''ש התחלתי (תחילת חודש)", "עו''ש (סוף חודש)", "פיקדון", ...SAVINGS_HEADERS].forEach(
    (h, i) => header(ws.getCell(4, 2 + i), h)
  )
  header(ws.getCell("J4"), "חודש")

  // The importer matches this table by position: opening December, then January to December.
  const labels = [`דצמבר ${year - 1}`, ...HEBREW_MONTHS]
  labels.forEach((label, i) => {
    const row = 5 + i
    ws.getCell(row, 10).value = label
    formula(ws.getCell(row, 2), `IF(COUNT(D${row}:I${row})=0,"",SUM(D${row}:I${row}))`)
    for (let col = 5; col <= 9; col++) input(ws.getCell(row, col))
    if (i === 0) {
      input(ws.getCell(row, 3))
      input(ws.getCell(row, 4))
    } else {
      const name = sheetName(i - 1, year)
      formula(ws.getCell(row, 3), linked(`'${name}'!C10`))
      formula(ws.getCell(row, 4), linked(`'${name}'!C11`))
    }
  })

  ;["חסכון חודשי", "הוצאות ", "הכנסות"].forEach((h, i) => header(ws.getCell(21, 7 + i), h))
  header(ws.getCell("J21"), "חודש")
  HEBREW_MONTHS.forEach((label, i) => {
    const row = 22 + i
    const name = sheetName(i, year)
    ws.getCell(row, 10).value = label
    formula(ws.getCell(row, 7), `I${row}-H${row}`)
    formula(ws.getCell(row, 8), `'${name}'!G7`)
    formula(ws.getCell(row, 9), `'${name}'!G5`)
  })

  for (let col = 2; col <= 9; col++) ws.getColumn(col).width = 15
  ws.getColumn(10).width = 14
  ws.getRow(4).height = 32
}

function fillHouseSheet(ws: Worksheet, year: number, monthSheets: Worksheet[]) {
  ;["דצמבר", ...HEBREW_MONTHS].forEach((label, i) => header(ws.getCell(3, 3 + i), label))
  HOUSE_ROWS.forEach(([label, item], k) => {
    const row = 4 + k
    ws.getCell(row, 2).value = label
    input(ws.getCell(row, 3))
    monthSheets.forEach((sheet, i) => {
      formula(ws.getCell(row, 4 + i), linked(`'${sheet.name}'!C${rowOfItem(sheet, item)}`))
    })
  })
  const totalRow = 4 + HOUSE_ROWS.length
  ws.getCell(totalRow, 2).value = "סה''כ"
  ws.getCell(totalRow, 2).font = { bold: true }
  for (let col = 3; col <= 15; col++) {
    const letter = ws.getColumn(col).letter
    formula(ws.getCell(totalRow, col), `SUM(${letter}4:${letter}${totalRow - 1})`)
    ws.getCell(totalRow, col).font = { bold: true }
  }
  ws.getColumn(2).width = 14
  for (let col = 3; col <= 15; col++) ws.getColumn(col).width = 11
}

export async function buildBudgetTemplate(year: number): Promise<Workbook> {
  const exceljs = await import("exceljs")
  const { Workbook: WorkbookClass } = (exceljs as unknown as { default?: typeof exceljs }).default ?? exceljs
  const wb = new WorkbookClass()
  wb.creator = "Smart Budget"
  wb.calcProperties.fullCalcOnLoad = true

  const help = wb.addWorksheet("הוראות", { views: [{ rightToLeft: true }] })
  INSTRUCTIONS.forEach((line, i) => {
    help.getCell(i + 2, 2).value = line
    help.getCell(i + 2, 2).alignment = { wrapText: true, vertical: "top" }
  })
  help.getCell(2, 2).font = { bold: true, size: 14 }
  help.getColumn(1).width = 3
  help.getColumn(2).width = 90

  const main = wb.addWorksheet("עמוד ראשי", { views: [{ rightToLeft: true }] })
  const house = wb.addWorksheet("הוצאות בית", { views: [{ rightToLeft: true }] })
  const monthSheets = HEBREW_MONTHS.map((_, i) => addMonthSheet(wb, year, i))
  fillMainSheet(main, year)
  fillHouseSheet(house, year, monthSheets)
  return wb
}

export function budgetTemplateFileName(year: number) {
  return `RiseUp${year}_Template.xlsx`
}

export async function downloadBudgetTemplate(year: number) {
  const wb = await buildBudgetTemplate(year)
  const buffer = await wb.xlsx.writeBuffer()
  const url = URL.createObjectURL(
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
  )
  const link = document.createElement("a")
  link.href = url
  link.download = budgetTemplateFileName(year)
  link.click()
  URL.revokeObjectURL(url)
}
