import { HEBREW_MONTHS } from "@/lib/analysis/months"

// A fictional family's budget, generated from fixed rules and a seeded random source so the
// numbers look lived-in but are identical on every load. Item names match the rows of the
// Excel template (lib/analysis/budgetTemplate.ts), so the same data fills both the demo
// API and the sample workbook.

export type DemoSection = "fixed" | "variable"

export interface DemoExpense {
  source: string
  category: string
  section: DemoSection
  amount: number
  notes?: string
}

export interface DemoMonth {
  year: number
  /** 1-12 */
  month: number
  income: { source: string; amount: number; notes?: string }[]
  expenses: DemoExpense[]
  opening: number
  closing: number
  deposit: number
  investments: [number, number]
}

export const DEMO_YEARS: { year: number; months: number }[] = [
  { year: 2025, months: 12 },
  { year: 2026, months: 10 },
]

/** mulberry32: a tiny deterministic PRNG. */
function random(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// toFixed drops the float noise that Math.round(n / 0.01) * 0.01 leaves behind.
const round = (n: number, step = 1) => Number((Math.round(n / step) * step).toFixed(2))

function buildMonth(year: number, month: number, opening: number, index: number): DemoMonth {
  const rand = random(year * 100 + month)
  const around = (base: number, spread: number, step = 1) => round(base * (1 + (rand() * 2 - 1) * spread), step)
  const second = year === 2026
  const summer = month >= 6 && month <= 9
  const winter = month === 12 || month <= 2

  const income: DemoMonth["income"] = [
    { source: "משכורת – דנה", amount: around(second ? 17200 : 16500, 0.02, 0.01) },
    { source: "משכורת – יואב", amount: around(second ? 14100 : 13800, 0.04, 0.01) },
  ]
  if (month === 3) income.push({ source: "בונוס שנתי", amount: second ? 11000 : 9000, notes: "בונוס של דנה" })
  if (month === 6) income.push({ source: "החזר מס", amount: second ? 1450 : 1200 })
  if (month === 9 && second) income.push({ source: "מתנה לחג", amount: 500 })

  const fixed = (source: string, category: string, amount: number, notes?: string): DemoExpense => ({
    source, category, section: "fixed", amount, notes,
  })
  const variable = (source: string, category: string, amount: number, notes?: string): DemoExpense => ({
    source, category, section: "variable", amount, notes,
  })

  const expenses: DemoExpense[] = [
    fixed("שכר דירה / משכנתא", "בית", second ? 5400 : 5200),
    fixed("ביטוח רכב חובה", "ביטוחים ובריאות", 142),
    fixed("ביטוח רכב מקיף", "ביטוחים ובריאות", second ? 274 : 261),
    fixed("קופת חולים", "ביטוחים ובריאות", 188),
    fixed("ארנונה", "מיסים ותשתיות", month % 2 === 1 ? (second ? 642 : 618) : 0),
    fixed("מים", "מיסים ותשתיות", month % 2 === 0 ? around(185, 0.15, 0.01) : 0),
    fixed("חשמל", "מיסים ותשתיות", month % 2 === 0 ? around(summer ? 690 : winter ? 610 : 410, 0.1, 0.01) : 0),
    fixed("גז", "מיסים ותשתיות", around(58, 0.2, 0.01)),
    fixed("אינטרנט", "מיסים ותשתיות", 99.9),
    fixed("ועד בית", "מיסים ותשתיות", 150),
    fixed("חדר כושר", "מנויים", 219),
    fixed("נטפליקס", "מנויים", 54.9),
    fixed("ספוטיפיי", "מנויים", 19.9),
    // Groceries creep up through 2026, which the analysis should catch as a growing category.
    variable("קניות סופר", "מזון וסופר", around(second ? 2050 + (month - 1) * 160 : 2250, 0.05, 0.01)),
    variable("מסעדות", "מסעדות ובילויים", around(480, 0.3)),
    variable("בילויים", "מסעדות ובילויים", around(260, 0.4)),
    variable("דלק", "רכב ותחבורה", around(540, 0.15, 0.01)),
    variable("תחבורה ציבורית", "רכב ותחבורה", around(120, 0.3)),
    variable("חניה", "רכב ותחבורה", around(70, 0.4)),
    variable("קניות", "קניות ואלקטרוניקה", around(320, 0.5)),
    variable("סופרפארם", "קוסמטיקה ותרופות", around(160, 0.3, 0.01)),
    variable("תרופות", "קוסמטיקה ותרופות", around(55, 0.5)),
  ]

  // Seasonal and one-off events give the analysis something to find.
  if (month === 1) expenses.push(fixed("ביטוח דירה שנתי", "ביטוחים ובריאות", second ? 1480 : 1390))
  if (month === 4) {
    expenses.push(variable("קניות לפסח", "מזון וסופר", second ? 1240 : 1150, "ליל הסדר"))
    expenses.push(variable("מתנות לחג", "שונות", 420))
  }
  if (month === 6 || month === 12) expenses.push(variable("טיפול לרכב", "רכב ותחבורה", month === 6 ? 980 : 640))
  if (month === 8) {
    expenses.push(variable(second ? "טיסה לכרתים" : "טיסה לרודוס", "חריג", second ? 4900 : 4600, "חופשה משפחתית"))
    expenses.push(variable("מלון", "חריג", second ? 3400 : 3100))
  }
  if (month === 9) {
    expenses.push(variable("ציוד לבית ספר", "קניות ואלקטרוניקה", second ? 910 : 860))
    expenses.push(variable("קניות לחגי תשרי", "מזון וסופר", second ? 980 : 940))
  }
  if (year === 2025 && month === 11) expenses.push(variable("מקרר חדש", "קניות ואלקטרוניקה", 3890))
  if (year === 2026 && month === 2) expenses.push(variable("תיקון מזגן", "שונות", 650))
  if (year === 2026 && month === 5) expenses.push(variable("יום הולדת לנועה", "מסעדות ובילויים", 1180))

  const nonZero = expenses.filter((e) => e.amount !== 0)
  const totalIncome = income.reduce((a, i) => a + i.amount, 0)
  const totalExpenses = nonZero.reduce((a, e) => a + e.amount, 0)
  // Most of the surplus moves to savings, so the checking balance grows slowly.
  const closing = round(opening + (totalIncome - totalExpenses) * 0.35, 0.01)

  return {
    year,
    month,
    income,
    expenses: nonZero,
    opening,
    closing,
    deposit: round(40000 * Math.pow(1.004, index + 1) + index * 1500, 1),
    investments: [round(85000 + index * 1450 + rand() * 1800, 1), round(61000 + index * 980 + rand() * 1200, 1)],
  }
}

let cache: DemoMonth[] | null = null

/** Every demo month, oldest first. */
export function demoMonths(): DemoMonth[] {
  if (cache) return cache
  const months: DemoMonth[] = []
  let opening = 42000
  let index = 0
  for (const { year, months: count } of DEMO_YEARS) {
    for (let month = 1; month <= count; month++) {
      const m = buildMonth(year, month, opening, index++)
      months.push(m)
      opening = m.closing
    }
  }
  cache = months
  return months
}

export const demoMonthName = (m: { year: number; month: number }) => `${HEBREW_MONTHS[m.month - 1]} ${m.year}`

export const monthTotals = (m: DemoMonth) => {
  const income = m.income.reduce((a, i) => a + i.amount, 0)
  const fixed = m.expenses.filter((e) => e.section === "fixed").reduce((a, e) => a + e.amount, 0)
  const variable = m.expenses.filter((e) => e.section === "variable").reduce((a, e) => a + e.amount, 0)
  return { income, fixed, variable, expenses: fixed + variable }
}
