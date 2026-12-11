import test from 'node:test'
import assert from 'node:assert/strict'
import { designBatches, designTotals } from '../src/utils/orderDesign.js'

const today = '2026-12-10'
const order = (order_number, follow_up_reason, estimated_delivery_date, status = 'confirmed') =>
  ({ id: String(order_number), order_number, status, follow_up_reason, estimated_delivery_date })

const numbers = (batch) => batch.orders.map(o => o.order_number)

test('pending designs are grouped into today, tomorrow, later and undated batches', () => {
  const { batches } = designBatches([
    order(1, 'design_todo', '2026-12-10'),
    order(2, 'design_in_progress', '2026-12-11'),
    order(3, 'design_todo', '2026-12-15'),
    order(4, 'design_todo', null),
  ], today)
  assert.deepEqual(batches.map(b => b.key), ['today', 'tomorrow', 'later', 'undated'])
  assert.deepEqual(batches.map(b => b.label), ['Para hoy', 'Para mañana', 'Próximos días', 'Sin fecha de entrega'])
  assert.deepEqual(batches.map(numbers), [[1], [2], [3], [4]])
})

test('overdue designs join the today batch, earliest delivery first', () => {
  const { batches } = designBatches([
    order(5, 'design_todo', '2026-12-10'),
    order(6, 'design_todo', '2026-12-08'),
    order(7, 'design_in_progress', '2026-12-09'),
  ], today)
  assert.deepEqual(numbers(batches[0]), [6, 7, 5])
})

test('approved designs stay in their delivery batch; closed and non-design orders stay out', () => {
  const { batches, approved } = designBatches([
    order(1, 'design_approved', '2026-12-10'),
    order(2, 'design_approved', '2026-12-12'),
    order(3, 'design_todo', '2026-12-10', 'completed'),
    order(4, 'design_todo', '2026-12-10', 'canceled'),
    order(5, 'design_approved', '2026-12-10', 'completed'),
    order(6, null, '2026-12-10'),
    order(7, 'deposit_request', '2026-12-10'),
  ], today)
  assert.equal(approved, 2)
  assert.deepEqual(batches.map(numbers), [[1], [], [2], []])
})

test('each batch counts the pieces it needs, presentations included', () => {
  const withItems = (number, items) => ({ ...order(number, 'design_todo', '2026-12-10'), order_items: items })
  const { batches } = designBatches([
    withItems(1, [{ quantity: 3 }, { quantity: 2, units_per_presentation: 4 }]),
    withItems(2, [{ quantity: 1 }]),
    { ...order(3, 'design_approved', '2026-12-10'), order_items: [{ quantity: 5 }] },
  ], today)
  assert.equal(batches[0].pieces, 3 + 8 + 1 + 5)
  assert.equal(batches[1].pieces, 0)
})

test('each batch also counts the pieces already marked done', () => {
  const { batches } = designBatches([
    { ...order(1, 'design_approved', '2026-12-10'), order_items: [{ quantity: 3 }], order_production_pieces: [{ done: true }, { done: true }, { done: false }] },
    { ...order(2, 'design_todo', '2026-12-10'), order_items: [{ quantity: 2 }] },
  ], today)
  assert.equal(batches[0].pieces, 5)
  assert.equal(batches[0].piecesDone, 2)
})

test('orders on the same day keep their order number order', () => {
  const { batches } = designBatches([
    order(12, 'design_todo', '2026-12-11'),
    order(9, 'design_in_progress', '2026-12-11'),
  ], today)
  assert.deepEqual(numbers(batches[1]), [9, 12])
})

test('the totals count orders, pieces and pieces already made per design state', () => {
  const totals = designTotals([
    { ...order(1, 'design_approved', '2026-12-10'), order_items: [{ quantity: 3 }], order_production_pieces: [{ done: true }, { done: false }, { done: true }] },
    { ...order(2, 'design_approved', '2026-12-11'), order_items: [{ quantity: 2 }] },
    { ...order(3, 'design_todo', '2026-12-10'), order_items: [{ quantity: 1 }] },
    { ...order(4, 'design_approved', '2026-12-10', 'completed'), order_items: [{ quantity: 9 }] },
  ])
  assert.deepEqual(totals.design_approved, { orders: 2, pieces: 5, piecesDone: 2 })
  assert.deepEqual(totals.design_todo, { orders: 1, pieces: 1, piecesDone: 0 })
  assert.deepEqual(totals.design_in_progress, { orders: 0, pieces: 0, piecesDone: 0 })
})

test('orders ready to deliver leave the designs view and its totals', () => {
  const ready = { ...order(1, 'design_approved', '2026-12-10', 'ready'), order_items: [{ quantity: 3 }] }
  const open = { ...order(2, 'design_approved', '2026-12-10'), order_items: [{ quantity: 1 }] }
  const { batches, approved } = designBatches([ready, open], today)
  assert.deepEqual(batches.map(numbers), [[2], [], [], []])
  assert.equal(approved, 1)
  assert.deepEqual(designTotals([ready, open]).design_approved, { orders: 1, pieces: 1, piecesDone: 0 })
})

test('an old sent design shows as in progress in its batch and totals', () => {
  const sent = { ...order(1, 'design_sent', '2026-12-11'), order_items: [{ quantity: 2 }] }
  const { batches } = designBatches([sent], today)
  assert.deepEqual(batches.map(numbers), [[], [1], [], []])
  assert.deepEqual(designTotals([sent]).design_in_progress, { orders: 1, pieces: 2, piecesDone: 0 })
})

test('urgent orders go first in their batch, then by delivery date and number', () => {
  const { batches } = designBatches([
    order(1, 'design_todo', '2026-12-09'),
    { ...order(2, 'design_todo', '2026-12-10'), priority: 'urgent' },
    order(3, 'design_todo', '2026-12-10'),
    { ...order(4, 'design_approved', '2026-12-10'), priority: 'urgent' },
  ], today)
  assert.deepEqual(numbers(batches[0]), [2, 4, 1, 3])
})
