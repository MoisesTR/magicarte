// Design approval for orders that need a custom design before production.
// Stored in the orders' existing follow-up columns (follow_up_reason holds the
// state, follow_up_date holds the day the design was sent), so no schema change
// is needed. Only these values are ever written or cleared; any other value in
// those columns is left untouched.
import { daysBetween } from './finance.js'

export const DESIGN_STATES = ['design_todo', 'design_in_progress', 'design_sent', 'design_approved']
const LATE_AFTER_DAYS = 2
const CLOSED_STATUSES = ['completed', 'canceled']

export const designLabels = {
  design_todo: 'Diseño por hacer',
  design_in_progress: 'Diseño en progreso',
  design_sent: 'Diseño enviado',
  design_approved: 'Diseño aprobado',
}

export function designState(order) {
  return DESIGN_STATES.includes(order?.follow_up_reason) ? order.follow_up_reason : null
}

export function nextDesignState(state) {
  return { design_todo: 'design_in_progress', design_in_progress: 'design_sent', design_sent: 'design_approved' }[state] || null
}

function sentDays(order, today) {
  return order.follow_up_date ? Math.max(0, daysBetween(order.follow_up_date, today)) : 0
}

/** Badge text, colors and quick action for an order card; null when the order has no design state. */
export function designBadge(order, today) {
  const state = designState(order)
  if (!state) return null
  const next = nextDesignState(state)
  const nextLabel = { design_in_progress: 'Empezar diseño', design_sent: 'Marcar enviado', design_approved: 'Marcar aprobado' }[next] || null
  if (state === 'design_todo') return { state, label: `🎨 ${designLabels.design_todo}`, className: 'bg-orange-100 text-orange-800', overdue: false, nextLabel }
  if (state === 'design_in_progress') return { state, label: `✏️ ${designLabels.design_in_progress}`, className: 'bg-violet-100 text-violet-800', overdue: false, nextLabel }
  if (state === 'design_approved') return { state, label: `✅ ${designLabels.design_approved}`, className: 'bg-green-100 text-green-800', overdue: false, nextLabel }
  const days = sentDays(order, today)
  const overdue = days >= LATE_AFTER_DAYS
  const when = days === 0 ? 'hoy' : `hace ${days} día${days === 1 ? '' : 's'}`
  return {
    state,
    label: `📤 ${designLabels.design_sent} ${when}`,
    className: overdue ? 'bg-red-100 text-red-800' : 'bg-sky-100 text-sky-800',
    overdue,
    nextLabel,
  }
}

/** Columns to save for a design change; empty when nothing about the design changed. */
export function designPayload(previousOrder, nextState, today) {
  const previous = designState(previousOrder)
  const next = DESIGN_STATES.includes(nextState) ? nextState : null
  if (next === previous) return {}
  if (!next) return previous ? { follow_up_reason: null, follow_up_date: null } : {}
  return { follow_up_reason: next, follow_up_date: next === 'design_sent' ? today : null }
}

/** Open orders waiting on a design: to do, in progress, sent, and sent too long ago. */
export function summarizeDesigns(orders = [], today) {
  const counts = { design_todo: 0, design_in_progress: 0, design_sent: 0, overdue: 0 }
  for (const order of orders) {
    if (CLOSED_STATUSES.includes(order.status)) continue
    const state = designState(order)
    if (state === 'design_todo') counts.design_todo += 1
    if (state === 'design_in_progress') counts.design_in_progress += 1
    if (state === 'design_sent') {
      counts.design_sent += 1
      if (designBadge(order, today).overdue) counts.overdue += 1
    }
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
