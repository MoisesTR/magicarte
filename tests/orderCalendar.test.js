import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  monthGrid, shiftMonth, monthLabel, calendarTone, ordersByDay, CALENDAR_TONES, MAX_DAY_CHIPS,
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

async function loadCalendar(hooks = null) {
  const source = await readFile(new URL('../src/components/OrderCalendar.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(name => {
    if (name === 'react' && hooks) return { ...React, ...hooks }
    return name.includes('/utils/') ? require(`../src/utils/${name.split('/').pop()}.js`) : require(name)
  }, module, module.exports)
  return module.exports.default
}

function find(tree, predicate) {
  if (Array.isArray(tree)) { for (const child of tree) { const hit = find(child, predicate); if (hit) return hit } return null }
  if (!React.isValidElement(tree)) return null
  if (typeof tree.type === 'function') return find(tree.type(tree.props), predicate)
  return predicate(tree) ? tree : find(tree.props.children, predicate)
}

const props = { today, month: '2026-12', onMonthChange() {}, onOpen() {} }

test('the calendar shows the month with each order on its delivery day', async () => {
  const Calendar = await loadCalendar()
  const html = renderToStaticMarkup(React.createElement(Calendar, {
    ...props,
    orders: [order(160, { clients: { name: 'Cliente uno' } }), order(161, { estimated_delivery_date: '2026-12-20', status: 'ready' })],
  }))
  assert.match(html, /Diciembre 2026/)
  assert.match(html, /aria-label="Abrir pedido #160"/)
  assert.match(html, /#160 Cliente uno/)
  assert.match(html, /title="#161 Cliente de prueba 161 · Listo · entrega domingo 20 de diciembre de 2026"/)
  for (const tone of Object.values(CALENDAR_TONES)) assert.ok(html.includes(tone.label), `legend shows ${tone.label}`)
  assert.match(html, /aria-current="date"/, 'today is marked')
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

test('a month without deliveries says so', async () => {
  const Calendar = await loadCalendar()
  const html = renderToStaticMarkup(React.createElement(Calendar, { ...props, orders: [] }))
  assert.match(html, /No hay entregas en diciembre 2026\./)
})

async function calendarPage(state) {
  const source = await readFile(new URL('../src/pages/OrderCalendarPage.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  const names = [...source.matchAll(/const \[(\w+),\s*\w+\] = useState/g)].map(match => match[1])
  const overrides = { user: { id: 'owner' }, checkingAuth: false, loading: false, ...state }
  const updates = new Map()
  const navigated = []
  const Calendar = () => null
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
    if (name.endsWith('/data/orders')) return { fetchOrdersForBusiness: async () => ({ data: [], error: null }) }
    if (name.endsWith('/OrderCalendar')) return Calendar
    if (name.endsWith('/AdminLogin')) return Login
    if (name === 'react-hot-toast') return { error() {} }
    if (name.includes('/utils/')) return require(`../src/utils/${name.split('/').pop()}.js`)
    return require(name)
  }
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(resolve, module, module.exports)
  return { tree: module.exports.default(), updates, navigated, Calendar, Login }
}

test('the calendar page asks to sign in first', async () => {
  const { tree, Login } = await calendarPage({ user: null })
  assert.equal(tree.type, Login)
})

test('the calendar page starts on this month and opens orders in Pedidos', async () => {
  const o = order(1)
  const { tree, updates, navigated, Calendar } = await calendarPage({ orders: [o] })
  const calendar = [tree].flat().map(function walk(node) {
    if (!React.isValidElement(node)) return null
    if (node.type === Calendar) return node
    return [node.props.children].flat().map(walk).find(Boolean) || null
  }).find(Boolean)
  assert.deepEqual(calendar.props.orders, [o])
  assert.equal(calendar.props.month, calendar.props.today.slice(0, 7))
  calendar.props.onMonthChange('2027-01')
  assert.equal(updates.get('month'), '2027-01')
  calendar.props.onOpen(o)
  assert.deepEqual(navigated, ['/admin/magicarte/orders?order=o1'])
})

test('the calendar has its own page and menu tab after Ruta', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(app, /const OrderCalendarPage = lazy\(\(\) => import\('\.\/pages\/OrderCalendarPage'\)\)/)
  assert.match(app, /<Route path='\/admin\/:business\/calendar' element=\{<BusinessScopedPage page=\{OrderCalendarPage\} \/>\} \/>/)
  const chrome = await readFile(new URL('../src/components/AdminChrome.jsx', import.meta.url), 'utf8')
  assert.match(chrome, /\{ tab: 'calendar', label: 'Calendario'/)
})
