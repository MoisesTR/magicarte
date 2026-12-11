import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const Checklist = ({ order, businessId }) => React.createElement('i', { 'data-checklist': order.id, 'data-business': businessId })
const emptyBatch = { ids: [], orders: [], pieces: 0 }
const today = '2026-12-10'

async function loadGallery() {
  const source = await readFile(new URL('../src/components/DesignGallery.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  const module = { exports: {} }
  const resolve = name => {
    if (name.endsWith('/ProductionChecklist')) return Checklist
    return name.includes('/utils/') ? require(`../src/utils/${name.split('/').pop()}.js`) : require(name)
  }
  new Function('require', 'module', 'exports', code)(resolve, module, module.exports)
  return module.exports.default
}

const order = (order_number, follow_up_reason, estimated_delivery_date, fields = {}) => ({
  id: String(order_number), order_number, status: 'confirmed', follow_up_reason, estimated_delivery_date,
  customer_name: 'Cliente de prueba', order_items: [], ...fields,
})

const item = (fields = {}) => ({ id: 'i1', product_name: 'Adorno de prueba', quantity: 2, products: { image_url: 'https://example.test/adorno.jpg' }, ...fields })

function find(tree, predicate) {
  if (Array.isArray(tree)) { for (const child of tree) { const hit = find(child, predicate); if (hit) return hit } return null }
  if (!React.isValidElement(tree)) return null
  if (typeof tree.type === 'function') return find(tree.type(tree.props), predicate)
  return predicate(tree) ? tree : find(tree.props.children, predicate)
}

const render = async (props) => renderToStaticMarkup(React.createElement(await loadGallery(), { today, onAdvance() {}, onOpen() {}, printBatch: emptyBatch, onToggleBatch() {}, onClearBatch() {}, businessId: 1, onPiecesChange() {}, ...props }))

test('the gallery shows today and tomorrow batches even when they are empty', async () => {
  const html = await render({ orders: [] })
  assert.match(html, /Para hoy/)
  assert.match(html, /Para mañana/)
  assert.equal((html.match(/Nada pendiente/g) || []).length, 2)
  assert.doesNotMatch(html, /Próximos días|Sin fecha de entrega/)
})

test('a design row shows number, client, products and personalization, without photos', async () => {
  const html = await render({ orders: [order(42, 'design_todo', '2026-12-10', {
    notes: 'Nombres: Luna y Max',
    order_items: [item({ presentation_label: 'Set de 2' })],
  })] })
  assert.doesNotMatch(html, /<img/)
  assert.match(html, /#42/)
  assert.match(html, /Cliente de prueba/)
  assert.match(html, /2 × Adorno de prueba/)
  assert.match(html, /Set de 2/)
  assert.match(html, /Nombres: Luna y Max/)
  assert.match(html, /Diseño por hacer/)
  assert.match(html, />Empezar diseño</)
})

test('the summary says how many designs and pieces are missing, in progress and done', async () => {
  const one = [{ id: 'a', product_name: 'Adorno', quantity: 1 }]
  const two = [{ id: 'b', product_name: 'Adorno', quantity: 2 }]
  const html = await render({ orders: [
    order(1, 'design_todo', today, { order_items: two }), order(2, 'design_todo', '2026-12-12', { order_items: one }),
    order(3, 'design_in_progress', today, { order_items: one }),
    order(4, 'design_approved', today, { order_items: two }), order(5, 'design_approved', today, { order_items: two }), order(6, 'design_approved', today, { order_items: one }),
    order(7, 'design_todo', today, { status: 'completed', order_items: two }),
  ] })
  assert.match(html, /Faltan<\/span>[^]*?>2<[^]*?>3 piezas</)
  assert.match(html, /En progreso<\/span>[^]*?>1<[^]*?>1 pieza</)
  assert.match(html, /Listos<\/span>[^]*?>3<[^]*?>5 piezas</)
  assert.match(html, /Para hoy[^]*?>8 piezas</)
})

test('each card says when it is due; overdue ones say so', async () => {
  const html = await render({ orders: [
    order(1, 'design_todo', '2026-12-08'),
    order(2, 'design_todo', '2026-12-11'),
    order(3, 'design_todo', '2026-12-14'),
  ] })
  assert.match(html, /Vencido \(2d\)/)
  assert.match(html, /Mañana/)
  assert.match(html, /En 4 días/)
  assert.match(html, /Próximos días/)
})

test('the step button advances the design without opening the order', async () => {
  const calls = []
  const Gallery = await loadGallery()
  const target = order(7, 'design_in_progress', today)
  const tree = Gallery({ orders: [target], today, printBatch: emptyBatch, onToggleBatch() {}, onClearBatch() {}, onAdvance: (...args) => calls.push(['advance', ...args]), onOpen: o => calls.push(['open', o]) })
  const button = find(tree, node => node.type === 'button' && node.props.children === 'Marcar aprobado')
  let stopped = false
  button.props.onClick({ stopPropagation() { stopped = true } })
  assert.equal(stopped, true)
  assert.deepEqual(calls, [['advance', target, 'design_approved']])
  const open = find(tree, node => node.type === 'button' && node.props['aria-label'] === 'Abrir pedido #7')
  open.props.onClick()
  assert.deepEqual(calls.at(-1), ['open', target])
})

test('approved designs are listed in their batch without a next step', async () => {
  const html = await render({ orders: [order(1, 'design_approved', today), order(2, 'design_approved', today)] })
  assert.match(html, /#1/)
  assert.match(html, /#2/)
  assert.equal((html.match(/Diseño aprobado/g) || []).length, 2)
  assert.doesNotMatch(html, /Empezar diseño|Marcar aprobado/)
})

test('each row has the production checklist to mark pieces already made', async () => {
  const html = await render({ orders: [order(3, 'design_todo', today)] })
  assert.match(html, /data-checklist="3" data-business="1"/)
})

test('a batch header says how many pieces are still missing once some are done', async () => {
  const html = await render({ orders: [order(1, 'design_approved', today, {
    order_items: [{ id: 'a', product_name: 'Adorno', quantity: 8 }],
    order_production_pieces: Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, done: i < 3 })),
  })] })
  assert.match(html, /Para hoy[^]*?>Faltan 5 de 8 piezas</)
})

test('each row adds or removes the order from the machine batch', async () => {
  const Gallery = await loadGallery()
  const calls = []
  const target = order(4, 'design_approved', today, { order_items: [{ id: 'a', product_name: 'Adorno', quantity: 2 }] })
  const props = { orders: [target], today, onAdvance() {}, onOpen() {}, onClearBatch() {}, onToggleBatch: o => calls.push(o) }
  const out = find(Gallery({ ...props, printBatch: emptyBatch }), node => node.type === 'button' && node.props['aria-label'] === 'Agregar #4 a la tanda')
  assert.equal(out.props['aria-pressed'], false)
  out.props.onClick({ stopPropagation() {} })
  assert.deepEqual(calls, [target])
  const inside = find(Gallery({ ...props, printBatch: { ids: ['4'], orders: [target], pieces: 2 } }), node => node.type === 'button' && node.props['aria-label'] === 'Agregar #4 a la tanda')
  assert.equal(inside.props['aria-pressed'], true)
  const finished = { ...target, order_production_pieces: [{ id: 'p1', done: true }, { id: 'p2', done: true }] }
  assert.equal(find(Gallery({ ...props, orders: [finished], printBatch: emptyBatch }), node => node.props?.['aria-label'] === 'Agregar #4 a la tanda'), null, 'a finished order cannot join the batch')
})

test('the machine batch lists its orders with pieces left, and can drop one or be emptied', async () => {
  const Gallery = await loadGallery()
  const calls = []
  const target = order(5, 'design_approved', today, { order_items: [{ id: 'a', product_name: 'Adorno', quantity: 2 }] })
  const tree = Gallery({
    orders: [target], today, onAdvance() {}, onOpen() {},
    printBatch: { ids: ['5'], orders: [target], pieces: 2 },
    onToggleBatch: o => calls.push(['toggle', o]), onClearBatch: () => calls.push(['clear']),
  })
  const html = renderToStaticMarkup(tree)
  assert.match(html, /Tanda actual/)
  assert.match(html, /1 pedido · 2 piezas/)
  find(tree, node => node.type === 'button' && node.props['aria-label'] === 'Quitar #5 de la tanda').props.onClick()
  find(tree, node => node.type === 'button' && node.props.children === 'Vaciar tanda').props.onClick()
  assert.deepEqual(calls, [['toggle', target], ['clear']])
})

test('an empty machine batch takes no space', async () => {
  const html = await render({ orders: [order(1, 'design_todo', today)] })
  assert.doesNotMatch(html, /Tanda actual|Vaciar tanda/)
})
