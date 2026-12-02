import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { validateOrderDraftInput, buildOrderDraftRequest, validateOrderDraft } from '../api/_lib/orderDraftFromThread.js'
import { createDraftSession, mergeDraftSession } from '../src/utils/orderDraftFromThread.js'
import { applyClientMatch, phoneToLearn } from '../src/utils/orderClientLink.js'

const catalog = [{ id: 'adorno', name: 'Adorno navideño de mascota', price: 200 }]
const base = { customer_name: 'Martha', items: [{ product_id: 'adorno', product_name: 'Adorno', quantity: 2, unit_price: 200, description: '' }], delivery_method: 'delivery', delivery_address: null, recipient_name: null, deposit_amount: 200, notes: null }

test('the AI may return an agreed delivery date and delivery cost', () => {
  const value = validateOrderDraft({ ...base, estimated_delivery_date: '2026-12-05', delivery_fee: 100 }, catalog)
  assert.equal(value.estimated_delivery_date, '2026-12-05')
  assert.equal(value.delivery_fee, 100)
})

test('missing or empty delivery facts stay empty, never guessed', () => {
  const old = validateOrderDraft(base, catalog)
  assert.equal(old.estimated_delivery_date, null)
  assert.equal(old.delivery_fee, null)
  const empty = validateOrderDraft({ ...base, estimated_delivery_date: null, delivery_fee: null }, catalog)
  assert.equal(empty.estimated_delivery_date, null)
})

test('an invalid date or a negative delivery cost is rejected', () => {
  for (const bad of [{ estimated_delivery_date: '2026-13-40' }, { estimated_delivery_date: 'viernes' }, { delivery_fee: -5 }, { delivery_fee: '100' }]) {
    assert.throws(() => validateOrderDraft({ ...base, estimated_delivery_date: null, delivery_fee: null, ...bad }, catalog), e => e.status === 502)
  }
})

test('the AI gets today in Nicaragua to turn "el viernes" into a date', () => {
  const request = buildOrderDraftRequest(validateOrderDraftInput({ thread: { conversation: 'Cliente: para el viernes' }, catalog }), 'm', '2026-12-02')
  const sent = JSON.parse(request.input[0].content[0].text)
  assert.equal(sent.today, '2026-12-02')
  const schema = request.text.format.schema
  assert.ok(schema.required.includes('estimated_delivery_date'))
  assert.ok(schema.required.includes('delivery_fee'))
  assert.match(request.instructions, /today/)
})

const item = { _key: 'k', product_id: null, product_query: '', product_name: '', product_description: '', quantity: 1, unit_price: 0, is_custom: false }
const form = (extra = {}) => ({ customer_name: '', delivery_method: 'pickup', delivery_address: '', recipient_name: '', notes: '', estimated_delivery_date: '', delivery_fee: 0, items: [item], ...extra })

test('the draft fills an empty delivery date and cost, but never overwrites what is there', () => {
  const draft = { ...base, estimated_delivery_date: '2026-12-05', delivery_fee: 100 }
  const filled = mergeDraftSession(createDraftSession(form()), draft, catalog).form
  assert.equal(filled.estimated_delivery_date, '2026-12-05')
  assert.equal(filled.delivery_fee, 100)
  const kept = mergeDraftSession(createDraftSession(form({ estimated_delivery_date: '2026-12-10', delivery_fee: 80 })), draft, catalog).form
  assert.equal(kept.estimated_delivery_date, '2026-12-10')
  assert.equal(kept.delivery_fee, 80)
})

test('forms without delivery fields (other businesses) do not gain them', () => {
  const plain = { customer_name: '', delivery_method: 'pickup', delivery_address: '', recipient_name: '', notes: '', items: [item] }
  const merged = mergeDraftSession(createDraftSession(plain), { ...base, estimated_delivery_date: '2026-12-05', delivery_fee: 100 }, catalog).form
  assert.equal('estimated_delivery_date' in merged, false)
  assert.equal('delivery_fee' in merged, false)
})

test('a chat name that matches a saved client links the order and brings the phone', () => {
  const client = { id: 'c1', name: 'Martha Sanchez', phone: '8288 8070', delivery_address: 'Galerías' }
  const next = applyClientMatch({ client_id: null, customer_name: 'martha sanchez', customer_phone: '', delivery_address: '' }, client)
  assert.deepEqual(next, { client_id: 'c1', customer_name: 'Martha Sanchez', customer_phone: '8288 8070', delivery_address: 'Galerías' })
  const typed = applyClientMatch({ client_id: null, customer_name: 'Martha Sanchez', customer_phone: '5555 1111', delivery_address: 'Otra' }, client)
  assert.equal(typed.customer_phone, '5555 1111')
  assert.equal(typed.delivery_address, 'Otra')
})

test('a typed phone is learned only by a client that has none', () => {
  assert.equal(phoneToLearn({ phone: null }, '+505 8288-8070'), '82888070')
  assert.equal(phoneToLearn({ phone: '' }, '8288 8070'), '82888070')
  assert.equal(phoneToLearn({ phone: '8888 1234' }, '8288 8070'), null)
  assert.equal(phoneToLearn({ phone: null }, '123'), null)
  assert.equal(phoneToLearn(null, '8288 8070'), null)
})

test('New order links the chat client by name and saves a missing phone on the client', async () => {
  const page = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.match(page, /findClientByExactName\(chat\.customer_name/)
  assert.match(page, /applyClientMatch\(/)
  assert.match(page, /phoneToLearn\(/)
})
