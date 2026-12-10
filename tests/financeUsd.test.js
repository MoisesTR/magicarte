import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { FIXED_EXCHANGE_RATE_TO_NIO, usdFromNIO } from '../src/utils/finance.js'

test('córdobas read as approximate whole dollars at the fixed rate', () => {
  assert.equal(usdFromNIO(FIXED_EXCHANGE_RATE_TO_NIO * 1000), '≈ US$ 1,000')
  assert.equal(usdFromNIO(32370), '≈ US$ 884')
  assert.equal(usdFromNIO(0), '≈ US$ 0')
  assert.equal(usdFromNIO(null), '≈ US$ 0')
})

test('Finances shows the dollar amount under money received and month sales', async () => {
  const page = await readFile(new URL('../src/pages/Finances.jsx', import.meta.url), 'utf8')
  assert.match(page, /\{usdFromNIO\(monthSummary\.paid\)\}/)
  assert.match(page, /\{usdFromNIO\(monthOrders\.productTotal\)\}/)
})
