// "Seen" lasts for the browser, the current step only for the tab: loading or resetting the
// sample data reloads the page, and the tour should continue from the same step.

const SEEN_KEY = "demo-tour-seen"
const STEP_KEY = "demo-tour-step"

// Storage can be blocked. The tour still works then, it just isn't remembered.
function attempt<T>(action: () => T, fallback: T): T {
  try {
    return action()
  } catch {
    return fallback
  }
}

export const wasTourSeen = () => attempt(() => localStorage.getItem(SEEN_KEY) === "1", false)

export const markTourSeen = () => attempt(() => localStorage.setItem(SEEN_KEY, "1"), undefined)

export function savedTourStep(): number | null {
  const raw = attempt(() => sessionStorage.getItem(STEP_KEY), null)
  return raw !== null && /^\d+$/.test(raw) ? Number(raw) : null
}

export const saveTourStep = (step: number | null) =>
  attempt(
    () => (step === null ? sessionStorage.removeItem(STEP_KEY) : sessionStorage.setItem(STEP_KEY, String(step))),
    undefined
  )
