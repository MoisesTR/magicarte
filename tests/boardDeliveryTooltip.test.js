import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { longDateLabel } from '../src/utils/finance.js'

test('a delivery date reads as the full weekday and date', () => {
  assert.equal(longDateLabel('2026-12-08'), 'martes 8 de diciembre de 2026')
  assert.equal(longDateLabel('2027-01-01'), 'viernes 1 de enero de 2027')
  assert.equal(longDateLabel(null), '')
})

test('hovering the board countdown shows the exact delivery day right away', async () => {
  const source = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  const countdown = source.slice(source.indexOf('{countdown.text}') - 600, source.indexOf('{countdown.text}') + 600)
  assert.match(countdown, /className=\{`group px-2/)
  assert.match(countdown, /role='tooltip'[^>]*group-hover:block[^>]*>[\s\S]*Entrega[\s\S]*first-letter:uppercase'>\{longDateLabel\(order\.estimated_delivery_date\)\}/)
  assert.doesNotMatch(countdown, /cursor-help/)
})

test('the delivery tooltip stays inside the card instead of being cut at the column edge', async () => {
  const source = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  const countdown = source.slice(source.indexOf('{countdown.text}') - 1500, source.indexOf('{countdown.text}') + 600)
  assert.match(countdown, /<div className='relative flex items-center justify-between gap-1 flex-wrap'>/)
  const tooltip = countdown.match(/role='tooltip' className='([^']+)'/)[1]
  assert.match(tooltip, /\binset-x-0\b/)
  assert.match(tooltip, /\bmx-auto\b/)
  assert.match(tooltip, /\bw-fit\b/)
  assert.doesNotMatch(tooltip, /whitespace-nowrap|-translate-x-1\/2|left-1\/2/)
})

test('the admin menu lists Pedidos, Finanzas, Productos, Inventario, Clientes and Notas in that order', async () => {
  const source = await readFile(new URL('../src/components/AdminChrome.jsx', import.meta.url), 'utf8')
  const labels = [...source.matchAll(/\{ tab: '[a-z]+', label: '([^']+)'/g)].map(match => match[1])
  assert.deepEqual(labels, ['Pedidos', 'Finanzas', 'Productos', 'Inventario', 'Clientes', 'Notas'])
})

test('the orders page drops the management header and stat tiles but keeps the design filter chips', async () => {
  const source = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /Gestión de Pedidos/)
  assert.doesNotMatch(source, /\{stats\.(total|pending|in_progress|completed)\}/)
  assert.match(source, /setFilterDesign\(filterDesign === chip\.key \? 'all' : chip\.key\)/)
})
