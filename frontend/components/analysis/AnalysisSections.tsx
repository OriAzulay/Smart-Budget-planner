"use client"

import { useMemo, useState } from "react"
import { AlertTriangle, CheckCircle2, CircleAlert, TrendingUp } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Analysis,
  alertSummaryText,
  budgetStatus,
  BudgetStatus,
  CategoryAlert,
  MonthStat,
  UnusualItem,
} from "@/lib/analysis/analyze"
import { cn } from "@/lib/utils"
import { formatMoney, formatPercent } from "./format"
import {
  CategoryBarsChart,
  FixedVariableChart,
  IncomeBarsChart,
  IncomeExpenseChart,
  SingleLineChart,
} from "./AnalysisCharts"

// ---------- shared pieces ----------

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold text-foreground">{title}</h2>
        {description && <p className="text-sm text-muted-foreground mt-1">{description}</p>}
      </div>
      {children}
    </section>
  )
}

function Panel({ title, note, children, className }: { title: string; note?: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function StatTile({ label, value, note }: { label: string; value: string; note?: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-2xl font-bold text-foreground tabular-nums mt-1">{value}</p>
        {note && <div className="text-xs text-muted-foreground mt-1">{note}</div>}
      </CardContent>
    </Card>
  )
}

type Tone = "good" | "warning" | "bad"

const toneText: Record<Tone, string> = { good: "text-income", warning: "text-warning", bad: "text-expense" }
const toneIcon = { good: CheckCircle2, warning: AlertTriangle, bad: CircleAlert }

function StatusNote({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const Icon = toneIcon[tone]
  return (
    <span className={cn("inline-flex items-center gap-1 font-medium", toneText[tone])}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {children}
    </span>
  )
}

const th = "px-3 py-2 text-right text-xs font-semibold text-muted-foreground whitespace-nowrap"
const td = "px-3 py-2 whitespace-nowrap tabular-nums"

/** Percent change where a rise is bad (expenses). */
function ChangeCell({ value }: { value: number | null }) {
  if (value === null) return <td className={cn(td, "text-muted-foreground")}>—</td>
  return <td className={cn(td, value > 0.1 ? "text-expense" : value < -0.1 ? "text-income" : "")}>{formatPercent(value, true)}</td>
}

// ---------- 1. overview + monthly table ----------

function MonthlyTable({ analysis }: { analysis: Analysis }) {
  const { months, totals, averages } = analysis
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            <th className={th}>חודש</th>
            <th className={th}>הכנסות</th>
            <th className={th}>הוצאות</th>
            <th className={th}>מאזן</th>
            <th className={th}>שיעור חיסכון</th>
            <th className={th}>הוצאות מול חודש קודם</th>
            <th className={th}>הוצאות מול אשתקד</th>
            <th className={th}>הכנסות מול אשתקד</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.id} className="border-b border-border/60">
              <td className={cn(td, "font-medium")}>
                {m.shortLabel}
                {m.isPartial && <span className="text-xs text-muted-foreground"> (חלקי)</span>}
                {m.unusualMonth && <span className="text-xs text-warning font-semibold"> • חריג</span>}
              </td>
              <td className={td}>{formatMoney(m.income)}</td>
              <td className={td}>{formatMoney(m.expenses)}</td>
              <td className={cn(td, m.balance < 0 ? "text-expense" : "text-income")}>{formatMoney(m.balance)}</td>
              <td className={td}>{formatPercent(m.savingsRate)}</td>
              <ChangeCell value={m.momExpenses} />
              <ChangeCell value={m.yoyExpenses} />
              <td className={cn(td, m.yoyIncome === null && "text-muted-foreground")}>{formatPercent(m.yoyIncome, true)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="font-semibold">
          <tr className="border-b border-border/60">
            <td className={td}>סה"כ {analysis.year}</td>
            <td className={td}>{formatMoney(totals.income)}</td>
            <td className={td}>{formatMoney(totals.expenses)}</td>
            <td className={cn(td, totals.balance < 0 ? "text-expense" : "text-income")}>{formatMoney(totals.balance)}</td>
            <td className={td}>{formatPercent(totals.savingsRate)}</td>
            <td colSpan={3} />
          </tr>
          <tr>
            <td className={td}>ממוצע חודשי</td>
            <td className={td}>{formatMoney(averages.income)}</td>
            <td className={td}>{formatMoney(averages.expenses)}</td>
            <td className={td}>{formatMoney(averages.balance)}</td>
            <td colSpan={4} />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

// ---------- 2. trends ----------

const reasonLabel: Record<UnusualItem["reason"], string> = {
  one_off: "לא חוזרת",
  spike: "גבוהה מהרגיל",
  marked: "סומנה כחריגה",
}

function UnusualByMonth({ months, threshold }: { months: MonthStat[]; threshold: number }) {
  const withItems = months.filter((m) => m.unusualItems.length > 0)
  if (!withItems.length) {
    return <p className="text-sm text-muted-foreground">אין הוצאות חריגות מעל {formatMoney(threshold)}.</p>
  }
  return (
    <div className="space-y-2">
      {withItems.map((m) => (
        <details key={m.id} className="rounded-lg border border-border px-3 py-2 group">
          <summary className="cursor-pointer text-sm font-medium flex flex-wrap items-center justify-between gap-2">
            <span>
              {m.label}
              {m.unusualMonth && (
                <span className="text-warning font-semibold">
                  {" "}
                  • חודש חריג ({formatPercent(m.unusualMonth.deviation, true)} מהרגיל
                  {m.unusualMonth.hints.length > 0 && `, ${m.unusualMonth.hints.join(", ")}`})
                </span>
              )}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {m.unusualItems.length === 1 ? "הוצאה אחת" : `${m.unusualItems.length} הוצאות`}, {formatMoney(m.unusualItems.reduce((a, i) => a + i.amount, 0))}
            </span>
          </summary>
          <ul className="mt-2 space-y-1 text-sm">
            {m.unusualItems.map((i, index) => (
              <li key={`${i.source}-${index}`} className="flex flex-wrap justify-between gap-2 border-t border-border/60 pt-1">
                <span>
                  {i.source}
                  <span className="text-xs text-muted-foreground"> · {i.category} · {reasonLabel[i.reason]}</span>
                </span>
                <span className="tabular-nums font-medium">{formatMoney(i.amount)}</span>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  )
}

// ---------- 3. categories ----------

function TopExpenses({ analysis }: { analysis: Analysis }) {
  const [mode, setMode] = useState<"single" | "byName">("single")
  const rows = mode === "single" ? analysis.topSingle : analysis.topByName
  return (
    <Panel title="10 ההוצאות הגדולות בשנה">
      <div className="flex gap-2 mb-3" role="group" aria-label="אופן הצגה">
        {([["single", "הוצאות חד-פעמיות"], ["byName", "מצטבר לפי שם"]] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={mode === key}
            onClick={() => setMode(key)}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
              mode === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <ol className="space-y-1.5 text-sm">
        {rows.map((r, index) => (
          <li key={`${r.source}-${index}`} className="flex justify-between gap-3 border-b border-border/60 pb-1.5">
            <span className="min-w-0">
              <span className="text-muted-foreground tabular-nums">{index + 1}. </span>
              {r.source}
              <span className="text-xs text-muted-foreground"> · {r.detail}</span>
            </span>
            <span className="font-medium tabular-nums whitespace-nowrap">{formatMoney(r.amount)}</span>
          </li>
        ))}
      </ol>
    </Panel>
  )
}

function EssentialSplit({
  analysis,
  essential,
  onToggle,
}: {
  analysis: Analysis
  essential: Record<string, boolean>
  onToggle: (name: string) => void
}) {
  const totalAverage = analysis.categories.reduce((a, c) => a + c.average, 0)
  const optional = analysis.categories.filter((c) => !essential[c.name])
  const optionalAverage = optional.reduce((a, c) => a + c.average, 0)
  const essentialAverage = totalAverage - optionalAverage

  return (
    <Panel title="הכרחיות מול רשות" note="החלוקה היא נקודת התחלה. לחיצה על קטגוריה מעבירה אותה לצד השני, והשינוי לא נשמר.">
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <p className="text-xs text-muted-foreground">הכרחיות</p>
          <p className="text-xl font-bold tabular-nums">{formatMoney(essentialAverage)}</p>
          <p className="text-xs text-muted-foreground">{formatPercent(totalAverage ? essentialAverage / totalAverage : null)} מההוצאה</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">רשות, כאן יש מקום לחסוך</p>
          <p className="text-xl font-bold tabular-nums">{formatMoney(optionalAverage)}</p>
          <p className="text-xs text-muted-foreground">{formatPercent(totalAverage ? optionalAverage / totalAverage : null)} מההוצאה</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {analysis.categories.map((c) => (
          <button
            key={c.name}
            type="button"
            aria-pressed={essential[c.name]}
            onClick={() => onToggle(c.name)}
            className={cn(
              "px-2.5 py-1 rounded-full text-xs border transition-colors",
              essential[c.name]
                ? "bg-accent border-transparent text-foreground"
                : "border-dashed border-muted-foreground/60 text-muted-foreground hover:bg-accent"
            )}
          >
            {c.name}
            <span className="opacity-70"> · {essential[c.name] ? "הכרחי" : "רשות"}</span>
          </button>
        ))}
      </div>
    </Panel>
  )
}

// ---------- 5. budget ----------

const statusRow: Record<BudgetStatus, string> = {
  over: "bg-expense/10",
  near: "bg-warning/10",
  ok: "",
  none: "",
}

function BudgetTable({
  analysis,
  budgets,
  onChange,
}: {
  analysis: Analysis
  budgets: Record<string, number>
  onChange: (name: string, value: number) => void
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            <th className={th}>קטגוריה</th>
            <th className={th}>תקציב חודשי</th>
            <th className={th}>בפועל ב{analysis.focus.shortLabel}</th>
            <th className={th}>ממוצע חודשי</th>
            <th className={th}>הפרש</th>
            <th className={th}>מצב</th>
          </tr>
        </thead>
        <tbody>
          {analysis.categories.map((c) => {
            const budget = budgets[c.name]
            const status = budgetStatus(c.focusValue, budget)
            const diff = budget ? budget - c.focusValue : null
            return (
              <tr key={c.name} className={cn("border-b border-border/60", statusRow[status])}>
                <td className={cn(td, "font-medium")}>{c.name}</td>
                <td className={td}>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    dir="ltr"
                    aria-label={`תקציב ${c.name}`}
                    value={budget ?? ""}
                    onChange={(e) => onChange(c.name, Number(e.target.value))}
                    className="w-24 border border-input rounded px-2 py-1 text-sm text-right focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </td>
                <td className={td}>{formatMoney(c.focusValue)}</td>
                <td className={cn(td, "text-muted-foreground")}>{formatMoney(c.average)}</td>
                <td className={cn(td, diff !== null && diff < 0 ? "text-expense" : "")}>{diff === null ? "—" : formatMoney(diff)}</td>
                <td className={td}>
                  {status === "over" && <StatusNote tone="bad">חריגה</StatusNote>}
                  {status === "near" && <StatusNote tone="warning">קרוב לתקרה</StatusNote>}
                  {status === "ok" && <StatusNote tone="good">בתקציב</StatusNote>}
                  {status === "none" && <span className="text-muted-foreground">—</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ---------- alert summary ----------

function AlertSummary({ analysis, alerts }: { analysis: Analysis; alerts: CategoryAlert[] }) {
  const [category, setCategory] = useState("")
  const summary = alertSummaryText(analysis, alerts, category || null)
  return (
    <Panel title={`סיכום התראות ל${analysis.focus.label}`} note="בחרו קטגוריה כדי לראות רק את ההתראות שלה.">
      <label className="block text-xs text-muted-foreground mb-1" htmlFor="alert-category">
        קטגוריה
      </label>
      <select
        id="alert-category"
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        className="w-full sm:w-64 border border-input rounded px-2 py-1.5 text-sm mb-3 focus:outline-none focus:ring-1 focus:ring-ring"
      >
        <option value="">כל הקטגוריות ({alerts.length} עם התראות)</option>
        {analysis.categories.map((c) => (
          <option key={c.name} value={c.name}>
            {c.name}
            {alerts.some((a) => a.category === c.name) ? " ⚠" : ""}
          </option>
        ))}
      </select>
      <textarea
        readOnly
        aria-label="סיכום התראות"
        value={summary}
        rows={Math.min(12, Math.max(3, summary.split("\n").length))}
        className="w-full border border-input rounded-lg px-3 py-2 text-sm leading-relaxed resize-y focus:outline-none focus:ring-1 focus:ring-ring"
      />
    </Panel>
  )
}

// ---------- page sections ----------

export function AnalysisSections({
  analysis,
  threshold,
  onThresholdChange,
  budgets,
  onBudgetChange,
  alerts,
}: {
  analysis: Analysis
  threshold: number
  onThresholdChange: (value: number) => void
  budgets: Record<string, number>
  onBudgetChange: (name: string, value: number) => void
  alerts: CategoryAlert[]
}) {
  const { months, averages, categories, growingCategories, income, emergency, forecast, metrics, fixedShare } = analysis

  const defaults = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.name, c.essentialByDefault])),
    [categories]
  )
  const [overrides, setOverrides] = useState<Record<string, boolean>>({})
  const essential = { ...defaults, ...overrides }

  const assets = months
    .filter((m) => m.totalAssets !== null)
    .map((m) => ({ name: m.shortLabel, value: m.totalAssets as number }))
  const unusualMonths = months.filter((m) => m.unusualMonth)
  const housing = metrics.housingRatio

  return (
    <div className="space-y-10">
      <Section title="תמונת מצב כללית" description="הסיכומים נלקחים מהטבלה בעמוד הראשי של הקובץ, לכן העברות כמו פירעון פיקדון לא נספרות כהכנסה.">
        <Panel title={`הכנסות, הוצאות ומאזן לפי חודש, ${analysis.year}`}>
          <MonthlyTable analysis={analysis} />
        </Panel>
      </Section>

      <Section title="מגמות לאורך זמן">
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="הכנסות מול הוצאות" note="נקודה גדולה מסמנת חודש חריג בהוצאות." className="lg:col-span-2">
            <IncomeExpenseChart months={months} />
          </Panel>
          <Panel title="מאזן מצטבר" note="החיסכון שנבנה מתחילת השנה: הכנסות פחות הוצאות.">
            <SingleLineChart name="מאזן מצטבר" data={months.map((m) => ({ name: m.shortLabel, value: m.cumulative }))} />
          </Panel>
          {assets.length > 1 && (
            <Panel title="סך הנכסים" note='לפי עמודת סה"כ בעמוד הראשי, כולל עו"ש, פיקדונות והשקעות.'>
              <SingleLineChart name="סך הנכסים" data={assets} />
            </Panel>
          )}
        </div>

        {unusualMonths.length > 0 && (
          <Panel title="חודשים חריגים" note="חודש שההוצאות בו גבוהות ב-15% ומעלה מהחודש האופייני.">
            <ul className="space-y-1.5 text-sm">
              {unusualMonths.map((m) => (
                <li key={m.id} className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">
                    {m.label}
                    {m.unusualMonth!.hints.length > 0 && (
                      <span className="text-muted-foreground font-normal"> · {m.unusualMonth!.hints.join(", ")}</span>
                    )}
                  </span>
                  <span className="tabular-nums">
                    {formatMoney(m.expenses)} ({formatPercent(m.unusualMonth!.deviation, true)})
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        <Panel title="הוצאות חריגות בכל חודש" note="הוצאות מעל הסכום שנבחר, שלא חוזרות בדרך כלל או שגבוהות בהרבה מהרגיל.">
          <div className="flex items-center gap-2 mb-3 text-sm">
            <label htmlFor="unusual-threshold">להציג הוצאות מעל</label>
            <input
              id="unusual-threshold"
              type="number"
              min={0}
              step={50}
              dir="ltr"
              value={threshold}
              onChange={(e) => onThresholdChange(Math.max(0, Number(e.target.value)))}
              className="w-24 border border-input rounded px-2 py-1 text-right focus:outline-none focus:ring-1 focus:ring-ring"
            />
            <span>₪</span>
          </div>
          <UnusualByMonth months={months} threshold={threshold} />
        </Panel>
      </Section>

      {analysis.hasDetail ? (
        <Section title="ניתוח לפי קטגוריות" description='הקטגוריות נלקחות מטבלת "מקור ההוצאה" בכל גיליון חודש.'>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="התפלגות ההוצאות בממוצע חודשי">
              <CategoryBarsChart categories={categories} />
            </Panel>
            <Panel title="קבועות מול משתנות" note={fixedShare !== null ? `${formatPercent(fixedShare)} מההוצאה נעולה, ${formatPercent(1 - fixedShare)} נתונה לשליטה.` : undefined}>
              <FixedVariableChart months={months} />
            </Panel>
            <EssentialSplit
              analysis={analysis}
              essential={essential}
              onToggle={(name) => setOverrides({ ...overrides, [name]: !essential[name] })}
            />
            <Panel title="קטגוריות שגדלות לאורך השנה" note="השוואה בין ממוצע החצי הראשון של התקופה לחצי השני.">
              {growingCategories.length ? (
                <ul className="space-y-2 text-sm">
                  {growingCategories.map((c) => (
                    <li key={c.name} className="flex justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <TrendingUp className="w-4 h-4 text-expense shrink-0" />
                        {c.name}
                      </span>
                      <span className="tabular-nums">{formatPercent(c.growth, true)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">אין קטגוריות במגמת עלייה, או שעדיין אין מספיק חודשים לזיהוי מגמה.</p>
              )}
            </Panel>
            <TopExpenses analysis={analysis} />
          </div>
        </Section>
      ) : (
        <Section title="ניתוח לפי קטגוריות">
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              אין לשנה זו גיליונות חודש עם פירוט הוצאות, לכן אפשר להציג רק את הסיכומים מהעמוד הראשי.
            </CardContent>
          </Card>
        </Section>
      )}

      <Section title="ניתוח הכנסות">
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="הכנסה לפי חודש" className="lg:col-span-2">
            <IncomeBarsChart months={months} median={income.median} />
          </Panel>
          <Panel title={`יציבות ההכנסה: ${income.stability}`} note="ככל שהסטייה קטנה יותר, קל יותר לתכנן קדימה.">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt>הכנסה חציונית</dt><dd className="font-medium tabular-nums">{formatMoney(income.median)}</dd></div>
              <div className="flex justify-between"><dt>סטייה ממוצעת</dt><dd className="font-medium tabular-nums">{formatMoney(income.stdDev)} ({formatPercent(income.variation)})</dd></div>
              <div className="flex justify-between"><dt>החודש הנמוך</dt><dd className="font-medium tabular-nums">{income.min.shortLabel}, {formatMoney(income.min.income)}</dd></div>
              <div className="flex justify-between"><dt>החודש הגבוה</dt><dd className="font-medium tabular-nums">{income.max.shortLabel}, {formatMoney(income.max.income)}</dd></div>
            </dl>
            {income.aboveTypical.length > 0 && (
              <p className="text-xs text-muted-foreground mt-3">
                גבוה מהרגיל, כנראה בונוס או שעות נוספות: {income.aboveTypical.map((m) => m.shortLabel).join(", ")}
              </p>
            )}
          </Panel>
        </div>
        {income.sources.length > 0 && (
          <Panel title="לפי מקור הכנסה">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className={th}>מקור</th>
                    <th className={th}>ממוצע</th>
                    <th className={th}>מינימום</th>
                    <th className={th}>מקסימום</th>
                    <th className={th}>חודשים</th>
                  </tr>
                </thead>
                <tbody>
                  {income.sources.map((s) => (
                    <tr key={s.source} className="border-b border-border/60">
                      <td className={cn(td, "font-medium")}>{s.source}</td>
                      <td className={td}>{formatMoney(s.average)}</td>
                      <td className={td}>{formatMoney(s.min)}</td>
                      <td className={td}>{formatMoney(s.max)}</td>
                      <td className={td}>{s.months}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {income.occasionalTotal > 0 && (
              <p className="text-xs text-muted-foreground mt-3">
                החזרים ומתנות מזדמנים בתקופה: {formatMoney(income.occasionalTotal)}
              </p>
            )}
          </Panel>
        )}
      </Section>

      <Section title="תקציב ותכנון">
        {analysis.hasDetail && (
          <Panel title="תקציב מול ביצוע" note="בקובץ אין תקציב מתוכנן, לכן ברירת המחדל היא הממוצע החודשי ועוד 10%. אפשר לשנות כל סכום; השינויים נשמרים רק עד שסוגרים את הדף.">
            <BudgetTable analysis={analysis} budgets={budgets} onChange={onBudgetChange} />
          </Panel>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title="קרן חירום רצויה" note="3 עד 6 חודשים של הוצאות קבועות.">
            <p className="text-2xl font-bold tabular-nums">
              {formatMoney(emergency.target3)} עד {formatMoney(emergency.target6)}
            </p>
            {emergency.liquid !== null && emergency.coverageMonths !== null && (
              <p className="text-sm mt-2">
                עו"ש ופיקדון כיום: {formatMoney(emergency.liquid)} ·{" "}
                {emergency.coverageMonths >= 6 ? (
                  <StatusNote tone="good">מכסה {Math.round(emergency.coverageMonths)} חודשים</StatusNote>
                ) : emergency.coverageMonths >= 3 ? (
                  <StatusNote tone="warning">מכסה {emergency.coverageMonths.toFixed(1)} חודשים</StatusNote>
                ) : (
                  <StatusNote tone="bad">מכסה {emergency.coverageMonths.toFixed(1)} חודשים</StatusNote>
                )}
              </p>
            )}
          </Panel>
          <Panel
            title={forecast.isYearComplete ? `סיכום שנת ${analysis.year}` : `תחזית לסוף ${analysis.year}`}
            note={forecast.isYearComplete ? undefined : `לפי הקצב הנוכחי: הממוצע החודשי עבור ${forecast.remainingMonths} החודשים שנותרו.`}
          >
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt>הכנסות</dt><dd className="font-medium tabular-nums">{formatMoney(forecast.income)}</dd></div>
              <div className="flex justify-between"><dt>הוצאות</dt><dd className="font-medium tabular-nums">{formatMoney(forecast.expenses)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>מאזן</dt><dd className={cn("tabular-nums", forecast.balance < 0 ? "text-expense" : "text-income")}>{formatMoney(forecast.balance)}</dd></div>
            </dl>
          </Panel>
        </div>
      </Section>

      <Section title="מדדים שימושיים">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatTile
            label="דיור מתוך ההכנסה"
            value={formatPercent(housing)}
            note={
              housing === null ? (
                "אין פירוט הוצאות"
              ) : housing > 0.35 ? (
                <StatusNote tone="bad">מעל המקובל (30%–35%)</StatusNote>
              ) : housing > 0.3 ? (
                <StatusNote tone="warning">בקצה המקובל (30%–35%)</StatusNote>
              ) : (
                <StatusNote tone="good">בתוך המקובל (עד 30%–35%)</StatusNote>
              )
            }
          />
          <StatTile label="הוצאה יומית ממוצעת" value={formatMoney(metrics.dailyAverage)} />
          <StatTile
            label="חודשים בעודף מול גירעון"
            value={`${metrics.surplusMonths} / ${metrics.deficitMonths}`}
            note={`${metrics.surplusMonths} בעודף, ${metrics.deficitMonths} בגירעון`}
          />
        </div>
        {analysis.hasDetail && <AlertSummary analysis={analysis} alerts={alerts} />}
      </Section>
    </div>
  )
}
