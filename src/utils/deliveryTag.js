// How and where an order is delivered, read from what the order form stores.
// "pickup" is the explicit "Recoger en Tienda" choice: a named point, otherwise the store.

const PICKUP_POINTS = [
  { pattern: /puente\s+(el\s+)?ed[eé]n|\bed[eé]n\b/i, name: 'Puente El Edén' },
  { pattern: /campo\s+bruce/i, name: 'Campo Bruce' },
]

/** Named pickup points the order form offers, besides the store. */
export const PICKUP_POINT_NAMES = PICKUP_POINTS.map(({ name }) => name)

const toNumber = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0)

/** Pickup point named in free text (the order's address field), or null. */
export function pickupPointOf(text) {
  const value = String(text || '')
  return PICKUP_POINTS.find(({ pattern }) => pattern.test(value))?.name || null
}

/** One short line for a board card: the delivery kind, the place, and its fee. */
export function deliveryTag(order) {
  const address = String(order?.delivery_address || '').trim()
  const fee = toNumber(order?.delivery_fee)
  if (order?.delivery_method === 'delivery') {
    if (/cargo\s*trans/i.test(address)) return { key: 'shipping', icon: '📦', text: `CargoTrans · ${address}`, fee, pending: false }
    if (!address) return { key: 'pending', icon: '🛵', text: 'Delivery · falta dirección', fee, pending: true }
    return { key: 'delivery', icon: '🛵', text: `Delivery · ${address}`, fee, pending: false }
  }
  const point = pickupPointOf(address)
  if (point) return { key: `pickup:${point}`, icon: '📍', text: `Retira · ${point}`, fee: 0, pending: false }
  return { key: 'pickup:Tienda', icon: '📍', text: ['Retira · Tienda', address].filter(Boolean).join(' · '), fee: 0, pending: false }
}

/** Orders counted per delivery kind: delivery, CargoTrans, each pickup point, then undecided. */
export function deliveryGroups(orders = []) {
  const counts = new Map()
  for (const order of orders) {
    const { key } = deliveryTag(order)
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  const pickups = [...counts.keys()].filter(key => key.startsWith('pickup:')).sort()
  const groups = []
  const add = (key, icon, label) => { if (counts.has(key)) groups.push({ key, icon, label, count: counts.get(key) }) }
  add('delivery', '🛵', 'Delivery')
  add('shipping', '📦', 'CargoTrans')
  for (const key of pickups) add(key, '📍', key.slice('pickup:'.length))
  add('pending', '❓', 'Por confirmar')
  return groups
}
