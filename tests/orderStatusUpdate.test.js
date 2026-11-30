import test from 'node:test'
import assert from 'node:assert/strict'
import { patchOrder, revertOrderStatus, statusUpdateFields } from '../src/utils/orderStatusUpdate.js'

const orders = [
  { id: 'a', status: 'pending', completed_at: null, customer_name: 'Ana' },
  { id: 'b', status: 'ready', completed_at: null },
]

test('only completing an order stamps its completion time', () => {
  const now = new Date('2026-11-30T12:00:00Z')
  assert.deepEqual(statusUpdateFields('in_progress', now), { status: 'in_progress' })
  assert.deepEqual(statusUpdateFields('completed', now), { status: 'completed', completed_at: '2026-11-30T12:00:00.000Z' })
})

test('patching changes just the moved order and keeps the rest intact', () => {
  const next = patchOrder(orders, 'a', { status: 'confirmed' })
  assert.deepEqual(next[0], { id: 'a', status: 'confirmed', completed_at: null, customer_name: 'Ana' })
  assert.equal(next[1], orders[1])
  assert.equal(orders[0].status, 'pending')
})

test('a failed save puts the order back where it was', () => {
  const moved = patchOrder(orders, 'a', statusUpdateFields('completed', new Date('2026-11-30T12:00:00Z')))
  const reverted = revertOrderStatus(moved, 'a', 'completed', orders[0])
  assert.deepEqual(reverted[0], orders[0])
})

test('a late failure never undoes a newer move of the same order', () => {
  const movedAgain = patchOrder(orders, 'a', { status: 'ready' })
  const result = revertOrderStatus(movedAgain, 'a', 'confirmed', orders[0])
  assert.equal(result, movedAgain)
})
