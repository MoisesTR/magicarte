import { deliveryGroups } from '../utils/deliveryTag'

/**
 * Delivery kinds in the "Listo para Entregar" column with their counts; tapping one
 * shows only those orders, and tapping it again shows them all.
 */
export default function DeliverySummary({ orders, selected = null, onSelect }) {
  const groups = deliveryGroups(orders)
  if (!groups.length) return null
  return (
    <div className='mt-2 flex flex-wrap gap-1'>
      {groups.map(group => {
        const active = selected === group.key
        return (
          <button
            key={group.key}
            type='button'
            aria-pressed={active}
            onClick={() => onSelect(active ? null : group.key)}
            className={`inline-flex min-h-7 items-center gap-1 rounded-full border px-2 text-xs font-semibold transition-colors ${active ? 'border-teal-600 bg-teal-600 text-white' : group.key === 'pending' ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100' : 'border-teal-200 bg-white text-teal-800 hover:bg-teal-50'}`}
          >
            <span aria-hidden='true'>{group.icon}</span>
            <span>{group.label}</span>
            <span className='font-bold'>{group.count}</span>
          </button>
        )
      })}
    </div>
  )
}
