const WAIT_MS = 5000

const query = (name: string) => document.querySelector<HTMLElement>(`[data-tour="${name}"]`)
const isVisible = (element: HTMLElement) => element.getClientRects().length > 0

/** The visible element of a step, if it is on the page right now. */
export function targetNow(name: string): HTMLElement | null {
  const element = query(name)
  return element && isVisible(element) ? element : null
}

/**
 * Waits for a step's element, since tables appear only after their data loads. Null when it
 * is hidden, doesn't show up in time, or the signal aborts.
 */
export function findTarget(name: string, signal: AbortSignal): Promise<HTMLElement | null> {
  if (signal.aborted) return Promise.resolve(null)
  if (query(name)) return Promise.resolve(targetNow(name))
  return new Promise((resolve) => {
    const finish = () => {
      observer.disconnect()
      clearTimeout(timer)
      signal.removeEventListener("abort", finish)
      resolve(targetNow(name))
    }
    const observer = new MutationObserver(() => query(name) && finish())
    const timer = setTimeout(finish, WAIT_MS)
    observer.observe(document.body, { childList: true, subtree: true })
    signal.addEventListener("abort", finish)
  })
}
