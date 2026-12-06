import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { longDateLabel } from '../src/utils/finance.js'

test('a delivery date reads as the full weekday and date', () => {
  assert.equal(longDateLabel('2026-12-08'), 'martes 8 de diciembre de 2026')
  assert.equal(longDateLabel('2027-01-01'), 'viernes 1 de enero de 2027')
  assert.equal(longDateLabel(null), '')
})

test('hovering the board countdown or date shows the exact delivery day', async () => {
  const source = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.match(source, /title=\{`Entrega: \$\{longDateLabel\(order\.estimated_delivery_date\)\}`\}[^>]*>\s*\{countdown\.text\}/)
})

test('the admin menu lists Pedidos, Finanzas, Productos, Inventario, Clientes and Notas in that order', async () => {
  const source = await readFile(new URL('../src/components/AdminChrome.jsx', import.meta.url), 'utf8')
  const labels = [...source.matchAll(/\{ tab: '[a-z]+', label: '([^']+)'/g)].map(match => match[1])
  assert.deepEqual(labels, ['Pedidos', 'Finanzas', 'Productos', 'Inventario', 'Clientes', 'Notas'])
})
