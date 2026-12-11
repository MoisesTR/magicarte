import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { deliveryGroups, deliveryTag } from '../src/utils/deliveryTag.js'
import { moneyNIO } from '../src/utils/finance.js'

async function load(file, name, deps) {
  const source = (await readFile(new URL(`../src/components/${file}`, import.meta.url), 'utf8'))
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\n/gm, '')
    .replace(`export default function ${name}`, `function ${name}`)
  const { code } = await transform(source, { loader: 'jsx', jsx: 'transform', format: 'cjs' })
  return new Function('React', 'deps', `const { ${Object.keys(deps).join(', ')} } = deps; ${code}; return ${name}`)(React, deps)
}

const renderTag = async (order) => renderToStaticMarkup(React.createElement(await load('DeliveryTag.jsx', 'DeliveryTag', { deliveryTag, moneyNIO }), { order }))
const renderSummary = async (props) => renderToStaticMarkup(React.createElement(await load('DeliverySummary.jsx', 'DeliverySummary', { deliveryGroups }), { onSelect() {}, ...props }))

test('a card tag shows where a delivery goes and what it costs', async () => {
  const html = await renderTag({ delivery_method: 'delivery', delivery_address: 'Bolonia', delivery_fee: 100 })
  assert.match(html, /🛵/)
  assert.match(html, /Delivery · Bolonia/)
  assert.match(html, /C\$ 100/)
  assert.match(html, /title="Delivery · Bolonia"/)
})

test('an undecided delivery stands out on the card', async () => {
  const html = await renderTag({ delivery_method: 'delivery', delivery_address: '' })
  assert.match(html, /Delivery · falta dirección/)
  assert.match(html, /bg-amber-50/)
})

test('a store pickup reads as a calm pickup tag, not an undecided one', async () => {
  const html = await renderTag({ delivery_method: 'pickup', delivery_address: '' })
  assert.match(html, /Retira · Tienda/)
  assert.doesNotMatch(html, /bg-amber-50|por confirmar/)
})

test('the ready column summary counts each delivery kind', async () => {
  const html = await renderSummary({ orders: [
    { delivery_method: 'delivery', delivery_address: 'Bolonia' },
    { delivery_method: 'pickup', delivery_address: 'Puente El Edén' },
    { delivery_method: 'pickup', delivery_address: '' },
    { delivery_method: 'delivery', delivery_address: '' },
  ] })
  assert.match(html, /Delivery[\s\S]*1/)
  assert.match(html, /Puente El Edén[\s\S]*1/)
  assert.match(html, /Tienda[\s\S]*1/)
  assert.match(html, /Por confirmar[\s\S]*1/)
  assert.equal((html.match(/aria-pressed="false"/g) || []).length, 4)
})

test('the selected summary group is marked as pressed', async () => {
  const html = await renderSummary({ selected: 'pending', orders: [{ delivery_method: 'delivery' }, { delivery_method: 'delivery', delivery_address: 'Bolonia' }] })
  assert.match(html, /aria-pressed="true"[^>]*>[\s\S]*?Por confirmar/)
})

test('an empty column shows no summary', async () => {
  assert.equal(await renderSummary({ orders: [] }), '')
})

test('the board shows the tag on every card and the summary only on the ready column', async () => {
  const source = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.match(source, /import DeliveryTag from '..\/components\/DeliveryTag'/)
  assert.match(source, /import DeliverySummary from '..\/components\/DeliverySummary'/)
  assert.match(source, /<DeliveryTag order=\{order\} \/>/)
  assert.match(source, /col\.key === 'ready' && \(\s*<DeliverySummary orders=\{colOrdersAll\} selected=\{readyDeliveryKey\} onSelect=\{setReadyDeliveryKey\} \/>/)
  assert.match(source, /col\.key === 'ready' && readyDeliveryKey \? colOrdersAll\.filter\(o => deliveryTag\(o\)\.key === readyDeliveryKey\) : colOrdersAll/)
})

test('the receipt and the board share the same pickup points', async () => {
  const receipt = await readFile(new URL('../src/utils/orderReceipt.js', import.meta.url), 'utf8')
  assert.match(receipt, /import \{ pickupPointOf \} from '.\/deliveryTag.js'/)
  assert.doesNotMatch(receipt, /const PICKUP_POINTS/)
})
