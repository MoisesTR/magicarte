import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { labelDocument, printOrderLabels, LABEL_SIZES } from '../src/utils/orderLabels.js'

const order = (fields = {}) => ({
  id: 'o1', order_number: 7, customer_name: 'Cliente de prueba', customer_phone: '88881234',
  delivery_method: 'delivery', delivery_address: 'Dirección de prueba',
  order_items: [{ product_name: 'Producto de prueba', quantity: 2 }], ...fields,
})

test('both label sizes carry who receives it, what goes in and where it goes', () => {
  assert.deepEqual(LABEL_SIZES, ['4x2', '4x6'])
  for (const size of LABEL_SIZES) {
    const html = labelDocument([order()], size)
    assert.match(html, /^<!DOCTYPE html>/)
    assert.match(html, new RegExp(`@page \\{ size: 4in ${size === '4x2' ? 2 : 6}in;`))
    assert.match(html, /<div class="customer">Cliente de prueba<\/div>/)
    assert.match(html, /Telefono: 8888-1234/)
    assert.match(html, /- Producto de prueba <span class="qty">×2<\/span>/)
    assert.match(html, /Dirección de Entrega<\/div><div class="detail">Dirección de prueba<\/div>/)
  }
  assert.match(labelDocument([order()], '4x6'), /Creaciones únicas en madera/)
})

test('a gift goes to its recipient and a pickup says so', () => {
  const gift = labelDocument([order({ recipient_name: 'Destinatario', recipient_phone: '77770000', clients: { name: 'Cliente registrado' } })], '4x6')
  assert.match(gift, /<div class="customer">Destinatario<\/div>/)
  assert.match(gift, /Telefono: 7777-0000/)
  const client = labelDocument([order({ clients: { name: 'Cliente registrado' } })], '4x2')
  assert.match(client, /<div class="customer">Cliente registrado<\/div>/)
  const pickup = labelDocument([order({ delivery_method: 'pickup' })], '4x2')
  assert.match(pickup, /Recoger en Tienda/)
  assert.doesNotMatch(pickup, /Dirección de Entrega/)
})

test('names and addresses are printed as text, never as markup', () => {
  const html = labelDocument([order({ customer_name: '<b>Ana</b>', delivery_address: 'Casa "azul" & <script>' })], '4x6')
  assert.match(html, /&lt;b&gt;Ana&lt;\/b&gt;/)
  assert.match(html, /Casa &quot;azul&quot; &amp; &lt;script&gt;/)
  assert.doesNotMatch(html, /<script>/)
})

test('printing opens the labels in a new window and prints them', () => {
  const written = []
  const calls = []
  const win = { document: { write: html => written.push(html), close: () => calls.push('close') }, print: () => calls.push('print') }
  const opened = []
  printOrderLabels([order()], '4x6', { open: (...args) => { opened.push(args); return win }, schedule: run => run() })
  assert.deepEqual(opened, [['', '_blank', 'width=500,height=700']])
  assert.match(written[0], /Etiquetas MagicArte 4x6/)
  assert.deepEqual(calls, ['close', 'print'])
  assert.equal(printOrderLabels([order()], '4x2', { open: () => null, schedule: run => run() }), false, 'a blocked pop-up is reported')
})

test('the orders page prints labels through the shared module', async () => {
  const source = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.match(source, /import \{ printOrderLabels \} from '\.\.\/utils\/orderLabels'/)
  assert.doesNotMatch(source, /win\.document\.write/)
})
