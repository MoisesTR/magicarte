import { daysBetween } from './finance.js'

const NO_COUNTDOWN = ['completed', 'canceled']

/** How far a delivery date is from today, with the chip colors; null without a date or once delivered or canceled. */
export function deliveryCountdown(date, today, status) {
  if (!date || NO_COUNTDOWN.includes(status)) return null
  const days = daysBetween(today, date)
  if (days < 0) return { text: `Vencido (${-days}d)`, className: 'bg-red-700 text-white' }
  if (days === 0) return { text: 'Hoy', className: 'bg-red-600 text-white' }
  if (days === 1) return { text: 'Mañana', className: 'bg-orange-600 text-white' }
  if (days <= 3) return { text: `${days} días`, className: 'bg-amber-500 text-white' }
  if (days <= 7) return { text: `${days} días`, className: 'bg-sky-100 text-sky-800 border border-sky-300' }
  return { text: `${days} días`, className: 'bg-emerald-100 text-emerald-800 border border-emerald-300' }
}
