import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { transform } from 'esbuild'
import { cashLeft, workerMonthSummary, workerNames, workerPaymentError } from '../src/utils/workerPayments.js'

const require = createRequire(import.meta.url)

const pay = (id, worker_name, amount, paid_on, note = null) => ({ id, worker_name, amount, paid_on, note, created_at: `${paid_on}T12:00:00Z` })
const PAYMENTS = [
  pay('p4', 'Ana', 300, '2026-12-15', 'medio día'),
  pay('p3', 'Luis', 500, '2026-12-14'),
  pay('p2', ' ana ', '300.50', '2026-12-13'),
  pay('p1', 'Ana', 250, '2026-11-30'),
]

test('a month adds up what each person was paid, biggest first', () => {
  assert.deepEqual(workerMonthSummary(PAYMENTS, '2026-12'), {
    total: 1100.5,
    payments: [PAYMENTS[0], PAYMENTS[1], PAYMENTS[2]],
    workers: [{ name: 'Ana', amount: 600.5, count: 2 }, { name: 'Luis', amount: 500, count: 1 }],
  })
  assert.deepEqual(workerMonthSummary(PAYMENTS, '2026-10'), { total: 0, payments: [], workers: [] })
})

test('names already used are offered again, most recent first and once each', () => {
  assert.deepEqual(workerNames(PAYMENTS), ['Ana', 'Luis'])
})

test('what is left is the cash that came in minus staff pay, to the cent', () => {
  assert.equal(cashLeft(57783.75, 1350), 56433.75)
  assert.equal(cashLeft(0.3, 0.1), 0.2)
  assert.equal(cashLeft(1000, 0), 1000)
})

test('a payment needs a name and an amount above zero', () => {
  assert.equal(workerPaymentError({ worker_name: ' ', amount: '300' }), 'Escriba el nombre de la persona.')
  assert.equal(workerPaymentError({ worker_name: 'Ana', amount: '0' }), 'Escriba un monto mayor que cero.')
  assert.equal(workerPaymentError({ worker_name: 'Ana', amount: 'abc' }), 'Escriba un monto mayor que cero.')
  assert.equal(workerPaymentError({ worker_name: 'Ana', amount: '300' }), null)
})

async function section({ payments = [], ...state } = {}, { add = async () => ({ data: [{ id: 'new' }], error: null }), remove = async () => ({ error: null }) } = {}) {
  const source = await readFile(new URL('../src/components/WorkerPayments.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  const names = [...source.matchAll(/const \[(\w+),\s*\w+\] = useState/g)].map(match => match[1])
  const updates = new Map()
  const calls = []
  let cursor = 0
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(name => {
    if (name === 'react') return {
      useEffect() {},
      useState(initial) {
        const key = names[cursor++]
        const value = key in state ? state[key] : typeof initial === 'function' ? initial() : initial
        return [value, next => updates.set(key, typeof next === 'function' ? next(value) : next)]
      },
    }
    if (name === 'react-hot-toast') return { __esModule: true, default: { error: text => calls.push(['error', text]), success: text => calls.push(['success', text]) } }
    if (name.endsWith('/data/workerPayments')) return {
      addWorkerPayment: async (...args) => { calls.push(['add', ...args]); return add(...args) },
      deleteWorkerPayment: async (...args) => { calls.push(['delete', ...args]); return remove(...args) },
    }
    if (name.endsWith('/InfoTip')) return { __esModule: true, default: () => null }
    if (name.includes('/utils/')) return require(`../src/utils/${name.split('/').pop()}.js`)
    return require(name)
  }, module, module.exports)
  const onPaymentsChange = next => updates.set('payments', typeof next === 'function' ? next(payments) : next)
  const render = () => { cursor = 0; return module.exports.default({ businessId: 1, month: '2026-12', cashIn: 5000, today: '2026-12-15', payments, onPaymentsChange }) }
  return { render, updates, calls }
}

function find(tree, predicate) {
  if (Array.isArray(tree)) { for (const child of tree) { const hit = find(child, predicate); if (hit) return hit } return null }
  if (!React.isValidElement(tree)) return null
  if (typeof tree.type === 'function') return find(tree.type(tree.props), predicate)
  return predicate(tree) ? tree : find(tree.props.children, predicate)
}

test('the section shows what was paid this month and what is left', async () => {
  const { render } = await section({ payments: PAYMENTS })
  const html = renderToStaticMarkup(render())
  assert.match(html, /Pagos a personal en diciembre 2026/i)
  assert.match(html, /Pagado a personal.*C\$ 1,100\.50/s)
  assert.match(html, /Le queda.*C\$ 3,899\.50/s)
  assert.match(html, /Ana<\/span>.*C\$ 600\.50 · 2 pagos/s)
  assert.match(html, /Luis<\/span>.*C\$ 500 · 1 pago</s)
  assert.match(html, /medio día/)
  assert.doesNotMatch(html, /p1|30 de noviembre/, 'other months stay out')
  assert.match(html, /<option value="Ana">/)
})

test('registering a payment saves it for this business and clears the form', async () => {
  const form = { worker_name: ' Ana ', amount: '300', paid_on: '2026-12-15', note: ' medio día ' }
  const { render, calls, updates } = await section({ payments: [], form })
  await find(render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  assert.deepEqual(calls[0], ['add', { worker_name: 'Ana', amount: 300, paid_on: '2026-12-15', note: 'medio día' }, 1])
  assert.deepEqual(updates.get('payments'), [{ id: 'new' }])
  assert.deepEqual(updates.get('form'), { worker_name: '', amount: '', paid_on: '2026-12-15', note: '' })
  assert.deepEqual(calls.at(-1), ['success', 'Pago a Ana registrado'])
})

test('a payment without a name or amount is not saved', async () => {
  const { render, calls } = await section({ payments: [], form: { worker_name: '', amount: '300', paid_on: '2026-12-15', note: '' } })
  await find(render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} })
  assert.deepEqual(calls, [['error', 'Escriba el nombre de la persona.']])
})

test('deleting asks once more, then removes the payment', async () => {
  const first = await section({ payments: PAYMENTS })
  find(first.render(), node => node.props?.['aria-label'] === 'Eliminar pago a Ana del 15 de diciembre').props.onClick()
  assert.equal(first.updates.get('confirmingId'), 'p4')
  const second = await section({ payments: PAYMENTS, confirmingId: 'p4' })
  await find(second.render(), node => node.type === 'button' && node.props.children === 'Sí, eliminar').props.onClick()
  assert.deepEqual(second.calls[0], ['delete', 'p4'])
  assert.deepEqual(second.updates.get('payments').map(p => p.id), ['p3', 'p2', 'p1'])
})

test('Finanzas shows the section next to the money that came in', async () => {
  const finances = await readFile(new URL('../src/pages/Finances.jsx', import.meta.url), 'utf8')
  assert.match(finances, /<WorkerPayments businessId=\{currentBusinessId\} month=\{selectedMonth\} cashIn=\{monthSummary\.net\} today=\{nicaraguaToday\(\)\} payments=\{workerPayments\} onPaymentsChange=\{setWorkerPayments\} \/>/)
  assert.match(finances, /fetchWorkerPayments\(currentBusinessId\)/)
  const migration = await readFile(new URL('../supabase/migrations/20261215120000_add_worker_payments.sql', import.meta.url), 'utf8')
  assert.match(migration, /enable row level security/)
})

test('the cash card subtracts staff pay too, so its last line matches «Le queda»', async () => {
  const finances = await readFile(new URL('../src/pages/Finances.jsx', import.meta.url), 'utf8')
  assert.match(finances, /const staffPaid = workerMonthSummary\(workerPayments, selectedMonth\)\.total/)
  assert.match(finances, /Pagos a personal/)
  assert.match(finances, /\{money\(cashLeft\(monthSummary\.net, staffPaid\)\)\}/)
  assert.match(finances, /\(monthSummary\.commission > 0 \|\| staffPaid > 0\)/)
  const section = await readFile(new URL('../src/components/WorkerPayments.jsx', import.meta.url), 'utf8')
  assert.match(section, /money\(cashLeft\(cashIn, summary\.total\)\)/)
  assert.doesNotMatch(section, /fetchWorkerPayments|useEffect/, 'Finanzas loads the payments once and shares them')
})

test('the sales card also shows staff pay and the sale left after it, under its own name', async () => {
  const finances = await readFile(new URL('../src/pages/Finances.jsx', import.meta.url), 'utf8')
  const sales = finances.slice(finances.indexOf('🛍️ Ventas de'), finances.indexOf('<DailySalesChart'))
  assert.match(sales, /\{staffPaid > 0 && \(/)
  assert.match(sales, /Pagos a personal/)
  assert.match(sales, /Venta menos personal/)
  assert.match(sales, /\{money\(cashLeft\(monthOrders\.productTotal, staffPaid\)\)\}/)
  assert.doesNotMatch(sales, /Le queda/, 'one «Le queda» per page, on the cash card')
})
