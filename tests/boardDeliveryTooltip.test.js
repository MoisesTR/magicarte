import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { longDateLabel } from '../src/utils/finance.js'

test('a delivery date reads as the full weekday and date', () => {
  assert.equal(longDateLabel('2026-12-08'), 'martes 8 de diciembre de 2026')
  assert.equal(longDateLabel('2027-01-01'), 'viernes 1 de enero de 2027')
  assert.equal(longDateLabel(null), '')
})

test('every delivery countdown in the orders page uses the shared chip with the exact day', async () => {
  const source = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /getDeliveryCountdown/)
  assert.equal((source.match(/<DeliveryCountdown /g) || []).length, 2, 'board card and order detail')
  const board = source.slice(source.indexOf("<div className='relative flex items-center justify-between gap-1 flex-wrap'>"))
  assert.match(board.slice(0, 2500), /<DeliveryCountdown /, 'the board tooltip stays inside the card')
})

test('the admin menu lists Pedidos, Ruta, Calendario, Finanzas, Productos, Inventario, Clientes and Notas in that order', async () => {
  const source = await readFile(new URL('../src/components/AdminChrome.jsx', import.meta.url), 'utf8')
  const labels = [...source.matchAll(/\{ tab: '[a-z]+', label: '([^']+)'/g)].map(match => match[1])
  assert.deepEqual(labels, ['Pedidos', 'Ruta', 'Calendario', 'Finanzas', 'Productos', 'Inventario', 'Clientes', 'Notas'])
})

test('the orders page drops the management header and stat tiles but keeps the design filter chips', async () => {
  const source = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /Gestión de Pedidos/)
  assert.doesNotMatch(source, /\{stats\.(total|pending|in_progress|completed)\}/)
  assert.match(source, /setFilterDesign\(filterDesign === chip\.key \? 'all' : chip\.key\)/)
})
