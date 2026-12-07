import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

async function renderButton(props) {
  const source = (await readFile(new URL('../src/components/OrderReceiptButton.jsx', import.meta.url), 'utf8'))
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\n/gm, '')
    .replace('export default function OrderReceiptButton', 'function OrderReceiptButton')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'transform', format: 'cjs' })
  const deps = { useState: React.useState, toast: {}, moneyNIO: String, orderReceipt: () => ({}), drawReceipt: async () => {}, downloadReceiptImage: async () => 'downloaded', localPhoneDisplay: () => '8779-5222', MAGIC_ARTE: 'MagicArte' }
  const Button = new Function('React', 'deps', `const { ${Object.keys(deps).join(', ')} } = deps; ${code}; return OrderReceiptButton`)(React, deps)
  return renderToStaticMarkup(React.createElement(Button, props))
}

test('each order offers a receipt download button', async () => {
  const html = await renderButton({ order: { order_number: 136 } })
  assert.match(html, /aria-label="Descargar comprobante"/)
  assert.match(html, /Comprobante/)
})

test('the receipt is drawn, named after the order and downloaded', async () => {
  const source = await readFile(new URL('../src/components/OrderReceiptButton.jsx', import.meta.url), 'utf8')
  assert.match(source, /drawReceipt\(/)
  assert.match(source, /Comprobante-\$\{order\.order_number\}\.png/)
  assert.match(source, /downloadReceiptImage\(/)
  assert.doesNotMatch(source, /shareReceiptImage/)
})

test('the orders list shows the receipt button on every order', async () => {
  const source = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.match(source, /import OrderReceiptButton from '..\/components\/OrderReceiptButton'/)
  assert.match(source, /<OrderReceiptButton order=\{order\} \/>/)
})
