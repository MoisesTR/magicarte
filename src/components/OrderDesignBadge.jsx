import { designBadge, nextDesignState } from '../utils/orderDesign'

/** Design approval chip with a one-tap step forward; clicks never open the order card. */
export default function OrderDesignBadge({ order, today, onAdvance, compact = false }) {
  const badge = designBadge(order, today)
  if (!badge) return null
  const size = compact ? 'px-1.5 py-0.5' : 'px-2.5 py-0.5'
  return (
    <span className='inline-flex flex-wrap items-center gap-1'>
      <span className={`${size} rounded-full text-xs font-semibold ${badge.className}`}>{badge.label}</span>
      {badge.nextLabel && onAdvance && (
        <button
          type='button'
          onClick={(e) => { e.stopPropagation(); onAdvance(order, nextDesignState(badge.state)) }}
          onPointerDown={(e) => e.stopPropagation()}
          className={`${size} min-h-7 rounded-full border border-gray-200 bg-white text-xs font-semibold text-gray-600 hover:border-[#51c879] hover:text-[#2f9e5b]`}
        >
          {badge.nextLabel}
        </button>
      )}
    </span>
  )
}
