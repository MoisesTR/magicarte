import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const order = { id: 'o7', order_number: 7, customer_name: 'Cliente de prueba', delivery_address: 'Dirección de prueba', delivery_location: '' }

async function loadModal(hooks = null) {
  const source = await readFile(new URL('../src/components/RouteLocationModal.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  const module = { exports: {} }
  const resolve = name => (name === 'react' && hooks ? { ...React, ...hooks } : require(name))
  new Function('require', 'module', 'exports', code)(resolve, module, module.exports)
  return module.exports.default
}

function find(tree, predicate) {
  if (Array.isArray(tree)) { for (const child of tree) { const hit = find(child, predicate); if (hit) return hit } return null }
  if (!React.isValidElement(tree)) return null
  if (typeof tree.type === 'function') return find(tree.type(tree.props), predicate)
  return predicate(tree) ? tree : find(tree.props.children, predicate)
}

test('the modal shows the order with its address and map link to edit', async () => {
  const Modal = await loadModal()
  const html = renderToStaticMarkup(React.createElement(Modal, { order, onSave() {}, onClose() {} }))
  assert.match(html, /role="dialog"/)
  assert.match(html, /#7/)
  assert.match(html, /Dirección de entrega/)
  assert.match(html, /<textarea[^>]*>Dirección de prueba<\/textarea>/)
  assert.match(html, /Ubicación \(link de Google Maps\)/)
})

test('saving sends the trimmed address and map link', async () => {
  const values = ['  Nueva dirección  ', ' https://maps.google.com/?q=12.1,-86.2 ', false]
  let cursor = 0
  const Modal = await loadModal({ useState: () => [values[cursor++], () => {}] })
  const saved = []
  const tree = Modal({ order, onSave: async fields => saved.push(fields), onClose() {} })
  await find(tree, node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  assert.deepEqual(saved, [{ delivery_address: 'Nueva dirección', delivery_location: 'https://maps.google.com/?q=12.1,-86.2' }])
})

test('empty fields are saved as empty, and cancel closes without saving', async () => {
  const values = ['   ', '', false]
  let cursor = 0
  const Modal = await loadModal({ useState: () => [values[cursor++], () => {}] })
  const saved = []
  let closed = false
  const tree = Modal({ order, onSave: async fields => saved.push(fields), onClose: () => { closed = true } })
  await find(tree, node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  assert.deepEqual(saved, [{ delivery_address: null, delivery_location: null }])
  find(tree, node => node.type === 'button' && node.props.children === 'Cancelar').props.onClick()
  assert.equal(closed, true)
})
