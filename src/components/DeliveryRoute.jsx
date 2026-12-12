import { useState } from 'react'
import { moneyNIO } from '../utils/finance'
import {
  MAX_ROUTE_STOPS, ROUTE_RANGES, moveStop, routeEmbedUrl, routeMapsUrl, routeRangeKey, routeRangeStops, sortStops, stopMapUrl, stopPlace, wazeUrl,
} from '../utils/deliveryRoute'
import DeliveryCountdown from './DeliveryCountdown'

const EMPTY_LABEL = { today: 'hoy', tomorrow: 'mañana', two: 'los próximos 2 días' }

const deliveriesLabel = count => (count === 1 ? '1 entrega' : `${count} entregas`)

function Stop({ stop, index, total, today, onMove, onRemove, onOpen, onEditLocation }) {
  const { order } = stop
  const mapUrl = stopMapUrl(stop)
  const waze = wazeUrl(stop)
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
          <button type='button' aria-label={`Editar dirección de #${order.order_number}`} onClick={() => onEditLocation(order)} className='min-h-8 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50'>✏️ Dirección</button>
          {mapUrl && (
            <a href={mapUrl} target='_blank' rel='noopener noreferrer' className='min-h-8 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50'>📍 Ver en mapa</a>
          )}
          {waze && (
            <a href={waze} target='_blank' rel='noopener noreferrer' className='min-h-8 rounded-lg border border-cyan-200 bg-white px-3 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-50'>🚗 Waze</a>
          )}
        </div>
      </div>
      <div className='flex shrink-0 flex-col gap-1'>
        <button type='button' aria-label={`Subir #${order.order_number}`} disabled={index === 0} onClick={() => onMove(stop.id, -1)} className='flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-30'>↑</button>
        <button type='button' aria-label={`Bajar #${order.order_number}`} disabled={index === total - 1} onClick={() => onMove(stop.id, 1)} className='flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-30'>↓</button>
        <button type='button' aria-label={`Quitar #${order.order_number} de la ruta`} onClick={() => onRemove(stop.id)} className='flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50'>✕</button>
      </div>
    </li>
  )
}

/** Home deliveries of today, tomorrow or both, in an order the owner picks, with Google Maps links for the route. */
export default function DeliveryRoute({ orders, today, routeOrder, onRouteOrderChange, hidden = {}, onHiddenChange, onOpen, onEditLocation, mapsKey = '' }) {
  const [dayKey, setDayKey] = useState('today')
  const day = routeRangeKey(dayKey, today)
  const visibleStops = range => {
    const removedIds = hidden[routeRangeKey(range, today)] || []
    return routeRangeStops(orders, range, today).filter(stop => !removedIds.includes(stop.id))
  }
  const stops = sortStops(visibleStops(dayKey), routeOrder[day])
  const removedIds = hidden[day] || []
  const removedStops = routeRangeStops(orders, dayKey, today).filter(stop => removedIds.includes(stop.id))
  const collect = stops.reduce((sum, stop) => sum + stop.collect, 0)
  const mapsUrl = routeMapsUrl(stops)
  const embedUrl = routeEmbedUrl(stops, mapsKey)
  const withAddress = stops.filter(stopPlace).length
  const missing = stops.length - withAddress
  const move = (id, delta) => onRouteOrderChange(day, moveStop(stops.map(stop => stop.id), id, delta))
  const remove = id => onHiddenChange(day, [...(hidden[day] || []), id])
  const addBack = id => onHiddenChange(day, removedIds.filter(other => other !== id))
  const removedBox = removedStops.length > 0 && (
    <section aria-label='Quitados de esta ruta' className='rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3'>
      <p className='text-sm font-semibold text-amber-900'>Quitados de esta ruta</p>
      <ul className='mt-1.5 space-y-1.5'>
        {removedStops.map(({ id, order, name }) => (
          <li key={id} className='flex flex-wrap items-center justify-between gap-2 text-sm text-gray-800'>
            <span><span className='font-semibold'>#{order.order_number}</span> {name}</span>
            <button type='button' aria-label={`Volver a agregar #${order.order_number}`} onClick={() => addBack(id)} className='min-h-8 rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100'>↩ Volver a agregar</button>
          </li>
        ))}
      </ul>
      {removedStops.length > 1 && (
        <button type='button' onClick={() => onHiddenChange(day, [])} className='mt-2 text-xs font-semibold text-amber-900 underline'>Volver a agregar todos</button>
      )}
    </section>
  )

  return (
    <div className='space-y-4'>
      <div className='inline-flex max-w-full flex-wrap rounded-xl border border-gray-200 bg-white p-1'>
        {ROUTE_RANGES.map(([key, label]) => (
          <button
            key={key}
            type='button'
            aria-pressed={dayKey === key}
            onClick={() => setDayKey(key)}
            className={`min-h-9 rounded-lg px-4 text-sm font-semibold ${dayKey === key ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-50'}`}
          >
            {`${label} (${visibleStops(key).length})`}
          </button>
        ))}
      </div>

      {removedBox}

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
            <p className='text-xs text-gray-500'>La ruta sale de su ubicación actual. Ordene las paradas con ↑ ↓ o quítelas con ✕; se guarda en este dispositivo.</p>
          </div>
          {embedUrl ? (
            <iframe
              title='Mapa de la ruta'
              src={embedUrl}
              className='block h-80 w-full border-0 sm:h-96'
              loading='lazy'
              referrerPolicy='no-referrer-when-downgrade'
              allowFullScreen
            />
          ) : withAddress > 0 && (
            <p className='border-b border-gray-100 bg-gray-50 px-4 py-3 text-xs text-gray-500'>Falta configurar la llave de Google Maps para ver el mapa aquí.</p>
          )}
          <ol className='divide-y divide-gray-100'>
            {stops.map((stop, index) => (
              <Stop key={stop.id} stop={stop} index={index} total={stops.length} today={today} onMove={move} onRemove={remove} onOpen={onOpen} onEditLocation={onEditLocation} />
            ))}
          </ol>
        </section>
      ) : (
        <div className='rounded-2xl bg-white px-4 py-6 text-center shadow-soft'>
          <p className='text-sm text-gray-500'>{`No hay entregas a domicilio para ${EMPTY_LABEL[dayKey]}.`}</p>
        </div>
      )}
    </div>
  )
}
