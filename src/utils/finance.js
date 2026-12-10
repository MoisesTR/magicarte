// Shared finance primitives so the dashboard and the machine goals always agree
// on what "net" means and on which calendar day a payment belongs to.

import { getOrderChargeTotal, getPaymentSummary, isBillableOrder, summarizeReceivables } from './orderPayments.js'
export { COMMISSION_RATE } from './orderPayments.js'
export const TZ = 'America/Managua'

/** Today in Nicaragua as 'YYYY-MM-DD'. */
export function nicaraguaToday(now = new Date()) {
  return new Date(now).toLocaleDateString('en-CA', { timeZone: TZ })
}

/** 'YYYY-MM' of a calendar date or timestamp. Plain dates are already local days, so they are never shifted. */
export function nicaraguaMonth(value) {
  const text = String(value || '')
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text.slice(0, 7)
  return nicaraguaToday(text).slice(0, 7)
}

/** Date-only arithmetic, independent of the browser's timezone. */
export function addDays(date, days) {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * 86400000)
    .toISOString()
    .slice(0, 10)
}

/** Managua calendar week, inclusive Monday through Sunday. */
export function nicaraguaWeek(now = new Date()) {
  const today = nicaraguaToday(now)
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay()
  const weekStart = addDays(today, -((weekday + 6) % 7))
  const days = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
  return { today, weekStart, weekEnd: days[6], days }
}

/**
 * The Nicaragua calendar day ('YYYY-MM-DD') a payment belongs to.
 * `paid_at` is stored as a plain date, so it is returned untouched — parsing it
 * as a Date would land on UTC midnight and shift it a day back in Managua.
 */
export function nicaraguaDay(value) {
  const raw = String(value || '')
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  return nicaraguaToday(raw)
}

// Cash flow uses date-filtered receipts (including non-billable orders), not order debt.
export function summarisePayments(payments) {
  const { paid, paidCard, commission, net } = getPaymentSummary(payments, 0)
  return { paid, paidCard, commission, net }
}

const cents = (value) => Math.round(Number(value || 0) * 100)

/** Fixed córdobas per US dollar used across the admin. */
export const FIXED_EXCHANGE_RATE_TO_NIO = 36.6243

/** Córdobas for an amount entered in 'USD' or 'NIO', rounded to cents; NaN when invalid. */
export function amountInNio(value, currency = 'NIO') {
  if (value === '' || value === null || value === undefined) return NaN
  const amount = Number(value)
  if (!Number.isFinite(amount)) return NaN
  if (currency !== 'USD') return amount
  // Trim binary noise first so exact half-cents (250 × 36.6243 = 9156.075) round up.
  const converted = Number((amount * FIXED_EXCHANGE_RATE_TO_NIO).toPrecision(12))
  return Math.round(Number(`${converted}e2`)) / 100
}

/**
 * Portion of received payments that covered delivery. A payment carries one
 * amount for product and delivery together, so each payment is split in
 * proportion to its order's charge, never exceeding that order's delivery fee.
 */
export function deliveryShareOfPayments(payments = []) {
  let deliveryCents = 0
  for (const payment of payments) {
    const productCents = cents(payment.orders?.total_amount)
    const feeCents = cents(payment.orders?.delivery_fee)
    if (feeCents <= 0) continue
    const share = Math.round(cents(payment.amount) * feeCents / (productCents + feeCents))
    deliveryCents += Math.min(Math.max(share, 0), feeCents)
  }
  return deliveryCents / 100
}

/**
 * Billable, non-gift orders dated in a 'YYYY-MM' month: product and delivery
 * totals kept apart, paid and pending amounts of the full customer charge, and
 * the product-only paid and pending amounts (payments cover the product first).
 */
export function summarizeMonthOrders(orders = [], month) {
  const monthOrders = orders.filter(order =>
    !order.is_gift && isBillableOrder(order) && String(order.order_date || '').slice(0, 7) === month)
  const sumCents = (field) => monthOrders.reduce((sum, order) => sum + cents(order[field]), 0) / 100
  let productPaidCents = 0
  for (const order of monthOrders) {
    const { paid } = getPaymentSummary(order.order_payments, getOrderChargeTotal(order))
    productPaidCents += Math.min(cents(paid), cents(order.total_amount))
  }
  const productTotal = sumCents('total_amount')
  return {
    ...summarizeReceivables(monthOrders),
    productTotal,
    deliveryTotal: sumCents('delivery_fee'),
    productPaid: productPaidCents / 100,
    productPending: (cents(productTotal) - productPaidCents) / 100,
  }
}

/** Whole days from one 'YYYY-MM-DD' to another (b - a). */
export function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000)
}

/** Short day/month/year of a timestamp in Nicaragua time, regardless of the device time zone; '' when empty. */
export function nicaraguaDateLabel(timestamp) {
  if (!timestamp) return ''
  return new Date(timestamp).toLocaleDateString('es-NI', { timeZone: TZ })
}

/** Approximate whole-dollar reading of a córdoba amount at the fixed exchange rate. */
export function usdFromNIO(value) {
  const dollars = Math.round((Number(value) || 0) / FIXED_EXCHANGE_RATE_TO_NIO)
  return `≈ US$ ${new Intl.NumberFormat('en-US').format(dollars)}`
}

/** Córdobas with grouping and two decimal places only when cents are present. */
export function moneyNIO(value) {
  const amount = Number(Number(value || 0).toFixed(2)) || 0
  return `C$ ${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount)}`
}

/** Cash received in a month, grouped by the month each paid order was sold (newest first). */
export function cashBySaleMonth(payments = [], month) {
  const totals = new Map()
  for (const payment of payments) {
    if (nicaraguaMonth(payment.paid_at) !== month) continue
    const orderDate = payment.orders?.order_date
    const saleMonth = orderDate ? String(orderDate).slice(0, 7) : null
    totals.set(saleMonth, (totals.get(saleMonth) || 0) + cents(payment.amount))
  }
  return [...totals]
    .sort(([a], [b]) => (a === null) - (b === null) || String(b).localeCompare(String(a)))
    .map(([saleMonth, amount]) => ({ month: saleMonth, amount: amount / 100 }))
}

/** Money received this month that belongs to orders from other months, or null when there is none. */
export function earlierOrdersCash(rows = [], month) {
  const earlier = rows.filter(row => row.month !== month)
  if (!earlier.length) return null
  const amount = earlier.reduce((sum, row) => sum + cents(row.amount), 0) / 100
  return { amount, months: earlier.map(row => row.month) }
}

/** One row per calendar day of a 'YYYY-MM' month: the customer charge and count of the sales dated that day. */
export function dailySales(orders = [], month) {
  const [year, monthNumber] = month.split('-').map(Number)
  const length = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  const days = Array.from({ length }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, '0')}`
    return { date, day: index + 1, weekday: new Date(`${date}T12:00:00Z`).getUTCDay(), total: 0, count: 0 }
  })
  for (const order of orders) {
    if (order.is_gift || !isBillableOrder(order)) continue
    const date = String(order.order_date || '').slice(0, 10)
    if (date.slice(0, 7) !== month) continue
    const row = days[Number(date.slice(8)) - 1]
    if (!row) continue
    row.total = (cents(row.total) + cents(order.total_amount)) / 100
    row.count += 1
  }
  return days
}

/** The day with the most sales, or null when nothing was sold. */
export function salesPeak(days = []) {
  return days.reduce((best, day) => (day.total > (best?.total || 0) ? day : best), null)
}

/** Average sales of the days that sold something, rounded to whole córdobas. */
export function averageSalesDay(days = []) {
  const sold = days.filter(day => day.total > 0)
  if (!sold.length) return 0
  return Math.round(sold.reduce((sum, day) => sum + day.total, 0) / sold.length)
}

/** Full Spanish date for a 'YYYY-MM-DD', e.g. "martes 8 de diciembre de 2026"; '' when empty. */
export function longDateLabel(date) {
  if (!date) return ''
  return new Date(`${String(date).slice(0, 10)}T12:00:00Z`)
    .toLocaleDateString('es-NI', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .replace(',', '')
}
