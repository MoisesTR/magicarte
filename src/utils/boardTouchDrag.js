// Touch drag for the orders board. Native HTML5 drag and drop never fires for
// fingers, so a long press arms the drag and keeps ordinary swipes scrolling.

const LONG_PRESS_MS = 350
const MOVE_TOLERANCE_PX = 8
const EDGE_PX = 70
const MAX_SCROLL_STEP_PX = 18

/** Board status of the column containing an element, or null outside the board. */
export function dropStatusFromElement(element) {
  return element?.closest?.('[data-board-status]')?.dataset?.boardStatus || null
}

/** Pixels to scroll per frame while a finger rests near the top or bottom edge. */
export function autoScrollDelta(y, viewportHeight, edge = EDGE_PX, maxStep = MAX_SCROLL_STEP_PX) {
  if (y < edge) return -Math.ceil(((edge - Math.max(y, 0)) / edge) * maxStep)
  if (y > viewportHeight - edge) return Math.ceil(((Math.min(y, viewportHeight) - (viewportHeight - edge)) / edge) * maxStep)
  return 0
}

/**
 * Framework-free gesture state: start → (long press) active → move* → end.
 * move/end return true while a drag owns the gesture so callers can block
 * scrolling and the click that follows the release.
 */
export function createTouchDragController({
  delay = LONG_PRESS_MS,
  tolerance = MOVE_TOLERANCE_PX,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  statusAt,
  onStart = () => {},
  onMove = () => {},
  onDrop = () => {},
  onEnd = () => {},
}) {
  let pending = null
  let active = null

  const clearPending = () => {
    if (pending) clearTimer(pending.timer)
    pending = null
  }

  const finish = () => {
    active = null
    onEnd()
  }

  return {
    isActive: () => active !== null,
    start(id, point) {
      clearPending()
      if (active) finish()
      const timer = setTimer(() => {
        if (!pending) return
        active = { id: pending.id }
        const origin = pending.origin
        pending = null
        onStart(active.id, origin)
      }, delay)
      pending = { id, origin: point, timer }
    },
    move(point) {
      if (active) {
        onMove(point, statusAt(point))
        return true
      }
      if (pending && Math.hypot(point.x - pending.origin.x, point.y - pending.origin.y) > tolerance) clearPending()
      return false
    },
    end(point) {
      clearPending()
      if (!active) return false
      const status = statusAt(point)
      if (status) onDrop(active.id, status)
      finish()
      return true
    },
    cancel() {
      clearPending()
      if (active) finish()
    },
  }
}
