import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const today = '2026-12-10'

async function loadGallery() {
  const source = await readFile(new URL('../src/components/DesignGallery.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  const module = { exports: {} }
  const resolve = name => name.includes('/utils/') ? require(`../src/utils/${name.split('/').pop()}.js`) : require(name)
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

const render = async (props) => renderToStaticMarkup(React.createElement(await loadGallery(), { today, onAdvance() {}, onOpen() {}, ...props }))

test('the gallery shows today and tomorrow batches even when they are empty', async () => {
  const html = await render({ orders: [] })
  assert.match(html, /Para hoy/)
  assert.match(html, /Para mañana/)
  assert.equal((html.match(/Nada pendiente/g) || []).length, 2)
  assert.doesNotMatch(html, /Próximos días|Sin fecha de entrega/)
})

test('a design card shows the catalog photo, number, client, products and personalization', async () => {
  const html = await render({ orders: [order(42, 'design_todo', '2026-12-10', {
    notes: 'Nombres: Luna y Max',
    order_items: [item({ presentation_label: 'Set de 2' })],
  })] })
  assert.match(html, /<img[^>]*src="https:\/\/example.test\/adorno.jpg"[^>]*alt="Adorno de prueba"/)
  assert.match(html, /#42/)
  assert.match(html, /Cliente de prueba/)
  assert.match(html, /2 × Adorno de prueba/)
  assert.match(html, /Set de 2/)
  assert.match(html, /Nombres: Luna y Max/)
  assert.match(html, /Diseño por hacer/)
  assert.match(html, />Empezar diseño</)
})

test('a card without a catalog photo shows a placeholder instead of a broken image', async () => {
  const html = await render({ orders: [order(1, 'design_todo', today, { order_items: [item({ products: null })] })] })
  assert.doesNotMatch(html, /<img/)
  assert.match(html, /🎨/)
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
  const tree = Gallery({ orders: [target], today, onAdvance: (...args) => calls.push(['advance', ...args]), onOpen: o => calls.push(['open', o]) })
  const button = find(tree, node => node.type === 'button' && node.props.children === 'Marcar aprobado')
  let stopped = false
  button.props.onClick({ stopPropagation() { stopped = true } })
  assert.equal(stopped, true)
  assert.deepEqual(calls, [['advance', target, 'design_approved']])
  const open = find(tree, node => node.type === 'button' && node.props['aria-label'] === 'Abrir pedido #7')
  open.props.onClick()
  assert.deepEqual(calls.at(-1), ['open', target])
})

test('approved designs are only counted, as ready for production', async () => {
  const html = await render({ orders: [order(1, 'design_approved', today), order(2, 'design_approved', today)] })
  assert.match(html, /2 diseños aprobados, listos para producir/)
  assert.doesNotMatch(html, /#1|#2/)
})
