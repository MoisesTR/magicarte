import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePrintBatch, togglePrintBatch, activePrintBatch, piecesLeft } from '../src/utils/printBatch.js'

const order = (id, fields = {}) => ({ id, order_number: Number(id), status: 'confirmed', order_items: [{ quantity: 3 }], ...fields })
const pieces = (doneCount, total) => Array.from({ length: total }, (_, i) => ({ id: `p${i}`, done: i < doneCount }))

test('a saved batch is read back as a list of ids; anything else starts empty', () => {
  assert.deepEqual(parsePrintBatch('["1","2"]'), ['1', '2'])
  assert.deepEqual(parsePrintBatch(null), [])
  assert.deepEqual(parsePrintBatch('not json'), [])
  assert.deepEqual(parsePrintBatch('{"a":1}'), [])
  assert.deepEqual(parsePrintBatch('[1,"2",null]'), ['1', '2'])
})

test('toggling adds an order to the batch or takes it out', () => {
  assert.deepEqual(togglePrintBatch(['1'], '2'), ['1', '2'])
  assert.deepEqual(togglePrintBatch(['1', '2'], '1'), ['2'])
})

test('pieces left count what is not marked done yet', () => {
  assert.equal(piecesLeft(order('1')), 3)
  assert.equal(piecesLeft(order('1', { order_production_pieces: pieces(2, 3) })), 1)
  assert.equal(piecesLeft(order('1', { order_production_pieces: pieces(3, 3) })), 0)
})

test('the batch keeps its order, drops finished, closed and missing orders and sums pieces left', () => {
  const orders = [
    order('1'),
    order('2', { order_production_pieces: pieces(1, 3) }),
    order('3', { order_production_pieces: pieces(3, 3) }),
    order('4', { status: 'completed' }),
  ]
  const batch = activePrintBatch(['2', '1', '3', '4', '9'], orders)
  assert.deepEqual(batch.ids, ['2', '1'])
  assert.deepEqual(batch.orders.map(o => o.id), ['2', '1'])
  assert.equal(batch.pieces, 2 + 3)
})
