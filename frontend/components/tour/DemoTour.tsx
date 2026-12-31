"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import type { Driver, PopoverDOM } from "driver.js"
import { monthsApi } from "@/lib/api"
import { DEMO_MODE } from "@/lib/demo/config"
import { setDemoSample } from "@/lib/demo/mockApi"
import { HelpButton } from "./HelpButton"
import { WelcomeDialog } from "./WelcomeDialog"
import { findTarget, targetNow } from "./findTarget"
import { pageOf, stepForPage, stepsFor, TourPage } from "./tourSteps"
import { markTourSeen, savedTourStep, saveTourStep, wasTourSeen } from "./tourStorage"
import "driver.js/dist/driver.css"
import "./tour.css"

/** page is null for the full tour, or the one page being explained. */
type TourState = { page: TourPage | null; index: number }

async function pathOf(page: TourPage): Promise<string | null> {
  if (page === "month") {
    const months = (await monthsApi.list()).data as { id: string }[]
    return months.length ? `/dashboard/month/${months[0].id}` : null
  }
  return { home: "/dashboard", house: "/dashboard/house-expenses", analysis: "/analysis", users: "/users" }[page]
}

function addSkipButton(popover: PopoverDOM, onSkip: () => void) {
  popover.wrapper.querySelector(".tour-skip")?.remove()
  const button = document.createElement("button")
  button.type = "button"
  button.className = "tour-skip"
  button.textContent = "דלג על ההדגמה"
  button.addEventListener("click", onSkip)
  popover.wrapper.append(button)
}

/** Welcome dialog, guided tour and help button. Shown in the public demo only. */
export function DemoTour() {
  return DEMO_MODE ? <Tour /> : null
}

function Tour() {
  const pathname = usePathname()
  const router = useRouter()
  const [welcome, setWelcome] = useState(false)
  const [tour, setTour] = useState<TourState | null>(null)
  const driverRef = useRef<Driver | null>(null)
  const shownPath = useRef(pathname)

  const closeStep = useCallback(() => {
    driverRef.current?.destroy()
    driverRef.current = null
  }, [])

  // Only the full tour is resumed after a reload.
  const goTo = useCallback((next: TourState | null) => {
    saveTourStep(next && next.page === null ? next.index : null)
    setTour(next)
  }, [])

  // Browser storage can only be read after mount.
  useEffect(() => {
    const saved = savedTourStep()
    const index = saved === null ? -1 : stepForPage(stepsFor(null), pageOf(shownPath.current), saved)
    if (index >= 0) goTo({ page: null, index })
    else if (!wasTourSeen()) setWelcome(true)
  }, [goTo])

  useEffect(() => closeStep, [closeStep])

  // Shows the current step, after opening its page if needed.
  useEffect(() => {
    const visitorMoved = shownPath.current !== pathname
    shownPath.current = pathname
    if (!tour) {
      closeStep()
      return
    }

    const steps = stepsFor(tour.page)
    const step = steps[tour.index]
    const here = pageOf(pathname)
    const abort = new AbortController()

    if (step.page !== here) {
      closeStep()
      if (visitorMoved) {
        const index = tour.page ? -1 : stepForPage(steps, here, tour.index)
        goTo(index >= 0 ? { ...tour, index } : null)
      } else {
        pathOf(step.page).then((path) => {
          if (abort.signal.aborted) return
          if (path) router.push(path)
          else goTo(null)
        })
      }
      return () => abort.abort()
    }

    const isLast = tour.index === steps.length - 1
    const next = () => goTo(isLast ? null : { ...tour, index: tour.index + 1 })
    const previous = () => tour.index > 0 && goTo({ ...tour, index: tour.index - 1 })

    const show = async () => {
      // The highlighted element of the previous page is gone, so don't leave its popover up.
      if (step.target && !targetNow(step.target)) closeStep()
      const [{ driver }, element] = await Promise.all([
        import("driver.js"),
        step.target ? findTarget(step.target, abort.signal) : null,
      ])
      if (abort.signal.aborted) return

      // On narrow screens the side menu is hidden. Then the step is centered, with a next button.
      const mustClick = step.action === "click" && element !== null
      if (step.action === "enter") {
        element?.addEventListener(
          "keydown",
          (e) => {
            const { key, repeat } = e as KeyboardEvent
            if (key !== "Enter" || repeat || !(element as HTMLInputElement).value) return
            e.preventDefault()
            next()
          },
          { signal: abort.signal }
        )
      }

      driverRef.current ??= driver({
        animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        overlayClickBehavior: "none",
        // Handled below: the arrows run the other way in a right-to-left page.
        allowKeyboardControl: false,
        popoverClass: "demo-tour",
        stageRadius: 10,
        stagePadding: 6,
      })
      driverRef.current.highlight({
        element: element ?? undefined,
        focus: element && step.action ? "element" : "popover",
        popover: {
          title: step.title,
          description: element ? step.text : step.hiddenText ?? step.text,
          instruction: element ? step.instruction : undefined,
          showProgress: steps.length > 1,
          progressText: `שלב ${tour.index + 1} מתוך ${steps.length}`,
          showButtons: [...(mustClick ? [] : ["next" as const]), ...(tour.index > 0 ? ["previous" as const] : [])],
          nextBtnText: isLast ? "סיום" : "הבא",
          prevBtnText: "הקודם",
          onNextClick: next,
          onPrevClick: previous,
          onPopoverRender: (popover) => {
            if (isLast) popover.wrapper.querySelector(".tour-skip")?.remove()
            else addSkipButton(popover, () => goTo(null))
          },
        },
      })
    }
    show()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return goTo(null)
      if ((e.target as HTMLElement).closest?.("input, textarea, select")) return
      const mustClick = step.action === "click" && step.target && targetNow(step.target)
      if (e.key === "ArrowLeft" && !isLast && !mustClick) next()
      if (e.key === "ArrowRight") previous()
    }
    window.addEventListener("keydown", onKey, { signal: abort.signal })
    return () => abort.abort()
  }, [tour, pathname, router, goTo, closeStep])

  const closeWelcome = () => {
    markTourSeen()
    setWelcome(false)
  }

  const here = pageOf(pathname)
  return (
    <>
      <HelpButton
        onFullTour={() => goTo({ page: null, index: 0 })}
        onExplainPage={here ? () => goTo({ page: here, index: 0 }) : undefined}
      />
      {welcome && (
        <WelcomeDialog
          onSkip={closeWelcome}
          onStart={() => {
            closeWelcome()
            goTo({ page: null, index: 0 })
          }}
          onStartWithSample={() => {
            closeWelcome()
            // Like the banner button: the reload rebuilds every page, then the tour resumes.
            saveTourStep(0)
            setDemoSample(true)
            window.location.reload()
          }}
        />
      )}
    </>
  )
}
