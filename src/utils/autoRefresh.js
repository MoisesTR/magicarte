// Background refresh for pages that stay open all day (e.g., the orders board on a monitor).
export const ORDERS_REFRESH_MS = 5 * 60 * 1000

/** Calls refresh on an interval while the tab is visible and nothing is being edited; returns a stop function. */
export function startAutoRefresh({ refresh, intervalMs = ORDERS_REFRESH_MS, isBusy = () => false, doc = document, win = window }) {
  const tick = () => {
    if (doc.visibilityState === 'hidden' || isBusy()) return
    refresh()
  }
  const timer = win.setInterval(tick, intervalMs)
  const onVisibility = () => { if (doc.visibilityState === 'visible') tick() }
  doc.addEventListener('visibilitychange', onVisibility)
  return () => {
    win.clearInterval(timer)
    doc.removeEventListener('visibilitychange', onVisibility)
  }
}
