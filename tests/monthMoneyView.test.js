import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { cashBySaleMonth } from '../src/utils/finance.js'

const pay = (amount, paid_at, order_date) => ({ amount, paid_at, orders: order_date === undefined ? null : { order_date } })

test('money received in a month is split by the month each order was sold', () => {
  const payments = [
    pay(1050, '2026-12-01', '2026-11-20'),
    pay(320, '2026-12-01', '2026-11-27'),
    pay('360', '2026-12-01', '2026-12-01'),
    pay(999, '2026-11-30', '2026-11-30'),
  ]
  assert.deepEqual(cashBySaleMonth(payments, '2026-12'), [
    { month: '2026-12', amount: 360 },
    { month: '2026-11', amount: 1370 },
  ])
})

test('payments whose order has no date are kept apart instead of dropped', () => {
  assert.deepEqual(cashBySaleMonth([pay(100, '2026-12-02', null), pay(50, '2026-12-02')], '2026-12'), [
    { month: null, amount: 150 },
  ])
})

test('cent amounts add up without floating point drift', () => {
  const rows = cashBySaleMonth([pay(0.1, '2026-12-02', '2026-12-01'), pay(0.2, '2026-12-02', '2026-12-01')], '2026-12')
  assert.deepEqual(rows, [{ month: '2026-12', amount: 0.3 }])
})

test('payments carry their order date so cash can be traced to the sale month', async () => {
  const data = await readFile(new URL('../src/data/payments.js', import.meta.url), 'utf8')
  assert.match(data, /orders\([^)]*order_date/)
})

test('Finances shows cash received, sales and what is owed under plain names', async () => {
  const page = await readFile(new URL('../src/pages/Finances.jsx', import.meta.url), 'utf8')
  for (const label of ['Dinero que entró en', 'Ventas de', 'Falta cobrar', 'Te deben en total']) assert.match(page, new RegExp(label))
  for (const old of ['Ingresos brutos', 'Pendiente de pagar', 'Resumen del mes']) assert.doesNotMatch(page, new RegExp(old))
})

test('the month summary does not break out delivery', async () => {
  const page = await readFile(new URL('../src/pages/Finances.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(page, /de delivery/)
})

test('money from older orders is summed into one note; same-month money is not repeated', async () => {
  const { earlierOrdersCash } = await import('../src/utils/finance.js')
  const rows = [{ month: '2026-12', amount: 3735 }, { month: '2026-11', amount: 3080 }]
  assert.deepEqual(earlierOrdersCash(rows, '2026-12'), { amount: 3080, months: ['2026-11'] })
  assert.deepEqual(earlierOrdersCash([...rows, { month: '2026-10', amount: 100 }, { month: null, amount: 50 }], '2026-12'), { amount: 3230, months: ['2026-11', '2026-10', null] })
  assert.equal(earlierOrdersCash([{ month: '2026-12', amount: 360 }], '2026-12'), null)
  assert.equal(earlierOrdersCash([], '2026-12'), null)
})

test('the cash card shows one line about older orders instead of repeating what sales already shows', async () => {
  const page = await readFile(new URL('../src/pages/Finances.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(page, /De ventas de \$\{/)
  assert.match(page, /earlierOrdersCash\(/)
  assert.match(page, /Incluye /)
  assert.match(page, /saldos de pedidos de/)
})

test('the month sales card leaves delivery out of sales, collected and owed', async () => {
  const page = await readFile(new URL('../src/pages/Finances.jsx', import.meta.url), 'utf8')
  for (const field of ['productTotal', 'productPaid', 'productPending']) assert.match(page, new RegExp(`monthOrders\\.${field}`))
  assert.doesNotMatch(page, /monthOrders\.(totalCharged|totalPaid|pending)\b/)
  assert.match(page, /sin el delivery/)
})
