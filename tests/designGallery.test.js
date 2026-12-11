import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const Checklist = ({ order, businessId }) => React.createElement('i', { 'data-checklist': order.id, 'data-business': businessId })
const emptyBatch = { ids: [], groups: [], pieces: 0 }
const today = '2026-12-10'

async function compile(path, resolve) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(resolve, module, module.exports)
  return module.exports.default
}
const utils = name => require(`../src/utils/${name.split('/').pop()}.js`)
const countdown = await compile('../src/components/DeliveryCountdown.jsx', name => (name.includes('/utils/') ? utils(name) : require(name)))

async function loadGallery(hooks = null) {
  const source = await readFile(new URL('../src/components/DesignGallery.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  const module = { exports: {} }
  const resolve = name => {
    if (name.endsWith('/ProductionChecklist')) return Checklist
    if (name.endsWith('/DeliveryCountdown')) return countdown
    if (name === 'react' && hooks) return { ...React, ...hooks }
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

const handlers = { onAdvance() {}, onOpen() {}, onAddToBatch() {}, onRemoveFromBatch() {}, onTogglePiece() {}, onClearBatch() {}, onMarkPrinted() {}, onPiecesChange() {} }
const render = async (props) => renderToStaticMarkup(React.createElement(await loadGallery(), { today, printBatch: emptyBatch, businessId: 1, ...handlers, ...props }))

// Calls the gallery as a plain function, so its buttons can be clicked; state reads `confirming`.
async function direct(props, { confirming = false } = {}) {
  const sets = []
  const Gallery = await loadGallery({ useState: initial => [confirming || initial, value => sets.push(value)] })
  return { tree: Gallery({ today, printBatch: emptyBatch, businessId: 1, ...handlers, ...props }), sets }
}
const byLabel = label => node => node.type === 'button' && node.props['aria-label'] === label
const byText = text => node => node.type === 'button' && node.props.children === text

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
  assert.match(html, /Por diseñar<\/span>[^]*?>2<[^]*?>pedidos<[^]*?>3 piezas por imprimir</)
  assert.match(html, /En diseño<\/span>[^]*?>1<[^]*?>pedido<[^]*?>1 pieza por imprimir</)
  assert.match(html, /Aprobados<\/span>[^]*?>3<[^]*?>pedidos<[^]*?>5 piezas por imprimir</)
  assert.match(html, /Para hoy[^]*?>8 piezas</)
})

test('the summary says how many pieces are still to print once some are made', async () => {
  const made = (count, done) => Array.from({ length: count }, (_, i) => ({ id: `p${count}${i}`, done: i < done }))
  const html = await render({ orders: [
    order(1, 'design_approved', today, { order_items: [{ id: 'a', product_name: 'Adorno', quantity: 4 }], order_production_pieces: made(4, 3) }),
    order(2, 'design_in_progress', today, { order_items: [{ id: 'b', product_name: 'Adorno', quantity: 2 }], order_production_pieces: made(2, 2) }),
  ] })
  assert.match(html, /Aprobados<\/span>[^]*?>Faltan imprimir 1 de 4 piezas</)
  assert.match(html, /En diseño<\/span>[^]*?>Todo impreso ✓</)
  assert.match(html, /Por diseñar<\/span>[^]*?>0<[^]*?>pedidos<[^]*?>Sin piezas</)
})

test('each card says when it is due; overdue ones say so', async () => {
  const html = await render({ orders: [
    order(1, 'design_todo', '2026-12-08'),
    order(2, 'design_todo', '2026-12-11'),
    order(3, 'design_todo', '2026-12-14'),
  ] })
  assert.match(html, /Vencido \(2d\)/)
  assert.match(html, /Mañana/)
  assert.match(html, />4 días</)
  assert.match(html, /Próximos días/)
  assert.match(html, /role="tooltip"[^]*?lunes 14 de diciembre de 2026/, 'the chip shows the exact delivery day')
  assert.match(html, /<li class="relative /, 'the tooltip stays inside the row')
})

test('the step button advances the design without opening the order', async () => {
  const calls = []
  const target = order(7, 'design_in_progress', today)
  const { tree } = await direct({ orders: [target], onAdvance: (...args) => calls.push(['advance', ...args]), onOpen: o => calls.push(['open', o]) })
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

const piece = (id, label, fields = {}) => ({ id, label, position: Number(id.slice(1)), done: false, ...fields })
const listed = (number, pieces) => order(number, 'design_approved', today, {
  order_items: [{ id: 'a', product_name: 'Adorno', quantity: pieces.length }], order_production_pieces: pieces,
})

test('an order outside the batch offers to add all of its missing pieces', async () => {
  const calls = []
  const target = listed(4, [piece('p1', 'Luna'), piece('p2', 'Max')])
  const { tree } = await direct({ orders: [target], onAddToBatch: o => calls.push(o) })
  const add = find(tree, byLabel('Agregar #4 a la tanda'))
  assert.equal(add.props['aria-pressed'], false)
  add.props.onClick({ stopPropagation() {} })
  assert.deepEqual(calls, [target])
  assert.equal(find(tree, byLabel('Luna: en la tanda')), null, 'no piece picker until the order is in the batch')
})

test('an order in the batch lets each missing piece go in or out of this run', async () => {
  const calls = []
  const target = listed(4, [piece('p1', 'Luna'), piece('p2', 'Max'), piece('p3', 'Coco', { done: true })])
  const { tree } = await direct({
    orders: [target],
    printBatch: { ids: ['p1'], groups: [{ order: target, pieces: [target.order_production_pieces[0]] }], pieces: 1 },
    onTogglePiece: id => calls.push(['piece', id]), onRemoveFromBatch: o => calls.push(['remove', o]),
  })
  const inBatch = find(tree, byLabel('Agregar #4 a la tanda'))
  assert.equal(inBatch.props['aria-pressed'], true)
  assert.match(renderToStaticMarkup(inBatch), /En tanda \(1\/2\)/)
  assert.equal(find(tree, byLabel('Luna: en la tanda')).props['aria-pressed'], true)
  const max = find(tree, byLabel('Max: en la tanda'))
  assert.equal(max.props['aria-pressed'], false)
  assert.equal(find(tree, byLabel('Coco: en la tanda')), null, 'done pieces are not offered')
  max.props.onClick({ stopPropagation() {} })
  inBatch.props.onClick({ stopPropagation() {} })
  assert.deepEqual(calls, [['piece', 'p2'], ['remove', target]])
})

test('a finished order cannot join the batch', async () => {
  const { tree } = await direct({ orders: [listed(4, [piece('p1', 'Luna', { done: true })])] })
  assert.equal(find(tree, byLabel('Agregar #4 a la tanda')), null)
})

test('the batch bar lists each order with its pieces, and a piece can be taken out', async () => {
  const calls = []
  const target = listed(5, [piece('p1', 'Luna'), piece('p2', 'Max')])
  const { tree } = await direct({
    orders: [target],
    printBatch: { ids: ['p1', 'p2'], groups: [{ order: target, pieces: target.order_production_pieces }], pieces: 2 },
    onTogglePiece: id => calls.push(id),
  })
  const html = renderToStaticMarkup(find(tree, node => node.type === 'section' && /tanda/i.test(node.props['aria-label'] || '')))
  assert.match(html, /Tanda actual/)
  assert.match(html, /1 pedido · 2 piezas/)
  assert.match(html, /#5/)
  assert.match(html, /Luna/)
  find(tree, byLabel('Quitar Max de la tanda')).props.onClick()
  assert.deepEqual(calls, ['p2'])
})

test('marking the batch printed asks first, then sends exactly the batch pieces', async () => {
  const calls = []
  const target = listed(5, [piece('p1', 'Luna'), piece('p2', 'Max')])
  const printBatch = { ids: ['p1', 'p2'], groups: [{ order: target, pieces: target.order_production_pieces }], pieces: 2 }
  const asking = await direct({ orders: [target], printBatch, onMarkPrinted: ids => calls.push(ids) })
  find(asking.tree, byText('Marcar como impresa')).props.onClick()
  assert.deepEqual(asking.sets, [true])
  assert.deepEqual(calls, [], 'nothing is saved before confirming')

  const confirming = await direct({ orders: [target], printBatch, onMarkPrinted: ids => calls.push(ids), onClearBatch: () => calls.push('clear') }, { confirming: true })
  assert.match(renderToStaticMarkup(confirming.tree), /¿Marcar 2 piezas como hechas\?/)
  find(confirming.tree, byText('Sí, marcar')).props.onClick()
  assert.deepEqual(calls, [['p1', 'p2']])
  assert.deepEqual(confirming.sets, [false])
  find(confirming.tree, byText('Cancelar')).props.onClick()
  assert.deepEqual(confirming.sets, [false, false])
})

test('the batch can be emptied without marking anything', async () => {
  const calls = []
  const target = listed(5, [piece('p1', 'Luna')])
  const { tree } = await direct({
    orders: [target], printBatch: { ids: ['p1'], groups: [{ order: target, pieces: target.order_production_pieces }], pieces: 1 },
    onClearBatch: () => calls.push('clear'), onMarkPrinted: () => calls.push('mark'),
  })
  find(tree, byText('Vaciar tanda')).props.onClick()
  assert.deepEqual(calls, ['clear'])
})

test('an empty machine batch takes no space', async () => {
  const html = await render({ orders: [order(1, 'design_todo', today)] })
  assert.doesNotMatch(html, /Tanda actual|Vaciar tanda/)
})

test('an urgent order says so in its row', async () => {
  const html = await render({ orders: [order(5, 'design_todo', today, { priority: 'urgent' }), order(6, 'design_todo', today)] })
  assert.equal((html.match(/🔥 Urgente/g) || []).length, 1)
  assert.ok(html.indexOf('🔥 Urgente') < html.indexOf('#6'), 'on the urgent row')
})
