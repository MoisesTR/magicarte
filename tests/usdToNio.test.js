import test from 'node:test'
import assert from 'node:assert/strict'
import { FIXED_EXCHANGE_RATE_TO_NIO, amountInNio } from '../src/utils/finance.js'

test('fixed exchange rate matches the one used for inventory purchases', () => {
  assert.equal(FIXED_EXCHANGE_RATE_TO_NIO, 36.6243)
})

test('dollar amounts convert to córdobas rounded to cents', () => {
  assert.equal(amountInNio(250, 'USD'), 9156.08)
  assert.equal(amountInNio('225.5', 'USD'), 8258.78)
  assert.equal(amountInNio(1, 'USD'), 36.62)
})

test('córdoba amounts stay unchanged', () => {
  assert.equal(amountInNio(9155, 'NIO'), 9155)
  assert.equal(amountInNio('9155.5'), 9155.5)
})

test('invalid amounts are reported as NaN so the form can reject them', () => {
  assert.ok(Number.isNaN(amountInNio('abc', 'USD')))
  assert.ok(Number.isNaN(amountInNio('', 'NIO')))
})
