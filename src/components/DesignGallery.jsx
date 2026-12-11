import { designBadge, designBatches, designTotals, nextDesignState } from '../utils/orderDesign'
import { daysBetween } from '../utils/finance'
import { orderItemDetailLines } from '../utils/productPresentations'
import { piecesLeft } from '../utils/printBatch'
import ProductionChecklist from './ProductionChecklist'

const ALWAYS_SHOWN = ['today', 'tomorrow']

const piecesLabel = pieces => (pieces === 1 ? '1 pieza' : `${pieces} piezas`)

function dueChip(date, today) {
  if (!date) return null
  const days = daysBetween(today, date)
  if (days < 0) return { text: `Vencido (${-days}d)`, className: 'bg-red-700 text-white' }
  if (days === 0) return { text: 'Hoy', className: 'bg-red-600 text-white' }
  if (days === 1) return { text: 'Mañana', className: 'bg-orange-600 text-white' }
  return { text: `En ${days} días`, className: 'bg-gray-100 text-gray-700' }
}

function itemText(item) {
  return [`${item.quantity ?? 1} × ${item.product_name}`, ...orderItemDetailLines(item)].join(' · ')
}

function batchPiecesLabel({ pieces, piecesDone }) {
  if (!piecesDone) return piecesLabel(pieces)
  return piecesDone >= pieces ? `${piecesLabel(pieces)} hechas` : `Faltan ${pieces - piecesDone} de ${pieces} piezas`
}

function DesignRow({ order, today, onAdvance, onOpen, inBatch, onToggleBatch, businessId, onPiecesChange }) {
  const badge = designBadge(order)
  const due = dueChip(order.estimated_delivery_date, today)
  return (
    <li className='flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3'>
      <button type='button' onClick={() => onOpen(order)} aria-label={`Abrir pedido #${order.order_number}`} className='min-w-0 flex-1 text-left'>
        <span className='flex flex-wrap items-baseline gap-x-2'>
          <span className='font-bold text-gray-900'>#{order.order_number}</span>
          <span className='truncate text-sm text-gray-600'>{order.clients?.name || order.customer_name}</span>
        </span>
        {(order.order_items || []).map(item => (
          <span key={item.id} className='block text-sm text-gray-800'>{itemText(item)}</span>
        ))}
        {order.notes?.trim() && (
          <span className='block truncate text-xs text-gray-500'>{order.notes.trim()}</span>
        )}
      </button>
      <div className='flex flex-wrap items-center gap-1.5'>
        {due && <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${due.className}`}>{due.text}</span>}
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badge.className}`}>{badge.label}</span>
        {badge.nextLabel && (
          <button
            type='button'
            onClick={(e) => { e.stopPropagation(); onAdvance(order, nextDesignState(badge.state)) }}
            className='min-h-9 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 hover:border-[#51c879] hover:text-[#2f9e5b]'
          >
            {badge.nextLabel}
          </button>
        )}
        {piecesLeft(order) > 0 && (
          <button
            type='button'
            aria-pressed={inBatch}
            aria-label={`Agregar #${order.order_number} a la tanda`}
            onClick={(e) => { e.stopPropagation(); onToggleBatch(order) }}
            className={`min-h-9 rounded-lg px-3 text-xs font-semibold ${inBatch ? 'bg-sky-600 text-white' : 'border border-sky-200 bg-white text-sky-800 hover:bg-sky-50'}`}
          >
            {inBatch ? '✓ En tanda' : '＋ Tanda'}
          </button>
        )}
      </div>
      <div className='w-full'>
        <ProductionChecklist order={order} businessId={businessId} onPiecesChange={onPiecesChange} />
      </div>
    </li>
  )
}

function MachineBatch({ batch, onToggleBatch, onClearBatch }) {
  if (!batch.orders.length) return null
  const count = batch.orders.length
  return (
    <section className='rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <h2 className='text-base font-semibold text-sky-900'>
          🖨️ Tanda actual <span className='text-sm font-medium text-sky-800'>{`${count === 1 ? '1 pedido' : `${count} pedidos`} · ${piecesLabel(batch.pieces)}`}</span>
        </h2>
        <button type='button' onClick={() => onClearBatch()} className='min-h-9 rounded-lg border border-sky-200 bg-white px-3 text-xs font-semibold text-sky-800 hover:bg-sky-100'>Vaciar tanda</button>
      </div>
      <ul className='mt-2 flex flex-wrap gap-1.5'>
        {batch.orders.map(order => (
          <li key={order.id} className='inline-flex items-center gap-1 rounded-full bg-white py-0.5 pl-3 pr-1 text-xs text-gray-800'>
            <span>{`#${order.order_number} ${order.clients?.name || order.customer_name || ''} · ${piecesLabel(piecesLeft(order))}`}</span>
            <button type='button' aria-label={`Quitar #${order.order_number} de la tanda`} onClick={() => onToggleBatch(order)} className='flex h-7 w-7 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100'>✕</button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Count({ label, total, className }) {
  return (
    <div className={`rounded-xl px-4 py-2 ${className}`}>
      <span className='block text-xs font-medium'>{label}</span>
      <span className='text-xl font-bold'>{total.orders}</span>
      <span className='block text-xs'>{piecesLabel(total.pieces)}</span>
    </div>
  )
}

/** Orders with a design state, as compact rows in delivery-day batches, to plan what to design today and tomorrow. */
export default function DesignGallery({ orders, today, onAdvance, onOpen, printBatch, onToggleBatch, onClearBatch, businessId, onPiecesChange }) {
  const { batches } = designBatches(orders, today)
  const totals = designTotals(orders)
  return (
    <div className='space-y-4'>
      <div className='grid grid-cols-3 gap-2'>
        <Count label='Faltan' total={totals.design_todo} className='bg-orange-50 text-orange-800' />
        <Count label='En progreso' total={totals.design_in_progress} className='bg-violet-50 text-violet-800' />
        <Count label='Listos' total={totals.design_approved} className='bg-green-50 text-green-800' />
      </div>
      <MachineBatch batch={printBatch} onToggleBatch={onToggleBatch} onClearBatch={onClearBatch} />
      {batches
        .filter(batch => ALWAYS_SHOWN.includes(batch.key) || batch.orders.length)
        .map(batch => (
          <section key={batch.key} className='overflow-hidden rounded-2xl bg-white shadow-soft'>
            <h2 className='flex items-center gap-2 border-b border-gray-100 px-4 py-2.5 text-base font-semibold text-gray-900'>
              {batch.label}
              <span className='rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700'>{batch.orders.length}</span>
              {batch.pieces > 0 && <span className='ml-auto text-sm font-medium text-gray-600'>{batchPiecesLabel(batch)}</span>}
            </h2>
            {batch.orders.length ? (
              <ul className='divide-y divide-gray-100'>
                {batch.orders.map(order => (
                  <DesignRow
                    key={order.id}
                    order={order}
                    today={today}
                    onAdvance={onAdvance}
                    onOpen={onOpen}
                    inBatch={printBatch.ids.includes(String(order.id))}
                    onToggleBatch={onToggleBatch}
                    businessId={businessId}
                    onPiecesChange={onPiecesChange}
                  />
                ))}
              </ul>
            ) : (
              <p className='px-4 py-3 text-sm text-gray-500'>Nada pendiente</p>
            )}
          </section>
        ))}
    </div>
  )
}
