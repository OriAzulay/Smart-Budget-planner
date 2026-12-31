"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Download, FileSpreadsheet, Lock, Sparkles, TriangleAlert, Upload, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { analyze, categoryAlerts, defaultBudgets, DEFAULT_UNUSUAL_THRESHOLD } from "@/lib/analysis/analyze"
import { downloadBudgetTemplate } from "@/lib/analysis/budgetTemplate"
import { BudgetWorkbookError, parseBudgetBuffer, ParsedWorkbook, readBudgetWorkbook } from "@/lib/analysis/parseWorkbook"
import { DEMO_YEARS } from "@/lib/demo/seed"
import { cn } from "@/lib/utils"
import { AnalysisBanner } from "./AnalysisBanner"
import { AnalysisSections } from "./AnalysisSections"

// Everything stays in component state: the workbook is read in the browser, is never
// sent to the backend, and is gone when the user leaves the page.
export function AnalysisView() {
  const [workbooks, setWorkbooks] = useState<ParsedWorkbook[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [threshold, setThreshold] = useState(DEFAULT_UNUSUAL_THRESHOLD)
  const [year, setYear] = useState<number | undefined>()
  const [budgets, setBudgets] = useState<Record<string, number>>({})
  const [templateYear, setTemplateYear] = useState(() => new Date().getFullYear())
  const [downloadingTemplate, setDownloadingTemplate] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const analysis = useMemo(
    () => (workbooks.length ? analyze(workbooks, { threshold, year }) : null),
    [workbooks, threshold, year]
  )

  // Fresh default budgets whenever the data changes, so a new file never keeps stale ones.
  const categoryKey = analysis?.categories.map((c) => `${c.name}:${c.average}`).join("|") ?? ""
  useEffect(() => {
    setBudgets(analysis ? defaultBudgets(analysis.categories) : {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryKey])

  const alerts = useMemo(() => (analysis ? categoryAlerts(analysis, budgets) : []), [analysis, budgets])

  const handleFiles = async (files: FileList | File[]) => {
    const list = Array.from(files)
    if (!list.length) return
    setLoading(true)
    setError(null)
    try {
      const parsed = await Promise.all(list.map(readBudgetWorkbook))
      const replaced = new Set(parsed.map((w) => w.fileName))
      const next = [...workbooks.filter((w) => !replaced.has(w.fileName)), ...parsed]
      if (!analyze(next)) {
        setError("לא נמצאו בקובץ חודשים עם נתונים לניתוח.")
        return
      }
      setWorkbooks(next)
      setYear(undefined)
    } catch (e) {
      setError(e instanceof BudgetWorkbookError ? e.message : "קריאת הקובץ נכשלה. נסו קובץ אחר.")
    } finally {
      setLoading(false)
      if (inputRef.current) inputRef.current.value = ""
    }
  }

  // Two years of a fictional family, built in the browser, so the page can be tried without a file.
  const handleSample = async () => {
    setLoading(true)
    setError(null)
    try {
      const { demoWorkbookBuffer, demoWorkbookFileName } = await import("@/lib/demo/demoWorkbook")
      const parsed = await Promise.all(
        DEMO_YEARS.map(async ({ year }) => parseBudgetBuffer(demoWorkbookFileName(year), await demoWorkbookBuffer(year)))
      )
      setWorkbooks(parsed)
      setYear(undefined)
    } catch {
      setError("טעינת נתוני הדוגמה נכשלה. נסו שוב.")
    } finally {
      setLoading(false)
    }
  }

  const handleSampleDownload = async () => {
    const { demoWorkbookBuffer, demoWorkbookFileName } = await import("@/lib/demo/demoWorkbook")
    const year = DEMO_YEARS[DEMO_YEARS.length - 1].year
    const url = URL.createObjectURL(
      new Blob([await demoWorkbookBuffer(year)], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      })
    )
    const link = document.createElement("a")
    link.href = url
    link.download = demoWorkbookFileName(year)
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleTemplateDownload = async () => {
    setDownloadingTemplate(true)
    setError(null)
    try {
      await downloadBudgetTemplate(templateYear)
    } catch {
      setError("יצירת התבנית נכשלה. נסו שוב.")
    } finally {
      setDownloadingTemplate(false)
    }
  }

  const removeWorkbook = (fileName: string) => {
    setWorkbooks(workbooks.filter((w) => w.fileName !== fileName))
    setYear(undefined)
  }

  const warnings = workbooks.flatMap((w) => w.warnings)

  return (
    <div dir="rtl" className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">ניתוח תוצאות</h1>
        <p className="text-muted-foreground mt-1 text-sm">העלו קובץ תקציב וקבלו תמונה מלאה של השנה</p>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface px-4 py-3 shadow-soft dark:border dark:border-border">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">אין לכם עדיין קובץ?</p>
          <p className="text-xs text-muted-foreground">הורידו תבנית Excel בפורמט המתאים, מלאו אותה, שמרו והעלו אותה כאן למטה.</p>
        </div>
        <select
          aria-label="שנת התבנית"
          value={templateYear}
          onChange={(e) => setTemplateYear(Number(e.target.value))}
          className="border border-input rounded px-2 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
        >
          {[-1, 0, 1].map((offset) => {
            const y = new Date().getFullYear() + offset
            return (
              <option key={y} value={y}>
                {y}
              </option>
            )
          })}
        </select>
        <Button type="button" variant="outline" onClick={handleTemplateDownload} disabled={downloadingTemplate} className="gap-2">
          <Download className="w-4 h-4" />
          {downloadingTemplate ? "מכין תבנית..." : "הורדת תבנית Excel"}
        </Button>
      </div>

      <div
        data-tour="analysis-upload"
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          handleFiles(e.dataTransfer.files)
        }}
        className={cn(
          "rounded-2xl border-2 border-dashed bg-surface transition-colors",
          workbooks.length ? "p-4" : "p-10 text-center",
          dragging ? "border-primary bg-accent" : "border-border"
        )}
      >
        <input
          ref={inputRef}
          id="budget-file"
          type="file"
          accept=".xlsx"
          multiple
          className="sr-only"
          aria-label="קובץ תקציב"
          onChange={(e) => e.target.files && handleFiles(e.target.files)}
        />

        {workbooks.length === 0 && (
          <div className="space-y-3 mb-4">
            <FileSpreadsheet className="w-10 h-10 mx-auto text-primary" />
            <p className="text-lg font-semibold text-foreground">גררו לכאן קובץ תקציב, או בחרו אותו מהמחשב</p>
            <p className="text-sm text-muted-foreground">
              קובץ .xlsx עם גיליון "עמוד ראשי" וגיליונות חודש כמו "ינואר_26". כדי להשוות לאשתקד, העלו גם את הקובץ של השנה הקודמת.
            </p>
          </div>
        )}

        <div className={cn("flex flex-wrap items-center gap-3", !workbooks.length && "justify-center")}>
          <Button type="button" onClick={() => inputRef.current?.click()} disabled={loading} className="gap-2">
            <Upload className="w-4 h-4" />
            {loading ? "קורא את הקובץ..." : workbooks.length ? "הוספת קובץ" : "בחירת קובץ"}
          </Button>

          {workbooks.length === 0 && (
            <>
              <Button type="button" variant="outline" onClick={handleSample} disabled={loading} className="gap-2">
                <Sparkles className="w-4 h-4" />
                נסו עם נתוני דוגמה
              </Button>
              <button type="button" onClick={handleSampleDownload} className="text-sm text-primary hover:underline">
                הורדת קובץ הדוגמה
              </button>
            </>
          )}

          {workbooks.map((w) => (
            <span key={w.fileName} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-sm">
              <FileSpreadsheet className="w-4 h-4" />
              <span dir="ltr">{w.fileName}</span>
              <button type="button" aria-label={`הסרת ${w.fileName}`} onClick={() => removeWorkbook(w.fileName)} className="hover:text-expense">
                <X className="w-4 h-4" />
              </button>
            </span>
          ))}

          {analysis && analysis.years.length > 1 && (
            <label className="inline-flex items-center gap-2 text-sm">
              שנה
              <select
                value={analysis.year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="border border-input rounded px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-ring"
              >
                {analysis.years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <p className={cn("text-xs text-muted-foreground mt-3 flex items-center gap-1.5", !workbooks.length && "justify-center")}>
          <Lock className="w-3.5 h-3.5 shrink-0" />
          הקובץ נקרא בדפדפן בלבד. שום נתון לא נשלח לשרת או נשמר, וכשעוזבים את הדף הניתוח נמחק.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-expense/10 text-expense px-4 py-3 text-sm flex items-center gap-2">
          <TriangleAlert className="w-4 h-4 shrink-0" />
          {error}
        </p>
      )}

      {analysis && (
        <>
          <AnalysisBanner analysis={analysis} alertCount={alerts.length} />

          {warnings.length > 0 && (
            <details className="rounded-lg bg-warning/10 px-4 py-3 text-sm">
              <summary className="cursor-pointer font-medium">{warnings.length} הערות על מבנה הקובץ</summary>
              <ul className="mt-2 list-disc pr-5 space-y-1">
                {warnings.map((w, index) => (
                  <li key={index}>{w}</li>
                ))}
              </ul>
            </details>
          )}

          <AnalysisSections
            analysis={analysis}
            threshold={threshold}
            onThresholdChange={setThreshold}
            budgets={budgets}
            onBudgetChange={(name, value) => setBudgets({ ...budgets, [name]: value })}
            alerts={alerts}
          />
        </>
      )}
    </div>
  )
}
