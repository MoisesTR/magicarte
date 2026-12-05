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
  assert.deepEqual(items[0], { name: 'Adornos con gorrito Navideño', detail: null, quantity: 3, unitPrice: 190, subtotal: 570 })
  assert.equal(items[1].detail, 'Set de 3 Esferas (3 piezas)')
})

test('pickup orders name the two pickup points', () => {
  const { delivery } = orderReceipt(baseOrder)
  assert.equal(delivery.label, 'Retiro en punto de entrega')
  assert.equal(delivery.detail, 'Campo Bruce o Puente El Edén')
  assert.equal(delivery.date, '2026-12-08')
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
  assert.ok(rows.includes('Total | C$1200'))
  assert.ok(rows.some(row => row.startsWith('Transferencia') && row.endsWith('C$600')))
  assert.ok(rows.includes('Saldo pendiente | C$600'))
  assert.ok(rows.includes('Retiro en punto de entrega | '))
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
