// The delivery calendar: every order on the day it is due, colored by where it stands.
import { addDays } from './finance.js'
import { productionProgress } from './productionChecklist.js'

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

/** Orders a day shows before folding the rest into "+N más". */
export const MAX_DAY_CHIPS = 4

/** What each color means, in legend order. */
export const CALENDAR_TONES = {
  pending: { label: 'Pendiente', dot: 'bg-yellow-400', chip: 'bg-yellow-50 text-yellow-900 hover:bg-yellow-100' },
  confirmed: { label: 'Confirmado', dot: 'bg-blue-500', chip: 'bg-blue-50 text-blue-900 hover:bg-blue-100' },
  in_progress: { label: 'En proceso', dot: 'bg-purple-500', chip: 'bg-purple-50 text-purple-900 hover:bg-purple-100' },
  ready: { label: 'Listo', dot: 'bg-teal-500', chip: 'bg-teal-50 text-teal-900 hover:bg-teal-100' },
  late: { label: 'Atrasado', dot: 'bg-red-600', chip: 'bg-red-50 text-red-900 hover:bg-red-100' },
  completed: { label: 'Entregado', dot: 'bg-gray-400', chip: 'bg-gray-50 text-gray-500 hover:bg-gray-100' },
}

/** An order's delivery date as 'YYYY-MM-DD', or '' without one. */
export const deliveryDay = order => String(order?.estimated_delivery_date || '').slice(0, 10)

/** Weeks (Monday to Sunday) of 'YYYY-MM' dates covering the whole month. */
export function monthGrid(month) {
  const first = `${month}-01`
  const mondayOffset = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7
  const weeks = []
  let day = addDays(first, -mondayOffset)
  while (weeks.length === 0 || day.slice(0, 7) === month) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(day, index)))
    day = addDays(day, 7)
  }
  return weeks
}

export function shiftMonth(month, delta) {
  const [year, index] = month.split('-').map(Number)
  const total = year * 12 + (index - 1) + delta
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

/** The Monday that starts the week of a 'YYYY-MM-DD' date. */
export function weekStartOf(day) {
  return addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7))
}

/** The 7 dates of a week, Monday to Sunday. */
export function weekDays(start) {
  return Array.from({ length: 7 }, (_, index) => addDays(start, index))
}

/** "14 – 20 de diciembre de 2026", naming months and years only where the week crosses them. */
export function weekLabel(start) {
  const end = addDays(start, 6)
  const parts = day => ({ day: Number(day.slice(8)), month: MONTHS[Number(day.slice(5, 7)) - 1].toLowerCase(), year: day.slice(0, 4) })
  const a = parts(start)
  const b = parts(end)
  if (a.year !== b.year) return `${a.day} de ${a.month} de ${a.year} – ${b.day} de ${b.month} de ${b.year}`
  if (a.month !== b.month) return `${a.day} de ${a.month} – ${b.day} de ${b.month} de ${b.year}`
  return `${a.day} – ${b.day} de ${b.month} de ${b.year}`
}

/** "Diciembre 2026". */
export function monthLabel(month) {
  const [year, index] = month.split('-').map(Number)
  return `${MONTHS[index - 1]} ${year}`
}

/** Where an order stands for the calendar; overdue ones are late until delivered; null when canceled. */
export function calendarTone(order, today) {
  if (order.status === 'canceled') return null
  if (order.status === 'completed') return 'completed'
  if (deliveryDay(order) < today) return 'late'
  return ['confirmed', 'in_progress', 'ready'].includes(order.status) ? order.status : 'pending'
}

/** Saved hidden states; anything unreadable or unknown is dropped. */
export function parseHiddenTones(text) {
  try {
    const saved = JSON.parse(text)
    return Array.isArray(saved) ? saved.filter(tone => typeof tone === 'string' && tone in CALENDAR_TONES) : []
  } catch {
    return []
  }
}

/** Orders by delivery day, urgent first then by number; canceled, undated and hidden-state orders left out. */
export function ordersByDay(orders = [], today, hiddenTones = []) {
  const days = new Map()
  const sorted = [...orders].sort((a, b) =>
    (b.priority === 'urgent') - (a.priority === 'urgent') || (a.order_number || 0) - (b.order_number || 0))
  for (const order of sorted) {
    const day = deliveryDay(order)
    const tone = day && calendarTone(order, today)
    if (!tone || hiddenTones.includes(tone)) continue
    if (!days.has(day)) days.set(day, [])
    days.get(day).push({ order, tone })
  }
  return days
}

/** Pieces of a day's open orders: made so far and still to make; ready orders count as made. Null without open orders. */
export function daySummary(entries = []) {
  const open = entries.filter(entry => entry.tone !== 'completed')
  if (!open.length) return null
  let pieces = 0
  let done = 0
  for (const { order } of open) {
    const progress = productionProgress(order)
    pieces += progress.total
    done += order.status === 'ready' ? progress.total : progress.done
  }
  return { orders: open.length, pieces, done, left: pieces - done }
}
