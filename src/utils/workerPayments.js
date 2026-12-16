// Daily pay to helpers: grouped per person and month for Finanzas.

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

const cleanName = name => String(name || '').trim().replace(/\s+/g, ' ')
const sameName = name => cleanName(name).toLocaleLowerCase('es')

/** "15 de diciembre" for a 'YYYY-MM-DD' day. */
export const shortDay = day => `${Number(day.slice(8, 10))} de ${MONTHS[Number(day.slice(5, 7)) - 1]}`

/** "diciembre 2026" for a 'YYYY-MM' month. */
export const monthName = month => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`

/** The month's payments (newest first), their total, and what each person got, biggest first. */
export function workerMonthSummary(payments, month) {
  const inMonth = payments.filter(payment => String(payment.paid_on).slice(0, 7) === month)
  const workers = new Map()
  let cents = 0
  for (const payment of inMonth) {
    const amount = Math.round(Number(payment.amount) * 100)
    cents += amount
    const key = sameName(payment.worker_name)
    const worker = workers.get(key) || { name: cleanName(payment.worker_name), cents: 0, count: 0 }
    worker.cents += amount
    worker.count += 1
    workers.set(key, worker)
  }
  return {
    total: cents / 100,
    payments: inMonth,
    workers: [...workers.values()]
      .sort((a, b) => b.cents - a.cents)
      .map(({ name, cents: amount, count }) => ({ name, amount: amount / 100, count })),
  }
}

/** Names already paid, most recent first and once each, to offer while typing. */
export function workerNames(payments) {
  const seen = new Map()
  for (const payment of payments) {
    const key = sameName(payment.worker_name)
    if (key && !seen.has(key)) seen.set(key, cleanName(payment.worker_name))
  }
  return [...seen.values()]
}

/** The cash that came in minus what was paid to staff, without floating point drift. */
export const cashLeft = (cashIn, staffPaid) => (Math.round(Number(cashIn) * 100) - Math.round(Number(staffPaid) * 100)) / 100

/** Why a typed payment cannot be saved, or null. */
export function workerPaymentError(form) {
  if (!cleanName(form.worker_name)) return 'Escriba el nombre de la persona.'
  if (!(Number(form.amount) > 0)) return 'Escriba un monto mayor que cero.'
  return null
}

export { cleanName as cleanWorkerName }
