import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { nicaraguaDateLabel } from '../src/utils/finance.js'

test('a night registration keeps its Nicaragua day whatever the device time zone', () => {
  // 7:01 pm on Dec 9 in Managua is already Dec 10 in UTC.
  assert.equal(nicaraguaDateLabel('2026-12-10T01:01:57Z'), '9/12/2026')
  assert.equal(nicaraguaDateLabel('2026-12-09T15:00:00Z'), '9/12/2026')
  assert.equal(nicaraguaDateLabel(null), '')
})

test('the list card shows the registration date in Nicaragua time with a label', async () => {
  const page = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.match(page, /Registrado: \{nicaraguaDateLabel\(order\.created_at\)\}/)
  assert.doesNotMatch(page, /new Date\(order\.created_at\)\.toLocaleDateString/)
})
