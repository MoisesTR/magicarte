import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { DESIGN_STATES, designState, designBadge, nextDesignState, designPayload, summarizeDesigns, matchesDesignFilter } from '../src/utils/orderDesign.js'
import { readdir } from 'node:fs/promises'
import { validateOrderDraft, buildOrderDraftRequest, validateOrderDraftInput } from '../api/_lib/orderDraftFromThread.js'
import { createDraftSession, mergeDraftSession } from '../src/utils/orderDraftFromThread.js'

const today = '2026-12-04'
const order = (follow_up_reason, follow_up_date = null, status = 'confirmed') => ({ id: 'o', status, follow_up_reason, follow_up_date })

test('only design values count as a design state; older follow-up values are ignored', () => {
  assert.equal(designState(order('design_todo')), 'design_todo')
  assert.equal(designState(order('design_sent', '2026-12-03')), 'design_sent')
  assert.equal(designState(order('design_approved')), 'design_approved')
  assert.equal(designState(order('deposit_request')), null)
  assert.equal(designState(order(null)), null)
})

test('each design state has its own label, and a design sent 2+ days ago is flagged', () => {
  assert.match(designBadge(order('design_todo'), today).label, /Diseño por hacer/)
  assert.match(designBadge(order('design_sent', '2026-12-04'), today).label, /hoy/)
  assert.match(designBadge(order('design_sent', '2026-12-03'), today).label, /hace 1 día$/)
  const late = designBadge(order('design_sent', '2026-12-02'), today)
  assert.match(late.label, /hace 2 días/)
  assert.equal(late.overdue, true)
  assert.equal(designBadge(order('design_sent', '2026-12-03'), today).overdue, false)
  assert.match(designBadge(order('design_approved'), today).label, /Diseño aprobado/)
  assert.equal(designBadge(order(null), today), null)
})

test('a design being worked on has its own state between to do and sent', () => {
  assert.equal(designState(order('design_in_progress')), 'design_in_progress')
  assert.match(designBadge(order('design_in_progress'), today).label, /Diseño en progreso/)
  assert.equal(nextDesignState('design_todo'), 'design_in_progress')
  assert.equal(nextDesignState('design_in_progress'), 'design_sent')
  assert.match(designBadge(order('design_todo'), today).nextLabel, /Empezar/)
  assert.match(designBadge(order('design_in_progress'), today).nextLabel, /enviado/)
  assert.deepEqual(designPayload(order('design_todo'), 'design_in_progress', today), { follow_up_reason: 'design_in_progress', follow_up_date: null })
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

test('the quick action moves a design forward one step', () => {
  assert.equal(nextDesignState('design_sent'), 'design_approved')
  assert.equal(nextDesignState('design_approved'), null)
  assert.match(designBadge(order('design_sent', today), today).nextLabel, /aprobado/)
  assert.equal(designBadge(order('design_approved'), today).nextLabel, null)
})

test('saving writes only design changes and never wipes other follow-up values', () => {
  assert.deepEqual(designPayload(null, 'design_todo', today), { follow_up_reason: 'design_todo', follow_up_date: null })
  assert.deepEqual(designPayload(order('design_todo'), 'design_sent', today), { follow_up_reason: 'design_sent', follow_up_date: today })
  assert.deepEqual(designPayload(order('design_sent', '2026-12-01'), 'design_sent', today), {}, 'keeps the original sent date')
  assert.deepEqual(designPayload(order('design_sent', '2026-12-01'), 'design_approved', today), { follow_up_reason: 'design_approved', follow_up_date: null })
  assert.deepEqual(designPayload(order('design_todo'), '', today), { follow_up_reason: null, follow_up_date: null })
  assert.deepEqual(designPayload(order('deposit_request', '2026-12-01'), '', today), {})
  assert.deepEqual(designPayload(null, '', today), {})
})

test('the counter covers open orders only and counts late designs', () => {
  const orders = [
    order('design_todo'), order('design_todo', null, 'pending'), order('design_todo', null, 'completed'),
    order('design_sent', '2026-12-01'), order('design_sent', '2026-12-04'), order('design_sent', '2026-11-20', 'canceled'),
    order('design_approved'), order('deposit_request'), order('design_in_progress'), order('design_in_progress', null, 'completed'),
  ]
  assert.deepEqual(summarizeDesigns(orders, today), { design_todo: 2, design_in_progress: 1, design_sent: 2, overdue: 1 })
})

test('the design filter keeps only orders in that state', () => {
  assert.equal(matchesDesignFilter(order('design_todo'), 'all'), true)
  assert.equal(matchesDesignFilter(order('design_todo'), 'design_todo'), true)
  assert.equal(matchesDesignFilter(order('design_sent', today), 'design_todo'), false)
})

const catalog = [{ id: 'adorno', name: 'Adorno', price: 200 }]
const base = { customer_name: 'Ana', items: [{ product_id: 'adorno', product_name: 'Adorno', quantity: 1, unit_price: 200, description: '' }], delivery_method: 'pickup', delivery_address: null, recipient_name: null, deposit_amount: null, notes: null }

test('the AI reports whether the chat leaves a design pending for the customer to approve', () => {
  assert.equal(validateOrderDraft({ ...base, design_pending: true }, catalog).design_pending, true)
  assert.equal(validateOrderDraft(base, catalog).design_pending, false)
  assert.throws(() => validateOrderDraft({ ...base, design_pending: 'yes' }, catalog), e => e.status === 502)
  const schema = buildOrderDraftRequest(validateOrderDraftInput({ thread: { conversation: 'Cliente: hola' }, catalog }), 'm', today).text.format.schema
  assert.ok(schema.required.includes('design_pending'))
})

test('an imported chat with a pending design starts the order as "Diseño por hacer"', () => {
  const item = { _key: 'k', product_id: null, product_query: '', product_name: '', product_description: '', quantity: 1, unit_price: 0, is_custom: false }
  const form = { customer_name: '', delivery_method: 'pickup', delivery_address: '', recipient_name: '', notes: '', design_state: '', items: [item] }
  assert.equal(mergeDraftSession(createDraftSession(form), { ...base, design_pending: true }, catalog).form.design_state, 'design_todo')
  assert.equal(mergeDraftSession(createDraftSession(form), { ...base, design_pending: false }, catalog).form.design_state, '')
  const plain = { customer_name: '', delivery_method: 'pickup', delivery_address: '', recipient_name: '', notes: '', items: [item] }
  assert.equal('design_state' in mergeDraftSession(createDraftSession(plain), { ...base, design_pending: true }, catalog).form, false)
})

test('Orders shows the design state on cards, filters by it and saves it', async () => {
  const page = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.ok((page.match(/<OrderDesignBadge/g) || []).length >= 2, 'list and board cards')
  assert.match(page, /designPayload\(editingOrder, formData\.design_state/)
  assert.match(page, /design_state: designState\(order\) \|\| ''/)
  assert.match(page, /por hacer/)
  assert.match(page, /en progreso/)
  assert.match(page, /value='design_in_progress'/)
  assert.match(page, /esperando aprobación/)
  assert.match(page, /matchesDesignFilter\(order, filterDesign\)/)
})
