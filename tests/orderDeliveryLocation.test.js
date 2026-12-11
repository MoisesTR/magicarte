import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { COLUMNS, TABLE } from '../src/utils/constants.js'
import { newOrderForm } from '../src/utils/quoteForms.js'

test('orders load the delivery location, and a tracked migration adds the column', async () => {
  assert.match(COLUMNS[TABLE.ORDERS], /\bdelivery_location\b/)
  const dir = new URL('../supabase/migrations/', import.meta.url)
  const sources = await Promise.all((await readdir(dir)).map(name => readFile(new URL(name, dir), 'utf8')))
  assert.ok(sources.some(sql => /alter table public\.orders add column if not exists delivery_location text/i.test(sql)))
})

test('a new order form starts without a map location', () => {
  assert.equal(newOrderForm('2026-12-11').delivery_location, '')
})
