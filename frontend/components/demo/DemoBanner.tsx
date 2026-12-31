"use client"

import { useEffect, useState } from "react"
import { FlaskConical, RotateCcw, Sparkles } from "lucide-react"
import { DEMO_MODE } from "@/lib/demo/config"
import { isDemoSampleOn, SAMPLE_OWNER, setDemoSample } from "@/lib/demo/mockApi"

const buttonClass =
  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium text-primary hover:bg-accent transition-colors"

export function DemoBanner() {
  // Read after mount: sessionStorage doesn't exist during server rendering.
  const [sampleOn, setSampleOn] = useState(false)
  useEffect(() => setSampleOn(isDemoSampleOn()), [])

  if (!DEMO_MODE) return null

  // The demo store lives in memory, so a reload rebuilds every page from the new choice.
  const choose = (on: boolean) => {
    setDemoSample(on)
    window.location.reload()
  }

  return (
    <div
      role="status"
      data-tour="demo-banner"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-warning/15 text-foreground px-4 py-2 text-sm border-b border-border"
    >
      <span className="inline-flex items-center gap-1.5 font-semibold">
        <FlaskConical className="w-4 h-4 shrink-0" />
        גרסת דמו
      </span>
      <span className="text-muted-foreground">
        {sampleOn
          ? `מוצגים נתוני דוגמה של ${SAMPLE_OWNER} לינואר–מרץ. אפשר לערוך, ושום דבר לא נשמר.`
          : "הזינו נתונים משלכם. שום דבר לא נשמר, ורענון מאפס הכול."}
      </span>
      {!sampleOn && (
        <button type="button" onClick={() => choose(true)} className={buttonClass}>
          <Sparkles className="w-3.5 h-3.5" />
          לחץ כאן עבור דוגמה
        </button>
      )}
      <button type="button" onClick={() => choose(false)} className={buttonClass}>
        <RotateCcw className="w-3.5 h-3.5" />
        איפוס הדמו
      </button>
    </div>
  )
}
