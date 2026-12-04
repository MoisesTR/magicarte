import { useState } from 'react'
import InfoTip from './InfoTip'

const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const AXIS_DAYS = [1, 8, 15, 22, 29]

const dayName = (day) => `${WEEKDAYS[day.weekday]} ${day.day}`
const ordersLabel = (count) => `${count} pedido${count !== 1 ? 's' : ''}`

/** Sales per calendar day of one month, with the peak day highlighted; tap a bar to read it. */
export default function DailySalesChart({ days, peak, monthName, money, today }) {
  const [activeDate, setActiveDate] = useState(null)
  const max = peak?.total || 1
  const soldDays = days.filter(day => day.total > 0)
  const average = soldDays.length ? soldDays.reduce((sum, day) => sum + day.total, 0) / soldDays.length : 0
  const active = days.find(day => day.date === activeDate) || peak

  return (
    <div className='bg-white rounded-2xl shadow-soft p-5'>
      <p className='text-xs font-semibold text-gray-400 uppercase tracking-wide'>
        📈 Ventas por día · {monthName}
        <InfoTip label='Ventas por día' text='Cada barra es el total de los pedidos con esa fecha. La más oscura es el día pico. Toque una barra para ver el detalle.' />
      </p>

      {!peak ? (
        <p className='text-sm text-gray-400 text-center py-8'>Sin ventas en este mes.</p>
      ) : (
        <>
          <div className='mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1'>
            <p className='text-sm text-gray-600' aria-live='polite'>
              <span className='font-semibold text-gray-800'>{active === peak ? 'Pico: ' : ''}{dayName(active)}</span>
              {' · '}<span className='font-semibold text-gray-900 tabular-nums'>{money(active.total)}</span>
              {' · '}{ordersLabel(active.count)}
            </p>
            <p className='text-xs text-gray-500'>
              Promedio por día con ventas: <span className='font-semibold text-gray-700 tabular-nums'>{money(average)}</span>
            </p>
          </div>

          <div className='mt-4 flex h-32 items-end gap-[2px] border-b border-gray-200' onMouseLeave={() => setActiveDate(null)}>
            {days.map(day => {
              const isPeak = day.date === peak.date
              const isActive = day.date === active.date
              const isFuture = today && day.date > today
              const height = day.total > 0 ? Math.max(4, Math.round((day.total / max) * 100)) : 0
              return (
                <button
                  key={day.date}
                  type='button'
                  onClick={() => setActiveDate(day.date)}
                  onMouseEnter={() => setActiveDate(day.date)}
                  aria-label={`${dayName(day)}: ${money(day.total)}, ${ordersLabel(day.count)}`}
                  aria-pressed={isActive}
                  className='group flex h-full flex-1 items-end focus:outline-none'
                >
                  <span
                    className={`block w-full rounded-t-[4px] transition-colors ${
                      height === 0
                        ? `h-[2px] ${isFuture ? 'bg-transparent' : 'bg-gray-200'}`
                        : isPeak ? 'bg-emerald-600' : isActive ? 'bg-[#51c879]' : 'bg-[#51c879]/50 group-hover:bg-[#51c879]'
                    } ${isActive ? 'ring-2 ring-emerald-200' : ''}`}
                    style={height ? { height: `${height}%` } : undefined}
                  />
                </button>
              )
            })}
          </div>
          <div className='mt-1 flex gap-[2px] text-[10px] text-gray-400 tabular-nums'>
            {days.map(day => (
              <span key={day.date} className='flex-1 text-center'>{AXIS_DAYS.includes(day.day) ? day.day : ''}</span>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
