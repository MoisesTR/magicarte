import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { deflateRawSync } from 'node:zlib'
import { Buffer } from 'node:buffer'
import { parseChatExport, readChatTextFromZip, depositFromNotes } from '../src/utils/chatExport.js'
import { conversationForDraft } from '../src/utils/orderDraftFromThread.js'

const exportText = [
  'Los mensajes y las llamadas están cifrados de extremo a extremo.',
  '[12/2/26, 10:11:02 AM] - Tu empresa usa un servicio seguro de Meta para administrar este chat.',
  '[12/2/26, 10:11:02 AM] Tú: ¡Hola! Gracias por escribirnos.',
  'C$200 por unidad.',
  '[12/2/26, 10:11:43 AM] Martha Sanchez: <imagen omitida>',
  '[12/2/26, 10:11:48 AM] Martha Sanchez: Quería dar a hacer estos',
  `[12/2/26, 11:51:11 AM] Martha Sanchez: /9j/${'A'.repeat(400)}: Ubicación: 12.09, -86.24 - https://maps.google.com/?q=12.09,-86.24`,
  '[12/2/26, 11:53:31 AM] Tú: le quedaria en 100 cordobas el delivery',
].join('\n')

test('the WhatsApp Web exporter format is read message by message, skipping system notices', () => {
  const messages = parseChatExport(exportText)
  assert.deepEqual(messages.map(m => m.sender), ['Tú', 'Martha Sanchez', 'Martha Sanchez', 'Martha Sanchez', 'Tú'])
  assert.equal(messages[0].text, '¡Hola! Gracias por escribirnos.\nC$200 por unidad.')
})

test('native iPhone and Android exports are read too', () => {
  assert.deepEqual(parseChatExport('[2/12/26, 10:01:15 a. m.] Ana: quiero 3\n[2/12/26, 10:02:00 a. m.] Ivonne Silva: claro').map(m => [m.sender, m.text]), [['Ana', 'quiero 3'], ['Ivonne Silva', 'claro']])
  assert.deepEqual(parseChatExport('2/12/26, 10:01 - Ana: quiero 3\n2/12/26, 10:02 - Ana: para el viernes').map(m => m.text), ['quiero 3', 'para el viernes'])
})

test('an exported chat is labeled for the AI, without image data, keeping the map link', () => {
  const chat = conversationForDraft(exportText, ['Ivonne Silva'])
  assert.match(chat.conversation, /^Negocio: ¡Hola!/)
  assert.match(chat.conversation, /\nCliente: Quería dar a hacer estos/)
  assert.doesNotMatch(chat.conversation, /AAAAAAAAAA/)
  assert.match(chat.conversation, /maps\.google\.com/)
  assert.equal(chat.customer_name, 'Martha Sanchez')
  assert.equal(chat.customer_phone, null)
})

test('an exported chat from an unsaved contact gives the phone to the form', () => {
  const chat = conversationForDraft('[12/2/26, 10:00:00 AM] +505 8288 8070: hola\n[12/2/26, 10:01:00 AM] Tú: buenas', [])
  assert.match(chat.customer_phone.replace(/\D/g, ''), /82888070$/)
  assert.doesNotMatch(chat.conversation, /8288/)
})

function zipOf(files) {
  const locals = []
  const centrals = []
  let offset = 0
  for (const [name, text, method = 8] of files) {
    const raw = Buffer.from(text, 'utf8')
    const data = method === 8 ? deflateRawSync(raw) : raw
    const nameBytes = Buffer.from(name, 'utf8')
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(method, 8)
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(nameBytes.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(method, 10)
    central.writeUInt32LE(data.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(nameBytes.length, 28)
    central.writeUInt32LE(offset, 42)
    locals.push(local, nameBytes, data)
    centrals.push(central, nameBytes)
    offset += local.length + nameBytes.length + data.length
  }
  const directory = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16)
  return new Uint8Array(Buffer.concat([...locals, directory, end]))
}

test('the chat text is read straight from the exported zip, preferring the .txt', async () => {
  const zip = zipOf([['chat.md', '# no'], ['chat.txt', exportText], ['IMG-001.jpg', 'binary', 0]])
  assert.equal(await readChatTextFromZip(zip), exportText)
  assert.equal(await readChatTextFromZip(zipOf([['_chat.txt', 'hola', 0]])), 'hola')
})

test('a zip without a chat text file is reported instead of guessed', async () => {
  await assert.rejects(readChatTextFromZip(zipOf([['foto.jpg', 'x', 0]])), /no contiene/)
  await assert.rejects(readChatTextFromZip(new Uint8Array([1, 2, 3])), /no es un .zip/)
})

test('a deposit the AI found in the chat can be offered as a one-tap payment amount', () => {
  assert.equal(depositFromNotes('Anticipo recibido por WhatsApp: C$200 (verificar comprobante)'), 200)
  assert.equal(depositFromNotes('Otra nota\n\nAnticipo recibido por WhatsApp: C$1,250.50 (verificar comprobante)'), 1250.5)
  assert.equal(depositFromNotes('Sin anticipo'), null)
  assert.equal(depositFromNotes(null), null)
})

test('New order accepts the exported zip or txt and offers the chat deposit in Pagos', async () => {
  const page = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  assert.match(page, /accept='\.zip,\.txt'/)
  assert.match(page, /readChatTextFromZip\(/)
  assert.match(page, /Usar anticipo del chat/)
})

test('uploading the chat file fills the order right away and names the loaded file', async () => {
  const page = await readFile(new URL('../src/pages/Orders.jsx', import.meta.url), 'utf8')
  const loader = page.slice(page.indexOf('const loadChatFile'), page.indexOf('const chatDeposit'))
  assert.match(loader, /await fillFromChat\(text\)/)
  assert.match(page, /Cargado: \{chatFileName\}/)
  assert.doesNotMatch(page, /Toque «Completar con IA»/)
})
