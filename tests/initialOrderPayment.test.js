import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { initialOrderPayment } from '../src/utils/orderPayments.js'

const form = { amount: '500', method: 'transferencia', paid_at: '2026-12-01', note: '  anticipo  ' }

test('a new order payment becomes a row for the saved order', () => {
  assert.deepEqual(initialOrderPayment(form, 'order-1', '2026-12-02'), {
    order_id: 'order-1', amount: 500, method: 'transferencia', paid_at: '2026-12-01', note: 'anticipo',
  })
})

test('an empty or zero amount records no payment', () => {
  for (const amount of ['', '0', '-20', 'abc', null]) {
    assert.equal(initialOrderPayment({ ...form, amount }, 'order-1', '2026-12-02'), null)
  }
})

test('missing date falls back to today and a blank note is stored as null', () => {
  const row = initialOrderPayment({ ...form, paid_at: '', note: '   ' }, 'order-1', '2026-12-02')
  assert.equal(row.paid_at, '2026-12-02')
  assert.equal(row.note, null)
})

test('the new order form offers payment fields and records them when the order is created', async () => {
  const page = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(page, /Guarde el pedido para registrar pagos/)
  assert.match(page, /initialOrderPayment\(paymentForm, orderId, nicaraguaToday\(\)\)/)
  assert.match(page, /Pedido creado, pero no se pudo registrar el pago/)
})
