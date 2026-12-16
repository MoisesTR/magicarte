import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { createRequire } from 'node:module'
import * as constants from '../src/utils/constants.js'
import * as presentations from '../src/utils/productPresentations.js'
import * as productionPieces from '../src/utils/productionPieces.js'
import * as quoteForms from '../src/utils/quoteForms.js'
import * as payments from '../src/utils/orderPayments.js'
import * as clientLink from '../src/utils/orderClientLink.js'
import * as finance from '../src/utils/finance.js'
import * as itemSave from '../src/utils/orderItemsSave.js'
const require = createRequire(import.meta.url)
// A filled order form: one custom item, as the owner would type it.
const orderForm = ({ customer_name = '', customer_phone = '', product = 'Modelo', price = 300 } = {}) => ({
  ...quoteForms.newOrderForm('2026-11-20'),
  customer_name,
  customer_phone,
  items: [{ _key: 'k', product_id: null, product_query: product, product_name: product, product_description: '', quantity: 1, unit_price: price, hours_needed: 0, rush_fee: 0, is_custom: true }],
})
function find(tree, predicate) {
  if (!tree || typeof tree !== 'object') return null
  if (Array.isArray(tree)) return tree.map(child => find(child, predicate)).find(Boolean)
  if (predicate(tree)) return tree
  return find(tree.props?.children, predicate)
}
async function page(file, initial, { failCreateOnce = false, failClientLink = false, editingOrder = null, businessSlug = 'hikari', orders = [], viewMode = 'list' } = {}) {
  const source = await readFile(file, 'utf8')
  const stateNames = [...source.matchAll(/const \[(\w+),\s*\w+\] = useState/g)].map(match => match[1])
  let form = structuredClone(initial), cursor = 0
  let showForm = orders.length === 0
  const calls = [], module = { exports: {} }
  const react = {
    useEffect() {}, useMemo: fn => fn(), useRef: current => ({ current }),
    useState(initial) {
      const name = stateNames[cursor++]
      if (name === 'formData') return [form, update => { form = typeof update === 'function' ? update(form) : update }]
      if (name === 'editingOrder') return [editingOrder, order => { editingOrder = order }]
      if (name === 'showForm') return [showForm, show => { showForm = show }]
      const overrides = { user: { id: 'owner' }, checkingAuth: false, orders, viewMode }
      return [name in overrides ? overrides[name] : typeof initial === 'function' ? initial() : initial, () => {}]
    },
  }
  const mutation = name => async (...args) => { calls.push([name, ...args]); if (name === 'createOrder' && failCreateOnce && calls.filter(([operation]) => operation === name).length === 1) return { error: new Error('Temporary save failure') }; return { data: [{ id: 'order' }], error: null } }
  const imports = {
    react,
    'react-router-dom': { useLocation: () => ({ pathname: '/admin/orders', search: '', hash: '' }), useNavigate: () => () => {} },
    'react-hot-toast': { __esModule: true, default: { error: message => calls.push(['error', message]), success() {} } },
  }
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  new Function('require', 'module', 'exports', 'localStorage', code)(name => {
    if (name in imports) return imports[name]
    if (name.endsWith('/useOrderCostQuotes')) return { __esModule: true, default: () => ({ data: {}, isFetching: false, error: null }) }
    if (name.endsWith('/useOrderDeepLink')) return { __esModule: true, default() {} }
    if (name.endsWith('/useBoardTouchDrag')) return { __esModule: true, default: () => ({ nativeDrag: true, draggingId: null, hoverStatus: null, ghost: null, cardTouchProps: () => ({}), consumeClick: () => false }) }
    if (name.endsWith('/BusinessContext')) return { useBusiness: () => ({ currentBusinessId: 2, currentBusiness: { slug: businessSlug } }) }
    if (name.endsWith('/supabaseClient')) return { supabase: {} }
    if (name.endsWith('/orderClientLink')) return clientLink
    if (name.endsWith('/phone')) return require('../src/utils/phone.js')
    if (name.endsWith('/orderStatusUpdate')) return require('../src/utils/orderStatusUpdate.js')
    if (name.endsWith('/orderBoard')) return require('../src/utils/orderBoard.js')
    if (name.endsWith('/orderSort')) return require('../src/utils/orderSort.js')
    if (name.endsWith('/finance')) return finance
    if (name.endsWith('/orderItemsSave')) return itemSave
    if (name.endsWith('/data/clients')) return new Proxy({}, { get: (_, method) => async (...args) => { calls.push([method, ...args]); if (failClientLink) return { data: null, error: new Error('Client unavailable') }; return { data: method === 'createClientReturning' ? { id: 'client' } : null, error: null } } })
    if (name.includes('/data/')) return new Proxy({}, { get: (_, method) => mutation(method) })
    if (name.endsWith('/productPresentations')) return presentations
    if (name.endsWith('/productionPieces')) return productionPieces
    if (name.endsWith('/quoteForms')) return quoteForms
    if (name.endsWith('/constants')) return constants
    if (name.endsWith('/orderPayments')) return payments
    if (name.endsWith('/orderDesign')) return require('../src/utils/orderDesign.js')
    if (name.endsWith('/autoRefresh')) return require('../src/utils/autoRefresh.js')
    if (name.endsWith('/orderNotes')) return require('../src/utils/orderNotes.js')
    if (name.endsWith('/deliveryTag')) return require('../src/utils/deliveryTag.js')
    if (name.endsWith('/printBatch')) return require('../src/utils/printBatch.js')
    if (name.endsWith('/deliveryRoute')) return require('../src/utils/deliveryRoute.js')
    if (name.endsWith('/orderLabels')) return require('../src/utils/orderLabels.js')
    if (name.includes('/components/')) return { __esModule: true, default: props => props.children || null }
    return require(name)
  }, module, module.exports, { getItem: key => (key === 'ordersListDensity' ? 'detailed' : null) })
  const render = () => { cursor = 0; return module.exports.default() }
  return { calls, render, get form() { return form } }
}

test('main matched catalog item exposes editable engraving without switching product identity', async () => {
  const form = orderForm({ customer_name: 'Cliente', product: 'Vitral' })
  form.items[0] = { ...form.items[0], product_id: 'vitral', is_custom: false, product_description: 'Alma Medina', product_query: 'Vitral' }
  const h = await page('src/pages/Orders.jsx', form)
  const description = find(h.render(), node => ['textarea', 'input'].includes(node.type) && node.props.value === 'Alma Medina')
  assert.ok(description, 'catalog engraving must be visible and editable')
  description.props.onChange({ target: { value: 'Alma María Medina' } })
  assert.equal(h.form.items[0].product_description, 'Alma María Medina')
  assert.equal(h.form.items[0].product_id, 'vitral')
  await find(h.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  const rows = h.calls.find(([name]) => name === 'insertOrderItems')[1]
  assert.equal(rows[0].product_description, 'Alma María Medina')
  assert.equal(rows[0].product_id, 'vitral')
})

for (const file of ['src/pages/Orders.jsx', 'src/pages/hikari/Orders.jsx']) {
  test(`${file} inserts the resolved client id when saving`, async () => {
    const h = await page(file, orderForm({ customer_name: 'Ana', customer_phone: '+505 8421 6792' }))
    await find(h.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
    const saved = h.calls.find(([name]) => name === 'createOrder')[1]
    assert.equal(saved.client_id, 'client')
    assert.equal(h.calls.find(([name]) => name === 'findClientByNormalizedPhone')[1], '84216792')
    assert.ok(h.calls.findIndex(([name]) => name === 'createClientReturning') < h.calls.findIndex(([name]) => name === 'createOrder'))
  })

  test(`${file} client failure still saves order and warns only after successful save`, async t => {
    t.mock.method(console, 'error', () => {})
    for (const failCreateOnce of [false, true]) {
      const h = await page(file, orderForm({ customer_name: 'Ana', customer_phone: '84216792' }), { failClientLink: true, failCreateOnce })
      await find(h.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
      assert.equal(h.calls.find(([name]) => name === 'createOrder')[1].client_id, null)
      const warning = h.calls.findIndex(([name, message]) => name === 'error' && message === 'Pedido guardado, pero no se pudo vincular el cliente.')
      if (failCreateOnce) assert.equal(warning, -1)
      else assert.ok(warning > h.calls.findIndex(([name]) => name === 'insertOrderItems'))
    }
    assert.equal(console.error.mock.calls.length, 2)
  })

  test(`${file} edits link only named unlinked customers`, async () => {
    for (const [client_id, customer_name, links] of [[null, 'Ana', true], ['existing', 'Ana', false], [null, ' ', false]]) {
      if (file.includes('hikari') && !customer_name.trim()) continue // Hikari already requires a name for every save.
      const form = { ...orderForm(), client_id, customer_name }
      const h = await page(file, form, { editingOrder: { id: 'old', client_id } })
      await find(h.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
      assert.equal(h.calls.some(([name]) => name === 'createClientReturning'), links)
      assert.equal(h.calls.find(([name]) => name === 'updateOrder')[2].client_id, links ? 'client' : client_id)
    }
  })
}

test('Magic Arte edit sends no hidden follow-up or social fields, preserving existing values', async () => {
  const existing = { id: 'existing', follow_up_date: '2026-12-01', follow_up_reason: 'deposit_request', customer_social_media: '@ana' }
  const before = structuredClone(existing)
  const form = { ...orderForm({ customer_name: 'Ana', customer_phone: '+506 7254 5734' }), client_id: 'client', ...existing }
  const h = await page('src/pages/Orders.jsx', form, { editingOrder: existing })
  await find(h.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  const update = h.calls.find(([name]) => name === 'updateOrder')
  assert.ok(update, 'the actual editing handler must save successfully')
  assert.equal(update[1], 'existing')
  for (const key of ['follow_up_date', 'follow_up_reason', 'customer_social_media']) assert.equal(Object.hasOwn(update[2], key), false, key)
  assert.deepEqual(existing, before, 'editing does not mutate the loaded record')
})

const magicOrdersPage = 'src/pages/Orders.jsx'
const sellerTestOrder = {
  id: 'order-fixture', client_id: 'client-fixture', order_number: 1, customer_name: 'Cliente de prueba',
  order_date: '2026-11-20', created_at: '2026-11-20T12:00:00Z', status: 'pending', priority: 'normal',
  order_items: [], order_payments: [], total_amount: 100, sold_by: 'Ivonne',
}
const sellerField = tree => {
  const label = find(tree, node => node.type === 'label' && node.props.children === 'Vendido por')
  return label && find(tree, node => node.type === 'select' && node.props.id === label.props.htmlFor)
}
const sellerOnCard = tree => find(tree, node => node.type === 'p' && node.props.children?.[0] === 'Vendido por: ')

test('the seller list uses the exact stored names and orders select sold_by', () => {
  assert.deepEqual(constants.SELLERS, ['Benjamin', 'Ivonne', 'Moises'])
  assert.ok(constants.COLUMNS[constants.TABLE.ORDERS].split(', ').includes('sold_by'))
})

test('new and quote-prefilled orders start with no seller', () => {
  assert.equal(quoteForms.newOrderForm().sold_by, '')
  assert.equal(quoteForms.orderFormFromQuote({ name: 'Producto de prueba', quantity: 1, unit_price: 50 }).sold_by, '')
})

test('the MagicArte create form offers an unassigned option and saves the chosen seller', async () => {
  const h = await page(magicOrdersPage, orderForm({ customer_name: 'Cliente de prueba' }), { businessSlug: 'magicarte' })
  const select = sellerField(h.render())
  assert.ok(select, 'the labelled seller select is visible')
  assert.equal(select.props.value, '')
  assert.deepEqual(select.props.children.flat().map(option => [option.props.value, option.props.children]), [
    ['', 'Sin asignar'], ['Benjamin', 'Benjamin'], ['Ivonne', 'Ivonne'], ['Moises', 'Moises'],
  ])
  select.props.onChange({ target: { value: 'Moises' } })
  await find(h.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  assert.equal(h.calls.find(([name]) => name === 'createOrder')[1].sold_by, 'Moises')
})

test('editing prefills the saved seller and clearing the selection writes null', async () => {
  const h = await page(magicOrdersPage, orderForm(), { businessSlug: 'magicarte', orders: [sellerTestOrder] })
  find(h.render(), node => node.props.title === 'Editar pedido').props.onClick()
  const select = sellerField(h.render())
  assert.equal(select?.props.value, 'Ivonne')
  select.props.onChange({ target: { value: '' } })
  await find(h.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  assert.equal(h.calls.find(([name]) => name === 'updateOrder')[2].sold_by, null)
})

for (const viewMode of ['list', 'board']) {
  test(`MagicArte ${viewMode} cards only show an assigned seller`, async () => {
    const h = await page(magicOrdersPage, orderForm(), { businessSlug: 'magicarte', viewMode, orders: [sellerTestOrder] })
    assert.equal(sellerOnCard(h.render())?.props.children[1], 'Ivonne')
    const unassigned = await page(magicOrdersPage, orderForm(), { businessSlug: 'magicarte', viewMode, orders: [{ ...sellerTestOrder, sold_by: null }] })
    assert.ok(!sellerOnCard(unassigned.render()))
  })
}

test('a different business using the fallback page neither shows nor writes the seller', async () => {
  const h = await page(magicOrdersPage, orderForm(), { businessSlug: 'ema', orders: [sellerTestOrder] })
  const tree = h.render()
  assert.ok(!sellerOnCard(tree))
  find(tree, node => node.props.title === 'Editar pedido').props.onClick()
  const editor = h.render()
  assert.ok(!sellerField(editor))
  await find(editor, node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  assert.equal(Object.hasOwn(h.calls.find(([name]) => name === 'updateOrder')[2], 'sold_by'), false)
})

const pickupField = tree => {
  const label = find(tree, node => node.type === 'label' && node.props.children === 'Lugar de retiro')
  return label && find(tree, node => node.type === 'select' && node.props.id === label.props.htmlFor)
}
const addressLabel = tree => find(tree, node => node.type === 'label' && node.props.children === 'Dirección de Entrega')
const pickupForm = (fields = {}) => ({ ...orderForm({ customer_name: 'Cliente de prueba' }), delivery_method: 'pickup', ...fields })

test('a store pickup asks where it is picked up instead of a delivery address', async () => {
  const h = await page(magicOrdersPage, pickupForm(), { businessSlug: 'magicarte' })
  const tree = h.render()
  const select = pickupField(tree)
  assert.ok(select, 'the labelled pickup place select is visible')
  assert.ok(!addressLabel(tree), 'no delivery address for a pickup')
  assert.equal(select.props.value, '')
  assert.deepEqual(select.props.children.flat().map(option => [option.props.value, option.props.children]), [
    ['', 'Tienda'], ['Puente El Edén', 'Puente El Edén'], ['Campo Bruce', 'Campo Bruce'],
  ])
  select.props.onChange({ target: { value: 'Puente El Edén' } })
  await find(h.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  const saved = h.calls.find(([name]) => name === 'createOrder')[1]
  assert.equal(saved.delivery_method, 'pickup')
  assert.equal(saved.delivery_address, 'Puente El Edén')
})

test('a store pickup saves no address, even when the client has a home address', async () => {
  const h = await page(magicOrdersPage, pickupForm({ delivery_address: 'Barrio Ejemplo, casa 1' }), { businessSlug: 'magicarte' })
  assert.equal(pickupField(h.render()).props.value, '')
  await find(h.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  assert.equal(h.calls.find(([name]) => name === 'createOrder')[1].delivery_address, null)
})

test('a delivery keeps the address field and offers no pickup place', async () => {
  const tree = (await page(magicOrdersPage, orderForm(), { businessSlug: 'magicarte' })).render()
  assert.ok(addressLabel(tree))
  assert.ok(!pickupField(tree))
})

test('editing a pickup recognizes the point written on the order', async () => {
  const order = { ...sellerTestOrder, delivery_method: 'pickup', delivery_address: 'retira en el puente el eden' }
  const h = await page(magicOrdersPage, orderForm(), { businessSlug: 'magicarte', orders: [order] })
  find(h.render(), node => node.props.title === 'Editar pedido').props.onClick()
  assert.equal(pickupField(h.render())?.props.value, 'Puente El Edén')
})

const locationField = tree => {
  const label = find(tree, node => node.type === 'label' && node.props.children === 'Ubicación (link de Google Maps)')
  return label && find(tree, node => node.type === 'input' && node.props.id === label.props.htmlFor)
}

test('a delivery saves the pasted map location, trimmed', async () => {
  const h = await page(magicOrdersPage, orderForm({ customer_name: 'Cliente de prueba' }), { businessSlug: 'magicarte' })
  const field = locationField(h.render())
  assert.ok(field, 'the labelled location field is visible for a delivery')
  assert.equal(field.props.value, '')
  field.props.onChange({ target: { value: ' https://maps.google.com/?q=12.1,-86.2 ' } })
  await find(h.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  assert.equal(h.calls.find(([name]) => name === 'createOrder')[1].delivery_location, 'https://maps.google.com/?q=12.1,-86.2')
})

test('a pickup has no map location and saves none', async () => {
  const h = await page(magicOrdersPage, pickupForm({ delivery_location: 'https://maps.google.com/?q=12.1,-86.2' }), { businessSlug: 'magicarte' })
  assert.ok(!locationField(h.render()))
  await find(h.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  assert.equal(h.calls.find(([name]) => name === 'createOrder')[1].delivery_location, null)
})

test('editing a delivery shows its saved map location', async () => {
  const order = { ...sellerTestOrder, delivery_method: 'delivery', delivery_location: 'https://maps.app.goo.gl/AbCdEf123' }
  const h = await page(magicOrdersPage, orderForm(), { businessSlug: 'magicarte', orders: [order] })
  find(h.render(), node => node.props.title === 'Editar pedido').props.onClick()
  assert.equal(locationField(h.render())?.props.value, 'https://maps.app.goo.gl/AbCdEf123')
})

test('marking an order delivered registers its balance as paid', async () => {
  const owing = { id: 'o1', order_number: 7, status: 'ready', total_amount: 400, delivery_fee: 50, order_payments: [{ amount: 150 }], order_items: [], customer_name: 'Ana' }
  const paidUp = { ...owing, id: 'o2', order_number: 8, order_payments: [{ amount: 450 }] }
  const h = await page('src/pages/Orders.jsx', orderForm(), { businessSlug: 'magicarte', orders: [owing, paidUp] })
  const statusSelect = number => find(h.render(), node => node.type === 'select' && node.props['aria-label'] === `Estado del pedido #${number}`)
  await statusSelect(7).props.onChange({ target: { value: 'completed' } })
  const update = h.calls.find(([name, id]) => name === 'updateOrder' && id === 'o1')
  assert.equal(update[2].status, 'completed')
  const payment = h.calls.find(([name]) => name === 'addPayment')
  assert.equal(payment[1].order_id, 'o1')
  assert.equal(payment[1].amount, 300)
  assert.equal(payment[1].note, 'Saldo registrado al marcar como entregado')
  await statusSelect(8).props.onChange({ target: { value: 'completed' } })
  assert.equal(h.calls.filter(([name]) => name === 'addPayment').length, 1, 'a paid order gets no extra payment')
})

test('saving an edited order as delivered settles what the form still owes', async () => {
  const form = { ...orderForm({ customer_name: 'Ana', price: 300 }), status: 'completed' }
  const h = await page('src/pages/Orders.jsx', form, { editingOrder: { id: 'old', client_id: 'client', status: 'ready' }, businessSlug: 'magicarte' })
  await find(h.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  const payment = h.calls.find(([name]) => name === 'addPayment')
  assert.equal(payment[1].order_id, 'old')
  assert.equal(payment[1].amount, 300)
  const already = await page('src/pages/Orders.jsx', form, { editingOrder: { id: 'old', client_id: 'client', status: 'completed' }, businessSlug: 'magicarte' })
  await find(already.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  assert.equal(already.calls.some(([name]) => name === 'addPayment'), false, 'only the change to delivered settles')
})
