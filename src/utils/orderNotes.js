/** Fields saved for an order's note: trimmed text, or null to clear it. */
export function orderNoteFields(text) {
  return { notes: String(text || '').trim() || null }
}
