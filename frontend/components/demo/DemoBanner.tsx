"use client"

import { FlaskConical, RotateCcw } from "lucide-react"
import { DEMO_MODE } from "@/lib/demo/config"

export function DemoBanner() {
  if (!DEMO_MODE) return null

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-warning/15 text-foreground px-4 py-2 text-sm border-b border-border"
    >
      <span className="inline-flex items-center gap-1.5 font-semibold">
        <FlaskConical className="w-4 h-4 shrink-0" />
        גרסת דמו
      </span>
      <span className="text-muted-foreground">
        הנתונים פיקטיביים. אפשר לערוך הכול, ושום שינוי לא נשמר.
      </span>
      {/* The demo store lives in memory, so a reload is a full reset. */}
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium text-primary hover:bg-accent transition-colors"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        איפוס הדמו
      </button>
    </div>
  )
}
