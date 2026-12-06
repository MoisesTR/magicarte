import test from 'node:test'
import assert from 'node:assert/strict'
import { orderReceipt, receiptRows, shareReceiptImage } from '../src/utils/orderReceipt.js'

const baseOrder = {
  order_number: 136,
  customer_name: 'Ana Pérez',
  customer_phone: '88880000',
  order_date: '2026-12-04',
  estimated_delivery_date: '2026-12-08',
  delivery_method: 'pickup',
  delivery_address: null,
  delivery_fee: 0,
  total_amount: 1200,
  order_items: [
    { product_name: 'Adornos con gorrito Navideño', quantity: 3, unit_price: 190, subtotal: 570 },
    { product_name: 'Esfera estilo vitral de anime', quantity: 1, unit_price: 630, subtotal: 630, presentation_label: 'Set de 3 Esferas', units_per_presentation: 3 },
  ],
  order_payments: [],
}

test('an unpaid order reads as a pending order with the 50% deposit due', () => {
  const receipt = orderReceipt(baseOrder)
  assert.equal(receipt.stage, 'pending')
  assert.equal(receipt.title, 'Pedido')
  assert.equal(receipt.stageLabel, 'Pendiente de anticipo')
  assert.equal(receipt.total, 1200)
  assert.equal(receipt.depositDue, 600)
  assert.equal(receipt.balance, 1200)
  assert.equal(receipt.number, '#136')
})

test('a partly paid order lists each payment and the balance left', () => {
  const receipt = orderReceipt({
    ...baseOrder,
    order_payments: [{ amount: 600, method: 'transferencia', paid_at: '2026-12-04' }],
  })
  assert.equal(receipt.stage, 'deposit')
  assert.equal(receipt.title, 'Comprobante')
  assert.equal(receipt.stageLabel, 'Anticipo recibido')
  assert.deepEqual(receipt.payments, [{ date: '2026-12-04', method: 'Transferencia', amount: 600 }])
  assert.equal(receipt.paid, 600)
  assert.equal(receipt.balance, 600)
  assert.equal(receipt.depositDue, 0)
})

test('a fully paid order reads as paid with nothing left', () => {
  const receipt = orderReceipt({
    ...baseOrder,
    order_payments: [{ amount: 1200, method: 'tarjeta', paid_at: '2026-12-04' }],
  })
  assert.equal(receipt.stage, 'paid')
  assert.equal(receipt.stageLabel, 'Pagado')
  assert.equal(receipt.payments[0].method, 'Tarjeta')
  assert.equal(receipt.balance, 0)
})

test('items keep quantity, unit price, subtotal and the set they came in', () => {
  const { items } = orderReceipt(baseOrder)
  assert.deepEqual(items[0], { name: 'Adornos con gorrito Navideño', detail: null, quantity: 3, unitPrice: 190, subtotal: 570, perSet: false })
  assert.equal(items[1].perSet, true)
  assert.equal(items[1].detail, 'Set de 3 Esferas (3 piezas)')
})

test('a pickup with no agreed point reads as delivery still to confirm', () => {
  const { delivery } = orderReceipt(baseOrder)
  assert.equal(delivery.label, 'Entrega por confirmar')
  assert.equal(delivery.detail, null)
  assert.equal(delivery.date, '2026-12-08')
})

test('a pickup names only the point written on the order', () => {
  assert.equal(orderReceipt({ ...baseOrder, delivery_address: 'Puente el Eden' }).delivery.label, 'Retiro en Puente El Edén')
  assert.equal(orderReceipt({ ...baseOrder, delivery_address: 'Retira en Campo Bruce' }).delivery.label, 'Retiro en Campo Bruce')
})

test('delivery orders show the address, recipient and fee, and the total includes the fee', () => {
  const receipt = orderReceipt({
    ...baseOrder,
    delivery_method: 'delivery',
    delivery_address: 'Barrio Ejemplo, Managua',
    recipient_name: 'Ana',
    delivery_fee: 90,
  })
  assert.equal(receipt.delivery.label, 'Delivery en Managua')
  assert.equal(receipt.delivery.detail, 'Barrio Ejemplo, Managua · Recibe: Ana')
  assert.equal(receipt.deliveryFee, 90)
  assert.equal(receipt.productTotal, 1200)
  assert.equal(receipt.total, 1290)
  assert.equal(receipt.depositDue, 645)
})

test('a Managua delivery without a fee yet shows the shipping cost as pending', () => {
  const receipt = orderReceipt({ ...baseOrder, delivery_method: 'delivery', delivery_address: 'Barrio Ejemplo, Managua', delivery_fee: 0 })
  assert.equal(receipt.deliveryPending, true)
  const rows = receiptRows(receipt, (value) => `C$${value}`).map(row => [row.text, row.right || ''].join(' | '))
  assert.ok(rows.includes('Envío | Por confirmar'))
  assert.ok(rows.includes('Total (sin envío) | C$1200'))
})

test('a pickup at a named point or a charged delivery has nothing pending', () => {
  const money = (value) => `C$${value}`
  const pickup = receiptRows(orderReceipt({ ...baseOrder, delivery_address: 'Campo Bruce' }), money).map(row => [row.text, row.right || ''].join(' | '))
  assert.ok(pickup.includes('Total | C$1200'))
  assert.ok(!pickup.some(row => row.startsWith('Envío')))
  const charged = receiptRows(orderReceipt({ ...baseOrder, delivery_method: 'delivery', delivery_address: 'Barrio Ejemplo', delivery_fee: 90 }), money).map(row => [row.text, row.right || ''].join(' | '))
  assert.ok(charged.includes('Envío | C$90'))
  assert.ok(charged.includes('Total | C$1290'))
})

test('shipments by CargoTrans are named as such', () => {
  const { delivery } = orderReceipt({ ...baseOrder, delivery_method: 'delivery', delivery_address: 'CargoTrans Estelí' })
  assert.equal(delivery.label, 'Envío por CargoTrans')
  assert.equal(delivery.detail, 'CargoTrans Estelí')
})

test('the drawn rows carry the totals, payments and balance customers need', () => {
  const money = (value) => `C$${value}`
  const rows = receiptRows(orderReceipt({
    ...baseOrder,
    order_payments: [{ amount: 600, method: 'transferencia', paid_at: '2026-12-04' }],
  }), money).map(row => [row.text, row.right || ''].join(' | '))
  assert.ok(rows.includes('Total (sin envío) | C$1200'))
  assert.ok(rows.includes('Envío | Por confirmar'))
  assert.ok(rows.some(row => row.startsWith('Transferencia') && row.endsWith('C$600')))
  assert.ok(rows.includes('Saldo pendiente | C$600'))
  assert.ok(rows.includes('Entrega por confirmar | '))
})

test('a pending order shows the deposit to pay instead of a balance', () => {
  const rows = receiptRows(orderReceipt(baseOrder), (value) => `C$${value}`).map(row => [row.text, row.right || ''].join(' | '))
  assert.ok(rows.includes('Anticipo para agendar (50%) | C$600'))
  assert.ok(!rows.some(row => row.startsWith('Saldo pendiente')))
})

test('sharing uses the phone share sheet when it accepts image files', async () => {
  const shared = []
  const environment = {
    File: class { constructor(parts, name, options) { Object.assign(this, { parts, name, options }) } },
    navigator: { canShare: () => true, share: async (data) => { shared.push(data) } },
  }
  const result = await shareReceiptImage('blob', 'Comprobante-136.png', environment)
  assert.equal(result, 'shared')
  assert.equal(shared[0].files[0].name, 'Comprobante-136.png')
  assert.equal(shared[0].files[0].options.type, 'image/png')
})

test('closing the share sheet is not treated as an error', async () => {
  const environment = {
    File: class {},
    navigator: { canShare: () => true, share: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }) } },
  }
  assert.equal(await shareReceiptImage('blob', 'a.png', environment), 'cancelled')
})

test('without a share sheet the image is downloaded', async () => {
  const clicked = []
  const environment = {
    navigator: {},
    URL: { createObjectURL: () => 'blob:url', revokeObjectURL: () => {} },
    document: {
      body: { appendChild() {}, removeChild() {} },
      createElement: () => ({ click() { clicked.push({ href: this.href, download: this.download }) } }),
    },
    setTimeout: (fn) => fn(),
  }
  assert.equal(await shareReceiptImage('blob', 'Comprobante-136.png', environment), 'downloaded')
  assert.deepEqual(clicked, [{ href: 'blob:url', download: 'Comprobante-136.png' }])
})

test('while money is owed the receipt says the rest is paid once the order is ready', () => {
  const note = 'El saldo se cancela cuando su pedido esté listo, antes de enviárselo.'
  const texts = (order) => receiptRows(orderReceipt(order), String).map(row => row.text)
  assert.ok(texts(baseOrder).includes('El 50% restante se cancela cuando su pedido esté listo, antes de enviárselo.'))
  assert.ok(texts({ ...baseOrder, order_payments: [{ amount: 600, method: 'transferencia', paid_at: '2026-12-04' }] }).includes(note))
  assert.ok(!texts({ ...baseOrder, order_payments: [{ amount: 1200, method: 'tarjeta', paid_at: '2026-12-04' }] }).some(text => text.includes('se cancela')))
})

const rowTexts = (order) => receiptRows(orderReceipt(order), (value) => `C$${value}`).map(row => [row.text, row.right || ''].join(' | '))

test('unit prices read "c/u" for loose pieces and "por set" for sets, and are left out for a single one', () => {
  const rows = rowTexts({
    ...baseOrder,
    order_items: [
      { product_name: 'Adorno', quantity: 3, unit_price: 190, subtotal: 570 },
      { product_name: 'Esfera de anime', quantity: 1, unit_price: 630, subtotal: 630, presentation_label: 'Set de 3 Esferas', units_per_presentation: 3 },
      { product_name: 'Esfera Pokémon', quantity: 2, unit_price: 620, subtotal: 1240, presentation_label: 'Set de 3 Esferas', units_per_presentation: 3 },
      { product_name: 'Llavero', quantity: 1, unit_price: 100, subtotal: 100 },
    ],
  })
  assert.ok(rows.includes('C$190 c/u | '))
  assert.ok(rows.includes('Set de 3 Esferas (3 piezas) | '))
  assert.ok(rows.includes('Set de 3 Esferas (6 piezas) · C$620 por set | '))
  assert.ok(!rows.some(row => row.includes('c/u') && row.includes('630')))
  const llavero = rows.indexOf('1 × Llavero | C$100')
  assert.ok(llavero >= 0)
  assert.ok(!rows[llavero + 1].startsWith('C$100'))
})

test('a fully paid order closes with "Pagado completo" instead of a zero balance', () => {
  const rows = rowTexts({ ...baseOrder, order_payments: [{ amount: 1200, method: 'tarjeta', paid_at: '2026-12-04' }] })
  assert.ok(rows.includes('Pagado completo ✓ | '))
  assert.ok(!rows.some(row => row.startsWith('Saldo pendiente')))
})

test('an order with no payments says so in plain words', () => {
  assert.ok(rowTexts(baseOrder).includes('Aún no hay pagos | '))
})
