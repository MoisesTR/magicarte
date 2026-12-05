/** Fields saved for an order's note: trimmed text, or null to clear it. */
export function orderNoteFields(text) {
  return { notes: String(text || '').trim() || null }
}

const MISSING_PREFIX = /^\s*falta:\s*/i

/** Note lines that start with "Falta:" (what to cut or buy), without the prefix. */
export function missingItems(notes) {
  return String(notes || '')
    .split('\n')
    .filter(line => MISSING_PREFIX.test(line))
    .map(line => line.replace(MISSING_PREFIX, '').trim())
    .filter(Boolean)
}
