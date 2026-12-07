import { deliveryTag } from '../utils/deliveryTag'
import { moneyNIO } from '../utils/finance'

/** Board card line with how and where the order is delivered; amber while undecided. */
export default function DeliveryTag({ order }) {
  const tag = deliveryTag(order)
  return (
    <div
      title={tag.text}
      className={`mb-2 flex min-w-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium ${tag.pending ? 'bg-amber-50 text-amber-800' : 'bg-gray-50 text-gray-700'}`}
    >
      <span aria-hidden='true'>{tag.icon}</span>
      <span className='min-w-0 truncate'>{tag.text}</span>
      {tag.fee > 0 && <span className='flex-shrink-0 text-gray-500'>{`· ${moneyNIO(tag.fee)}`}</span>}
    </div>
  )
}
