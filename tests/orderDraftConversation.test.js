import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { validateOrderDraftInput, buildOrderDraftRequest, MAX_CONVERSATION_LENGTH } from '../api/_lib/orderDraftFromThread.js'
import { conversationForDraft } from '../src/utils/orderDraftFromThread.js'

const catalog = [{ id: 'esfera', name: 'Esfera Pokemon Estilo Vitral', price: 210 }]

test('a pasted conversation reaches the AI with phone numbers removed', () => {
  const { thread } = validateOrderDraftInput({ thread: { conversation: 'Cliente: quiero 3 esferas, mi número es 8288 8070' }, catalog })
  assert.equal(thread.conversation, 'Cliente: quiero 3 esferas, mi número es [teléfono omitido]')
})

test('the conversation allows a long chat but not an unbounded one', () => {
  assert.equal(MAX_CONVERSATION_LENGTH, 15000)
  assert.equal(validateOrderDraftInput({ thread: { conversation: 'x'.repeat(15000) }, catalog }).thread.conversation.length, 15000)
  for (const conversation of ['x'.repeat(15001), 42, []]) {
    assert.throws(() => validateOrderDraftInput({ thread: { conversation }, catalog }), e => e.status === 400)
  }
})

test('requests without a conversation are unchanged', () => {
  assert.equal('conversation' in validateOrderDraftInput({ thread: { summary: 'hola' }, catalog }).thread, false)
})

test('the AI is told the conversation is the full chat between customer and business', () => {
  const request = buildOrderDraftRequest(validateOrderDraftInput({ thread: { conversation: 'Cliente: hola' }, catalog }))
  assert.match(request.instructions, /conversation/)
  assert.match(request.instructions, /Cliente/)
  assert.match(request.instructions, /Negocio/)
})

const chat = [
  '[10:01, 1/12/2026] +505 8288 8070: Buenas, quiero 3 esferas de Pikachu',
  '[10:05, 1/12/2026] Ivonne Silva: Claro, el set de 3 es C$630',
  '[10:06, 1/12/2026] +505 8288 8070: Perfecto, para el viernes',
].join('\n')

test('the chat is labeled by side and the customer phone stays in the browser', () => {
  const result = conversationForDraft(chat, ['Ivonne Silva'])
  assert.equal(result.conversation, [
    'Cliente: Buenas, quiero 3 esferas de Pikachu',
    'Negocio: Claro, el set de 3 es C$630',
    'Cliente: Perfecto, para el viernes',
  ].join('\n'))
  assert.doesNotMatch(result.conversation, /8288/)
  assert.match(result.customer_phone.replace(/\D/g, ''), /82888070$/)
})

test('text that is not a WhatsApp transcript is sent as written', () => {
  const result = conversationForDraft('  quiere 2 esferas Hello Kitty  ', ['Ivonne Silva'])
  assert.equal(result.conversation, 'quiere 2 esferas Hello Kitty')
  assert.equal(result.customer_phone, null)
})

test('a very long chat keeps its most recent part, where the order is agreed', () => {
  const long = `${'hola '.repeat(4000)}FINAL`
  const result = conversationForDraft(long, [])
  assert.equal(result.conversation.length, MAX_CONVERSATION_LENGTH)
  assert.ok(result.conversation.endsWith('FINAL'))
})

test('New order imports a WhatsApp chat file (no pasted text) and fills the form with AI', async () => {
  const page = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.match(page, /Importar chat de WhatsApp/)
  assert.doesNotMatch(page, /Pegar conversación de WhatsApp/)
  assert.doesNotMatch(page, /aria-label='Conversación copiada de WhatsApp'/)
  assert.doesNotMatch(page, /Completar con IA/)
  assert.match(page, /conversationForDraft\(/)
  assert.match(page, /orderDraft\.begin\(/)
})

test('the chat file can be dragged and dropped onto the import area', async () => {
  const page = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.match(page, /onDragOver=/)
  assert.match(page, /onDrop=\{[^}]*loadChatFile\(e\.dataTransfer\.files/)
  assert.match(page, /Arrastre aquí/)
})

test('the AI turns an agreed set price into a per-piece price instead of leaving it at zero', () => {
  const { instructions } = buildOrderDraftRequest(validateOrderDraftInput({ thread: { conversation: 'Cliente: hola' }, catalog }))
  assert.match(instructions, /Negocio ofrece un precio y el Cliente lo acepta/)
  assert.match(instructions, /divida el precio del paquete entre el total de piezas/)
})

test('a customer name already taken from the chat file is kept over the AI version', async () => {
  const { createDraftSession, mergeDraftSession } = await import('../src/utils/orderDraftFromThread.js')
  const item = { _key: 'k', product_id: null, product_query: '', product_name: '', product_description: '', quantity: 1, unit_price: 0, is_custom: false }
  const form = name => ({ customer_name: name, delivery_method: 'pickup', delivery_address: '', recipient_name: '', notes: '', items: [item] })
  const draft = { customer_name: 'Martha', items: [{ product_id: null, product_name: 'Adorno', quantity: 2, unit_price: 200, description: '' }], delivery_method: 'pickup', delivery_address: null, recipient_name: null, deposit_amount: null, notes: null }
  assert.equal(mergeDraftSession(createDraftSession(form('Martha Sanchez')), draft, []).form.customer_name, 'Martha Sanchez')
  assert.equal(mergeDraftSession(createDraftSession(form('')), draft, []).form.customer_name, 'Martha')
})
