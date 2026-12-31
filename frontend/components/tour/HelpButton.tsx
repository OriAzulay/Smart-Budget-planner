"use client"

import { useEffect, useRef, useState } from "react"
import { CircleHelp } from "lucide-react"

interface HelpButtonProps {
  onFullTour: () => void
  /** Left out on pages the tour doesn't explain. */
  onExplainPage?: () => void
}

const itemClass = "w-full rounded-md px-3 py-2 text-right text-sm text-foreground hover:bg-accent transition-colors"

export function HelpButton({ onFullTour, onExplainPage }: HelpButtonProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener("mousedown", onPointer)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onPointer)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  const choose = (action: () => void) => () => {
    setOpen(false)
    action()
  }

  return (
    <div ref={ref} dir="rtl" className="fixed bottom-5 left-5 z-40">
      {open && (
        <div className="absolute bottom-full left-0 mb-2 w-52 rounded-lg border border-border bg-surface p-1 shadow-lg">
          <button type="button" onClick={choose(onFullTour)} className={itemClass}>
            סיור מלא מההתחלה
          </button>
          {onExplainPage && (
            <button type="button" onClick={choose(onExplainPage)} className={itemClass}>
              הסבר על העמוד הזה
            </button>
          )}
        </div>
      )}
      <button
        ref={buttonRef}
        type="button"
        aria-label="עזרה"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <CircleHelp className="h-6 w-6" />
      </button>
    </div>
  )
}
