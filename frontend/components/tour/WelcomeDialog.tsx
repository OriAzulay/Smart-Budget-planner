"use client"

import { useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"

interface WelcomeDialogProps {
  onStart: () => void
  onStartWithSample: () => void
  onSkip: () => void
}

export function WelcomeDialog({ onStart, onStartWithSample, onSkip }: WelcomeDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)

  // A native modal dialog keeps the focus inside and the page behind it inert.
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      dir="rtl"
      aria-labelledby="tour-welcome-title"
      onCancel={(e) => {
        e.preventDefault()
        onSkip()
      }}
      className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-surface p-6 text-foreground shadow-soft backdrop:bg-black/60"
    >
      <h2 id="tour-welcome-title" className="text-2xl font-bold">
        ברוכים הבאים לתקציב משפחתי 💰
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-foreground/80">
        כאן מנהלים את התקציב של הבית: עוקבים אחרי הכנסות והוצאות בכל חודש, רואים את השנה במבט אחד ומנתחים את התוצאות.
      </p>
      <p className="mt-2 text-sm leading-relaxed text-foreground/80">
        סיור קצר יראה לכם איפה מזינים כל דבר. אפשר לצאת ממנו בכל רגע.
      </p>
      <div className="mt-6 flex flex-col gap-2">
        <Button type="button" onClick={onStart} autoFocus>
          התחל סיור
        </Button>
        <Button type="button" variant="outline" onClick={onStartWithSample}>
          התחל עם נתוני דוגמה
        </Button>
        <Button type="button" variant="ghost" onClick={onSkip}>
          דלג, אני רוצה להתחיל
        </Button>
      </div>
    </dialog>
  )
}
