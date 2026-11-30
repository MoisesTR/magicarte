// Status changes are shown immediately and saved in the background; the list
// is never refetched, so the board keeps its place instead of flashing a loader.

/** Fields saved for a status change; only completion records a timestamp. */
export function statusUpdateFields(status, now = new Date()) {
  return status === 'completed' ? { status, completed_at: now.toISOString() } : { status }
}

/** New orders list with one order's fields replaced. */
export function patchOrder(orders, id, fields) {
  return orders.map(order => (order.id === id ? { ...order, ...fields } : order))
}

/** Undo a failed status save unless the order has since been moved again. */
export function revertOrderStatus(orders, id, attemptedStatus, previous) {
  const current = orders.find(order => order.id === id)
  if (!current || current.status !== attemptedStatus) return orders
  return patchOrder(orders, id, { status: previous.status, completed_at: previous.completed_at ?? null })
}
