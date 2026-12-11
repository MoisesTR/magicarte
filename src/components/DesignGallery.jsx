import { designBadge, designBatches, nextDesignState } from '../utils/orderDesign'
import { daysBetween } from '../utils/finance'
import { orderItemDetailLines } from '../utils/productPresentations'

const ALWAYS_SHOWN = ['today', 'tomorrow']

function dueChip(date, today) {
  if (!date) return null
  const days = daysBetween(today, date)
  if (days < 0) return { text: `Vencido (${-days}d)`, className: 'bg-red-700 text-white' }
  if (days === 0) return { text: 'Hoy', className: 'bg-red-600 text-white' }
  if (days === 1) return { text: 'Mañana', className: 'bg-orange-600 text-white' }
  return { text: `En ${days} días`, className: 'bg-gray-100 text-gray-700' }
}

function CardPhoto({ items }) {
  const photo = items.find(item => item.products?.image_url)
  if (!photo) {
    return <div className='flex h-36 items-center justify-center bg-gray-50 text-4xl' aria-hidden='true'>🎨</div>
  }
  return <img src={photo.products.image_url} alt={photo.product_name} loading='lazy' className='h-36 w-full object-cover' />
}

function DesignCard({ order, today, onAdvance, onOpen }) {
  const items = order.order_items || []
  const badge = designBadge(order)
  const due = dueChip(order.estimated_delivery_date, today)
  return (
    <article className='flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-soft'>
      <button type='button' onClick={() => onOpen(order)} aria-label={`Abrir pedido #${order.order_number}`} className='flex flex-1 flex-col text-left'>
        <CardPhoto items={items} />
        <div className='flex flex-1 flex-col gap-2 px-4 pt-3'>
          <div className='flex items-baseline justify-between gap-2'>
            <span className='text-base font-bold text-gray-900'>#{order.order_number}</span>
            <span className='truncate text-sm text-gray-600'>{order.clients?.name || order.customer_name}</span>
          </div>
          <ul className='space-y-1 text-sm text-gray-800'>
            {items.map(item => (
              <li key={item.id}>
                <span className='font-medium'>{`${item.quantity ?? 1} × ${item.product_name}`}</span>
                {orderItemDetailLines(item).map(line => (
                  <span key={line} className='block text-xs text-gray-500'>{line}</span>
                ))}
              </li>
            ))}
          </ul>
          {order.notes?.trim() && (
            <p className='line-clamp-3 whitespace-pre-wrap rounded-xl bg-gray-50 px-3 py-2 text-sm text-gray-700'>{order.notes.trim()}</p>
          )}
        </div>
      </button>
      <div className='flex flex-wrap items-center justify-between gap-2 px-4 pb-4 pt-3'>
        <div className='flex flex-wrap items-center gap-1.5'>
          {due && <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${due.className}`}>{due.text}</span>}
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badge.className}`}>{badge.label}</span>
        </div>
        {badge.nextLabel && (
          <button
            type='button'
            onClick={(e) => { e.stopPropagation(); onAdvance(order, nextDesignState(badge.state)) }}
            className='min-h-11 rounded-xl bg-gradient-to-r from-[#51c879] to-[#50bfe6] px-4 text-sm font-semibold text-white'
          >
            {badge.nextLabel}
          </button>
        )}
      </div>
    </article>
  )
}

/** Orders still needing a design, as photo cards in delivery-day batches, to plan what to design today and tomorrow. */
export default function DesignGallery({ orders, today, onAdvance, onOpen }) {
  const { batches, approved } = designBatches(orders, today)
  return (
    <div className='space-y-6'>
      {batches
        .filter(batch => ALWAYS_SHOWN.includes(batch.key) || batch.orders.length)
        .map(batch => (
          <section key={batch.key} className='space-y-3'>
            <h2 className='flex items-center gap-2 text-lg font-semibold text-gray-900'>
              {batch.label}
              <span className='rounded-full bg-gray-100 px-2.5 py-0.5 text-sm font-semibold text-gray-700'>{batch.orders.length}</span>
            </h2>
            {batch.orders.length ? (
              <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'>
                {batch.orders.map(order => (
                  <DesignCard key={order.id} order={order} today={today} onAdvance={onAdvance} onOpen={onOpen} />
                ))}
              </div>
            ) : (
              <p className='rounded-2xl bg-white px-4 py-6 text-center text-sm text-gray-500 shadow-soft'>Nada pendiente</p>
            )}
          </section>
        ))}
      {approved > 0 && (
        <p className='rounded-2xl bg-green-50 px-4 py-3 text-sm font-medium text-green-800'>
          {approved === 1 ? '1 diseño aprobado, listo para producir' : `${approved} diseños aprobados, listos para producir`}
        </p>
      )}
    </div>
  )
}
