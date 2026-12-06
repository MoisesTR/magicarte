// Per-order production checklist: one row per piece to make, built from what an
// order already stores (each item's quantity and free-text description).
import { piecesForItem } from './productionPieces.js'

const MAX_NAME_WORDS = 3

// A name starts with a capital letter and stays short once its "(note)" is set aside.
function isName(part) {
  const base = part.replace(/\([^)]*\)/g, '').trim()
  return /^\p{Lu}/u.test(base) && base.length <= 40 && base.split(/\s+/).length <= MAX_NAME_WORDS
}

/**
 * Names listed in a description ("Nombres: Max, Kira y Toby."), one per piece.
 * Reads the first sentence after the last colon (or the first sentence when
 * there is none) and returns nothing unless it lists exactly `count` names.
 */
export function namesFromDescription(text, count) {
  if (!text || !(count > 0)) return []
  let segment = String(text)
  const colon = segment.lastIndexOf(':')
  if (colon >= 0) segment = segment.slice(colon + 1)
  segment = segment.split(/\.(?:\s|$)/)[0]
  const names = segment
    .split(',')
    .flatMap(part => part.split(/\s+[ye]\s+/))
    .map(part => part.trim().replace(/\.$/, '').trim())
    .filter(part => part && isName(part))
  return names.length === count ? names : []
}

/** One piece per unit to produce, in item order, named from the description when it lists them. */
export function buildPieces(order) {
  const pieces = []
  for (const item of order?.order_items || []) {
    const count = piecesForItem(item)
    if (!count) continue
    const productName = item.product_name?.trim() || 'Producto'
    const names = count > 1 ? namesFromDescription(item.product_description, count) : []
    for (let index = 0; index < count; index += 1) {
      pieces.push({
        product_id: item.product_id || null,
        product_name: productName,
        label: names[index] || (count === 1 ? productName : `${productName} · ${index + 1} de ${count}`),
        position: pieces.length,
      })
    }
  }
  return pieces
}

/** A fresh list for an edited order that keeps the done marks of pieces with the same name. */
export function rebuildPieces(order, previous = []) {
  const doneByLabel = new Map()
  for (const piece of previous) {
    if (!piece.done) continue
    const list = doneByLabel.get(piece.label) || []
    list.push(piece)
    doneByLabel.set(piece.label, list)
  }
  return buildPieces(order).map(piece => {
    const match = doneByLabel.get(piece.label)?.shift()
    return { ...piece, done: Boolean(match), done_at: match?.done_at || null }
  })
}

/** Finished pieces over the list, or over the pieces to make before a list exists. */
export function productionProgress(order) {
  const pieces = order?.order_production_pieces || []
  if (pieces.length) return { done: pieces.filter(piece => piece.done).length, total: pieces.length, started: true }
  const total = (order?.order_items || []).reduce((sum, item) => sum + piecesForItem(item), 0)
  return { done: 0, total, started: false }
}
