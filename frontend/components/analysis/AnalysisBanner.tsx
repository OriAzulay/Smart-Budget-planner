import { AlertTriangle, CalendarDays, CheckCircle2 } from "lucide-react"
import { Analysis } from "@/lib/analysis/analyze"
import { formatMoney, formatPercent } from "./format"

function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs opacity-80">{label}</p>
      <p className="text-2xl font-bold tabular-nums truncate">{value}</p>
      {note && <p className="text-xs opacity-80 mt-0.5">{note}</p>}
    </div>
  )
}

export function AnalysisBanner({ analysis, alertCount }: { analysis: Analysis; alertCount: number }) {
  const { focus, totals, averages, focusIsCurrentMonth, today, months } = analysis
  const currentMonthLabel = today.toLocaleDateString("he-IL", { month: "long", year: "numeric" })
  const isDeficit = focus.balance < 0
  const yearAssets = [...months].reverse().find((m) => m.totalAssets !== null)?.totalAssets ?? null

  return (
    <section
      aria-label="סיכום כללי"
      className="rounded-2xl bg-secondary text-secondary-foreground p-6 space-y-5 shadow-soft"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">
            {focusIsCurrentMonth ? `החודש הנוכחי: ${focus.label}` : `החודש האחרון בקובץ: ${focus.label}`}
          </h2>
          <p className="text-sm opacity-80 mt-1 flex items-center gap-1.5">
            <CalendarDays className="w-4 h-4 shrink-0" />
            {focusIsCurrentMonth
              ? `החודש עדיין בעיצומו, לכן הוא לא נכלל בממוצעים (נכון ל-${today.toLocaleDateString("he-IL")})`
              : `עדיין אין בקובץ נתונים ל${currentMonthLabel}`}
          </p>
        </div>
        <p className="text-sm font-medium flex items-center gap-1.5 rounded-lg bg-black/10 px-3 py-1.5">
          {alertCount > 0 ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          {alertCount > 0 ? `${alertCount} קטגוריות דורשות תשומת לב` : "אין התראות החודש"}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
        <Kpi label={`הכנסות ב${focus.shortLabel}`} value={formatMoney(focus.income)} />
        <Kpi label={`הוצאות ב${focus.shortLabel}`} value={formatMoney(focus.expenses)} />
        <Kpi
          label={isDeficit ? "גירעון" : "עודף"}
          value={formatMoney(focus.balance)}
          note={`שיעור חיסכון ${formatPercent(focus.savingsRate)}`}
        />
        <Kpi
          label="מול חודש קודם (הוצאות)"
          value={formatPercent(focus.momExpenses, true)}
          note={focus.yoyExpenses !== null ? `מול אשתקד ${formatPercent(focus.yoyExpenses, true)}` : undefined}
        />
      </div>

      <div className="border-t border-current/20 pt-4 grid grid-cols-2 lg:grid-cols-4 gap-5">
        <Kpi label={`מאזן מתחילת ${analysis.year}`} value={formatMoney(totals.balance)} note={`שיעור חיסכון ${formatPercent(totals.savingsRate)}`} />
        <Kpi label="הכנסה חודשית ממוצעת" value={formatMoney(averages.income)} />
        <Kpi label="הוצאה חודשית ממוצעת" value={formatMoney(averages.expenses)} note="בסיס לתקציב קדימה" />
        {yearAssets !== null && <Kpi label="סך הנכסים (עמוד ראשי)" value={formatMoney(yearAssets)} />}
      </div>
    </section>
  )
}
