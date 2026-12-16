import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const fixture = (order_number, fields = {}) => ({
  id: String(order_number), order_number, order_date: '2026-11-04', created_at: '2026-11-04T18:00:00Z',
  customer_name: 'Cliente de prueba', status: 'pending', priority: 'normal',
  total_amount: 100, order_items: [], order_payments: [], ...fields,
})
const Receipt = () => React.createElement('button', null, 'Comprobante')
const CompactRow = () => null
const Gallery = () => null

function pathTo(tree, predicate, ancestors = []) {
  if (Array.isArray(tree)) return tree.map(child => pathTo(child, predicate, ancestors)).find(Boolean)
  if (!React.isValidElement(tree)) return null
  const path = [...ancestors, tree]
  return predicate(tree) ? path : pathTo(tree.props.children, predicate, path)
}

async function load(path) {
  const source = await readFile(new URL(`../src/${path}`, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  return {
    source,
    create(resolve, storage) {
      const module = { exports: {} }
      new Function('require', 'module', 'exports', 'localStorage', code)(resolve, module, module.exports, storage)
      return module.exports.default
    },
  }
}

function resolveImport(name) {
  if (name.endsWith('/OrderReceiptButton')) return Receipt
  if (name.endsWith('/OrderCompactRow')) return CompactRow
  if (name.endsWith('/DesignGallery')) return Gallery
  if (name.endsWith('/finance')) return { ...require('../src/utils/finance.js'), nicaraguaToday: () => '2026-12-10' }
  if (name.includes('/utils/')) return require(`../src/utils/${name.split('/').pop()}.js`)
  if (name.includes('/components/') || name.includes('/data/')) return () => null
  return require(name)
}

async function ordersView(state, storage = { getItem: () => null, setItem() {} }) {
  const page = await load('pages/Orders.jsx')
  const names = [...page.source.matchAll(/const \[(\w+),\s*\w+\] = useState/g)].map(match => match[1])
  const overrides = { user: { id: 'owner' }, checkingAuth: false, ...state }
  const updates = new Map()
  let cursor = 0
  const Orders = page.create(name => {
    if (name === 'react') return {
      useEffect() {}, useRef: current => ({ current }),
      useState(initial) {
        const key = names[cursor++]
        const value = key in overrides ? overrides[key] : typeof initial === 'function' ? initial() : initial
        return [value, next => updates.set(key, next)]
      },
    }
    if (name === 'react-router-dom') return { useLocation: () => ({ search: '' }), useNavigate: () => () => {} }
    if (name.endsWith('/BusinessContext')) return { useBusiness: () => ({ currentBusinessId: 1, currentBusiness: { slug: 'magicarte' } }) }
    if (name.endsWith('/supabaseClient')) return { supabase: {} }
    if (name.endsWith('/useOrderCostQuotes')) return () => ({})
    if (name.endsWith('/useOrderDeepLink')) return () => {}
    if (name.endsWith('/useBoardTouchDrag')) return () => ({ nativeDrag: true, cardTouchProps: () => ({ onTouchStart() {} }), consumeClick: () => false })
    return resolveImport(name)
  }, storage)
  return { tree: Orders(), updates }
}

test('the default order comparator sorts registration date newest first, regardless of payment', async () => {
  const { orderComparator } = await import('../src/utils/orderSort.js')
  const older = fixture(1, { order_payments: [{ amount: 100 }] })
  const newer = fixture(2, { created_at: '2026-11-10T00:00:00Z' })
  assert.deepEqual([older, newer].sort(orderComparator()), [newer, older])
})

test('the order comparator sorts each explicit selector and puts missing delivery dates last', async () => {
  const { orderComparator } = await import('../src/utils/orderSort.js')
  const first = fixture(1, { priority: 'low', order_date: '2026-11-03', estimated_delivery_date: '2026-11-06' })
  const second = fixture(2, { priority: 'urgent', order_date: '2026-11-04', estimated_delivery_date: '2026-11-07' })
  const missing = fixture(3)
  assert.deepEqual([first, second].sort(orderComparator('priority')), [second, first])
  assert.deepEqual([first, second].sort(orderComparator('order_date')), [second, first])
  const byDelivery = orderComparator('delivery_date')
  assert.deepEqual([second, missing, first].sort(byDelivery), [first, second, missing])
  assert.equal(byDelivery(missing, fixture(4)), 0)
})

test('detailed list uses the selected order comparator, not payment status', async () => {
  const older = fixture(1, { priority: 'urgent', order_payments: [{ amount: 100 }] })
  const newer = fixture(2, { created_at: '2026-11-10T00:00:00Z' })
  const headings = tree => [...renderToStaticMarkup(tree).matchAll(/Pedido #(\d+)/g)].map(match => match[1])
  const detailed = { getItem: key => (key === 'ordersListDensity' ? 'detailed' : null), setItem() {} }
  assert.deepEqual(headings((await ordersView({ orders: [older, newer] }, detailed)).tree), ['2', '1'])
  assert.deepEqual(headings((await ordersView({ orders: [newer, older], sortBy: 'priority' }, detailed)).tree), ['1', '2'])
})

test('the completed board column is only selected for a different specific month', async () => {
  const { boardColumnsFor } = await import('../src/utils/orderBoard.js')
  const active = ['pending', 'confirmed', 'in_progress', 'ready']
  const keys = month => boardColumnsFor(month, '2026-12').map(column => column.key)
  assert.deepEqual(keys('2026-12'), active)
  assert.deepEqual(keys('all'), active)
  assert.deepEqual(keys('2026-11'), [...active, 'completed'])
  assert.equal(boardColumnsFor('2026-11', '2026-12').at(-1).label, 'Entregado')
})

test('the historical board shows completed orders from the chosen month despite the status filter', async () => {
  const fields = { status: 'completed', priority: 'urgent', is_gift: true, client_id: 'test-client', follow_up_reason: 'design_approved' }
  const matching = [
    fixture(1, { ...fields, created_at: '2026-12-01T00:00:00Z' }),
    fixture(2, { ...fields, order_date: null }),
  ]
  const excluded = [
    { order_date: '2026-12-01' },
    { order_date: null, created_at: '2026-12-01T00:00:00Z' },
    { priority: 'low' },
    { is_gift: false },
    { order_payments: [{ amount: 100 }] },
    { client_id: 'different-client' },
    { follow_up_reason: null },
    { status: 'canceled' },
  ].map((overrides, i) => fixture(i + 3, { ...fields, ...overrides }))
  const state = {
    orders: [...matching, ...excluded], viewMode: 'board', filterMonth: '2026-11',
    filterPriority: 'urgent', filterGift: 'only_gifts', filterPayment: 'unpaid',
    filterClientId: 'test-client', filterDesign: 'design_approved',
  }
  const { tree } = await ordersView(state)
  const html = renderToStaticMarkup(tree)
  assert.match(html, />Entregado</)
  assert.deepEqual([...html.matchAll(/>#(\d+)</g)].map(match => match[1]), ['1', '2'])
  for (const filterMonth of ['2026-12', 'all']) {
    const other = await ordersView({ ...state, filterMonth })
    assert.doesNotMatch(renderToStaticMarkup(other.tree), />Entregado</)
  }
})

test('the list density defaults to compact, persists, and opens the normal editor in compact mode', async () => {
  const order = fixture(1)
  const values = new Map()
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }
  const compact = await ordersView({ orders: [order] }, storage)
  const toggle = pathTo(compact.tree, node => node.type === 'button' && node.props.children === 'Vista detallada')?.at(-1)
  assert.ok(toggle, 'offers detailed view while compact is the default')
  const row = pathTo(compact.tree, node => node.type === CompactRow)?.at(-1)
  assert.ok(row, 'uses the compact row by default')
  row.props.onEdit()
  assert.equal(compact.updates.get('editingOrder'), order)
  assert.equal(compact.updates.get('showForm'), true)
  toggle.props.onClick()
  const detailed = await ordersView({ orders: [order] }, storage)
  assert.ok(pathTo(detailed.tree, node => node.type === 'button' && node.props.children === 'Vista compacta'))
  assert.ok(!pathTo(detailed.tree, node => node.type === CompactRow), 'detailed view drops the compact row')
})

test('the density toggle works even if local storage throws on read and write', async () => {
  const denied = () => { throw new Error('Storage is unavailable') }
  const { tree, updates } = await ordersView({}, { getItem: denied, setItem: denied })
  const toggle = pathTo(tree, node => node.type === 'button' && node.props.children === 'Vista detallada')?.at(-1)
  assert.ok(toggle, 'falls back to the compact default')
  assert.doesNotThrow(() => toggle.props.onClick())
  assert.ok([...updates.values()].includes('detailed'))
})

test('the compact row renders the order essentials and wraps content at narrow widths', async () => {
  const row = (await load('components/OrderCompactRow.jsx')).create(resolveImport)
  const order = fixture(42, { sold_by: 'Persona de prueba', estimated_delivery_date: '2026-11-11', delivery_fee: 20, order_payments: [{ amount: 40 }] })
  const props = { order, customerName: order.customer_name, statusLabel: 'Pendiente', statusColor: 'bg-yellow-100', showSeller: true }
  const html = renderToStaticMarkup(React.createElement(row, props))
  for (const text of ['#42', 'Cliente de prueba', 'Pendiente', 'bg-yellow-100', 'Entrega:', '11/11/2026', 'Total: C$ 120', 'Saldo pendiente: C$ 80', 'Vendido por: Persona de prueba', 'Comprobante', 'min-w-0', 'flex-wrap']) {
    assert.ok(html.includes(text), `row contains ${text}`)
  }
  const noSeller = renderToStaticMarkup(React.createElement(row, { ...props, order: fixture(42) }))
  assert.doesNotMatch(noSeller, /Vendido por/)
})

test('a board receipt cannot reach the editor or sit inside desktop or touch drag handlers', async () => {
  const order = fixture(1)
  const { tree, updates } = await ordersView({ orders: [order], viewMode: 'board' })
  const receiptPath = pathTo(tree, node => node.type === Receipt && node.props.order === order)
  assert.ok(receiptPath, 'renders the actual receipt action inside the board')
  const ancestors = receiptPath.slice(0, -1)
  assert.equal(ancestors.some(node => node.props.draggable || node.props.onDragStart || node.props.onTouchStart), false)
  const event = { stopped: false, stopPropagation() { this.stopped = true } }
  for (const node of ancestors.reverse()) {
    node.props.onClick?.(event)
    if (event.stopped) break
  }
  assert.equal(updates.has('editingOrder'), false)
  const dragBody = pathTo(tree, node => node.props.draggable && node.props.onTouchStart)?.at(-1)
  assert.ok(dragBody, 'order body still supports both types of drag')
})

const viewButtons = tree => {
  const buttons = []
  const walk = node => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!React.isValidElement(node)) return
    if (node.type === 'button' && 'aria-pressed' in node.props) buttons.push(node)
    walk(node.props.children)
  }
  walk(tree)
  return buttons
}

test('the orders page switches between list, board and designs views and remembers the choice', async () => {
  const saved = []
  const { tree, updates } = await ordersView({ viewMode: 'designs' }, { getItem: () => null, setItem: (key, value) => saved.push([key, value]) })
  const buttons = viewButtons(tree)
  assert.deepEqual(buttons.map(b => b.props.children), ['Lista', 'Tablero', 'Diseños'], 'the route has its own page')
  assert.deepEqual(buttons.map(b => b.props['aria-pressed']), [false, false, true])
  buttons[1].props.onClick()
  assert.equal(updates.get('viewMode'), 'board')
  assert.deepEqual(saved, [['ordersViewMode', 'board']])
})

test('a saved designs preference opens the designs view', async () => {
  const { tree } = await ordersView({}, { getItem: key => key === 'ordersViewMode' ? 'designs' : null, setItem() {} })
  assert.ok(pathTo(tree, node => node.type === Gallery), 'renders the design gallery')
})

test('the designs view gets the searched orders, today and the design updater', async () => {
  const match = fixture(1, { follow_up_reason: 'design_todo' })
  const other = fixture(2, { customer_name: 'Otra persona', follow_up_reason: 'design_todo' })
  const { tree } = await ordersView({ orders: [match, other], viewMode: 'designs', searchQuery: 'cliente' })
  const gallery = pathTo(tree, node => node.type === Gallery).at(-1)
  assert.deepEqual(gallery.props.orders, [match])
  assert.match(gallery.props.today, /^\d{4}-\d{2}-\d{2}$/, 'today as a date, from the Nicaragua week')
  assert.equal(typeof gallery.props.onAdvance, 'function')
  assert.equal(typeof gallery.props.onOpen, 'function')
})

test('the designs view keeps a machine batch of pieces on this device', async () => {
  const saved = []
  const pieces = [{ id: 'p1', label: 'Luna', done: false }, { id: 'p2', label: 'Max', done: false }]
  const first = fixture(1, { follow_up_reason: 'design_approved', order_items: [{ quantity: 2 }], order_production_pieces: pieces })
  const storage = { getItem: key => (key === 'designPrintBatch' ? '["p1"]' : null), setItem: (key, value) => saved.push([key, value]) }
  const { tree, updates } = await ordersView({ orders: [first], viewMode: 'designs' }, storage)
  const gallery = pathTo(tree, node => node.type === Gallery).at(-1)
  assert.deepEqual(gallery.props.printBatch.ids, ['p1'])
  assert.equal(gallery.props.printBatch.pieces, 1)
  assert.equal(gallery.props.businessId, 1)
  for (const handler of ['onAddToBatch', 'onRemoveFromBatch', 'onMarkPrinted', 'onPiecesChange']) {
    assert.equal(typeof gallery.props[handler], 'function', handler)
  }
  gallery.props.onTogglePiece('p2')
  assert.deepEqual(updates.get('printBatchIds'), ['p1', 'p2'])
  gallery.props.onRemoveFromBatch(first)
  gallery.props.onClearBatch()
  assert.deepEqual(saved, [['designPrintBatch', '["p1","p2"]'], ['designPrintBatch', '[]'], ['designPrintBatch', '[]']])
})


const chipButton = (tree, label) => pathTo(tree, node => node.type === 'button' && node.props.children === label)?.at(-1)

test('the delivery filters offer tomorrow, and the designs view only gets tomorrow\'s orders with it', async () => {
  const { nicaraguaWeek, addDays } = await import('../src/utils/finance.js')
  const tomorrow = addDays(nicaraguaWeek().today, 1)
  const due = fixture(1, { follow_up_reason: 'design_todo', estimated_delivery_date: tomorrow })
  const later = fixture(2, { follow_up_reason: 'design_todo', estimated_delivery_date: addDays(tomorrow, 3) })
  const { tree, updates } = await ordersView({ orders: [due, later], viewMode: 'designs', filterDelivery: 'tomorrow' })
  assert.deepEqual(pathTo(tree, node => node.type === Gallery).at(-1).props.orders, [due])
  const all = await ordersView({ orders: [due, later], viewMode: 'board' })
  chipButton(all.tree, 'Mañana').props.onClick()
  assert.equal(all.updates.get('filterDelivery'), 'tomorrow')
  assert.ok(updates)
})

test('the urgent chip filters every view to urgent orders and back', async () => {
  const urgent = fixture(1, { follow_up_reason: 'design_todo', priority: 'urgent' })
  const normal = fixture(2, { follow_up_reason: 'design_todo' })
  const off = await ordersView({ orders: [urgent, normal], viewMode: 'designs' })
  chipButton(off.tree, '🔥 Urgentes').props.onClick()
  assert.equal(off.updates.get('filterPriority'), 'urgent')
  const on = await ordersView({ orders: [urgent, normal], viewMode: 'designs', filterPriority: 'urgent' })
  assert.deepEqual(pathTo(on.tree, node => node.type === Gallery).at(-1).props.orders, [urgent])
  chipButton(on.tree, '🔥 Urgentes').props.onClick()
  assert.equal(on.updates.get('filterPriority'), 'all')
})

test('searching finds a client in every month and status, whatever date filter is on', async () => {
  const detailed = { getItem: key => (key === 'ordersListDensity' ? 'detailed' : null), setItem() {} }
  const headings = tree => [...renderToStaticMarkup(tree).matchAll(/Pedido #(\d+)/g)].map(match => match[1]).sort()
  const delivered = fixture(1, { status: 'completed', order_date: '2026-10-02', estimated_delivery_date: '2026-10-05', order_payments: [{ amount: 100 }] })
  const open = fixture(2, { estimated_delivery_date: '2026-12-20' })
  const someoneElse = fixture(3, { customer_name: 'Otra persona', status: 'completed', order_date: '2026-10-02', order_payments: [{ amount: 100 }] })
  const orders = [delivered, open, someoneElse]
  for (const filters of [{}, { filterDelivery: 'today' }, { selectedDay: '2026-12-11' }, { filterMonth: '2026-11' }]) {
    const { tree } = await ordersView({ orders, searchQuery: 'cliente', ...filters }, detailed)
    assert.deepEqual(headings(tree), ['1', '2'], JSON.stringify(filters))
  }
  assert.deepEqual(headings((await ordersView({ orders }, detailed)).tree), ['2'], 'without a search only active orders show')
  assert.deepEqual(headings((await ordersView({ orders, searchQuery: 'cliente', filterStatus: 'pending' }, detailed)).tree), ['2'], 'a chosen status still applies')
})

test('searching on the board shows delivered orders from any month in Entregado', async () => {
  const delivered = fixture(1, { status: 'completed', order_date: '2026-10-02', order_payments: [{ amount: 100 }] })
  const { tree } = await ordersView({ orders: [delivered, fixture(2, { customer_name: 'Otra persona', status: 'completed' })], viewMode: 'board', searchQuery: 'cliente' })
  const html = renderToStaticMarkup(tree)
  assert.match(html, />Entregado</)
  assert.deepEqual([...html.matchAll(/>#(\d+)</g)].map(match => match[1]), ['1'])
})
