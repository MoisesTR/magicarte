import { addDays } from './finance.js'
import { piecesForItem } from './productionPieces.js'
import { productionProgress } from './productionChecklist.js'

// Design approval for orders that need a custom design before production.
// Stored in the orders' existing follow_up_reason column (follow_up_date is
// cleared for design states), so other follow-up values are left untouched:
// only these design values are ever written or cleared.
export const DESIGN_STATES = ['design_todo', 'design_in_progress', 'design_approved']
const CLOSED_STATUSES = ['completed', 'canceled']
// Ready-to-deliver orders are already made, so the designs view leaves them out too.
const OUT_OF_DESIGNS_VIEW = [...CLOSED_STATUSES, 'ready']

export const designLabels = {
  design_todo: 'Diseño por hacer',
  design_in_progress: 'Diseño en progreso',
  design_approved: 'Diseño aprobado',
}

const badges = {
  design_todo: { icon: '🎨', className: 'bg-orange-100 text-orange-800', nextLabel: 'Empezar diseño' },
  design_in_progress: { icon: '✏️', className: 'bg-violet-100 text-violet-800', nextLabel: 'Marcar aprobado' },
  design_approved: { icon: '✅', className: 'bg-green-100 text-green-800', nextLabel: null },
}

// The sent step was dropped; an old sent design still waits for approval, so it reads as in progress.
const LEGACY_DESIGN_STATES = { design_sent: 'design_in_progress' }

export function designState(order) {
  const value = order?.follow_up_reason
  if (DESIGN_STATES.includes(value)) return value
  return LEGACY_DESIGN_STATES[value] || null
}

export function nextDesignState(state) {
  return { design_todo: 'design_in_progress', design_in_progress: 'design_approved' }[state] || null
}

/** Badge text, colors and quick action for an order card; null when the order has no design state. */
export function designBadge(order) {
  const state = designState(order)
  if (!state) return null
  const { icon, className, nextLabel } = badges[state]
  return { state, label: `${icon} ${designLabels[state]}`, className, nextLabel }
}

/** Columns to save for a design change; empty when nothing about the design changed. */
export function designPayload(previousOrder, nextState) {
  const previous = designState(previousOrder)
  const next = DESIGN_STATES.includes(nextState) ? nextState : null
  if (next === previous) return {}
  if (!next) return previous ? { follow_up_reason: null, follow_up_date: null } : {}
  return { follow_up_reason: next, follow_up_date: null }
}

/** Open orders still waiting on a design: to do and in progress. */
export function summarizeDesigns(orders = []) {
  const counts = { design_todo: 0, design_in_progress: 0 }
  for (const order of orders) {
    if (CLOSED_STATUSES.includes(order.status)) continue
    const state = designState(order)
    if (state in counts) counts[state] += 1
  }
  return counts
}

export function matchesDesignFilter(order, filter) {
  return !filter || filter === 'all' || designState(order) === filter
}

/** Current stored design columns, to put back if a quick change fails to save. */
export function designSnapshot(order) {
  return { follow_up_reason: order?.follow_up_reason ?? null, follow_up_date: order?.follow_up_date ?? null }
}

const BATCHES = [
  ['today', 'Para hoy'],
  ['tomorrow', 'Para mañana'],
  ['later', 'Próximos días'],
  ['undated', 'Sin fecha de entrega'],
]

function batchKey(date, today) {
  if (!date) return 'undated'
  if (date <= today) return 'today'
  return date === addDays(today, 1) ? 'tomorrow' : 'later'
}

const urgentFirst = order => (order.priority === 'urgent' ? 0 : 1)
const byUrgencyThenDelivery = (a, b) =>
  urgentFirst(a) - urgentFirst(b) ||
  (a.estimated_delivery_date || '').localeCompare(b.estimated_delivery_date || '') || (a.order_number || 0) - (b.order_number || 0)

/** Pieces an order needs, counting every unit of a presentation. */
export function designPieces(order) {
  return (order?.order_items || []).reduce((sum, item) => sum + piecesForItem(item), 0)
}

/** Open orders with a design state, grouped by delivery day (overdue counts as today), urgent first, with the pieces each batch needs. */
export function designBatches(orders = [], today) {
  const grouped = Object.fromEntries(BATCHES.map(([key]) => [key, []]))
  let approved = 0
  for (const order of orders) {
    if (OUT_OF_DESIGNS_VIEW.includes(order.status)) continue
    const state = designState(order)
    if (!state) continue
    if (state === 'design_approved') approved += 1
    grouped[batchKey(order.estimated_delivery_date, today)].push(order)
  }
  return {
    batches: BATCHES.map(([key, label]) => ({
      key,
      label,
      orders: grouped[key].sort(byUrgencyThenDelivery),
      pieces: grouped[key].reduce((sum, order) => sum + designPieces(order), 0),
      piecesDone: grouped[key].reduce((sum, order) => sum + productionProgress(order).done, 0),
    })),
    approved,
  }
}

/** Orders, pieces and pieces already made per design state, over open orders. */
export function designTotals(orders = []) {
  const totals = Object.fromEntries(DESIGN_STATES.map(state => [state, { orders: 0, pieces: 0, piecesDone: 0 }]))
  for (const order of orders) {
    const state = designState(order)
    if (!state || OUT_OF_DESIGNS_VIEW.includes(order.status)) continue
    totals[state].orders += 1
    totals[state].pieces += designPieces(order)
    totals[state].piecesDone += productionProgress(order).done
  }
  return totals
}
