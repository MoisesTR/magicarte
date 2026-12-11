import { useState } from 'react'
import { addDays, moneyNIO } from '../utils/finance'
import { MAX_ROUTE_STOPS, moveStop, routeMapsUrl, routeStops, sortStops, stopMapUrl, stopPlace } from '../utils/deliveryRoute'
import DeliveryCountdown from './DeliveryCountdown'

const DAYS = [['today', 'Hoy'], ['tomorrow', 'Mañana']]

const deliveriesLabel = count => (count === 1 ? '1 entrega' : `${count} entregas`)

function Stop({ stop, index, total, today, onMove, onOpen }) {
  const { order } = stop
  const mapUrl = stopMapUrl(stop)
  return (
    <li className='relative flex gap-3 px-4 py-3'>
      <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-[#51c879] to-[#50bfe6] text-sm font-bold text-white'>{index + 1}</span>
      <div className='min-w-0 flex-1 space-y-1.5'>
        <button type='button' onClick={() => onOpen(order)} aria-label={`Abrir pedido #${order.order_number}`} className='block text-left'>
          <span className='font-bold text-gray-900'>#{order.order_number}</span>{' '}
          <span className='text-sm text-gray-700'>{stop.name}</span>
        </button>
        {stop.address && <p className='text-sm text-gray-800'>{stop.address}</p>}
        {stop.location && <p className='text-xs font-semibold text-sky-700'>📌 Ubicación guardada</p>}
        {!stop.address && !stop.location && <p className='text-sm font-semibold text-red-600'>Falta dirección</p>}
        <div className='flex flex-wrap items-center gap-1.5'>
          <DeliveryCountdown date={order.estimated_delivery_date} status={order.status} today={today} />
          {stop.collect > 0.009
            ? <span className='rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700'>{`Cobrar ${moneyNIO(stop.collect)}`}</span>
            : <span className='rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700'>Pagado</span>}
          {stop.phone && (
            <a href={`tel:${stop.phone}`} className='min-h-8 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50'>📞 {stop.phone}</a>
          )}
          {mapUrl && (
            <a href={mapUrl} target='_blank' rel='noopener noreferrer' className='min-h-8 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50'>📍 Ver en mapa</a>
          )}
        </div>
      </div>
      <div className='flex shrink-0 flex-col gap-1'>
        <button type='button' aria-label={`Subir #${order.order_number}`} disabled={index === 0} onClick={() => onMove(stop.id, -1)} className='flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-30'>↑</button>
        <button type='button' aria-label={`Bajar #${order.order_number}`} disabled={index === total - 1} onClick={() => onMove(stop.id, 1)} className='flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-30'>↓</button>
      </div>
    </li>
  )
}

/** Home deliveries of today or tomorrow in an order the owner picks, with Google Maps links for the route. */
export default function DeliveryRoute({ orders, today, routeOrder, onRouteOrderChange, onOpen }) {
  const [dayKey, setDayKey] = useState('today')
  const dates = { today, tomorrow: addDays(today, 1) }
  const day = dates[dayKey]
  const stops = sortStops(routeStops(orders, day, today), routeOrder[day])
  const collect = stops.reduce((sum, stop) => sum + stop.collect, 0)
  const mapsUrl = routeMapsUrl(stops)
  const withAddress = stops.filter(stopPlace).length
  const missing = stops.length - withAddress
  const move = (id, delta) => onRouteOrderChange(day, moveStop(stops.map(stop => stop.id), id, delta))

  return (
    <div className='space-y-4'>
      <div className='inline-flex rounded-xl border border-gray-200 bg-white p-1'>
        {DAYS.map(([key, label]) => (
          <button
            key={key}
            type='button'
            aria-pressed={dayKey === key}
            onClick={() => setDayKey(key)}
            className={`min-h-9 rounded-lg px-4 text-sm font-semibold ${dayKey === key ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-50'}`}
          >
            {`${label} (${routeStops(orders, dates[key], today).length})`}
          </button>
        ))}
      </div>

      {stops.length ? (
        <section className='overflow-hidden rounded-2xl bg-white shadow-soft'>
          <div className='space-y-2 border-b border-gray-100 px-4 py-3'>
            <p className='text-base font-semibold text-gray-900'>
              {`${deliveriesLabel(stops.length)} · ${collect > 0.009 ? `Cobrar ${moneyNIO(collect)}` : 'Todo pagado'}`}
            </p>
            {mapsUrl && (
              <a href={mapsUrl} target='_blank' rel='noopener noreferrer' className='inline-flex min-h-10 items-center rounded-lg bg-gradient-to-r from-[#51c879] to-[#50bfe6] px-4 text-sm font-semibold text-white'>
                🗺️ Abrir ruta en Google Maps
              </a>
            )}
            {withAddress > MAX_ROUTE_STOPS && (
              <p className='text-xs text-gray-500'>{`Google Maps abre las primeras ${MAX_ROUTE_STOPS} paradas.`}</p>
            )}
            {missing > 0 && (
              <p className='text-xs font-medium text-red-600'>{`${missing} sin dirección: no ${missing === 1 ? 'entra' : 'entran'} en la ruta del mapa.`}</p>
            )}
            <p className='text-xs text-gray-500'>La ruta sale de su ubicación actual. Ordene las paradas con ↑ ↓; el orden se guarda en este dispositivo.</p>
          </div>
          <ol className='divide-y divide-gray-100'>
            {stops.map((stop, index) => (
              <Stop key={stop.id} stop={stop} index={index} total={stops.length} today={today} onMove={move} onOpen={onOpen} />
            ))}
          </ol>
        </section>
      ) : (
        <p className='rounded-2xl bg-white px-4 py-6 text-center text-sm text-gray-500 shadow-soft'>
          {`No hay entregas a domicilio para ${dayKey === 'today' ? 'hoy' : 'mañana'}.`}
        </p>
      )}
    </div>
  )
}
