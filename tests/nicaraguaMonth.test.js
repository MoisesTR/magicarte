import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { nicaraguaMonth } from '../src/utils/finance.js'

test('a payment dated the first of the month belongs to that month', () => {
  assert.equal(nicaraguaMonth('2026-12-01'), '2026-12')
  assert.equal(nicaraguaMonth('2026-01-01'), '2026-01')
  assert.equal(nicaraguaMonth('2026-11-30'), '2026-11')
})

test('timestamps are read in Nicaragua time', () => {
  assert.equal(nicaraguaMonth('2026-12-01T03:00:00Z'), '2026-11')
  assert.equal(nicaraguaMonth('2026-12-01T07:00:00Z'), '2026-12')
})

test('Finances groups payments with the shared month helper', async () => {
  const page = await readFile(new URL('../src/pages/Finances.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(page, /function nicaraguaMonth/)
  assert.match(page, /nicaraguaMonth,?[\s\S]*from '\.\.\/utils\/finance/)
})
