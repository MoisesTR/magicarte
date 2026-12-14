import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  monthGrid, shiftMonth, monthLabel, calendarTone, ordersByDay, CALENDAR_TONES, MAX_DAY_CHIPS, parseHiddenTones, daySummary,
  weekStartOf, weekDays, weekLabel,
} from '../src/utils/orderCalendar.js'

const require = createRequire(import.meta.url)
const today = '2026-12-12'

const order = (order_number, fields = {}) => ({
  id: `o${order_number}`, order_number, status: 'confirmed', estimated_delivery_date: today,
  customer_name: `Cliente de prueba ${order_number}`, priority: 'normal', ...fields,
})

test('a month grid starts on Monday and covers every day of the month in whole weeks', () => {
  const weeks = monthGrid('2026-12')
  assert.equal(weeks.length, 5)
  assert.ok(weeks.every(week => week.length === 7))
  assert.equal(weeks[0][0], '2026-11-30', 'December 2026 starts on a Tuesday')
  assert.equal(weeks[0][1], '2026-12-01')
  assert.equal(weeks.at(-1).at(-1), '2027-01-03')
  assert.equal(monthGrid('2027-02').length, 4, 'February 2027 starts on a Monday and fits exactly in 4 weeks')
  assert.equal(monthGrid('2026-03').length, 6, 'March 2026 spills into a sixth week')
})

test('a week starts on Monday and is labeled with its exact dates', () => {
  assert.equal(weekStartOf('2026-12-13'), '2026-12-07', 'Sunday belongs to the week that started on Monday')
  assert.equal(weekStartOf('2026-12-14'), '2026-12-14')
  assert.deepEqual(weekDays('2026-12-14'), ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'])
  assert.equal(weekLabel('2026-12-14'), '14 – 20 de diciembre de 2026')
  assert.equal(weekLabel('2026-11-30'), '30 de noviembre – 6 de diciembre de 2026')
  assert.equal(weekLabel('2026-12-28'), '28 de diciembre de 2026 – 3 de enero de 2027')
})

test('months move forward and back across years, with a Spanish label', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01')
  assert.equal(shiftMonth('2026-01', -1), '2025-12')
  assert.equal(monthLabel('2026-12'), 'Diciembre 2026')
})

test('each order gets the tone of where it stands, overdue ones standing out', () => {
  assert.equal(calendarTone(order(1, { status: 'pending' }), today), 'pending')
  assert.equal(calendarTone(order(2), today), 'confirmed')
  assert.equal(calendarTone(order(3, { status: 'in_progress' }), today), 'in_progress')
  assert.equal(calendarTone(order(4, { status: 'ready' }), today), 'ready')
  assert.equal(calendarTone(order(5, { status: 'completed', estimated_delivery_date: '2026-12-01' }), today), 'completed')
  assert.equal(calendarTone(order(6, { status: 'ready', estimated_delivery_date: '2026-12-11' }), today), 'late')
  assert.equal(calendarTone(order(7, { status: 'canceled' }), today), null)
  assert.deepEqual(Object.keys(CALENDAR_TONES), ['pending', 'confirmed', 'in_progress', 'ready', 'late', 'completed'])
})

test('orders are grouped by their delivery date, urgent first, leaving out canceled and undated ones', () => {
  const days = ordersByDay([
    order(3), order(1), order(2, { priority: 'urgent' }), order(4, { estimated_delivery_date: '2026-12-13' }),
    order(5, { status: 'canceled' }), order(6, { estimated_delivery_date: null }),
    order(7, { estimated_delivery_date: '2026-12-13T00:00:00' }),
  ], today)
  assert.deepEqual(days.get(today).map(entry => entry.order.order_number), [2, 1, 3])
  assert.deepEqual(days.get('2026-12-13').map(entry => entry.order.order_number), [4, 7])
  assert.equal(days.get(today)[0].tone, 'confirmed')
  assert.equal(days.size, 2)
})

test('states the owner hides are left out of the calendar', () => {
  const days = ordersByDay([
    order(1), order(2, { status: 'in_progress' }), order(3, { status: 'completed' }),
    order(4, { status: 'in_progress', estimated_delivery_date: '2026-12-01' }),
  ], today, ['confirmed', 'completed'])
  assert.deepEqual(days.get(today).map(entry => entry.order.order_number), [2])
  assert.deepEqual(days.get('2026-12-01').map(entry => entry.tone), ['late'], 'overdue orders follow the Atrasado filter')
  assert.deepEqual(parseHiddenTones('["completed","nope",3]'), ['completed'])
  assert.deepEqual(parseHiddenTones('no es json'), [])
  assert.deepEqual(parseHiddenTones(null), [])
})

const withPieces = (number, quantity, doneCount, fields = {}) => order(number, {
  order_items: [{ id: `i${number}`, product_name: 'Producto de prueba', quantity }],
  order_production_pieces: doneCount == null ? [] : Array.from({ length: quantity }, (_, index) => ({ id: `p${number}-${index}`, done: index < doneCount })),
  ...fields,
})

test('a day sums up the pieces still to make across its open orders', () => {
  const entries = ordersByDay([
    withPieces(1, 3, 1), withPieces(2, 4, null, { status: 'in_progress' }), withPieces(3, 2, 0, { status: 'ready' }),
    withPieces(4, 5, 0, { status: 'completed' }),
  ], today).get(today)
  assert.deepEqual(daySummary(entries), { orders: 3, pieces: 9, done: 3, left: 6 }, 'ready orders count as made; delivered ones drop out')
  assert.equal(daySummary(ordersByDay([withPieces(5, 1, 0, { status: 'completed' })], today).get(today)), null)
  assert.equal(daySummary([]), null)
})

async function loadCalendar(hooks = null) {
  const source = await readFile(new URL('../src/components/OrderCalendar.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(name => {
    if (name === 'react' && hooks) return { ...React, ...hooks }
    if (name.endsWith('/useBoardTouchDrag')) return touchDrag
    return name.includes('/utils/') ? require(`../src/utils/${name.split('/').pop()}.js`) : require(name)
  }, module, module.exports)
  return module.exports.default
}

const touchDrag = () => ({
  nativeDrag: true, draggingId: null, hoverStatus: null, ghost: null, cardTouchProps: () => ({}), consumeClick: () => false,
})

function find(tree, predicate) {
  if (Array.isArray(tree)) { for (const child of tree) { const hit = find(child, predicate); if (hit) return hit } return null }
  if (!React.isValidElement(tree)) return null
  if (typeof tree.type === 'function') return find(tree.type(tree.props), predicate)
  return predicate(tree) ? tree : find(tree.props.children, predicate)
}

const props = {
  today, month: '2026-12', onMonthChange() {}, onOpen() {}, onMoveOrder() {}, hiddenTones: [], onHiddenTonesChange() {}, week: null, onWeekChange() {},
}

test('the calendar shows the month with each order on its delivery day', async () => {
  const Calendar = await loadCalendar()
  const html = renderToStaticMarkup(React.createElement(Calendar, {
    ...props,
    orders: [order(160, { clients: { name: 'Cliente uno' } }), order(161, { estimated_delivery_date: '2026-12-20', status: 'ready' })],
  }))
  assert.match(html, /Diciembre 2026/)
  assert.match(html, /aria-label="Abrir pedido #160"/)
  assert.match(html, /#160 Cliente uno/)
  assert.match(html, /title="#161 Cliente de prueba 161 · Listo · entrega domingo 20 de diciembre de 2026 · Retira · Tienda"/)
  for (const tone of Object.values(CALENDAR_TONES)) assert.ok(html.includes(tone.label), `legend shows ${tone.label}`)
  assert.match(html, /aria-current="date"/, 'today is marked')
})

test('each order shows whether it is delivered or picked up', async () => {
  const Calendar = await loadCalendar()
  const html = renderToStaticMarkup(React.createElement(Calendar, {
    ...props,
    orders: [
      order(1, { delivery_method: 'delivery', delivery_address: 'Dirección de prueba' }),
      order(2, { delivery_method: 'pickup', delivery_address: 'Puente El Edén' }),
      order(3, { delivery_method: 'delivery', delivery_address: 'CargoTrans Oriente' }),
    ],
  }))
  assert.match(html, /aria-label="Abrir pedido #1" title="[^"]*· Delivery · Dirección de prueba"[^>]*>.*?<span aria-hidden="true"[^>]*>🛵<\/span>/)
  assert.match(html, /aria-label="Abrir pedido #2" title="[^"]*· Retira · Puente El Edén"[^>]*>.*?<span aria-hidden="true"[^>]*>📍<\/span>/)
  assert.match(html, /aria-label="Abrir pedido #3" title="[^"]*· CargoTrans · CargoTrans Oriente"[^>]*>.*?<span aria-hidden="true"[^>]*>📦<\/span>/)
})

test('hovering a day shows how many pieces are still missing', async () => {
  const Calendar = await loadCalendar()
  const html = renderToStaticMarkup(React.createElement(Calendar, {
    ...props,
    orders: [withPieces(1, 3, 1), withPieces(2, 4, null), withPieces(3, 2, 2, { estimated_delivery_date: '2026-12-18', status: 'ready' })],
  }))
  assert.match(html, /role="tooltip"[^>]*>.*?Faltan 6 piezas.*?1 de 7 hechas · 2 pedidos/)
  assert.match(html, /Piezas listas ✓.*?2 de 2 hechas · 1 pedido</)
  assert.equal((html.match(/role="tooltip"/g) || []).length, 2, 'only days with open orders get a summary')
})

test('a busy day shows a few orders and how many more it has', async () => {
  const Calendar = await loadCalendar()
  const many = Array.from({ length: MAX_DAY_CHIPS + 2 }, (_, index) => order(index + 1))
  const html = renderToStaticMarkup(React.createElement(Calendar, { ...props, orders: many }))
  assert.equal((html.match(/aria-label="Abrir pedido #/g) || []).length, MAX_DAY_CHIPS)
  assert.match(html, />\+2 más</)
})

test('the calendar opens an order, shows every order of an expanded day and changes month', async () => {
  const opened = []
  const months = []
  const many = Array.from({ length: MAX_DAY_CHIPS + 1 }, (_, index) => order(index + 1))
  const expanded = []
  const Calendar = await loadCalendar({ useState: initial => (initial === null ? [today, value => expanded.push(value)] : [initial, () => {}]) })
  const tree = React.createElement(Calendar, { ...props, orders: many, onOpen: o => opened.push(o.id), onMonthChange: m => months.push(m) })
  assert.equal((renderToStaticMarkup(tree).match(/aria-label="Abrir pedido #/g) || []).length, MAX_DAY_CHIPS + 1)
  find(tree, node => node.props?.['aria-label'] === 'Abrir pedido #2').props.onClick()
  find(tree, node => node.props?.['aria-label'] === 'Mes anterior').props.onClick()
  find(tree, node => node.props?.['aria-label'] === 'Mes siguiente').props.onClick()
  find(tree, node => node.props?.children === 'Hoy' && node.type === 'button').props.onClick()
  find(tree, node => node.props?.children === 'Ver menos').props.onClick()
  assert.deepEqual(opened, ['o2'])
  assert.deepEqual(months, ['2026-11', '2027-01', '2026-12'])
  assert.deepEqual(expanded, [null])
})

test('any week of the month can be opened to focus on it', async () => {
  const Calendar = await loadCalendar({ useState: initial => [initial, () => {}] })
  const weeks = []
  const tree = React.createElement(Calendar, { ...props, orders: [order(1)], onWeekChange: start => weeks.push(start) })
  find(tree, node => node.props?.['aria-label'] === 'Ver semana del 14 de diciembre').props.onClick()
  find(tree, node => node.type === 'button' && node.props.children === 'Semana').props.onClick()
  assert.deepEqual(weeks, ['2026-12-14', '2026-12-07'], 'the Semana button opens the week of today')
  const other = React.createElement(Calendar, { ...props, month: '2027-01', orders: [], onWeekChange: start => weeks.push(start) })
  find(other, node => node.type === 'button' && node.props.children === 'Semana').props.onClick()
  assert.equal(weeks.at(-1), '2026-12-28', 'outside this month it opens the first week shown')
})

test('the week view shows only that week, every order and the pieces left per day', async () => {
  const Calendar = await loadCalendar({ useState: initial => [initial, () => {}] })
  const many = Array.from({ length: MAX_DAY_CHIPS + 2 }, (_, index) => withPieces(index + 1, 2, 1))
  const weeks = []
  const months = []
  const tree = React.createElement(Calendar, {
    ...props, week: '2026-12-07', orders: [...many, order(50, { estimated_delivery_date: '2026-12-20' })],
    onWeekChange: start => weeks.push(start), onMonthChange: month => months.push(month),
  })
  const html = renderToStaticMarkup(tree)
  assert.match(html, /7 – 13 de diciembre de 2026/)
  assert.equal((html.match(/data-board-status="/g) || []).length, 7)
  assert.equal((html.match(/aria-label="Abrir pedido #/g) || []).length, MAX_DAY_CHIPS + 2, 'no "+N más" in a week')
  assert.doesNotMatch(html, /más</)
  assert.doesNotMatch(html, /#50 /, 'orders of other weeks stay out')
  assert.match(html, /Faltan 6 piezas · 6 de 12 hechas · 6 pedidos/)
  find(tree, node => node.props?.['aria-label'] === 'Semana anterior').props.onClick()
  find(tree, node => node.props?.['aria-label'] === 'Semana siguiente').props.onClick()
  find(tree, node => node.type === 'button' && node.props.children === 'Hoy').props.onClick()
  find(tree, node => node.type === 'button' && node.props.children === 'Mes').props.onClick()
  assert.deepEqual(weeks, ['2026-11-30', '2026-12-14', '2026-12-07', null])
  assert.deepEqual(months, [])
  const empty = renderToStaticMarkup(React.createElement(Calendar, { ...props, week: '2026-12-21', orders: [] }))
  assert.match(empty, /No hay entregas en la semana del 21 – 27 de diciembre de 2026\./)
})

test('choosing orders to print turns the calendar into a checklist', async () => {
  const Calendar = await loadCalendar({ useState: initial => [initial, () => {}] })
  const changes = []
  const opened = []
  const a = order(1)
  const b = order(2, { status: 'completed' })
  const c = order(3, { estimated_delivery_date: '2026-12-20' })
  const base = { ...props, orders: [a, b, c], onOpen: o => opened.push(o.id), onSelectedIdsChange: ids => changes.push(ids) }

  const off = React.createElement(Calendar, { ...base, selectedIds: null })
  find(off, node => node.type === 'button' && node.props.children === 'Elegir para imprimir').props.onClick()
  assert.deepEqual(changes.at(-1), [], 'starts an empty checklist')
  assert.doesNotMatch(renderToStaticMarkup(off), /pedidos elegidos|Todos</)

  const on = React.createElement(Calendar, { ...base, selectedIds: ['o1'] })
  const html = renderToStaticMarkup(on)
  assert.match(html, /aria-label="Elegir pedido #1" aria-pressed="true"/)
  assert.match(html, /aria-label="Elegir pedido #2" aria-pressed="false"/)
  assert.doesNotMatch(html, /draggable="true"/, 'no dragging while choosing')
  assert.match(html, /1 pedido elegido/)
  find(on, node => node.props?.['aria-label'] === 'Elegir pedido #2').props.onClick()
  assert.deepEqual(changes.at(-1), ['o1', 'o2'])
  find(on, node => node.props?.['aria-label'] === 'Elegir pedido #1').props.onClick()
  assert.deepEqual(changes.at(-1), [], 'tapping a chosen order unchecks it')
  assert.deepEqual(opened, [], 'choosing never opens the order')
  find(on, node => node.props?.['aria-label'] === 'Elegir todos los pedidos del 12 de diciembre').props.onClick()
  assert.deepEqual(changes.at(-1), ['o1', 'o2'])
  find(on, node => node.type === 'button' && node.props.children === 'Terminar').props.onClick()
  assert.equal(changes.at(-1), null)

  const full = React.createElement(Calendar, { ...base, selectedIds: ['o1', 'o2'] })
  find(full, node => node.props?.['aria-label'] === 'Quitar todos los pedidos del 12 de diciembre').props.onClick()
  assert.deepEqual(changes.at(-1), [])
})

test('the chosen orders print together in delivery order, even across months', async () => {
  const Calendar = await loadCalendar({ useState: initial => [initial, () => {}] })
  const printed = []
  const changes = []
  const later = order(9, { estimated_delivery_date: '2027-01-05' })
  const tree = React.createElement(Calendar, {
    ...props, orders: [later, order(1), order(4, { estimated_delivery_date: '2026-12-03' })], selectedIds: ['o9', 'o1', 'o4'],
    onPrintLabels: (orders, size) => printed.push([orders.map(o => o.id), size]), onSelectedIdsChange: ids => changes.push(ids),
  })
  assert.match(renderToStaticMarkup(tree), /3 pedidos elegidos/)
  find(tree, node => node.type === 'button' && node.props.children === 'Etiqueta 4×2').props.onClick()
  find(tree, node => node.type === 'button' && node.props.children === 'Etiqueta 4×6').props.onClick()
  assert.deepEqual(printed, [[['o4', 'o1', 'o9'], '4x2'], [['o4', 'o1', 'o9'], '4x6']])
  find(tree, node => node.type === 'button' && node.props.children === 'Limpiar').props.onClick()
  assert.deepEqual(changes, [[]])
  const none = renderToStaticMarkup(React.createElement(Calendar, { ...props, orders: [order(1)], selectedIds: [] }))
  assert.match(none, /Toque los pedidos que quiere imprimir/)
  assert.match(none, /<button[^>]*disabled=""[^>]*>Etiqueta 4×2/)
})

test('a month without deliveries says so', async () => {
  const Calendar = await loadCalendar()
  const html = renderToStaticMarkup(React.createElement(Calendar, { ...props, orders: [] }))
  assert.match(html, /No hay entregas en diciembre 2026\./)
})

test('each state is a filter button that hides or shows its orders', async () => {
  const Calendar = await loadCalendar({ useState: initial => [initial, () => {}] })
  const changes = []
  const orders = [order(1), order(2, { status: 'ready' })]
  const tree = React.createElement(Calendar, { ...props, orders, hiddenTones: ['ready'], onHiddenTonesChange: next => changes.push(next) })
  const html = renderToStaticMarkup(tree)
  assert.match(html, /aria-label="Abrir pedido #1"/)
  assert.doesNotMatch(html, /aria-label="Abrir pedido #2"/, 'hidden states leave the calendar')
  const filter = label => find(tree, node => node.type === 'button' && node.props['aria-label'] === `Filtrar ${label}`)
  assert.equal(filter('Confirmado').props['aria-pressed'], true)
  assert.equal(filter('Listo').props['aria-pressed'], false)
  filter('Confirmado').props.onClick()
  filter('Listo').props.onClick()
  find(tree, node => node.type === 'button' && node.props.children === 'Mostrar todos').props.onClick()
  assert.deepEqual(changes, [['ready', 'confirmed'], [], []])
  const all = renderToStaticMarkup(React.createElement(Calendar, { ...props, orders }))
  assert.doesNotMatch(all, /Mostrar todos/, 'nothing to reset while every state shows')
})

test('dragging an order onto another day moves its delivery date', async () => {
  const Calendar = await loadCalendar({ useState: initial => [initial, () => {}] })
  const moved = []
  const orders = [order(1), order(2, { status: 'completed', estimated_delivery_date: '2026-12-02' })]
  const tree = React.createElement(Calendar, { ...props, orders, onMoveOrder: (o, day) => moved.push([o.id, day]) })
  const chip = find(tree, node => node.props?.['aria-label'] === 'Abrir pedido #1')
  assert.equal(chip.props.draggable, true)
  assert.equal(find(tree, node => node.props?.['aria-label'] === 'Abrir pedido #2').props.draggable, false, 'delivered orders stay put')
  const data = new Map()
  chip.props.onDragStart({ dataTransfer: { setData: (type, value) => data.set(type, value) } })
  assert.equal(data.get('text/plain'), 'o1')
  const drop = (day, id) => find(tree, node => node.props?.['data-board-status'] === day)
    .props.onDrop({ preventDefault() {}, dataTransfer: { getData: () => id } })
  drop('2026-12-18', 'o1')
  drop(today, 'o1')
  drop('2026-12-18', 'o2')
  drop('2026-12-18', 'missing')
  assert.deepEqual(moved, [['o1', '2026-12-18']], 'same day, delivered and unknown orders are ignored')
  assert.match(renderToStaticMarkup(tree), /Arrastre un pedido a otro día para cambiar su fecha de entrega/)
})

const ReceiptButton = () => null

async function loadModal({ printOrderLabels = () => true } = {}) {
  const source = await readFile(new URL('../src/components/OrderCalendarModal.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(name => {
    if (name === 'react') return { ...React, useEffect() {} }
    if (name.endsWith('/OrderReceiptButton')) return { __esModule: true, default: ReceiptButton }
    if (name.endsWith('/orderLabels')) return { printOrderLabels }
    return name.includes('/utils/') ? require(`../src/utils/${name.split('/').pop()}.js`) : require(name)
  }, module, module.exports)
  return module.exports.default
}

const fullOrder = order(160, {
  clients: { name: 'Cliente uno' }, customer_phone: '88880000', priority: 'urgent', status: 'in_progress',
  delivery_method: 'delivery', delivery_address: 'Dirección de prueba', total_amount: 400, delivery_fee: 50,
  order_items: [{ id: 'i1', product_name: 'Producto de prueba', quantity: 2 }, { id: 'i2', product_name: 'Otro producto', quantity: 1 }],
  order_payments: [{ amount: 200 }], notes: 'Nota de prueba',
})

test('the order modal sums up the order in one compact card', async () => {
  const Modal = await loadModal()
  const html = renderToStaticMarkup(React.createElement(Modal, { order: fullOrder, today, onClose() {}, onOpenFull() {} }))
  assert.match(html, /role="dialog"/)
  assert.match(html, /#160 · Cliente uno/)
  assert.match(html, /En proceso/)
  assert.match(html, /Urgente/)
  assert.match(html, /Entrega: sábado 12 de diciembre de 2026/)
  assert.match(html, /href="tel:88880000"/)
  assert.match(html, /🛵 Delivery · Dirección de prueba/)
  assert.match(html, /2 × Producto de prueba/)
  assert.match(html, /1 × Otro producto/)
  assert.match(html, /Total C\$ 450/)
  assert.match(html, /Pagado C\$ 200/)
  assert.match(html, /Saldo C\$ 250/)
  assert.match(html, /Nota de prueba/)
  const pickup = renderToStaticMarkup(React.createElement(Modal, {
    order: order(5, { delivery_method: 'pickup', order_payments: [{ amount: 100 }], total_amount: 100 }), today, onClose() {}, onOpenFull() {},
  }))
  assert.match(pickup, /📍 Retira · Tienda/)
  assert.match(pickup, /Pagado completo/)
})

test('the order modal opens the full order or closes', async () => {
  const Modal = await loadModal()
  const calls = []
  const tree = React.createElement(Modal, { order: fullOrder, today, onClose: () => calls.push('close'), onOpenFull: o => calls.push(o.id) })
  find(tree, node => node.type === 'button' && node.props.children === 'Ver pedido completo').props.onClick()
  find(tree, node => node.props?.['aria-label'] === 'Cerrar').props.onClick()
  assert.deepEqual(calls, ['o160', 'close'])
})

test('the order modal downloads the receipt and prints the delivery labels', async () => {
  const printed = []
  const Modal = await loadModal({ printOrderLabels: (orders, size) => { printed.push([orders.map(o => o.id), size]); return true } })
  const tree = React.createElement(Modal, { order: fullOrder, today, onClose() {}, onOpenFull() {} })
  assert.equal(calendarIn(Modal(tree.props), ReceiptButton)?.props.order, fullOrder)
  find(tree, node => node.type === 'button' && node.props.children === 'Etiqueta 4×2').props.onClick()
  find(tree, node => node.type === 'button' && node.props.children === 'Etiqueta 4×6').props.onClick()
  assert.deepEqual(printed, [[['o160'], '4x2'], [['o160'], '4x6']])
})

async function calendarPage(state, {
  updateOrder = async () => ({ error: null }), toasts = [], storage = { getItem: () => null, setItem() {} }, printOrderLabels = () => true,
} = {}) {
  const source = await readFile(new URL('../src/pages/OrderCalendarPage.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  const names = [...source.matchAll(/const \[(\w+),\s*\w+\] = useState/g)].map(match => match[1])
  const overrides = { user: { id: 'owner' }, checkingAuth: false, loading: false, ...state }
  const updates = new Map()
  const navigated = []
  const Calendar = () => null
  const Modal = () => null
  const Login = () => null
  let cursor = 0
  const resolve = name => {
    if (name === 'react') return {
      useEffect() {},
      useState(initial) {
        const key = names[cursor++]
        const value = key in overrides ? overrides[key] : typeof initial === 'function' ? initial() : initial
        return [value, next => updates.set(key, next)]
      },
    }
    if (name === 'react-router-dom') return { useNavigate: () => to => navigated.push(to) }
    if (name.endsWith('/BusinessContext')) return { useBusiness: () => ({ currentBusinessId: 1, currentBusiness: { slug: 'magicarte', name: 'Negocio de prueba' } }) }
    if (name.endsWith('/supabaseClient')) return { supabase: {} }
    if (name.endsWith('/data/orders')) return { fetchOrdersForBusiness: async () => ({ data: [], error: null }), updateOrder }
    if (name.endsWith('/OrderCalendar')) return Calendar
    if (name.endsWith('/OrderCalendarModal')) return Modal
    if (name.endsWith('/AdminLogin')) return Login
    if (name === 'react-hot-toast') return { error: text => toasts.push(['error', text]), success: text => toasts.push(['success', text]) }
    if (name.endsWith('/orderLabels')) return { printOrderLabels }
    if (name.includes('/utils/')) return require(`../src/utils/${name.split('/').pop()}.js`)
    return require(name)
  }
  const module = { exports: {} }
  new Function('require', 'module', 'exports', 'localStorage', code)(resolve, module, module.exports, storage)
  return { tree: module.exports.default(), updates, navigated, Calendar, Login, Modal }
}

function calendarIn(tree, Calendar) {
  return [tree].flat().map(function walk(node) {
    if (!React.isValidElement(node)) return null
    if (node.type === Calendar) return node
    return [node.props.children].flat().map(walk).find(Boolean) || null
  }).find(Boolean)
}

test('moving an order saves its new delivery date right away', async () => {
  const moved = order(1)
  const other = order(2)
  const calls = []
  const toasts = []
  const { tree, updates, Calendar } = await calendarPage({ orders: [moved, other] }, {
    updateOrder: async (id, fields) => { calls.push([id, fields]); return { error: null } }, toasts,
  })
  await calendarIn(tree, Calendar).props.onMoveOrder(moved, '2026-12-18')
  assert.deepEqual(calls, [['o1', { estimated_delivery_date: '2026-12-18' }]])
  assert.deepEqual(updates.get('orders'), [{ ...moved, estimated_delivery_date: '2026-12-18' }, other])
  assert.deepEqual(toasts, [['success', '#1 ahora se entrega el viernes 18 de diciembre de 2026']])
})

test('a failed move puts the order back on its day and says why', async () => {
  const moved = order(1)
  const toasts = []
  const { tree, updates, Calendar } = await calendarPage({ orders: [moved] }, {
    updateOrder: async () => ({ error: new Error('sin conexión') }), toasts,
  })
  await calendarIn(tree, Calendar).props.onMoveOrder(moved, '2026-12-18')
  assert.deepEqual(updates.get('orders'), [moved])
  assert.deepEqual(toasts, [['error', 'No se pudo cambiar la fecha de #1: sin conexión']])
})

test('choosing a week focuses the calendar on it and keeps its month for later', async () => {
  const { tree, updates, Calendar } = await calendarPage({ orders: [] })
  const calendar = calendarIn(tree, Calendar)
  assert.equal(calendar.props.week, null, 'the calendar opens on the month')
  calendar.props.onWeekChange('2026-11-30')
  assert.equal(updates.get('week'), '2026-11-30')
  assert.equal(updates.get('month'), '2026-12', 'a week belongs to the month of its Thursday')
  calendar.props.onWeekChange(null)
  assert.equal(updates.get('week'), null)
})

test('the calendar page keeps the checklist and prints the chosen labels', async () => {
  const printed = []
  const toasts = []
  const { tree, updates, Calendar } = await calendarPage({ orders: [] }, { toasts, printOrderLabels: (orders, size) => { printed.push([orders, size]); return printed.length === 1 } })
  const calendar = calendarIn(tree, Calendar)
  assert.equal(calendar.props.selectedIds, null)
  calendar.props.onSelectedIdsChange(['o1'])
  assert.deepEqual(updates.get('selectedIds'), ['o1'])
  calendar.props.onPrintLabels(['x'], '4x6')
  assert.deepEqual(printed, [[['x'], '4x6']])
  assert.deepEqual(toasts, [])
  calendar.props.onPrintLabels(['x'], '4x2')
  assert.match(toasts[0][1], /bloqueó la ventana de impresión/)
})

test('the state filter is kept on this device', async () => {
  const saved = []
  const storage = { getItem: key => (key === 'calendarHiddenTones' ? '["completed"]' : null), setItem: (key, value) => saved.push([key, value]) }
  const { tree, updates, Calendar } = await calendarPage({ orders: [] }, { storage })
  const calendar = calendarIn(tree, Calendar)
  assert.deepEqual(calendar.props.hiddenTones, ['completed'])
  calendar.props.onHiddenTonesChange(['completed', 'pending'])
  assert.deepEqual(updates.get('hiddenTones'), ['completed', 'pending'])
  assert.deepEqual(saved, [['calendarHiddenTones', '["completed","pending"]']])
})

test('the calendar page asks to sign in first', async () => {
  const { tree, Login } = await calendarPage({ user: null })
  assert.equal(tree.type, Login)
})

test('the calendar page starts on this month and shows an order in a modal', async () => {
  const o = order(1)
  const { tree, updates, Calendar, Modal } = await calendarPage({ orders: [o] })
  const calendar = calendarIn(tree, Calendar)
  assert.deepEqual(calendar.props.orders, [o])
  assert.equal(calendar.props.month, calendar.props.today.slice(0, 7))
  calendar.props.onMonthChange('2027-01')
  assert.equal(updates.get('month'), '2027-01')
  assert.equal(calendarIn(tree, Modal), undefined, 'no modal until an order is chosen')
  calendar.props.onOpen(o)
  assert.equal(updates.get('viewingId'), 'o1')
})

test('the order modal follows the latest order and opens it in Pedidos', async () => {
  const o = order(1, { estimated_delivery_date: '2026-12-18' })
  const { tree, updates, navigated, Modal } = await calendarPage({ orders: [o], viewingId: 'o1' })
  const modal = calendarIn(tree, Modal)
  assert.equal(modal.props.order, o)
  modal.props.onOpenFull(o)
  assert.deepEqual(navigated, ['/admin/magicarte/orders?order=o1'])
  modal.props.onClose()
  assert.equal(updates.get('viewingId'), null)
})

test('the calendar has its own page and menu tab after Ruta', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(app, /const OrderCalendarPage = lazy\(\(\) => import\('\.\/pages\/OrderCalendarPage'\)\)/)
  assert.match(app, /<Route path='\/admin\/:business\/calendar' element=\{<BusinessScopedPage page=\{OrderCalendarPage\} \/>\} \/>/)
  const chrome = await readFile(new URL('../src/components/AdminChrome.jsx', import.meta.url), 'utf8')
  assert.match(chrome, /\{ tab: 'calendar', label: 'Calendario'/)
})
