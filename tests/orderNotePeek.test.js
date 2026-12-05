import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const componentUrl = new URL('../src/components/OrderNotePeek.jsx', import.meta.url)

async function loadOrderNotePeek() {
  const source = (await readFile(componentUrl, 'utf8'))
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\n/gm, '')
    .replace('export default function OrderNotePeek', 'function OrderNotePeek')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'transform', format: 'cjs' })
  const { missingItems } = await import('../src/utils/orderNotes.js')
  return new Function('React', 'useState', 'missingItems', `${code}; return OrderNotePeek`)(React, React.useState, missingItems)
}

const render = async (props) => renderToStaticMarkup(React.createElement(await loadOrderNotePeek(), props))

test('an order without a note shows no note button', async () => {
  assert.equal(await render({ notes: null }), '')
  assert.equal(await render({ notes: '   ' }), '')
})

test('an order with a note shows a closed note button on the card', async () => {
  const html = await render({ notes: 'Cambiar el nombre a Luna' })
  assert.match(html, /📝/)
  assert.match(html, /aria-label="Ver nota del pedido"/)
  assert.match(html, /aria-expanded="false"/)
  assert.doesNotMatch(html, /Cambiar el nombre a Luna/)
})

test('an opened note shows its text with line breaks kept', async () => {
  const html = await render({ notes: 'Línea 1\nLínea 2', defaultOpen: true })
  assert.match(html, /aria-expanded="true"/)
  assert.match(html, /whitespace-pre-wrap/)
  assert.ok(html.includes('Línea 1\nLínea 2'))
})

test('an order without a note offers a quiet add-note button when notes can be saved', async () => {
  const html = await render({ notes: '', onSave: async () => true })
  assert.match(html, /aria-label="Agregar nota al pedido"/)
  assert.match(html, /＋ Nota/)
})

test('an opened note offers a quick edit button when notes can be saved', async () => {
  const html = await render({ notes: 'Entregar el miércoles', onSave: async () => true, defaultOpen: true })
  assert.match(html, /aria-label="Editar nota del pedido"/)
})

test('editing shows the current note in a text box with save and cancel', async () => {
  const html = await render({ notes: 'Entregar el miércoles', onSave: async () => true, defaultEditing: true })
  assert.match(html, /<textarea[^>]*aria-label="Nota del pedido"[^>]*>Entregar el miércoles<\/textarea>/)
  assert.match(html, />Guardar</)
  assert.match(html, />Cancelar</)
})

test('a saved note is trimmed and an empty one is cleared', async () => {
  const { orderNoteFields } = await import('../src/utils/orderNotes.js')
  assert.deepEqual(orderNoteFields('  Cambiar a Luna \n'), { notes: 'Cambiar a Luna' })
  assert.deepEqual(orderNoteFields('   '), { notes: null })
})

test('note lines starting with "Falta:" are read as missing materials or steps', async () => {
  const { missingItems } = await import('../src/utils/orderNotes.js')
  assert.deepEqual(missingItems('Cliente pidió base grabada\nFalta: cortar plywood okume\n  falta:  comprar tablas \nNo falta nada más'), [
    'cortar plywood okume',
    'comprar tablas',
  ])
  assert.deepEqual(missingItems(null), [])
  assert.deepEqual(missingItems('Falta:   '), [])
})

test('a card shows each missing item without opening the note', async () => {
  const html = await render({ notes: 'Entregar el lunes\nFalta: cortar plywood okume' })
  assert.match(html, /⚠️/)
  assert.match(html, /Falta: cortar plywood okume/)
  assert.match(html, /aria-expanded="false"/)
  assert.doesNotMatch(html, /Entregar el lunes/)
})

test('board cards save a quick note edit on the order', async () => {
  const source = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.match(source, /<OrderNotePeek notes=\{order\.notes\} onSave=\{\(text\) => saveOrderNote\(order, text\)\} \/>/)
  assert.match(source, /const saveOrderNote = async \(order, text\) => \{[\s\S]*?orderNoteFields\(text\)[\s\S]*?updateOrder\(order\.id, fields\)/)
})

test('tapping the note does not open the order editor or start a card drag', async () => {
  const source = await readFile(componentUrl, 'utf8')
  assert.match(source, /onClick=\{[^}]*stopPropagation/)
  assert.match(source, /onTouchStart=\{[^}]*stopPropagation/)
})

test('board cards render the note peek for each order', async () => {
  const source = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.match(source, /import OrderNotePeek from '..\/components\/OrderNotePeek'/)
  assert.match(source, /<OrderNotePeek notes=\{order\.notes\}/)
})
