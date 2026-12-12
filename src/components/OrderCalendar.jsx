import { useState } from 'react'
import { longDateLabel } from '../utils/finance'
import { CALENDAR_TONES, MAX_DAY_CHIPS, monthGrid, monthLabel, ordersByDay, shiftMonth } from '../utils/orderCalendar'

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const NAV_BUTTON = 'flex h-10 w-10 items-center justify-center rounded-xl border border-gray-300 bg-white text-gray-700 hover:bg-gray-50'

function Arrow({ path }) {
  return <svg aria-hidden='true' className='h-4 w-4' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.5' strokeLinecap='round' strokeLinejoin='round'><path d={path} /></svg>
}

const clientName = order => order.clients?.name || order.customer_name || order.recipient_name || ''

/** A month of deliveries: each order sits on its exact delivery date, colored by where it stands. */
export default function OrderCalendar({ orders, today, month, onMonthChange, onOpen }) {
  const [expandedDay, setExpandedDay] = useState(null)
  const byDay = ordersByDay(orders, today)
  const weeks = monthGrid(month)
  const hasDeliveries = weeks.flat().some(day => day.slice(0, 7) === month && byDay.has(day))

  return (
    <div className='space-y-3'>
      <div className='flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-3 shadow-soft'>
        <div className='flex items-center gap-2'>
          <button type='button' aria-label='Mes anterior' onClick={() => onMonthChange(shiftMonth(month, -1))} className={NAV_BUTTON}>
            <Arrow path='M15 18l-6-6 6-6' />
          </button>
          <h2 className='min-w-[10rem] text-center text-lg font-bold text-gray-800'>{monthLabel(month)}</h2>
          <button type='button' aria-label='Mes siguiente' onClick={() => onMonthChange(shiftMonth(month, 1))} className={NAV_BUTTON}>
            <Arrow path='M9 18l6-6-6-6' />
          </button>
          <button type='button' onClick={() => onMonthChange(today.slice(0, 7))} className='h-10 rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-800 hover:bg-gray-50'>Hoy</button>
        </div>
        <ul aria-label='Qué significa cada color' className='flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-600'>
          {Object.entries(CALENDAR_TONES).map(([key, tone]) => (
            <li key={key} className='flex items-center gap-1.5'>
              <span className={`h-2.5 w-2.5 rounded-full ${tone.dot}`} />
              {tone.label}
            </li>
          ))}
        </ul>
      </div>

      {!hasDeliveries && (
        <p className='rounded-xl bg-white p-3 text-center text-sm text-gray-500 shadow-soft'>No hay entregas en {monthLabel(month).toLowerCase()}.</p>
      )}

      <div className='overflow-x-auto rounded-2xl bg-white shadow-soft'>
        <div className='min-w-[720px]'>
          <div className='grid grid-cols-7 border-b border-gray-200 bg-gray-50'>
            {WEEKDAYS.map(weekday => (
              <div key={weekday} className='px-2 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500'>{weekday}</div>
            ))}
          </div>
          {weeks.map(week => (
            <div key={week[0]} className='grid grid-cols-7 border-b border-gray-100 last:border-b-0'>
              {week.map(day => {
                const entries = byDay.get(day) || []
                const expanded = expandedDay === day
                const shown = expanded ? entries : entries.slice(0, MAX_DAY_CHIPS)
                const isToday = day === today
                const otherMonth = day.slice(0, 7) !== month
                return (
                  <div
                    key={day}
                    aria-current={isToday ? 'date' : undefined}
                    className={`min-h-[7.5rem] min-w-0 border-l border-gray-100 p-1.5 first:border-l-0 ${isToday ? 'bg-orange-50 ring-2 ring-inset ring-orange-400' : otherMonth ? 'bg-gray-50' : 'bg-white'}`}
                  >
                    <span className={`mb-1 inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full px-1.5 text-xs ${isToday ? 'bg-orange-500 font-bold text-white' : otherMonth ? 'text-gray-400' : 'font-medium text-gray-700'}`}>
                      {Number(day.slice(8))}
                    </span>
                    <div className='space-y-1'>
                      {shown.map(({ order, tone }) => {
                        const look = CALENDAR_TONES[tone]
                        const label = `#${order.order_number} ${clientName(order)}`.trim()
                        const urgent = order.priority === 'urgent'
                        return (
                          <button
                            key={order.id}
                            type='button'
                            aria-label={`Abrir pedido #${order.order_number}`}
                            title={`${label} · ${look.label}${urgent ? ' · urgente' : ''} · entrega ${longDateLabel(day)}`}
                            onClick={() => onOpen(order)}
                            className={`flex w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-xs font-semibold ${look.chip}`}
                          >
                            <span className={`h-2 w-2 shrink-0 rounded-full ${look.dot}`} />
                            <span className='truncate'>{label}</span>
                            {urgent && <span aria-hidden='true' className='ml-auto shrink-0'>🔥</span>}
                          </button>
                        )
                      })}
                      {entries.length > MAX_DAY_CHIPS && (expanded ? (
                        <button type='button' onClick={() => setExpandedDay(null)} className='px-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900'>Ver menos</button>
                      ) : (
                        <button type='button' onClick={() => setExpandedDay(day)} className='px-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900'>{`+${entries.length - MAX_DAY_CHIPS} más`}</button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
