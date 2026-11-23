import { HEBREW_MONTHS, LineItem, ParsedWorkbook } from "./parseWorkbook"

const UNCATEGORIZED = "אחר"
const EXTRAORDINARY_CATEGORY = "חריג"
export const DEFAULT_UNUSUAL_THRESHOLD = 200

// A month counts as unusual when its expenses sit this far above the typical (median) month.
const UNUSUAL_MONTH_RATIO = 0.15
// An expense seen in at least this share of months is "regular", not a one-off.
const RECURRING_SHARE = 0.5
const MIN_MONTHS_FOR_RECURRENCE = 3
const SPIKE_RATIO = 1.5
const MIN_MONTHS_FOR_TREND = 4
const TREND_MIN_GROWTH = 0.15
const TREND_MIN_AMOUNT = 50
const ALERT_RATIO = 0.25
const ALERT_MIN_AMOUNT = 100

// Money moved between the family's own accounts is not income.
const NON_INCOME_RE = /פיקדון|פקדון|פרעון/

const HOUSING_CATEGORIES = ["בית", "מיסים ותשתיות"]

// Starting split between necessary and optional spending. Editable on the page.
const DISCRETIONARY_RE = /מסעד|בילוי|קניות|מנויים|חריג|שונות|קוסמטיקה|חו"ל|עסק/

// Short Hebrew words also appear inside longer ones ("תיק" in "תיקון", "חג" in "חגיגות"),
// and word boundaries do not work on Hebrew letters, so these must stand as whole words.
const wholeWord = (words: string) => new RegExp(`(^|[ ,+/-])(${words})($|[ ,+/-])`)

const CATEGORY_KEYWORDS: [RegExp, string][] = [
  [/שכר דירה|שכ"ד|משכנתא/, "בית"],
  [/ארנונה|חשמל|אינטרנט/, "מיסים ותשתיות"],
  [wholeWord("מים|מי|גז|ועד"), "מיסים ותשתיות"],
  [/ביטוח|מכבי|קופ"ח|כללית|מאוחדת/, "ביטוחים ובריאות"],
  [/נטפליקס|ספוטיפיי|כושר|דרייב|קלוד|מנוי/, "מנויים"],
  [/סופר|מכולת|ירקות|מאפי/, "מזון וסופר"],
  [/מסעד|קפה|בילוי|סרט|הופעה/, "מסעדות ובילויים"],
  [/דלק|רכב|חניון|חניה|פנגו|רב קו|רכבת|טסט/, "רכב ותחבורה"],
]

const SEASON_BY_KEYWORD: [RegExp, string][] = [
  [/ביטוח/, "ביטוחים"],
  [/טיסה|מלון|נופש|חופשה|חו"ל|צימר/, "חופשה"],
  [/פסח|ראש השנה|סוכות|חנוכה|פורים/, "חגים"],
  [wholeWord("חג|חגים"), "חגים"],
  [/בית ספר|ספרי לימוד|ילקוט|קייטנה/, "חזרה לבית הספר"],
]

const SEASON_BY_MONTH: Record<number, string> = {
  1: "חידוש ביטוחים שנתיים",
  4: "פסח",
  7: "חופשת הקיץ",
  8: "חופשת הקיץ וחזרה לבית הספר",
  9: "חגי תשרי וחזרה לבית הספר",
  10: "חגי תשרי",
}

// ---------- types ----------

export interface UnusualItem {
  monthId: string
  monthLabel: string
  source: string
  amount: number
  category: string
  notes: string | null
  reason: "one_off" | "spike" | "marked"
}

export interface MonthStat {
  id: string
  year: number
  month: number
  label: string
  shortLabel: string
  income: number
  expenses: number
  balance: number
  savingsRate: number | null
  fixed: number
  variable: number
  hasDetail: boolean
  isPartial: boolean
  cumulative: number
  momExpenses: number | null
  yoyExpenses: number | null
  yoyIncome: number | null
  closing: number | null
  deposit: number | null
  totalAssets: number | null
  unusualItems: UnusualItem[]
  unusualMonth: { deviation: number; hints: string[] } | null
  items: (LineItem & { category: string })[]
}

export interface CategoryStat {
  name: string
  total: number
  average: number
  share: number
  focusValue: number
  series: number[]
  growth: number | null
  isGrowing: boolean
  essentialByDefault: boolean
}

export interface IncomeSource {
  source: string
  average: number
  min: number
  max: number
  months: number
}

export interface TopExpense {
  source: string
  amount: number
  detail: string
}

export interface Analysis {
  years: number[]
  year: number
  today: Date
  months: MonthStat[]
  focus: MonthStat
  focusIsCurrentMonth: boolean
  completeCount: number
  totals: { income: number; expenses: number; balance: number; savingsRate: number | null }
  averages: { income: number; expenses: number; fixed: number; variable: number; balance: number }
  categories: CategoryStat[]
  growingCategories: CategoryStat[]
  fixedShare: number | null
  topSingle: TopExpense[]
  topByName: TopExpense[]
  income: {
    median: number
    stdDev: number
    variation: number | null
    stability: string
    min: MonthStat
    max: MonthStat
    aboveTypical: MonthStat[]
    sources: IncomeSource[]
    occasionalTotal: number
  }
  emergency: { target3: number; target6: number; liquid: number | null; coverageMonths: number | null }
  forecast: {
    income: number
    expenses: number
    balance: number
    remainingMonths: number
    isYearComplete: boolean
  }
  metrics: {
    housingRatio: number | null
    housingAverage: number | null
    dailyAverage: number
    surplusMonths: number
    deficitMonths: number
  }
  futureMonthsIgnored: number
  hasDetail: boolean
}

// ---------- helpers ----------

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0)

function median(xs: number[]) {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

function stdDev(xs: number[]) {
  if (xs.length < 2) return 0
  const avg = mean(xs)
  return Math.sqrt(mean(xs.map((x) => (x - avg) ** 2)))
}

const monthId = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`
const pctChange = (now: number, before: number | undefined) =>
  before ? (now - before) / Math.abs(before) : null

const keywordCategory = (source: string) =>
  CATEGORY_KEYWORDS.find(([re]) => re.test(source))?.[1] ?? null

/** Give every line item a category: the sheet's own, then the same name in another month, then keywords. */
function resolveCategories(workbooks: ParsedWorkbook[]) {
  const votes = new Map<string, Map<string, number>>()
  const months = workbooks.flatMap((w) => w.months)

  for (const m of months) {
    for (const item of m.expenses) {
      if (!item.category) continue
      const byCategory = votes.get(item.source) ?? new Map<string, number>()
      byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + 1)
      votes.set(item.source, byCategory)
    }
  }
  const learned = (source: string) => {
    const byCategory = votes.get(source)
    return byCategory ? Array.from(byCategory.entries()).sort((a, b) => b[1] - a[1])[0][0] : null
  }

  const resolved = new Map<LineItem, string>()
  for (const m of months) {
    // A total typed into the category table ("בית" = 4000) points at the matching row by amount.
    const pending = m.expenses.filter((i) => !i.category)
    for (const { category, value } of m.categoryValues) {
      const hit = pending.find((i) => !resolved.has(i) && i.amount === value)
      if (hit) resolved.set(hit, category)
    }
    for (const item of m.expenses) {
      if (resolved.has(item)) continue
      resolved.set(item, item.category ?? learned(item.source) ?? keywordCategory(item.source) ?? UNCATEGORIZED)
    }
  }
  return resolved
}

// ---------- analysis ----------

export function analyze(
  workbooks: ParsedWorkbook[],
  options: { now?: Date; threshold?: number; year?: number } = {}
): Analysis | null {
  const today = options.now ?? new Date()
  const threshold = options.threshold ?? DEFAULT_UNUSUAL_THRESHOLD
  const nowId = monthId(today.getFullYear(), today.getMonth() + 1)
  const categoryOf = resolveCategories(workbooks)

  // One record per calendar month. The main sheet gives the totals, month sheets the detail.
  type Draft = {
    year: number
    month: number
    income: number | null
    expenses: number | null
    detail: ParsedWorkbook["months"][number] | null
    closing: number | null
    deposit: number | null
    totalAssets: number | null
  }
  const drafts = new Map<string, Draft>()
  const draft = (year: number, month: number) => {
    const id = monthId(year, month)
    let d = drafts.get(id)
    if (!d) {
      d = { year, month, income: null, expenses: null, detail: null, closing: null, deposit: null, totalAssets: null }
      drafts.set(id, d)
    }
    return d
  }
  for (const w of workbooks) {
    for (const m of w.months) {
      const d = draft(m.year, m.month)
      d.detail = m
      d.closing = m.closing ?? d.closing
    }
    for (const b of w.balances) {
      const d = draft(b.year, b.month)
      d.closing = b.closing ?? d.closing
      d.deposit = b.deposit ?? d.deposit
      d.totalAssets = b.total ?? d.totalAssets
    }
    for (const s of w.summaries) {
      const d = draft(s.year, s.month)
      d.income = s.income ?? d.income
      d.expenses = s.expenses ?? d.expenses
    }
  }

  // Assets rows may cover months with no budget data (the opening December), so keep them for lookups only.
  const stats: Omit<MonthStat, "cumulative" | "momExpenses" | "yoyExpenses" | "yoyIncome" | "unusualItems" | "unusualMonth">[] = []
  let futureMonthsIgnored = 0
  for (const [id, d] of Array.from(drafts.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    const items = (d.detail?.expenses ?? []).map((i) => ({ ...i, category: categoryOf.get(i) ?? UNCATEGORIZED }))
    const fixed = sum(items.filter((i) => i.section === "fixed").map((i) => i.amount))
    const variable = sum(items.filter((i) => i.section === "variable").map((i) => i.amount))
    const regularIncome = (d.detail?.income ?? []).filter((i) => !NON_INCOME_RE.test(i.source))
    const income =
      d.income ?? (regularIncome.length ? sum(regularIncome.map((i) => i.amount)) : d.detail?.incomeTotal ?? 0)
    const expenses = d.expenses ?? fixed + variable
    if (income === 0 && expenses === 0) continue
    if (id > nowId) {
      futureMonthsIgnored++
      continue
    }
    const name = HEBREW_MONTHS[d.month - 1]
    stats.push({
      id,
      year: d.year,
      month: d.month,
      label: `${name} ${d.year}`,
      shortLabel: name,
      income,
      expenses,
      balance: income - expenses,
      savingsRate: income > 0 ? (income - expenses) / income : null,
      fixed,
      variable,
      hasDetail: items.length > 0,
      isPartial: id === nowId,
      closing: d.closing,
      deposit: d.deposit,
      totalAssets: d.totalAssets,
      items,
    })
  }
  if (!stats.length) return null

  const years = Array.from(new Set(stats.map((m) => m.year))).sort((a, b) => a - b)
  const year = options.year && years.includes(options.year) ? options.year : years[years.length - 1]
  const byId = new Map(stats.map((m) => [m.id, m]))
  const inYear = stats.filter((m) => m.year === year)

  // Averages exclude the running month, which is still partial, unless it is all we have.
  const complete = inYear.filter((m) => !m.isPartial).length ? inYear.filter((m) => !m.isPartial) : inYear
  const detailMonths = complete.filter((m) => m.hasDetail)

  // ---------- unusual items ----------

  const monthsWithName = new Map<string, Set<string>>()
  const amountsByName = new Map<string, number[]>()
  for (const m of detailMonths) {
    for (const i of m.items) {
      const seen = monthsWithName.get(i.source) ?? new Set<string>()
      seen.add(m.id)
      monthsWithName.set(i.source, seen)
      amountsByName.set(i.source, [...(amountsByName.get(i.source) ?? []), i.amount])
    }
  }
  const canJudgeRecurrence = detailMonths.length >= MIN_MONTHS_FOR_RECURRENCE
  const isRecurring = (item: LineItem) =>
    canJudgeRecurrence
      ? (monthsWithName.get(item.source)?.size ?? 0) / detailMonths.length >= RECURRING_SHARE
      : item.section === "fixed"

  const unusualFor = (m: (typeof stats)[number]): UnusualItem[] =>
    m.items
      .filter((i) => i.amount > threshold)
      .map((i) => {
        let reason: UnusualItem["reason"] | null = null
        if (i.category === EXTRAORDINARY_CATEGORY) reason = "marked"
        else if (!isRecurring(i)) reason = "one_off"
        else if (canJudgeRecurrence) {
          const typical = median(amountsByName.get(i.source) ?? [])
          if (i.amount >= typical * SPIKE_RATIO && i.amount - typical > threshold) reason = "spike"
        }
        return reason
          ? {
              monthId: m.id,
              monthLabel: m.label,
              source: i.source,
              amount: i.amount,
              category: i.category,
              notes: i.notes,
              reason,
            }
          : null
      })
      .filter((i): i is UnusualItem => i !== null)
      .sort((a, b) => b.amount - a.amount)

  const typicalExpenses = median(complete.map((m) => m.expenses))

  let cumulative = 0
  const months: MonthStat[] = inYear.map((m) => {
    cumulative += m.balance
    const prevMonth = byId.get(m.month === 1 ? monthId(m.year - 1, 12) : monthId(m.year, m.month - 1))
    const lastYear = byId.get(monthId(m.year - 1, m.month))
    const unusualItems = unusualFor(m)
    const deviation = typicalExpenses ? (m.expenses - typicalExpenses) / typicalExpenses : 0
    const isUnusualMonth = !m.isPartial && complete.length >= MIN_MONTHS_FOR_RECURRENCE && deviation >= UNUSUAL_MONTH_RATIO
    return {
      ...m,
      cumulative,
      momExpenses: pctChange(m.expenses, prevMonth?.expenses),
      yoyExpenses: pctChange(m.expenses, lastYear?.expenses),
      yoyIncome: pctChange(m.income, lastYear?.income),
      unusualItems,
      unusualMonth: isUnusualMonth ? { deviation, hints: seasonHints(m.month, unusualItems) } : null,
    }
  })

  const focus = months.find((m) => m.id === nowId) ?? months[months.length - 1]
  const completeMonths = months.filter((m) => complete.some((c) => c.id === m.id))

  // ---------- categories ----------

  const categoryNames = Array.from(new Set(detailMonths.flatMap((m) => m.items.map((i) => i.category))))
  const detailTotal = sum(detailMonths.flatMap((m) => m.items.map((i) => i.amount)))
  const categories: CategoryStat[] = categoryNames
    .map((name) => {
      const series = detailMonths.map((m) => sum(m.items.filter((i) => i.category === name).map((i) => i.amount)))
      const total = sum(series)
      const half = Math.floor(series.length / 2)
      const first = mean(series.slice(0, half))
      const last = mean(series.slice(series.length - half))
      const growth = series.length >= MIN_MONTHS_FOR_TREND && first > 0 ? (last - first) / first : null
      return {
        name,
        total,
        average: total / detailMonths.length,
        share: detailTotal ? total / detailTotal : 0,
        focusValue: sum(focus.items.filter((i) => i.category === name).map((i) => i.amount)),
        series,
        growth,
        isGrowing:
          name !== EXTRAORDINARY_CATEGORY && growth !== null && growth >= TREND_MIN_GROWTH && last - first >= TREND_MIN_AMOUNT,
        essentialByDefault: !DISCRETIONARY_RE.test(name),
      }
    })
    .sort((a, b) => b.total - a.total)

  // ---------- top expenses ----------

  const allItems = detailMonths.flatMap((m) => m.items.map((i) => ({ ...i, monthLabel: m.label })))
  const topSingle = allItems
    .filter((i) => !isRecurring(i))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 10)
    .map((i) => ({ source: i.source, amount: i.amount, detail: i.monthLabel }))
  const byName = new Map<string, { amount: number; count: number }>()
  for (const i of allItems) {
    const entry = byName.get(i.source) ?? { amount: 0, count: 0 }
    entry.amount += i.amount
    entry.count++
    byName.set(i.source, entry)
  }
  const topByName = Array.from(byName.entries())
    .sort((a, b) => b[1].amount - a[1].amount)
    .slice(0, 10)
    .map(([source, v]) => ({ source, amount: v.amount, detail: v.count === 1 ? "חיוב אחד" : `${v.count} חיובים` }))

  // ---------- income ----------

  const incomes = completeMonths.map((m) => m.income)
  const incomeMedian = median(incomes)
  const incomeStdDev = stdDev(incomes)
  const avgIncome = mean(incomes)
  const variation = avgIncome ? incomeStdDev / avgIncome : null

  const sourceAmounts = new Map<string, number[]>()
  for (const w of workbooks) {
    for (const m of w.months) {
      if (m.year !== year || !completeMonths.some((c) => c.month === m.month)) continue
      for (const i of m.income) {
        if (NON_INCOME_RE.test(i.source)) continue
        sourceAmounts.set(i.source, [...(sourceAmounts.get(i.source) ?? []), i.amount])
      }
    }
  }
  const allSources = Array.from(sourceAmounts.entries())
    .map(([source, xs]) => ({
      source,
      average: mean(xs),
      min: Math.min(...xs),
      max: Math.max(...xs),
      months: xs.length,
    }))
    .sort((a, b) => b.average * b.months - a.average * a.months)
  // Refunds and gifts differ in name every month, so only steady sources get a row of their own.
  const isRegularSource = (s: IncomeSource) => s.months / completeMonths.length >= RECURRING_SHARE
  const sources = allSources.filter(isRegularSource)
  const occasionalTotal = sum(allSources.filter((s) => !isRegularSource(s)).map((s) => s.average * s.months))

  // ---------- planning and metrics ----------

  const avgFixed = mean(detailMonths.map((m) => m.fixed))
  const avgVariable = mean(detailMonths.map((m) => m.variable))
  const avgExpenses = mean(completeMonths.map((m) => m.expenses))

  const liquidParts = [focus.closing, focus.deposit].filter((x): x is number => x !== null)
  const liquid = liquidParts.length ? sum(liquidParts) : null

  const lastComplete = completeMonths[completeMonths.length - 1]
  const remainingMonths = 12 - lastComplete.month
  const actualIncome = sum(completeMonths.map((m) => m.income))
  const actualExpenses = sum(completeMonths.map((m) => m.expenses))
  const forecastIncome = actualIncome + avgIncome * remainingMonths
  const forecastExpenses = actualExpenses + avgExpenses * remainingMonths

  const housingAverage = detailMonths.length
    ? sum(categories.filter((c) => HOUSING_CATEGORIES.includes(c.name)).map((c) => c.average))
    : null

  const days = sum(
    months.map((m) => (m.isPartial ? today.getDate() : new Date(m.year, m.month, 0).getDate()))
  )

  const totalIncome = sum(months.map((m) => m.income))
  const totalExpenses = sum(months.map((m) => m.expenses))

  return {
    years,
    year,
    today,
    months,
    focus,
    focusIsCurrentMonth: focus.id === nowId,
    completeCount: completeMonths.length,
    totals: {
      income: totalIncome,
      expenses: totalExpenses,
      balance: totalIncome - totalExpenses,
      savingsRate: totalIncome > 0 ? (totalIncome - totalExpenses) / totalIncome : null,
    },
    averages: {
      income: avgIncome,
      expenses: avgExpenses,
      fixed: avgFixed,
      variable: avgVariable,
      balance: avgIncome - avgExpenses,
    },
    categories,
    growingCategories: categories.filter((c) => c.isGrowing).sort((a, b) => (b.growth ?? 0) - (a.growth ?? 0)),
    fixedShare: avgFixed + avgVariable > 0 ? avgFixed / (avgFixed + avgVariable) : null,
    topSingle,
    topByName,
    income: {
      median: incomeMedian,
      stdDev: incomeStdDev,
      variation,
      stability: stabilityLabel(variation),
      min: completeMonths.reduce((a, b) => (b.income < a.income ? b : a)),
      max: completeMonths.reduce((a, b) => (b.income > a.income ? b : a)),
      aboveTypical: completeMonths.filter((m) => m.income > incomeMedian * 1.15),
      sources,
      occasionalTotal,
    },
    emergency: {
      target3: avgFixed * 3,
      target6: avgFixed * 6,
      liquid,
      coverageMonths: liquid !== null && avgFixed > 0 ? liquid / avgFixed : null,
    },
    forecast: {
      income: forecastIncome,
      expenses: forecastExpenses,
      balance: forecastIncome - forecastExpenses,
      remainingMonths,
      isYearComplete: remainingMonths === 0,
    },
    metrics: {
      housingRatio: housingAverage !== null && avgIncome > 0 ? housingAverage / avgIncome : null,
      housingAverage,
      dailyAverage: days ? totalExpenses / days : 0,
      surplusMonths: months.filter((m) => m.balance >= 0).length,
      deficitMonths: months.filter((m) => m.balance < 0).length,
    },
    futureMonthsIgnored,
    hasDetail: detailMonths.length > 0,
  }
}

function stabilityLabel(variation: number | null) {
  if (variation === null) return "אין מספיק נתונים"
  if (variation < 0.05) return "יציבה מאוד"
  if (variation < 0.15) return "יציבה"
  if (variation < 0.3) return "משתנה"
  return "תנודתית"
}

function seasonHints(month: number, items: UnusualItem[]) {
  const hints = new Set<string>()
  for (const item of items) {
    for (const [re, hint] of SEASON_BY_KEYWORD) {
      if (re.test(`${item.source} ${item.notes ?? ""}`)) hints.add(hint)
    }
  }
  if (!hints.size && SEASON_BY_MONTH[month]) hints.add(`אולי: ${SEASON_BY_MONTH[month]}`)
  return Array.from(hints)
}

// ---------- budget and alerts ----------

/** The workbook has no planned budget, so the starting point is the average plus a 10% margin. */
export function defaultBudgets(categories: CategoryStat[]): Record<string, number> {
  return Object.fromEntries(categories.map((c) => [c.name, Math.round((c.average * 1.1) / 10) * 10]))
}

export type BudgetStatus = "ok" | "near" | "over" | "none"

export function budgetStatus(actual: number, budget: number | undefined): BudgetStatus {
  if (!budget) return "none"
  if (actual > budget) return "over"
  return actual >= budget * 0.9 ? "near" : "ok"
}

export interface CategoryAlert {
  category: string
  messages: string[]
}

const shekel = (n: number) => `${Math.round(n).toLocaleString("he-IL")} ₪`

export function categoryAlerts(analysis: Analysis, budgets: Record<string, number>): CategoryAlert[] {
  const { focus, categories } = analysis
  return categories
    .map((c) => {
      const messages: string[] = []
      const budget = budgets[c.name]
      if (budget && c.focusValue > budget) {
        messages.push(`חריגה של ${shekel(c.focusValue - budget)} מהתקציב (${shekel(budget)})`)
      }
      const above = c.focusValue - c.average
      if (c.average > 0 && above >= ALERT_MIN_AMOUNT && above / c.average >= ALERT_RATIO) {
        messages.push(`${Math.round((above / c.average) * 100)}% מעל הממוצע החודשי (${shekel(c.average)})`)
      }
      // A long-term rise only needs attention when this month also runs above the average.
      if (c.isGrowing && c.growth !== null && above > 0) {
        messages.push(`מגמת עלייה של ${Math.round(c.growth * 100)}% לאורך השנה`)
      }
      for (const item of focus.unusualItems.filter((i) => i.category === c.name)) {
        messages.push(`הוצאה חריגה: ${item.source} ${shekel(item.amount)}`)
      }
      return { category: c.name, messages }
    })
    .filter((a) => a.messages.length > 0)
}

export function alertSummaryText(analysis: Analysis, alerts: CategoryAlert[], category: string | null) {
  const relevant = category ? alerts.filter((a) => a.category === category) : alerts
  if (!relevant.length) {
    return category
      ? `אין התראות בקטגוריה "${category}" ב${analysis.focus.label}.`
      : `אין התראות ב${analysis.focus.label}: כל הקטגוריות בטווח התקין.`
  }
  return relevant.map((a) => `${a.category}:\n${a.messages.map((m) => `• ${m}`).join("\n")}`).join("\n\n")
}
