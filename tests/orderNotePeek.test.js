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
  return new Function('React', 'useState', `${code}; return OrderNotePeek`)(React, React.useState)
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

test('tapping the note does not open the order editor or start a card drag', async () => {
  const source = await readFile(componentUrl, 'utf8')
  assert.match(source, /onClick=\{[^}]*stopPropagation/)
  assert.match(source, /onTouchStart=\{[^}]*stopPropagation/)
})

test('board cards render the note peek for each order', async () => {
  const source = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.match(source, /import OrderNotePeek from '..\/components\/OrderNotePeek'/)
  assert.match(source, /<OrderNotePeek notes=\{order\.notes\} \/>/)
})
