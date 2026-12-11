import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { DESIGN_STATES, designState, designBadge, nextDesignState, designPayload, summarizeDesigns, matchesDesignFilter } from '../src/utils/orderDesign.js'
import { readdir } from 'node:fs/promises'

const today = '2026-12-04'
const order = (follow_up_reason, follow_up_date = null, status = 'confirmed') => ({ id: 'o', status, follow_up_reason, follow_up_date })

test('only design values count as a design state; older follow-up values are ignored', () => {
  assert.deepEqual(DESIGN_STATES, ['design_todo', 'design_in_progress', 'design_approved'])
  assert.equal(designState(order('design_todo')), 'design_todo')
  assert.equal(designState(order('design_in_progress')), 'design_in_progress')
  assert.equal(designState(order('design_approved')), 'design_approved')
  assert.equal(designState(order('design_sent', '2026-12-03')), 'design_in_progress', 'there is no sent step: an old sent design reads as in progress')
  assert.equal(designState(order('deposit_request')), null)
  assert.equal(designState(order(null)), null)
})

test('each design state has its own label', () => {
  assert.match(designBadge(order('design_todo'), today).label, /Diseño por hacer/)
  assert.match(designBadge(order('design_in_progress'), today).label, /Diseño en progreso/)
  assert.match(designBadge(order('design_approved'), today).label, /Diseño aprobado/)
  assert.equal(designBadge(order(null), today), null)
})

test('the quick action goes to do → in progress → approved', () => {
  assert.equal(nextDesignState('design_todo'), 'design_in_progress')
  assert.equal(nextDesignState('design_in_progress'), 'design_approved')
  assert.equal(nextDesignState('design_approved'), null)
  assert.match(designBadge(order('design_todo'), today).nextLabel, /Empezar/)
  assert.match(designBadge(order('design_in_progress'), today).nextLabel, /aprobado/)
  assert.equal(designBadge(order('design_approved'), today).nextLabel, null)
})

test('the database accepts every design state', async () => {
  const dir = new URL('../supabase/migrations/', import.meta.url)
  const file = (await readdir(dir)).filter(name => name.endsWith('_allow_design_follow_up_reasons.sql'))
  assert.equal(file.length, 1)
  const sql = await readFile(new URL(file[0], dir), 'utf8')
  assert.match(sql, /drop constraint if exists orders_follow_up_reason_check/)
  for (const value of [...DESIGN_STATES, 'deposit_request', 'confirm_delivery_details', 'notify_ready', 'waiting_customer_response', 'delivery_received_check']) {
    assert.match(sql, new RegExp(`'${value}'`), value)
  }
})

test('saving writes only design changes and never wipes other follow-up values', () => {
  assert.deepEqual(designPayload(null, 'design_todo', today), { follow_up_reason: 'design_todo', follow_up_date: null })
  assert.deepEqual(designPayload(order('design_todo'), 'design_in_progress', today), { follow_up_reason: 'design_in_progress', follow_up_date: null })
  assert.deepEqual(designPayload(order('design_in_progress'), 'design_approved', today), { follow_up_reason: 'design_approved', follow_up_date: null })
  assert.deepEqual(designPayload(order('design_approved'), 'design_approved', today), {})
  assert.deepEqual(designPayload(order('design_todo'), '', today), { follow_up_reason: null, follow_up_date: null })
  assert.deepEqual(designPayload(order('deposit_request', '2026-12-01'), '', today), {})
  assert.deepEqual(designPayload(null, 'design_sent', today), {})
  assert.deepEqual(designPayload(null, '', today), {})
})

test('the counter covers open orders only', () => {
  const orders = [
    order('design_todo'), order('design_todo', null, 'pending'), order('design_todo', null, 'completed'),
    order('design_in_progress'), order('design_in_progress', null, 'canceled'),
    order('design_approved'), order('deposit_request'),
  ]
  assert.deepEqual(summarizeDesigns(orders, today), { design_todo: 2, design_in_progress: 1 })
})

test('the design filter keeps only orders in that state', () => {
  assert.equal(matchesDesignFilter(order('design_todo'), 'all'), true)
  assert.equal(matchesDesignFilter(order('design_todo'), 'design_todo'), true)
  assert.equal(matchesDesignFilter(order('design_in_progress'), 'design_todo'), false)
})

test('Orders shows the design state on cards, filters by it and saves it', async () => {
  const page = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.ok((page.match(/<OrderDesignBadge/g) || []).length >= 2, 'list and board cards')
  assert.match(page, /designPayload\(editingOrder, formData\.design_state/)
  assert.match(page, /design_state: designState\(order\) \|\| ''/)
  assert.match(page, /por hacer/)
  assert.match(page, /en progreso/)
  assert.match(page, /value='design_in_progress'/)
  assert.doesNotMatch(page, /design_sent|esperando aprobación/)
  assert.match(page, /matchesDesignFilter\(order, filterDesign\)/)
})
