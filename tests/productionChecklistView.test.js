import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { buildPieces, productionProgress, rebuildPieces } from '../src/utils/productionChecklist.js'

const componentUrl = new URL('../src/components/ProductionChecklist.jsx', import.meta.url)

async function render(props) {
  const source = (await readFile(componentUrl, 'utf8'))
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\n/gm, '')
    .replace('export default function ProductionChecklist', 'function ProductionChecklist')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'transform', format: 'cjs' })
  const deps = {
    useState: React.useState, toast: {}, buildPieces, productionProgress, rebuildPieces,
    createProductionPieces: async () => ({}), replaceProductionPieces: async () => ({}), updateProductionPiece: async () => ({}),
  }
  const Component = new Function('React', 'deps', `const { ${Object.keys(deps).join(', ')} } = deps; ${code}; return ProductionChecklist`)(React, deps)
  return renderToStaticMarkup(React.createElement(Component, { businessId: 1, onPiecesChange() {}, ...props }))
}

const order = { id: 'o1', order_items: [{ product_name: 'Esfera', quantity: 3, product_description: 'Nombres: Nala, Simba, Coco.' }] }

test('a card shows how many pieces are made out of the total', async () => {
  const html = await render({ order: { ...order, order_production_pieces: [
    { id: 'a', label: 'Nala', position: 0, done: true },
    { id: 'b', label: 'Simba', position: 1, done: false },
    { id: 'c', label: 'Coco', position: 2, done: true },
  ] } })
  assert.match(html, /🖨️/)
  assert.match(html, /2\/3/)
  assert.match(html, /aria-label="Piezas producidas: 2 de 3"/)
  assert.match(html, /aria-expanded="false"/)
})

test('an order without a list yet shows the pieces it needs and offers to create the list', async () => {
  const html = await render({ order, defaultOpen: true })
  assert.match(html, /0\/3/)
  assert.match(html, /Crear lista \(3 piezas\)/)
})

test('an open list shows each piece as a checkbox, in order', async () => {
  const html = await render({ defaultOpen: true, order: { ...order, order_production_pieces: [
    { id: 'c', label: 'Coco', position: 2, done: false },
    { id: 'a', label: 'Nala', position: 0, done: true },
    { id: 'b', label: 'Simba', position: 1, done: false },
  ] } })
  assert.equal((html.match(/type="checkbox"/g) || []).length, 3)
  assert.ok(html.indexOf('Nala') < html.indexOf('Simba') && html.indexOf('Simba') < html.indexOf('Coco'))
  assert.match(html, /checked=""/)
})

test('a list that no longer matches the order offers to update it', async () => {
  const html = await render({ defaultOpen: true, order: { ...order, order_production_pieces: [{ id: 'a', label: 'Nala', position: 0, done: true }] } })
  assert.match(html, /Actualizar lista/)
})

test('orders without pieces to make show nothing', async () => {
  assert.equal(await render({ order: { id: 'o2', order_items: [] } }), '')
})

test('tapping the list never opens the order editor or drags the card', async () => {
  const source = await readFile(componentUrl, 'utf8')
  assert.match(source, /onClick=\{\(event\) => event\.stopPropagation\(\)\}/)
  assert.match(source, /onTouchStart=\{\(event\) => event\.stopPropagation\(\)\}/)
})

test('board and list cards show the production checklist', async () => {
  const source = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.match(source, /import ProductionChecklist from '..\/components\/ProductionChecklist'/)
  assert.equal((source.match(/<ProductionChecklist order=\{order\} businessId=\{currentBusinessId\} onPiecesChange=\{setOrderPieces\} \/>/g) || []).length, 2)
  assert.match(source, /const setOrderPieces = \(orderId, pieces\) => setOrders\(prev => patchOrder\(prev, orderId, \{ order_production_pieces: pieces \}\)\)/)
})

test('orders load their production pieces', async () => {
  const source = await readFile(new URL('../src/data/orders.js', import.meta.url), 'utf8')
  assert.match(source, /order_production_pieces \(id, order_id, product_id, product_name, label, position, done, done_at\)/)
})
