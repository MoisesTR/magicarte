import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  routeStops, sortStops, moveStop, parseRouteOrder, keepRouteDays, mapsSearchUrl, routeMapsUrl, MAX_ROUTE_STOPS,
  locationCoordinates, stopMapUrl, stopPlace, routeEmbedUrl, wazeUrl, routeRangeStops, routeRangeKey, routeRangeKeys,
} from '../src/utils/deliveryRoute.js'

const require = createRequire(import.meta.url)
const today = '2026-12-10'
const tomorrow = '2026-12-11'

const order = (order_number, fields = {}) => ({
  id: `o${order_number}`, order_number, status: 'confirmed', delivery_method: 'delivery',
  delivery_address: `Dirección de prueba ${order_number}`, estimated_delivery_date: today,
  customer_name: 'Cliente de prueba', customer_phone: '88880000', total_amount: 400, delivery_fee: 0,
  order_items: [], order_payments: [], ...fields,
})

test('the route has the confirmed, in progress and ready home deliveries of the day, overdue ones joining today', () => {
  const orders = [
    order(3), order(1, { estimated_delivery_date: '2026-12-08' }), order(2, { estimated_delivery_date: tomorrow }),
    order(4, { delivery_method: 'pickup' }), order(5, { status: 'completed' }), order(6, { status: 'canceled' }),
    order(7, { status: 'ready' }), order(8, { estimated_delivery_date: null }), order(9, { status: 'in_progress' }),
    order(10, { status: 'pending' }), order(11, { status: 'backlog' }), order(12, { status: 'in_progress', is_gift: true }),
  ]
  assert.deepEqual(routeStops(orders, today, today).map(s => s.order.order_number), [1, 3, 7, 9])
  assert.deepEqual(routeStops(orders, tomorrow, today).map(s => s.order.order_number), [2])
})

test('each stop says who receives it, where, the phone and what is left to collect', () => {
  const [gift, paid, missing] = routeStops([
    order(1, { recipient_name: 'Destinatario de prueba', recipient_phone: '87770000', total_amount: 380, delivery_fee: 70, order_payments: [{ amount: 200, method: 'efectivo' }] }),
    order(2, { order_payments: [{ amount: 400, method: 'transferencia' }] }),
    order(3, { delivery_address: '  ' }),
  ], today, today)
  assert.deepEqual([gift.name, gift.phone, gift.address, gift.collect], ['Destinatario de prueba', '87770000', 'Dirección de prueba 1', 250])
  assert.equal(paid.collect, 0)
  assert.equal(missing.address, '')
})

test('the saved stop order comes first and new stops follow by order number', () => {
  const stops = routeStops([order(1), order(2), order(3)], today, today)
  assert.deepEqual(sortStops(stops, ['o3', 'gone', 'o1']).map(s => s.id), ['o3', 'o1', 'o2'])
})

test('a stop moves up or down and stays put at the ends', () => {
  assert.deepEqual(moveStop(['a', 'b', 'c'], 'c', -1), ['a', 'c', 'b'])
  assert.deepEqual(moveStop(['a', 'b', 'c'], 'a', 1), ['b', 'a', 'c'])
  assert.deepEqual(moveStop(['a', 'b', 'c'], 'a', -1), ['a', 'b', 'c'])
})

test('the saved route order is read back per day and only today and tomorrow are kept', () => {
  assert.deepEqual(parseRouteOrder('{"2026-12-10":["o1",2]}'), { '2026-12-10': ['o1', '2'] })
  assert.deepEqual(parseRouteOrder('nope'), {})
  assert.deepEqual(parseRouteOrder('["o1"]'), {})
  assert.deepEqual(keepRouteDays({ '2026-12-09': ['x'], [today]: ['a'], [tomorrow]: ['b'] }, [today, tomorrow]), { [today]: ['a'], [tomorrow]: ['b'] })
})

test('a map search adds Managua unless the address names a city', () => {
  assert.equal(mapsSearchUrl('Rotonda Rubén Darío 2c al sur'), 'https://www.google.com/maps/search/?api=1&query=Rotonda%20Rub%C3%A9n%20Dar%C3%ADo%202c%20al%20sur%2C%20Managua%2C%20Nicaragua')
  assert.match(mapsSearchUrl('Parque central, Masaya'), /Masaya%2C%20Nicaragua$/)
  assert.match(mapsSearchUrl('Iglesia, León, Nicaragua'), /Nicaragua$/)
  assert.doesNotMatch(mapsSearchUrl('Iglesia, León, Nicaragua'), /Nicaragua%2C%20Nicaragua/)
})

test('the full route opens Google Maps with the stops in order, from where you are', () => {
  const stops = routeStops([order(1), order(2, { delivery_address: '' }), order(3)], today, today)
  const url = new URL(routeMapsUrl(stops))
  assert.equal(url.origin + url.pathname, 'https://www.google.com/maps/dir/')
  assert.equal(url.searchParams.get('api'), '1')
  assert.equal(url.searchParams.get('origin'), null, 'starts from the current location')
  assert.equal(url.searchParams.get('waypoints'), 'Dirección de prueba 1, Managua, Nicaragua')
  assert.equal(url.searchParams.get('destination'), 'Dirección de prueba 3, Managua, Nicaragua')
  assert.equal(routeMapsUrl([]), null)
  const many = routeStops(Array.from({ length: 12 }, (_, i) => order(i + 1)), today, today)
  const long = new URL(routeMapsUrl(many))
  assert.equal(long.searchParams.get('waypoints').split('|').length, MAX_ROUTE_STOPS - 1)
  assert.match(long.searchParams.get('destination'), new RegExp(`prueba ${MAX_ROUTE_STOPS},`))
})

async function loadRoute(hooks = null) {
  const compile = async (path, resolve) => {
    const source = await readFile(new URL(path, import.meta.url), 'utf8')
    const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
    const module = { exports: {} }
    new Function('require', 'module', 'exports', code)(resolve, module, module.exports)
    return module.exports.default
  }
  const utils = name => require(`../src/utils/${name.split('/').pop()}.js`)
  const countdown = await compile('../src/components/DeliveryCountdown.jsx', name => (name.includes('/utils/') ? utils(name) : require(name)))
  return compile('../src/components/DeliveryRoute.jsx', name => {
    if (name.endsWith('/DeliveryCountdown')) return countdown
    if (name === 'react' && hooks) return { ...React, ...hooks }
    return name.includes('/utils/') ? utils(name) : require(name)
  })
}

const props = { today, routeOrder: {}, onRouteOrderChange() {}, hidden: {}, onHiddenChange() {}, onOpen() {}, onEditLocation() {} }

function find(tree, predicate) {
  if (Array.isArray(tree)) { for (const child of tree) { const hit = find(child, predicate); if (hit) return hit } return null }
  if (!React.isValidElement(tree)) return null
  if (typeof tree.type === 'function') return find(tree.type(tree.props), predicate)
  return predicate(tree) ? tree : find(tree.props.children, predicate)
}

test('the route screen lists the stops in the saved order with what to collect', async () => {
  const Route = await loadRoute()
  const html = renderToStaticMarkup(React.createElement(Route, {
    ...props,
    routeOrder: { [today]: ['o2', 'o1'] },
    orders: [order(1, { order_payments: [{ amount: 400, method: 'efectivo' }] }), order(2), order(3, { estimated_delivery_date: tomorrow })],
  }))
  assert.match(html, /Hoy \(2\)/)
  assert.match(html, /Mañana \(1\)/)
  assert.match(html, /2 entregas · Cobrar C\$\s?400/)
  assert.ok(html.indexOf('#2') < html.indexOf('#1'), 'saved order first')
  assert.match(html, /Abrir ruta en Google Maps/)
  assert.match(html, /href="tel:88880000"/)
  assert.match(html, /Pagado/)
  assert.match(html, /role="tooltip"/, 'the countdown chip shows the exact day')
})

test('stops without an address are flagged and left out of the map route', async () => {
  const Route = await loadRoute()
  const html = renderToStaticMarkup(React.createElement(Route, { ...props, orders: [order(1, { delivery_address: '' })] }))
  assert.match(html, /Falta dirección/)
  assert.match(html, /1 sin dirección: no entra en la ruta del mapa\./)
  assert.doesNotMatch(html, /Abrir ruta en Google Maps/)
})

test('an empty day says there is nothing to deliver', async () => {
  const Route = await loadRoute()
  const html = renderToStaticMarkup(React.createElement(Route, { ...props, orders: [] }))
  assert.match(html, /No hay entregas a domicilio para hoy\./)
})

test('moving a stop saves the new order for that day', async () => {
  const calls = []
  const Route = await loadRoute({ useState: initial => [initial, () => {}] })
  const tree = Route({ ...props, orders: [order(1), order(2)], onRouteOrderChange: (...args) => calls.push(args) })
  find(tree, node => node.type === 'button' && node.props['aria-label'] === 'Subir #2').props.onClick()
  assert.deepEqual(calls, [[today, ['o2', 'o1']]])
  const open = []
  const Opened = Route({ ...props, orders: [order(1)], onOpen: o => open.push(o.id) })
  find(Opened, node => node.type === 'button' && node.props['aria-label'] === 'Abrir pedido #1').props.onClick()
  assert.deepEqual(open, ['o1'])
})

test('the day switch shows tomorrow', async () => {
  const Route = await loadRoute({ useState: () => ['tomorrow', () => {}] })
  const html = renderToStaticMarkup(React.createElement(Route, { ...props, orders: [order(1), order(2, { estimated_delivery_date: tomorrow })] }))
  assert.match(html, /1 entrega · Cobrar/)
  assert.match(html, /#2/)
  assert.doesNotMatch(html, /#1</)
})

test('coordinates are read from a pasted Google Maps or WhatsApp location', () => {
  assert.equal(locationCoordinates('https://maps.google.com/?q=12.136389,-86.251389'), '12.136389,-86.251389')
  assert.equal(locationCoordinates('https://www.google.com/maps/place/Algo/@12.1364,-86.2514,17z'), '12.1364,-86.2514')
  assert.equal(locationCoordinates('https://www.google.com/maps/search/?api=1&query=12.1364%2C-86.2514'), '12.1364,-86.2514')
  assert.equal(locationCoordinates('12.1364, -86.2514'), '12.1364,-86.2514')
  assert.equal(locationCoordinates('https://maps.app.goo.gl/AbCdEf123'), null)
  assert.equal(locationCoordinates(''), null)
})

test('a saved location opens its exact pin and puts its coordinates in the route', () => {
  const [pinned, linked, written] = routeStops([
    order(1, { delivery_location: ' https://maps.google.com/?q=12.1364,-86.2514 ' }),
    order(2, { delivery_location: 'https://maps.app.goo.gl/AbCdEf123' }),
    order(3, { delivery_address: '', delivery_location: '12.1,-86.2' }),
  ], today, today)
  assert.equal(pinned.location, 'https://maps.google.com/?q=12.1364,-86.2514')
  assert.equal(stopMapUrl(pinned), 'https://maps.google.com/?q=12.1364,-86.2514')
  assert.equal(stopMapUrl(linked), 'https://maps.app.goo.gl/AbCdEf123')
  assert.equal(stopMapUrl(written), 'https://www.google.com/maps/search/?api=1&query=12.1%2C-86.2')
  assert.equal(stopMapUrl(routeStops([order(4)], today, today)[0]), mapsSearchUrl('Dirección de prueba 4'))
  const url = new URL(routeMapsUrl([pinned, linked, written]))
  assert.equal(url.searchParams.get('waypoints'), '12.1364,-86.2514|Dirección de prueba 2, Managua, Nicaragua')
  assert.equal(url.searchParams.get('destination'), '12.1,-86.2', 'a pin without a written address still joins the route')
})

test('a stop with a saved location shows it and is not flagged as missing an address', async () => {
  const Route = await loadRoute()
  const html = renderToStaticMarkup(React.createElement(Route, { ...props, orders: [order(1, { delivery_address: '', delivery_location: '12.1,-86.2' })] }))
  assert.match(html, /📌 Ubicación guardada/)
  assert.doesNotMatch(html, /sin dirección/)
  assert.match(html, /Abrir ruta en Google Maps/)
})

test('a removed stop leaves the route and the counts, and is listed to add it back', async () => {
  const Route = await loadRoute()
  const orders = [order(1), order(2, { total_amount: 300 }), order(3)]
  const html = renderToStaticMarkup(React.createElement(Route, { ...props, orders, hidden: { [today]: ['o1', 'o3'] } }))
  assert.match(html, /Hoy \(1\)/)
  assert.match(html, /1 entrega · Cobrar C\$\s?300/)
  assert.match(html, /Quitados de esta ruta/)
  assert.ok(html.indexOf('Quitados de esta ruta') < html.indexOf('#2'), 'shown above the stops')
  const calls = []
  const Direct = await loadRoute({ useState: initial => [initial, () => {}] })
  const tree = Direct({ ...props, orders, hidden: { [today]: ['o1', 'o3'] }, onHiddenChange: (...args) => calls.push(args) })
  find(tree, node => node.type === 'button' && node.props['aria-label'] === 'Quitar #2 de la ruta').props.onClick()
  find(tree, node => node.type === 'button' && node.props['aria-label'] === 'Volver a agregar #1').props.onClick()
  find(tree, node => node.type === 'button' && node.props.children === 'Volver a agregar todos').props.onClick()
  assert.deepEqual(calls, [[today, ['o1', 'o3', 'o2']], [today, ['o3']], [today, []]])
})

test('a day with every stop removed still lists them to add back', async () => {
  const Route = await loadRoute()
  const html = renderToStaticMarkup(React.createElement(Route, { ...props, orders: [order(1)], hidden: { [today]: ['o1'] } }))
  assert.match(html, /No hay entregas a domicilio para hoy\./)
  assert.match(html, /Quitados de esta ruta/)
  assert.match(html, /aria-label="Volver a agregar #1"/)
  assert.doesNotMatch(html, /Volver a agregar todos/, 'one stop needs no add-all button')
})

test('the embedded map draws the route from the first stop, or shows the only stop', () => {
  const stops = routeStops([order(1), order(2, { delivery_location: '12.1,-86.2' }), order(3)], today, today)
  assert.equal(routeEmbedUrl(stops, ''), null, 'no map without a key')
  assert.equal(routeEmbedUrl([], 'KEY'), null)
  const url = new URL(routeEmbedUrl(stops, 'KEY'))
  assert.equal(url.origin + url.pathname, 'https://www.google.com/maps/embed/v1/directions')
  assert.equal(url.searchParams.get('key'), 'KEY')
  assert.equal(url.searchParams.get('origin'), 'Dirección de prueba 1, Managua, Nicaragua')
  assert.equal(url.searchParams.get('waypoints'), '12.1,-86.2')
  assert.equal(url.searchParams.get('destination'), 'Dirección de prueba 3, Managua, Nicaragua')
  assert.equal(url.searchParams.get('mode'), 'driving')
  const one = new URL(routeEmbedUrl(stops.slice(0, 1), 'KEY'))
  assert.equal(one.pathname, '/maps/embed/v1/place')
  assert.equal(one.searchParams.get('q'), 'Dirección de prueba 1, Managua, Nicaragua')
})

test('the route screen embeds the map when a key is set, and says what is missing otherwise', async () => {
  const Route = await loadRoute()
  const orders = [order(1), order(2)]
  const withKey = renderToStaticMarkup(React.createElement(Route, { ...props, orders, mapsKey: 'KEY' }))
  assert.match(withKey, /<iframe[^>]*title="Mapa de la ruta"[^>]*src="https:\/\/www\.google\.com\/maps\/embed\/v1\/directions\?/)
  assert.match(withKey, /referrerPolicy="no-referrer-when-downgrade"|referrerpolicy="no-referrer-when-downgrade"/i)
  const withoutKey = renderToStaticMarkup(React.createElement(Route, { ...props, orders }))
  assert.doesNotMatch(withoutKey, /<iframe/)
  assert.match(withoutKey, /Falta configurar la llave de Google Maps para ver el mapa aquí\./)
})

test('each stop has a button to edit its address and map link', async () => {
  const edited = []
  const Route = await loadRoute({ useState: initial => [initial, () => {}] })
  const tree = Route({ ...props, orders: [order(1)], onEditLocation: o => edited.push(o.id) })
  find(tree, node => node.type === 'button' && node.props['aria-label'] === 'Editar dirección de #1').props.onClick()
  assert.deepEqual(edited, ['o1'])
})

test('the next 2 days range joins overdue, today and tomorrow, each day by order number', () => {
  const orders = [
    order(4, { estimated_delivery_date: tomorrow }), order(2), order(1, { estimated_delivery_date: '2026-12-08' }),
    order(3, { estimated_delivery_date: tomorrow }), order(5, { estimated_delivery_date: '2026-12-12' }),
  ]
  const numbers = range => routeRangeStops(orders, range, today).map(s => s.order.order_number)
  assert.deepEqual(numbers('today'), [1, 2])
  assert.deepEqual(numbers('tomorrow'), [3, 4])
  assert.deepEqual(numbers('two'), [1, 2, 3, 4])
})

test('each range keeps its own saved order, and only the current ranges are kept', () => {
  assert.equal(routeRangeKey('today', today), today)
  assert.equal(routeRangeKey('tomorrow', today), tomorrow)
  assert.equal(routeRangeKey('two', today), `2d:${today}`)
  assert.deepEqual(routeRangeKeys(today), [today, tomorrow, `2d:${today}`])
})

test('the route screen offers the next 2 days and saves its order apart', async () => {
  const orders = [order(1), order(2, { estimated_delivery_date: tomorrow })]
  const Route = await loadRoute()
  const html = renderToStaticMarkup(React.createElement(Route, { ...props, orders }))
  assert.match(html, /Hoy \(1\)/)
  assert.match(html, /Mañana \(1\)/)
  assert.match(html, /Próximos 2 días \(2\)/)
  const calls = []
  const Two = await loadRoute({ useState: () => ['two', () => {}] })
  const tree = Two({ ...props, orders, onRouteOrderChange: (...args) => calls.push(args) })
  assert.match(renderToStaticMarkup(tree), /2 entregas · /)
  find(tree, node => node.type === 'button' && node.props['aria-label'] === 'Subir #2').props.onClick()
  assert.deepEqual(calls, [[`2d:${today}`, ['o2', 'o1']]])
  const empty = await loadRoute({ useState: () => ['two', () => {}] })
  assert.match(renderToStaticMarkup(React.createElement(empty, { ...props, orders: [] })), /No hay entregas a domicilio para los próximos 2 días\./)
})

test('a map link written inside the address is used for the pin, the map and the route', () => {
  const [inText, shortInText, plain] = routeStops([
    order(1, { delivery_address: 'Ubicación compartida por WhatsApp: Lugar de prueba, Managua (https://maps.google.com/?q=12.134403228759766,-86.30532836914062)' }),
    order(2, { delivery_address: 'Casa de prueba https://maps.app.goo.gl/AbCdEf123' }),
    order(3, { delivery_address: 'Km 12.5, carretera de prueba' }),
  ], today, today)
  assert.equal(stopPlace(inText), '12.134403228759766,-86.30532836914062')
  assert.equal(stopMapUrl(inText), 'https://maps.google.com/?q=12.134403228759766,-86.30532836914062')
  assert.equal(stopMapUrl(shortInText), 'https://maps.app.goo.gl/AbCdEf123')
  assert.equal(stopPlace(shortInText), 'Casa de prueba, Managua, Nicaragua', 'a short link has no coordinates, so the written part is searched')
  assert.equal(stopPlace(plain), 'Km 12.5, carretera de prueba, Managua, Nicaragua', 'numbers in a plain address are not read as coordinates')
  assert.equal(stopPlace(order(4, { delivery_address: 'https://maps.app.goo.gl/AbCdEf123' }) && routeStops([order(4, { delivery_address: 'https://maps.app.goo.gl/AbCdEf123' })], today, today)[0]), null, 'a bare short link gives no place for the route')
})

test('the Waze link navigates to the pin when there is one, else searches the written address', () => {
  const [pinned, inText, written, shortOnly] = routeStops([
    order(1, { delivery_location: 'https://maps.google.com/?q=12.1,-86.2' }),
    order(2, { delivery_address: 'Lugar de prueba (https://maps.google.com/?q=12.5,-86.75)' }),
    order(3, { delivery_location: 'https://maps.app.goo.gl/AbCdEf123' }),
    order(4, { delivery_address: '', delivery_location: 'https://maps.app.goo.gl/AbCdEf123' }),
  ], today, today)
  assert.equal(wazeUrl(pinned), 'https://waze.com/ul?ll=12.1,-86.2&navigate=yes')
  assert.equal(wazeUrl(inText), 'https://waze.com/ul?ll=12.5,-86.75&navigate=yes')
  assert.equal(wazeUrl(written), 'https://waze.com/ul?q=Direcci%C3%B3n%20de%20prueba%203%2C%20Managua%2C%20Nicaragua&navigate=yes')
  assert.equal(wazeUrl(shortOnly), null, 'a short link alone has nothing Waze can use')
})

test('each stop has a Waze button that opens the app on that stop', async () => {
  const Route = await loadRoute()
  const html = renderToStaticMarkup(React.createElement(Route, { ...props, orders: [order(1, { delivery_location: '12.1,-86.2' })] }))
  assert.match(html, /<a href="https:\/\/waze\.com\/ul\?ll=12\.1,-86\.2&amp;navigate=yes" target="_blank" rel="noopener noreferrer"[^>]*>🚗 Waze<\/a>/)
})
