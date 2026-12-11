import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { deliveryCountdown } from '../src/utils/deliveryCountdown.js'

const require = createRequire(import.meta.url)
const today = '2026-12-10'

async function loadCountdown() {
  const source = await readFile(new URL('../src/components/DeliveryCountdown.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  const module = { exports: {} }
  const resolve = name => (name.includes('/utils/') ? require(`../src/utils/${name.split('/').pop()}.js`) : require(name))
  new Function('require', 'module', 'exports', code)(resolve, module, module.exports)
  return module.exports.default
}

test('the countdown says how far the delivery is, from overdue to weeks away', () => {
  assert.deepEqual(
    ['2026-12-08', today, '2026-12-11', '2026-12-13', '2026-12-15', '2026-12-25'].map(date => deliveryCountdown(date, today).text),
    ['Vencido (2d)', 'Hoy', 'Mañana', '3 días', '5 días', '15 días'],
  )
  assert.match(deliveryCountdown('2026-12-08', today).className, /bg-red-700/)
  assert.match(deliveryCountdown('2026-12-13', today).className, /bg-amber-500/)
})

test('there is no countdown without a date or once the order is delivered or canceled', () => {
  assert.equal(deliveryCountdown(null, today), null)
  assert.equal(deliveryCountdown(today, today, 'completed'), null)
  assert.equal(deliveryCountdown(today, today, 'canceled'), null)
})

test('the countdown chip always has a tooltip with the exact delivery day, on hover or tap', async () => {
  const Countdown = await loadCountdown()
  const html = renderToStaticMarkup(React.createElement(Countdown, { date: '2026-12-11', today }))
  assert.match(html, />Mañana</)
  assert.match(html, /tabindex="0"/)
  const tooltip = html.match(/<span role="tooltip" class="([^"]+)">([^]*?)<\/span><\/span>/)
  assert.ok(tooltip, 'renders a tooltip')
  assert.match(tooltip[1], /group-hover:block/)
  assert.match(tooltip[1], /group-focus:block/)
  assert.match(tooltip[1], /\binset-x-0\b.*\bmx-auto\b|\bmx-auto\b.*\binset-x-0\b/)
  assert.match(tooltip[2], /Entrega/)
  assert.match(tooltip[2], /viernes 11 de diciembre de 2026/)
})

test('tapping the chip does not open the order card under it', async () => {
  const Countdown = await loadCountdown()
  const chip = Countdown({ date: today, today })
  let stopped = false
  chip.props.onClick({ stopPropagation() { stopped = true } })
  assert.equal(stopped, true)
})

test('the chip renders nothing when there is no countdown', async () => {
  const Countdown = await loadCountdown()
  assert.equal(renderToStaticMarkup(React.createElement(Countdown, { date: null, today })), '')
})
