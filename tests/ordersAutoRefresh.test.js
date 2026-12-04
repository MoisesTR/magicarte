import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { startAutoRefresh, ORDERS_REFRESH_MS } from '../src/utils/autoRefresh.js'

function fakeBrowser(visibility = 'visible') {
  const listeners = {}
  const timers = []
  const doc = {
    visibilityState: visibility,
    addEventListener: (type, fn) => { listeners[type] = fn },
    removeEventListener: (type, fn) => { if (listeners[type] === fn) delete listeners[type] },
  }
  const win = {
    setInterval: (fn, ms) => { timers.push({ fn, ms, active: true }); return timers.length - 1 },
    clearInterval: id => { timers[id].active = false },
  }
  return { doc, win, timers, listeners, tick: () => timers.filter(t => t.active).forEach(t => t.fn()) }
}

test('the orders board reloads its data every 5 minutes while visible', () => {
  const b = fakeBrowser()
  let calls = 0
  startAutoRefresh({ refresh: () => calls++, doc: b.doc, win: b.win })
  assert.equal(ORDERS_REFRESH_MS, 5 * 60 * 1000)
  assert.equal(b.timers[0].ms, 5 * 60 * 1000)
  b.tick(); b.tick()
  assert.equal(calls, 2)
})

test('it waits while the tab is hidden or the owner is editing, and catches up on return', () => {
  const b = fakeBrowser('hidden')
  let calls = 0
  let busy = false
  startAutoRefresh({ refresh: () => calls++, isBusy: () => busy, doc: b.doc, win: b.win })
  b.tick()
  assert.equal(calls, 0, 'hidden tab does not fetch')
  b.doc.visibilityState = 'visible'
  b.listeners.visibilitychange()
  assert.equal(calls, 1, 'coming back refreshes right away')
  busy = true
  b.tick()
  assert.equal(calls, 1, 'an open form or a drag is never interrupted')
})

test('stopping removes the timer and the listener', () => {
  const b = fakeBrowser()
  let calls = 0
  const stop = startAutoRefresh({ refresh: () => calls++, doc: b.doc, win: b.win })
  stop()
  b.tick()
  assert.equal(calls, 0)
  assert.equal(b.listeners.visibilitychange, undefined)
})

test('Orders refreshes silently in the background', async () => {
  const page = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.match(page, /startAutoRefresh\(/)
  assert.match(page, /fetchOrders\(\{ silent: true \}\)/)
})
