import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parsePrintBatch, togglePrintBatch, withPieces, withoutPieces, piecesLeft, missingPieces,
  activePrintBatch, addOrderToBatch, mergePieceRows,
} from '../src/utils/printBatch.js'

const piece = (id, fields = {}) => ({ id, label: `Pieza ${id}`, position: Number(id.replace(/\D/g, '')), done: false, ...fields })
const order = (id, fields = {}) => ({ id, order_number: Number(id), status: 'confirmed', order_items: [{ product_name: 'Adorno', quantity: 3 }], ...fields })

test('a saved batch is read back as a list of ids; anything else starts empty', () => {
  assert.deepEqual(parsePrintBatch('["a","b"]'), ['a', 'b'])
  assert.deepEqual(parsePrintBatch(null), [])
  assert.deepEqual(parsePrintBatch('not json'), [])
  assert.deepEqual(parsePrintBatch('{"a":1}'), [])
  assert.deepEqual(parsePrintBatch('[1,"2",null]'), ['1', '2'])
})

test('pieces are toggled, added without repeats and removed', () => {
  assert.deepEqual(togglePrintBatch(['a'], 'b'), ['a', 'b'])
  assert.deepEqual(togglePrintBatch(['a', 'b'], 'a'), ['b'])
  assert.deepEqual(withPieces(['a'], ['a', 'b', 'c']), ['a', 'b', 'c'])
  assert.deepEqual(withoutPieces(['a', 'b', 'c'], ['a', 'c']), ['b'])
})

test('pieces left and missing pieces come from the checklist, or the items before it exists', () => {
  assert.equal(piecesLeft(order('1')), 3)
  const listed = order('1', { order_production_pieces: [piece('p2'), piece('p1', { done: true }), piece('p3')] })
  assert.equal(piecesLeft(listed), 2)
  assert.deepEqual(missingPieces(listed).map(p => p.id), ['p2', 'p3'])
  assert.deepEqual(missingPieces(order('1')), [])
})

test('the batch groups its pieces by order and drops done, ready, closed and unknown pieces', () => {
  const orders = [
    order('1', { order_production_pieces: [piece('p1'), piece('p2'), piece('p3', { done: true })] }),
    order('2', { order_production_pieces: [piece('p4')] }),
    order('3', { status: 'completed', order_production_pieces: [piece('p5')] }),
    order('4', { status: 'ready', order_production_pieces: [piece('p6')] }),
  ]
  const batch = activePrintBatch(['p4', 'p2', 'p3', 'p5', 'p6', 'zz', 'p1'], orders)
  assert.deepEqual(batch.ids, ['p4', 'p2', 'p1'])
  assert.deepEqual(batch.groups.map(g => [g.order.id, g.pieces.map(p => p.id)]), [['2', ['p4']], ['1', ['p1', 'p2']]])
  assert.equal(batch.pieces, 3)
})

test('adding an order puts all of its missing pieces in the batch', async () => {
  const listed = order('1', { order_production_pieces: [piece('p1'), piece('p2', { done: true }), piece('p3')] })
  const result = await addOrderToBatch({ order: listed, ids: ['x'], businessId: 1, createPieces: () => assert.fail('the list already exists') })
  assert.deepEqual(result, { ids: ['x', 'p1', 'p3'], created: null })
})

test('adding an order without a piece list creates the list first', async () => {
  const calls = []
  const createPieces = async (orderId, pieces, businessId) => {
    calls.push([orderId, pieces.map(p => p.label), businessId])
    return { data: pieces.map((p, i) => ({ ...p, id: `n${i}`, done: false })), error: null }
  }
  const result = await addOrderToBatch({ order: order('7'), ids: [], businessId: 1, createPieces })
  assert.deepEqual(calls, [['7', ['Adorno · 1 de 3', 'Adorno · 2 de 3', 'Adorno · 3 de 3'], 1]])
  assert.deepEqual(result.ids, ['n0', 'n1', 'n2'])
  assert.equal(result.created.length, 3)
})

test('a failed list creation leaves the batch as it was', async () => {
  const error = new Error('sin conexión')
  const result = await addOrderToBatch({ order: order('7'), ids: ['x'], businessId: 1, createPieces: async () => ({ data: null, error }) })
  assert.deepEqual(result, { error })
})

test('saved piece rows replace the matching pieces of each order', () => {
  const orders = [
    order('1', { order_production_pieces: [piece('p1'), piece('p2')] }),
    order('2', { order_production_pieces: [piece('p3')] }),
    order('3'),
  ]
  const next = mergePieceRows(orders, [{ id: 'p2', done: true, done_at: 't' }, { id: 'p3', done: true, done_at: 't' }])
  assert.deepEqual(next[0].order_production_pieces.map(p => p.done), [false, true])
  assert.equal(next[1].order_production_pieces[0].done_at, 't')
  assert.equal(next[2], orders[2], 'orders without those pieces are untouched')
})
