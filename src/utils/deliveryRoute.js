// The delivery route: home deliveries of a day, in an order the owner picks
// on this device, with Google Maps links built from the written address.
import { getOrderChargeTotal, getPaymentSummary } from './orderPayments.js'
import { addDays } from './finance.js'

// Only orders already confirmed, being made or ready go out; gifts are not delivered on the route.
const ON_ROUTE = ['confirmed', 'in_progress', 'ready']
const OTHER_CITY = /managua|masaya|granada|le[oó]n|tipitapa|sandino|jinotepe|carazo|estel[ií]|matagalpa|chinandega|rivas|boaco|chontales|juigalpa/i

/** Google Maps takes the current location plus up to 10 stops in a shared route. */
export const MAX_ROUTE_STOPS = 10

/** Confirmed, in progress and ready home deliveries due that day (overdue ones count as today), gifts aside, by order number. */
export function routeStops(orders = [], day, today) {
  return orders
    .filter(order => order.delivery_method === 'delivery' && ON_ROUTE.includes(order.status) && !order.is_gift && order.estimated_delivery_date)
    .filter(order => (day === today ? order.estimated_delivery_date <= today : order.estimated_delivery_date === day))
    .sort((a, b) => (a.order_number || 0) - (b.order_number || 0))
    .map(order => ({
      id: String(order.id),
      order,
      name: order.recipient_name || order.clients?.name || order.customer_name || '',
      phone: (order.recipient_name && order.recipient_phone) || order.customer_phone || '',
      address: String(order.delivery_address || '').trim(),
      location: String(order.delivery_location || '').trim(),
      collect: getPaymentSummary(order.order_payments, getOrderChargeTotal(order)).balance,
    }))
}

/** The ranges the route offers; the next 2 days joins today (overdue included) and tomorrow in one trip. */
export const ROUTE_RANGES = [['today', 'Hoy'], ['tomorrow', 'Mañana'], ['two', 'Próximos 2 días']]

/** Stops of a range: today, tomorrow, or both (today's first). */
export function routeRangeStops(orders, range, today) {
  const tomorrow = addDays(today, 1)
  if (range === 'tomorrow') return routeStops(orders, tomorrow, today)
  if (range === 'two') return [...routeStops(orders, today, today), ...routeStops(orders, tomorrow, today)]
  return routeStops(orders, today, today)
}

/** Key a range's saved stop order and removed stops live under, so each range keeps its own. */
export function routeRangeKey(range, today) {
  if (range === 'tomorrow') return addDays(today, 1)
  if (range === 'two') return `2d:${today}`
  return today
}

/** Keys still worth keeping: the ranges as of today. */
export function routeRangeKeys(today) {
  return ROUTE_RANGES.map(([range]) => routeRangeKey(range, today))
}

/** Stops in the saved order; stops not saved yet follow in their own order. */
export function sortStops(stops, savedIds = []) {
  const rank = new Map(savedIds.map((id, index) => [id, index]))
  const saved = stops.filter(stop => rank.has(stop.id)).sort((a, b) => rank.get(a.id) - rank.get(b.id))
  return [...saved, ...stops.filter(stop => !rank.has(stop.id))]
}

export function moveStop(ids, id, delta) {
  const from = ids.indexOf(id)
  const to = from + delta
  if (from < 0 || to < 0 || to >= ids.length) return ids
  const next = [...ids]
  next.splice(to, 0, next.splice(from, 1)[0])
  return next
}

/** Saved stop order per day; anything unreadable starts empty. */
export function parseRouteOrder(text) {
  try {
    const saved = JSON.parse(text)
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {}
    return Object.fromEntries(Object.entries(saved)
      .filter(([, ids]) => Array.isArray(ids))
      .map(([day, ids]) => [day, ids.filter(id => id != null).map(String)]))
  } catch {
    return {}
  }
}

export function keepRouteDays(saved, days) {
  return Object.fromEntries(Object.entries(saved).filter(([day]) => days.includes(day)))
}

function mapsQuery(address) {
  if (/nicaragua/i.test(address)) return address
  return OTHER_CITY.test(address) ? `${address}, Nicaragua` : `${address}, Managua, Nicaragua`
}

export function mapsSearchUrl(address) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery(address))}`
}

/** "lat,lng" from a pasted Google Maps or WhatsApp location, or bare coordinates; null when it has none (e.g. a short link). */
export function locationCoordinates(text) {
  let value = String(text || '')
  try { value = decodeURIComponent(value) } catch { /* keep the text as pasted */ }
  const match = value.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/)
  return match ? `${match[1]},${match[2]}` : null
}

const MAP_LINK = /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.[a-z.]+|(?:www\.)?google\.[a-z.]+\/maps)\S*/i

/** A map link pasted inside the written address, and the written part without it. */
function splitAddress(address) {
  const text = String(address || '')
  const match = text.match(MAP_LINK)
  if (!match) return { link: '', written: text.trim() }
  const written = text.replace(match[0], '').replace(/\s{2,}/g, ' ').replace(/[\s,:(-]+$/, '').trim()
  return { link: match[0].replace(/[)\].,;]+$/, ''), written }
}

/** A stop's exact coordinates: from its pin, else from a map link in the address; null when neither has them. */
function stopCoordinates(stop) {
  const { link } = splitAddress(stop.address)
  return locationCoordinates(stop.location) || (link && locationCoordinates(link)) || null
}

/** Where a stop is for the route: its exact coordinates, else the written address; null when none. */
export function stopPlace(stop) {
  const { written } = splitAddress(stop.address)
  return stopCoordinates(stop) || (written ? mapsQuery(written) : null)
}

/** Waze navigation to one stop (Waze links take a single destination): its coordinates, else a search for the address. */
export function wazeUrl(stop) {
  const coordinates = stopCoordinates(stop)
  const { written } = splitAddress(stop.address)
  if (!coordinates && !written) return null
  const params = coordinates ? { ll: coordinates } : { q: mapsQuery(written) }
  const query = new URLSearchParams({ ...params, navigate: 'yes' }).toString().replace(/\+/g, '%20')
  return `https://waze.com/ul?${coordinates ? query.replace('%2C', ',') : query}`
}

/** The map for one stop: the pasted link as is, a search for its coordinates, a link in the address, or a search for the address. */
export function stopMapUrl(stop) {
  const location = String(stop.location || '').trim()
  if (/^https?:\/\//i.test(location)) return location
  const coordinates = locationCoordinates(location)
  if (coordinates) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coordinates)}`
  const { link, written } = splitAddress(stop.address)
  if (link) return link
  return written ? mapsSearchUrl(written) : null
}

/** Directions from the current location through the stops with a place; null when none has one. */
export function routeMapsUrl(stops) {
  const places = stops.map(stopPlace).filter(Boolean).slice(0, MAX_ROUTE_STOPS)
  if (!places.length) return null
  const params = new URLSearchParams({ api: '1', travelmode: 'driving', destination: places.at(-1) })
  if (places.length > 1) params.set('waypoints', places.slice(0, -1).join('|'))
  return `https://www.google.com/maps/dir/?${params.toString().replace(/\+/g, '%20')}`
}

/** Google Maps Embed URL for the route (free, needs a key): directions from the first stop, or the only stop; null without key or places. */
export function routeEmbedUrl(stops, key) {
  const places = stops.map(stopPlace).filter(Boolean).slice(0, MAX_ROUTE_STOPS)
  if (!key || !places.length) return null
  if (places.length === 1) return `https://www.google.com/maps/embed/v1/place?${new URLSearchParams({ key, q: places[0] })}`
  const params = new URLSearchParams({ key, origin: places[0], destination: places.at(-1), mode: 'driving' })
  if (places.length > 2) params.set('waypoints', places.slice(1, -1).join('|'))
  return `https://www.google.com/maps/embed/v1/directions?${params}`
}
