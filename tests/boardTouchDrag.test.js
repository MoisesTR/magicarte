import test from 'node:test'
import assert from 'node:assert/strict'
import { autoScrollDelta, createTouchDragController, dropStatusFromElement } from '../src/utils/boardTouchDrag.js'

function fakeTimers() {
  const timers = new Map()
  let next = 1
  return {
    setTimer(callback) { const id = next++; timers.set(id, callback); return id },
    clearTimer(id) { timers.delete(id) },
    fire() { for (const [id, callback] of [...timers]) { timers.delete(id); callback() } },
    get pending() { return timers.size },
  }
}

function harness(statusAt = () => 'ready') {
  const timers = fakeTimers()
  const events = []
  const controller = createTouchDragController({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    statusAt,
    onStart: (id, point) => events.push(['start', id, point]),
    onMove: (point, status) => events.push(['move', point, status]),
    onDrop: (id, status) => events.push(['drop', id, status]),
    onEnd: () => events.push(['end']),
  })
  return { controller, timers, events }
}

test('a long press then move drops the order on the column under the finger', () => {
  const { controller, timers, events } = harness()
  controller.start('o1', { x: 10, y: 10 })
  assert.equal(controller.isActive(), false)
  timers.fire()
  assert.equal(controller.isActive(), true)
  assert.equal(controller.move({ x: 15, y: 300 }), true)
  assert.equal(controller.end({ x: 15, y: 300 }), true)
  assert.deepEqual(events, [
    ['start', 'o1', { x: 10, y: 10 }],
    ['move', { x: 15, y: 300 }, 'ready'],
    ['drop', 'o1', 'ready'],
    ['end'],
  ])
  assert.equal(controller.isActive(), false)
})

test('moving before the long press fires is a scroll, not a drag', () => {
  const { controller, timers, events } = harness()
  controller.start('o1', { x: 10, y: 10 })
  assert.equal(controller.move({ x: 10, y: 40 }), false)
  assert.equal(timers.pending, 0)
  assert.equal(controller.end({ x: 10, y: 40 }), false)
  assert.deepEqual(events, [])
})

test('small finger jitter keeps the long press alive', () => {
  const { controller, timers } = harness()
  controller.start('o1', { x: 10, y: 10 })
  controller.move({ x: 14, y: 13 })
  assert.equal(timers.pending, 1)
})

test('a quick tap never starts a drag so the card still opens', () => {
  const { controller, timers, events } = harness()
  controller.start('o1', { x: 10, y: 10 })
  assert.equal(controller.end({ x: 10, y: 10 }), false)
  assert.equal(timers.pending, 0)
  assert.deepEqual(events, [])
})

test('releasing outside any column ends the drag without dropping', () => {
  const { controller, timers, events } = harness(() => null)
  controller.start('o1', { x: 10, y: 10 })
  timers.fire()
  assert.equal(controller.end({ x: 500, y: 900 }), true)
  assert.deepEqual(events.map(event => event[0]), ['start', 'end'])
})

test('cancel aborts an active drag without dropping', () => {
  const { controller, timers, events } = harness()
  controller.start('o1', { x: 10, y: 10 })
  timers.fire()
  controller.cancel()
  assert.equal(controller.isActive(), false)
  assert.deepEqual(events.map(event => event[0]), ['start', 'end'])
})

test('the drop column is read from the nearest board column marker', () => {
  const column = { dataset: { boardStatus: 'in_progress' } }
  const card = { closest: selector => (selector === '[data-board-status]' ? column : null) }
  assert.equal(dropStatusFromElement(card), 'in_progress')
  assert.equal(dropStatusFromElement({ closest: () => null }), null)
  assert.equal(dropStatusFromElement(null), null)
})

test('auto scroll speeds up near the screen edges and stays still in the middle', () => {
  assert.equal(autoScrollDelta(400, 800), 0)
  assert.ok(autoScrollDelta(5, 800) < 0)
  assert.ok(autoScrollDelta(795, 800) > 0)
  assert.ok(Math.abs(autoScrollDelta(0, 800)) > Math.abs(autoScrollDelta(50, 800)))
  assert.ok(autoScrollDelta(800, 800) <= 20)
})
