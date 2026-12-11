// The machine batch: orders picked for the next print run, kept on this device
// only. Finished pieces come from the saved production checklist, so an order
// leaves the batch on its own once every piece is marked done.
import { productionProgress } from './productionChecklist.js'

const CLOSED_STATUSES = ['completed', 'canceled']

/** Ids saved for the batch; anything unreadable starts an empty batch. */
export function parsePrintBatch(text) {
  try {
    const ids = JSON.parse(text)
    return Array.isArray(ids) ? ids.filter(id => id != null).map(String) : []
  } catch {
    return []
  }
}

export function togglePrintBatch(ids, id) {
  return ids.includes(id) ? ids.filter(other => other !== id) : [...ids, id]
}

/** Pieces of an order not marked done yet. */
export function piecesLeft(order) {
  const { done, total } = productionProgress(order)
  return Math.max(total - done, 0)
}

/** Batch orders in the order they were added, without finished, closed or missing ones. */
export function activePrintBatch(ids = [], orders = []) {
  const byId = new Map(orders.map(order => [String(order.id), order]))
  const batchOrders = ids
    .map(id => byId.get(id))
    .filter(order => order && !CLOSED_STATUSES.includes(order.status) && piecesLeft(order) > 0)
  return {
    ids: batchOrders.map(order => String(order.id)),
    orders: batchOrders,
    pieces: batchOrders.reduce((sum, order) => sum + piecesLeft(order), 0),
  }
}
