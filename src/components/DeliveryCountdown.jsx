import { deliveryCountdown } from '../utils/deliveryCountdown'
import { longDateLabel } from '../utils/finance'

/**
 * Days-left chip for a delivery date; hovering or tapping it shows the exact day.
 * The tooltip spans the nearest positioned ancestor, so give the card or row `relative`.
 */
export default function DeliveryCountdown({ date, status, today, large = false }) {
  const countdown = deliveryCountdown(date, today, status)
  if (!countdown) return null
  return (
    <span
      tabIndex={0}
      onClick={(e) => e.stopPropagation()}
      className={`group rounded-lg font-bold outline-none ${large ? 'inline-block px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs'} ${countdown.className}`}
    >
      {countdown.text}
      <span role='tooltip' className='pointer-events-none absolute inset-x-0 bottom-full z-20 mx-auto mb-2 hidden w-fit max-w-full rounded-lg bg-gray-900 px-3 py-1.5 text-center text-white shadow-lg group-hover:block group-focus:block'>
        <span className='block text-[10px] font-semibold uppercase tracking-wide text-gray-400'>Entrega</span>
        <span className='block text-xs font-semibold first-letter:uppercase'>{longDateLabel(date)}</span>
      </span>
    </span>
  )
}
