// The machine batch: the pieces picked for the next print run, kept on this
// device only. Done marks live in the saved production checklist, so a piece
// leaves the batch on its own once it is marked done.
import { buildPieces, productionProgress } from './productionChecklist.js'

const CLOSED_STATUSES = ['ready', 'completed', 'canceled']
const byPosition = (a, b) => (a.position ?? 0) - (b.position ?? 0)

/** Piece ids saved for the batch; anything unreadable starts an empty batch. */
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

export function withPieces(ids, pieceIds) {
  return [...ids, ...pieceIds.filter(id => !ids.includes(id))]
}

export function withoutPieces(ids, pieceIds) {
  return ids.filter(id => !pieceIds.includes(id))
}

/** Pieces of an order not marked done yet. */
export function piecesLeft(order) {
  const { done, total } = productionProgress(order)
  return Math.max(total - done, 0)
}

/** Checklist pieces still to make, in list order; none before the list exists. */
export function missingPieces(order) {
  return (order?.order_production_pieces || []).filter(piece => !piece.done).sort(byPosition)
}

/** Batch pieces grouped by order (in the order they were added), without done, ready, closed or unknown pieces. */
export function activePrintBatch(ids = [], orders = []) {
  const owners = new Map()
  for (const order of orders) {
    if (CLOSED_STATUSES.includes(order.status)) continue
    for (const piece of missingPieces(order)) owners.set(String(piece.id), { order, piece })
  }
  const groups = new Map()
  const kept = []
  for (const id of ids) {
    const owner = owners.get(id)
    if (!owner) continue
    kept.push(id)
    if (!groups.has(owner.order.id)) groups.set(owner.order.id, { order: owner.order, pieces: [] })
    groups.get(owner.order.id).pieces.push(owner.piece)
  }
  for (const group of groups.values()) group.pieces.sort(byPosition)
  return { ids: kept, groups: [...groups.values()], pieces: kept.length }
}

/** Every missing piece of an order joins the batch, creating the order's piece list first when it has none. */
export async function addOrderToBatch({ order, ids, businessId, createPieces }) {
  let pieces = order.order_production_pieces || []
  let created = null
  if (!pieces.length) {
    const { data, error } = await createPieces(order.id, buildPieces(order), businessId)
    if (error) return { error }
    pieces = created = data || []
  }
  return { ids: withPieces(ids, pieces.filter(piece => !piece.done).map(piece => String(piece.id))), created }
}

/** Orders with saved piece rows merged into their checklists; other orders are kept as they are. */
export function mergePieceRows(orders, rows) {
  const saved = new Map(rows.map(row => [String(row.id), row]))
  return orders.map(order => {
    const pieces = order.order_production_pieces || []
    if (!pieces.some(piece => saved.has(String(piece.id)))) return order
    return { ...order, order_production_pieces: pieces.map(piece => ({ ...piece, ...saved.get(String(piece.id)) })) }
  })
}
