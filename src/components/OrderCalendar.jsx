import { useState } from 'react'
import useBoardTouchDrag from '../hooks/useBoardTouchDrag'
import { deliveryTag } from '../utils/deliveryTag'
import { addDays, longDateLabel } from '../utils/finance'
import {
  CALENDAR_TONES, MAX_DAY_CHIPS, daySummary, deliveryDay, monthGrid, monthLabel, ordersByDay, shiftMonth, weekDays, weekLabel, weekStartOf,
} from '../utils/orderCalendar'

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const NAV_BUTTON = 'flex h-10 w-10 items-center justify-center rounded-xl border border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
const MONTH_ROW = 'grid grid-cols-[2rem_repeat(7,minmax(0,1fr))]'
const WEEK_ROW = 'grid grid-cols-7'
const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

function Arrow({ path }) {
  return <svg aria-hidden='true' className='h-4 w-4' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.5' strokeLinecap='round' strokeLinejoin='round'><path d={path} /></svg>
}

const clientName = order => order.clients?.name || order.customer_name || order.recipient_name || ''

/** "Faltan 6 piezas" and "1 de 7 hechas · 2 pedidos" for a day's open orders. */
function summaryText(summary) {
  const headline = summary.left > 0 ? `Faltan ${summary.left} ${summary.left === 1 ? 'pieza' : 'piezas'}` : 'Piezas listas ✓'
  return [headline, `${summary.done} de ${summary.pieces} hechas · ${summary.orders} ${summary.orders === 1 ? 'pedido' : 'pedidos'}`]
}

const weekName = start => `${Number(start.slice(8))} de ${MONTH_NAMES[Number(start.slice(5, 7)) - 1]}`

const NO_DRAG = { id: null, day: null }

/**
 * A month (or one focused week) of deliveries: each order sits on its exact delivery date, colored by where it stands.
 * Dragging an order onto another day (long press on touch screens) moves its delivery date.
 */
export default function OrderCalendar({
  orders, today, month, onMonthChange, onOpen, onMoveOrder, hiddenTones = [], onHiddenTonesChange, week = null, onWeekChange,
  selectedIds = null, onSelectedIdsChange, onPrintLabels,
}) {
  const [expandedDay, setExpandedDay] = useState(null)
  const [drag, setDrag] = useState(NO_DRAG)
  const byDay = ordersByDay(orders, today, hiddenTones)
  const isWeek = Boolean(week)
  const weeks = isWeek ? [weekDays(week)] : monthGrid(month)
  const row = isWeek ? WEEK_ROW : MONTH_ROW
  const entries = new Map([...byDay.values()].flat().map(entry => [String(entry.order.id), entry]))

  const moveTo = (id, day) => {
    const entry = entries.get(String(id))
    if (!entry || entry.tone === 'completed' || deliveryDay(entry.order) === day) return
    onMoveOrder(entry.order, day)
  }
  // The shared touch-drag hook finds the day under the finger through data-board-status.
  const touch = useBoardTouchDrag(moveTo)
  const draggingId = drag.id ?? touch.draggingId
  const targetDay = drag.day ?? touch.hoverStatus
  const ghost = touch.ghost && entries.get(String(touch.draggingId))
  const hasDeliveries = weeks.flat().some(day => (isWeek || day.slice(0, 7) === month) && byDay.has(day))
  const openWeek = () => onWeekChange(today.slice(0, 7) === month ? weekStartOf(today) : weeks[0][0])
  // While choosing, tapping an order checks it for printing instead of opening it.
  const choosing = Array.isArray(selectedIds)
  const chosen = new Set((selectedIds || []).map(String))
  const toggleChosen = id => onSelectedIdsChange(chosen.has(String(id)) ? selectedIds.filter(other => String(other) !== String(id)) : [...selectedIds, id])
  const chooseDay = (ids, all) => onSelectedIdsChange(all
    ? selectedIds.filter(id => !ids.includes(String(id)))
    : [...selectedIds, ...ids.filter(id => !chosen.has(id))])
  const chosenOrders = orders
    .filter(order => chosen.has(String(order.id)))
    .sort((a, b) => deliveryDay(a).localeCompare(deliveryDay(b)) || (a.order_number || 0) - (b.order_number || 0))
  const toggleClass = active => `h-10 px-3 text-sm font-semibold ${active ? 'bg-gray-800 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`

  return (
    <div className='space-y-3'>
      <div className='flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-3 shadow-soft'>
        <div className='flex flex-wrap items-center gap-2'>
          {isWeek ? (
            <>
              <button type='button' aria-label='Semana anterior' onClick={() => onWeekChange(addDays(week, -7))} className={NAV_BUTTON}>
                <Arrow path='M15 18l-6-6 6-6' />
              </button>
              <h2 className='min-w-[10rem] text-center text-lg font-bold text-gray-800'>{weekLabel(week)}</h2>
              <button type='button' aria-label='Semana siguiente' onClick={() => onWeekChange(addDays(week, 7))} className={NAV_BUTTON}>
                <Arrow path='M9 18l6-6-6-6' />
              </button>
            </>
          ) : (
            <>
              <button type='button' aria-label='Mes anterior' onClick={() => onMonthChange(shiftMonth(month, -1))} className={NAV_BUTTON}>
                <Arrow path='M15 18l-6-6 6-6' />
              </button>
              <h2 className='min-w-[10rem] text-center text-lg font-bold text-gray-800'>{monthLabel(month)}</h2>
              <button type='button' aria-label='Mes siguiente' onClick={() => onMonthChange(shiftMonth(month, 1))} className={NAV_BUTTON}>
                <Arrow path='M9 18l6-6-6-6' />
              </button>
            </>
          )}
          <button
            type='button'
            onClick={() => (isWeek ? onWeekChange(weekStartOf(today)) : onMonthChange(today.slice(0, 7)))}
            className='h-10 rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-800 hover:bg-gray-50'
          >Hoy</button>
          <div role='group' aria-label='Vista' className='flex overflow-hidden rounded-xl border border-gray-300'>
            <button type='button' aria-pressed={!isWeek} onClick={() => onWeekChange(null)} className={toggleClass(!isWeek)}>Mes</button>
            <button type='button' aria-pressed={isWeek} onClick={() => (isWeek ? null : openWeek())} className={toggleClass(isWeek)}>Semana</button>
          </div>
          {choosing ? (
            <button type='button' onClick={() => onSelectedIdsChange(null)} className='h-10 rounded-xl bg-gray-800 px-3 text-sm font-semibold text-white hover:bg-gray-700'>Terminar</button>
          ) : (
            <button type='button' onClick={() => onSelectedIdsChange([])} className='h-10 rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-800 hover:bg-gray-50'>Elegir para imprimir</button>
          )}
        </div>
        <div role='group' aria-label='Filtrar por estado' className='flex flex-wrap items-center gap-1.5'>
          {Object.entries(CALENDAR_TONES).map(([key, tone]) => {
            const shown = !hiddenTones.includes(key)
            return (
              <button
                key={key}
                type='button'
                aria-label={`Filtrar ${tone.label}`}
                aria-pressed={shown}
                onClick={() => onHiddenTonesChange(shown ? [...hiddenTones, key] : hiddenTones.filter(hidden => hidden !== key))}
                className={`flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold ${shown ? 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50' : 'border-dashed border-gray-300 bg-gray-50 text-gray-400 line-through hover:bg-gray-100'}`}
              >
                <span className={`h-2.5 w-2.5 rounded-full ${shown ? tone.dot : 'bg-gray-300'}`} />
                {tone.label}
              </button>
            )
          })}
          {hiddenTones.length > 0 && (
            <button type='button' onClick={() => onHiddenTonesChange([])} className='min-h-8 px-2 text-xs font-semibold text-blue-700 hover:underline'>Mostrar todos</button>
          )}
        </div>
      </div>

      <p className='px-1 text-xs text-gray-500'>Toque un estado para ocultarlo o mostrarlo. Arrastre un pedido a otro día para cambiar su fecha de entrega; en el celular, manténgalo presionado y luego arrástrelo.</p>

      {!hasDeliveries && (
        <p className='rounded-xl bg-white p-3 text-center text-sm text-gray-500 shadow-soft'>
          {isWeek ? `No hay entregas en la semana del ${weekLabel(week)}.` : `No hay entregas en ${monthLabel(month).toLowerCase()}.`}
        </p>
      )}

      <div className='overflow-x-auto rounded-2xl bg-white shadow-soft'>
        <div className='min-w-[720px]'>
          <div className={`${row} border-b border-gray-200 bg-gray-50`}>
            {!isWeek && <div />}
            {WEEKDAYS.map(weekday => (
              <div key={weekday} className='px-2 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500'>{weekday}</div>
            ))}
          </div>
          {weeks.map((days, weekIndex) => (
            <div key={days[0]} className={`${row} border-b border-gray-100 last:border-b-0`}>
              {!isWeek && (
                <button
                  type='button'
                  aria-label={`Ver semana del ${weekName(days[0])}`}
                  title={`Ver solo la semana del ${weekLabel(days[0])}`}
                  onClick={() => onWeekChange(days[0])}
                  className='flex items-center justify-center bg-gray-50 text-gray-400 hover:bg-gray-100 hover:text-gray-700'
                >
                  <Arrow path='M9 18l6-6-6-6' />
                </button>
              )}
              {days.map(day => {
                const dayEntries = byDay.get(day) || []
                const expanded = isWeek || expandedDay === day
                const shown = expanded ? dayEntries : dayEntries.slice(0, MAX_DAY_CHIPS)
                const isTarget = Boolean(draggingId) && targetDay === day
                const summary = daySummary(dayEntries)
                const isToday = day === today
                const otherMonth = !isWeek && day.slice(0, 7) !== month
                const dayIds = dayEntries.map(entry => String(entry.order.id))
                const dayAll = dayIds.length > 0 && dayIds.every(id => chosen.has(id))
                return (
                  <div
                    key={day}
                    aria-current={isToday ? 'date' : undefined}
                    data-board-status={day}
                    onDragOver={event => {
                      event.preventDefault()
                      if (drag.day !== day) setDrag({ ...drag, day })
                    }}
                    onDrop={event => {
                      event.preventDefault()
                      setDrag(NO_DRAG)
                      moveTo(event.dataTransfer.getData('text/plain'), day)
                    }}
                    className={`group relative ${isWeek ? 'min-h-[18rem]' : 'min-h-[7.5rem]'} min-w-0 border-l border-gray-100 p-1.5 transition-colors first:border-l-0 ${isTarget ? 'bg-blue-50 ring-2 ring-inset ring-blue-400' : isToday ? 'bg-orange-50 ring-2 ring-inset ring-orange-400' : otherMonth ? 'bg-gray-50' : 'bg-white'}`}
                  >
                    <div className='mb-1 flex items-center justify-between gap-1'>
                      <span className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full px-1.5 text-xs ${isToday ? 'bg-orange-500 font-bold text-white' : otherMonth ? 'text-gray-400' : 'font-medium text-gray-700'}`}>
                        {Number(day.slice(8))}
                      </span>
                      {choosing && dayIds.length > 0 && (
                        <button
                          type='button'
                          aria-label={`${dayAll ? 'Quitar' : 'Elegir'} todos los pedidos del ${weekName(day)}`}
                          onClick={() => chooseDay(dayIds, dayAll)}
                          className='rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-50'
                        >{dayAll ? 'Quitar' : 'Todos'}</button>
                      )}
                    </div>
                    {summary && isWeek && (
                      <p className={`mb-1.5 rounded-md px-1.5 py-1 text-xs font-semibold ${summary.left > 0 ? 'bg-amber-50 text-amber-900' : 'bg-green-50 text-green-800'}`}>
                        {summaryText(summary).join(' · ')}
                      </p>
                    )}
                    {summary && !isWeek && !draggingId && (
                      <div role='tooltip' className={`pointer-events-none absolute inset-x-1 z-20 hidden ${weekIndex === weeks.length - 1 ? 'bottom-full mb-1' : 'top-full mt-1'} rounded-lg bg-gray-900 px-2.5 py-2 text-xs text-white shadow-lg group-hover:block group-focus-within:block`}>
                        <p className='font-semibold'>{summaryText(summary)[0]}</p>
                        <p className='text-gray-300'>{summaryText(summary)[1]}</p>
                      </div>
                    )}
                    <div className='space-y-1'>
                      {shown.map(({ order, tone }) => {
                        const look = CALENDAR_TONES[tone]
                        const label = `#${order.order_number} ${clientName(order)}`.trim()
                        const urgent = order.priority === 'urgent'
                        const movable = tone !== 'completed' && !choosing
                        const checked = chosen.has(String(order.id))
                        const where = deliveryTag(order)
                        return (
                          <button
                            key={order.id}
                            type='button'
                            aria-label={`${choosing ? 'Elegir' : 'Abrir'} pedido #${order.order_number}`}
                            aria-pressed={choosing ? checked : undefined}
                            title={`${label} · ${look.label}${urgent ? ' · urgente' : ''} · entrega ${longDateLabel(day)} · ${where.text}`}
                            draggable={touch.nativeDrag && movable}
                            onDragStart={event => {
                              event.dataTransfer.setData('text/plain', String(order.id))
                              setDrag({ id: order.id, day: null })
                            }}
                            onDragEnd={() => setDrag(NO_DRAG)}
                            {...(movable ? touch.cardTouchProps(order.id) : {})}
                            onClick={() => {
                              if (choosing) toggleChosen(order.id)
                              else if (!touch.consumeClick()) onOpen(order)
                            }}
                            className={`flex w-full min-w-0 select-none items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-xs font-semibold ${movable ? 'cursor-grab active:cursor-grabbing' : ''} ${draggingId === order.id ? 'opacity-40' : ''} ${choosing && checked ? 'ring-2 ring-blue-500' : ''} ${look.chip}`}
                          >
                            {choosing && (
                              <span aria-hidden='true' className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border text-[10px] leading-none ${checked ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-400 bg-white'}`}>{checked ? '✓' : ''}</span>
                            )}
                            <span className={`h-2 w-2 shrink-0 rounded-full ${look.dot}`} />
                            <span aria-hidden='true' className='shrink-0'>{where.icon}</span>
                            <span className='truncate'>{label}</span>
                            {urgent && <span aria-hidden='true' className='ml-auto shrink-0'>🔥</span>}
                          </button>
                        )
                      })}
                      {!isWeek && dayEntries.length > MAX_DAY_CHIPS && (expanded ? (
                        <button type='button' onClick={() => setExpandedDay(null)} className='px-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900'>Ver menos</button>
                      ) : (
                        <button type='button' onClick={() => setExpandedDay(day)} className='px-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900'>{`+${dayEntries.length - MAX_DAY_CHIPS} más`}</button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      {choosing && (
        <div className='sticky bottom-3 z-30 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-gray-900 p-3 text-white shadow-lg'>
          <p className='text-sm font-semibold'>
            {chosenOrders.length === 0
              ? 'Toque los pedidos que quiere imprimir.'
              : `${chosenOrders.length} ${chosenOrders.length === 1 ? 'pedido elegido' : 'pedidos elegidos'}`}
          </p>
          <div className='flex flex-wrap gap-2'>
            {chosenOrders.length > 0 && (
              <button type='button' onClick={() => onSelectedIdsChange([])} className='min-h-9 rounded-lg px-3 text-sm font-semibold text-gray-300 hover:text-white'>Limpiar</button>
            )}
            {['4x2', '4x6'].map(size => (
              <button
                key={size}
                type='button'
                disabled={chosenOrders.length === 0}
                onClick={() => onPrintLabels(chosenOrders, size)}
                className='min-h-9 rounded-lg bg-white px-3 text-sm font-semibold text-gray-900 hover:bg-gray-100 disabled:opacity-40'
              >{`Etiqueta ${size.replace('x', '×')}`}</button>
            ))}
          </div>
        </div>
      )}

      {ghost && (
        <div
          aria-hidden='true'
          className={`pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-md px-2 py-1 text-xs font-semibold shadow-lg ${CALENDAR_TONES[ghost.tone].chip}`}
          style={{ left: touch.ghost.x, top: touch.ghost.y - 12 }}
        >
          {`#${ghost.order.order_number} ${clientName(ghost.order)}`.trim()}
        </div>
      )}
    </div>
  )
}
