// Exported WhatsApp chats (native iPhone/Android exports and WhatsApp Web exporters).
// Everything runs in the browser: the file never leaves the device except as the
// labeled, phone-free conversation sent to the order draft AI.

const DATE = String.raw`\d{1,2}\/\d{1,2}\/\d{2,4}`
const BRACKET_LINE = new RegExp(String.raw`^\[(${DATE}[^\]]*)\]\s+(.*)$`)
const DASH_LINE = new RegExp(String.raw`^(${DATE}),?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]\.?\s?m\.?)?\s+-\s+(.*)$`, 'i')
const SENDER = /^([^:\n]{1,60}):\s?([\s\S]*)$/

/** Messages of an exported chat; system notices (no sender) and the preamble are skipped. */
export function parseChatExport(input) {
  const messages = []
  let current = null
  for (const rawLine of String(input || '').replaceAll('‎', '').replaceAll(' ', ' ').split(/\r?\n/)) {
    const header = rawLine.match(BRACKET_LINE) || rawLine.match(DASH_LINE)
    if (!header) {
      if (current) current.text += `\n${rawLine}`
      continue
    }
    const rest = header[2]
    const sender = rest.startsWith('- ') ? null : rest.match(SENDER)
    current = sender ? { sender: sender[1].trim(), text: sender[2] } : null
    if (current) messages.push(current)
  }
  return messages.map(message => ({ ...message, text: message.text.trim() }))
}

/** Inline image data (base64) from exporters would waste the AI limit and carries no order facts. */
export function stripInlineData(text) {
  return String(text || '').replace(/[A-Za-z0-9+/=]{200,}:?\s*/g, '').trim()
}

const u16 = (bytes, at) => bytes[at] | (bytes[at + 1] << 8)
const u32 = (bytes, at) => (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0

async function inflateRaw(data) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Text of the chat file inside a WhatsApp export zip (stored or deflated entries). */
export async function readChatTextFromZip(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  let end = -1
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 65557); at -= 1) {
    if (u32(bytes, at) === 0x06054b50) { end = at; break }
  }
  if (end < 0) throw new Error('El archivo no es un .zip válido.')
  const decoder = new TextDecoder('utf-8')
  const entries = []
  let at = u32(bytes, end + 16)
  for (let i = 0; i < u16(bytes, end + 10) && u32(bytes, at) === 0x02014b50; i += 1) {
    const nameLength = u16(bytes, at + 28)
    entries.push({
      name: decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength)),
      method: u16(bytes, at + 10),
      size: u32(bytes, at + 20),
      offset: u32(bytes, at + 42),
    })
    at += 46 + nameLength + u16(bytes, at + 30) + u16(bytes, at + 32)
  }
  const texts = entries.filter(entry => /\.txt$/i.test(entry.name) && !entry.name.startsWith('__MACOSX/'))
  const entry = texts.find(e => /(^|\/)_?chat\.txt$/i.test(e.name)) || texts[0]
  if (!entry) throw new Error('El .zip no contiene la conversación (.txt).')
  const start = entry.offset + 30 + u16(bytes, entry.offset + 26) + u16(bytes, entry.offset + 28)
  const data = bytes.subarray(start, start + entry.size)
  if (entry.method === 0) return decoder.decode(data)
  if (entry.method === 8) return decoder.decode(await inflateRaw(data))
  throw new Error('El .zip usa una compresión no compatible. Descomprímalo y suba el .txt.')
}

/** Deposit amount the order draft AI wrote into the notes, to offer it (never to record it). */
export function depositFromNotes(notes) {
  const match = String(notes || '').match(/Anticipo recibido por WhatsApp: C\$([\d,]+(?:\.\d+)?)/)
  return match ? Number(match[1].replaceAll(',', '')) : null
}
