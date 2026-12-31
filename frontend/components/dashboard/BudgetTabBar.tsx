"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { monthsApi } from "@/lib/api"
import { MonthSummary } from "@/types"
import { InlineAddPopover } from "@/components/dashboard/InlineAddPopover"

const HEBREW_MONTHS = [
  "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני",
  "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר",
]

const staticTabs = [
  { label: "ראשי", href: "/dashboard", tour: "tab-home" },
  { label: "הוצאות קבועות", href: "/dashboard/house-expenses", tour: "tab-house" },
]

export function BudgetTabBar() {
  const pathname = usePathname()
  const router = useRouter()
  const [months, setMonths] = useState<MonthSummary[]>([])

  const loadMonths = async () => {
    const res = await monthsApi.list()
    setMonths(res.data)
  }

  useEffect(() => {
    loadMonths()
  }, [])

  const tabClass = (isActive: boolean) =>
    cn(
      "px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap",
      isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"
    )

  return (
    <div dir="rtl" className="flex items-center gap-2 px-6 py-3 bg-surface border-b border-border overflow-x-auto">
      {staticTabs.map((tab) => (
        <Link key={tab.href} href={tab.href} data-tour={tab.tour} className={tabClass(pathname === tab.href)}>
          {tab.label}
        </Link>
      ))}

      <div className="w-px self-stretch bg-border mx-1" />

      {months.map((month, i) => (
        <Link
          key={month.id}
          href={`/dashboard/month/${month.id}`}
          data-tour={i === 0 ? "tab-first-month" : undefined}
          className={tabClass(pathname === `/dashboard/month/${month.id}`)}
        >
          {month.name}
        </Link>
      ))}

      <div data-tour="add-month" className="shrink-0">
        <InlineAddPopover triggerLabel="הוסף חודש" onSubmit={async () => {}}>
          {({ close }) => (
            <AddMonthForm
              onCreated={async (id) => {
                close()
                await loadMonths()
                router.push(`/dashboard/month/${id}`)
              }}
            />
          )}
        </InlineAddPopover>
      </div>
    </div>
  )
}

function AddMonthForm({ onCreated }: { onCreated: (id: string) => void }) {
  const [month, setMonth] = useState(HEBREW_MONTHS[0])
  const [year, setYear] = useState(new Date().getFullYear())
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    try {
      const res = await monthsApi.create(`${month} ${year}`)
      onCreated(res.data.id)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <select
        value={month}
        onChange={(e) => setMonth(e.target.value)}
        className="w-full border border-input bg-surface rounded px-2 py-1.5 text-sm text-foreground/80 focus:outline-none focus:ring-1 focus:ring-ring"
      >
        {HEBREW_MONTHS.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      <input
        type="number"
        value={year}
        onChange={(e) => setYear(Number(e.target.value))}
        className="w-full border border-input bg-surface rounded px-2 py-1.5 text-sm text-foreground/80 focus:outline-none focus:ring-1 focus:ring-ring"
      />
      <button
        type="submit"
        disabled={submitting}
        className="w-full bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground text-sm font-medium rounded px-2 py-1.5 transition-colors"
      >
        הוסף חודש
      </button>
    </form>
  )
}
