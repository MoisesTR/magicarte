import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { averageSalesDay, dailySales, salesPeak, summarizeMonthOrders } from '../src/utils/finance.js'

const orders = [
  { status: 'completed', order_date: '2026-11-03', total_amount: 500, delivery_fee: 80 },
  { status: 'in_progress', order_date: '2026-11-03', total_amount: 190 },
  { status: 'completed', order_date: '2026-11-20', total_amount: 1900 },
  { status: 'canceled', order_date: '2026-11-20', total_amount: 999 },
  { status: 'completed', order_date: '2026-11-21', total_amount: 400, is_gift: true },
  { status: 'completed', order_date: '2026-10-31', total_amount: 300 },
]

test('daily sales has one row per calendar day of the month, with product sales without delivery and order count', () => {
  const days = dailySales(orders, '2026-11')
  assert.equal(days.length, 30)
  assert.deepEqual(days[2], { date: '2026-11-03', day: 3, weekday: 2, total: 690, count: 2 })
  assert.deepEqual(days[19], { date: '2026-11-20', day: 20, weekday: 5, total: 1900, count: 1 })
  assert.equal(days[20].total, 0, 'gifts are not sales')
  assert.equal(dailySales(orders, '2026-02').length, 28)
  assert.equal(dailySales([], '2028-02').length, 29)
})

test('the days add up to the month sales card', () => {
  const total = dailySales(orders, '2026-11').reduce((sum, day) => sum + day.total, 0)
  assert.equal(total, summarizeMonthOrders(orders, '2026-11').productTotal)
})

test('the peak is the strongest day, and there is none in an empty month', () => {
  assert.equal(salesPeak(dailySales(orders, '2026-11')).date, '2026-11-20')
  assert.equal(salesPeak(dailySales([], '2026-11')), null)
})

test('Finances shows the daily sales chart for the selected month', async () => {
  const page = await readFile(new URL('../src/pages/Finances.jsx', import.meta.url), 'utf8')
  assert.match(page, /<DailySalesChart/)
  assert.match(page, /dailySales\(orders, selectedMonth\)/)
})

test('the average per selling day is rounded to whole córdobas', () => {
  const days = [{ total: 7400 }, { total: 2000 }, { total: 1981 }, { total: 0 }]
  assert.equal(averageSalesDay(days), 3794)
  assert.equal(averageSalesDay([{ total: 0 }]), 0)
})
