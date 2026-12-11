// Data-access layer for each order's production checklist (one row per piece to make).

import { supabase } from '../config/supabaseClient'
import { TABLE } from '../utils/constants'

const PIECE_COLUMNS = 'id, order_id, product_id, product_name, label, position, done, done_at'

const rowsFor = (orderId, pieces, businessId) => pieces.map(piece => ({
  order_id: orderId,
  business_id: businessId,
  product_id: piece.product_id || null,
  product_name: piece.product_name || null,
  label: piece.label,
  position: piece.position,
  done: Boolean(piece.done),
  done_at: piece.done ? piece.done_at || new Date().toISOString() : null,
}))

/** Save a new checklist for an order. Returns the stored pieces. */
export function createProductionPieces(orderId, pieces, businessId) {
  return supabase.from(TABLE.ORDER_PRODUCTION_PIECES).insert(rowsFor(orderId, pieces, businessId)).select(PIECE_COLUMNS)
}

/** Replace an order's checklist after the order changed. Returns the stored pieces. */
export async function replaceProductionPieces(orderId, pieces, businessId) {
  const removed = await supabase.from(TABLE.ORDER_PRODUCTION_PIECES).delete().eq('order_id', orderId).eq('business_id', businessId)
  if (removed.error) return removed
  return createProductionPieces(orderId, pieces, businessId)
}

/** Mark a piece done or pending, or rename it. Returns the stored piece. */
export function updateProductionPiece(id, fields, businessId) {
  return supabase.from(TABLE.ORDER_PRODUCTION_PIECES).update(fields).eq('id', id).eq('business_id', businessId).select(PIECE_COLUMNS).single()
}

/** Mark several pieces done at once, e.g. a printed machine batch. Returns the stored pieces. */
export function markProductionPiecesDone(ids, businessId, doneAt = new Date().toISOString()) {
  return supabase.from(TABLE.ORDER_PRODUCTION_PIECES).update({ done: true, done_at: doneAt }).in('id', ids).eq('business_id', businessId).select(PIECE_COLUMNS)
}
