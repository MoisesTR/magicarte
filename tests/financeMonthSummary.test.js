import test from 'node:test'
import assert from 'node:assert/strict'
import { deliveryShareOfPayments, summarizeMonthOrders } from '../src/utils/finance.js'

test('delivery share allocates each payment proportionally to its order charge', () => {
  const payments = [
    // Order charge 500 + 80 = 580, fully paid in one payment: 80 is delivery.
    { amount: 580, orders: { total_amount: 500, delivery_fee: 80 } },
    // Half of a 200 + 50 order paid: half of the delivery (25) is attributed.
    { amount: 125, orders: { total_amount: 200, delivery_fee: 50 } },
    // Order without delivery contributes nothing.
    { amount: 300, orders: { total_amount: 300, delivery_fee: null } },
  ]
  assert.equal(deliveryShareOfPayments(payments), 105)
})

test('delivery share never exceeds the order delivery fee on overpayment and tolerates missing orders', () => {
  assert.equal(deliveryShareOfPayments([{ amount: 700, orders: { total_amount: 500, delivery_fee: 80 } }]), 80)
  assert.equal(deliveryShareOfPayments([{ amount: 100 }, { amount: 50, orders: { total_amount: 0, delivery_fee: 0 } }]), 0)
  assert.equal(deliveryShareOfPayments([]), 0)
  assert.equal(deliveryShareOfPayments(), 0)
})

test('delivery-only order attributes the whole payment to delivery', () => {
  assert.equal(deliveryShareOfPayments([{ amount: 60, orders: { total_amount: 0, delivery_fee: 60 } }]), 60)
})

test('month orders summary covers billable non-gift orders dated in the month', () => {
  const orders = [
    { status: 'completed', order_date: '2026-11-03', total_amount: 500, delivery_fee: 80, order_payments: [{ amount: 580 }] },
    { status: 'confirmed', order_date: '2026-11-20', total_amount: 300, order_payments: [{ amount: 100 }] },
    { status: 'pending', order_date: '2026-11-21', total_amount: 200, delivery_fee: 50, order_payments: [] },
    { status: 'completed', order_date: '2026-10-31', total_amount: 999, order_payments: [] },
    { status: 'pending', order_date: '2026-11-05', is_gift: true, total_amount: 400, order_payments: [] },
    { status: 'canceled', order_date: '2026-11-06', total_amount: 400, order_payments: [] },
    { status: 'pending', order_date: null, total_amount: 400, order_payments: [] },
  ]
  assert.deepEqual(summarizeMonthOrders(orders, '2026-11'), {
    totalCharged: 1130,
    totalPaid: 680,
    pending: 450,
    count: 3,
    productTotal: 1000,
    deliveryTotal: 130,
    productPaid: 600,
    productPending: 400,
  })
})

test('month orders summary is empty for a month without orders', () => {
  assert.deepEqual(summarizeMonthOrders([], '2026-12'), {
    totalCharged: 0, totalPaid: 0, pending: 0, count: 0, productTotal: 0, deliveryTotal: 0, productPaid: 0, productPending: 0,
  })
})

test('month product and delivery totals keep cents exact', () => {
  const orders = [
    { status: 'completed', order_date: '2026-11-01', total_amount: 0.1, delivery_fee: 0.1, order_payments: [] },
    { status: 'completed', order_date: '2026-11-02', total_amount: 0.2, delivery_fee: 0.2, order_payments: [] },
  ]
  const { productTotal, deliveryTotal } = summarizeMonthOrders(orders, '2026-11')
  assert.equal(productTotal, 0.3)
  assert.equal(deliveryTotal, 0.3)
})

test('payments cover the product before the delivery fee', () => {
  const orders = [
    { status: 'confirmed', order_date: '2026-12-01', total_amount: 500, delivery_fee: 100, order_payments: [{ amount: 550 }] },
    { status: 'confirmed', order_date: '2026-12-02', total_amount: 0.3, delivery_fee: 0.1, order_payments: [{ amount: 0.1 }, { amount: 0.1 }] },
  ]
  const { productTotal, productPaid, productPending } = summarizeMonthOrders(orders, '2026-12')
  assert.equal(productTotal, 500.3)
  assert.equal(productPaid, 500.2)
  assert.equal(productPending, 0.1)
})
