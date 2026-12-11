import { useState } from 'react'
import { designBadge, designBatches, designTotals, nextDesignState } from '../utils/orderDesign'
import { daysBetween } from '../utils/finance'
import { orderItemDetailLines } from '../utils/productPresentations'
import { missingPieces, piecesLeft } from '../utils/printBatch'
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

function BatchButton({ order, missing, chosen, onAddToBatch, onRemoveFromBatch }) {
  const inBatch = chosen.length > 0
  return (
    <button
      type='button'
      aria-pressed={inBatch}
      aria-label={`Agregar #${order.order_number} a la tanda`}
      onClick={(e) => { e.stopPropagation(); if (inBatch) onRemoveFromBatch(order); else onAddToBatch(order) }}
      className={`min-h-9 rounded-lg px-3 text-xs font-semibold ${inBatch ? 'bg-sky-600 text-white' : 'border border-sky-200 bg-white text-sky-800 hover:bg-sky-50'}`}
    >
      {inBatch ? `✓ En tanda (${chosen.length}/${missing.length})` : '＋ Tanda'}
    </button>
  )
}

function PiecePicker({ missing, chosenIds, onTogglePiece }) {
  return (
    <div className='flex w-full flex-wrap items-center gap-1.5'>
      <span className='text-xs text-gray-500'>Piezas en esta tanda:</span>
      {missing.map(piece => {
        const inBatch = chosenIds.includes(String(piece.id))
        return (
          <button
            key={piece.id}
            type='button'
            aria-pressed={inBatch}
            aria-label={`${piece.label}: en la tanda`}
            onClick={(e) => { e.stopPropagation(); onTogglePiece(String(piece.id)) }}
            className={`min-h-8 rounded-full px-3 text-xs font-medium ${inBatch ? 'bg-sky-100 text-sky-900 ring-1 ring-sky-300' : 'bg-gray-100 text-gray-500 line-through'}`}
          >
            {piece.label}
          </button>
        )
      })}
    </div>
  )
}

function DesignRow({ order, today, onAdvance, onOpen, printBatch, onAddToBatch, onRemoveFromBatch, onTogglePiece, businessId, onPiecesChange }) {
  const missing = missingPieces(order)
  const chosen = missing.filter(piece => printBatch.ids.includes(String(piece.id)))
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
          <BatchButton order={order} missing={missing} chosen={chosen} onAddToBatch={onAddToBatch} onRemoveFromBatch={onRemoveFromBatch} />
        )}
      </div>
      {chosen.length > 0 && (
        <PiecePicker missing={missing} chosenIds={printBatch.ids} onTogglePiece={onTogglePiece} />
      )}
      <div className='w-full'>
        <ProductionChecklist order={order} businessId={businessId} onPiecesChange={onPiecesChange} />
      </div>
    </li>
  )
}

function MachineBatch({ batch, onTogglePiece, onClearBatch, onMarkPrinted }) {
  const [confirming, setConfirming] = useState(false)
  if (!batch.groups.length) return null
  const count = batch.groups.length
  return (
    <section aria-label='Tanda actual' className='rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3'>
      <h2 className='text-base font-semibold text-sky-900'>
        🖨️ Tanda actual <span className='text-sm font-medium text-sky-800'>{`${count === 1 ? '1 pedido' : `${count} pedidos`} · ${piecesLabel(batch.pieces)}`}</span>
      </h2>
      <ul className='mt-2 space-y-1.5'>
        {batch.groups.map(({ order, pieces }) => (
          <li key={order.id} className='flex flex-wrap items-center gap-1.5 text-xs'>
            <span className='font-semibold text-gray-900'>{`#${order.order_number} ${order.clients?.name || order.customer_name || ''}`}</span>
            {pieces.map(piece => (
              <span key={piece.id} className='inline-flex items-center gap-0.5 rounded-full bg-white py-0.5 pl-2.5 pr-0.5 text-gray-800'>
                {piece.label}
                <button type='button' aria-label={`Quitar ${piece.label} de la tanda`} onClick={() => onTogglePiece(String(piece.id))} className='flex h-7 w-7 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100'>✕</button>
              </span>
            ))}
          </li>
        ))}
      </ul>
      <div className='mt-3 flex flex-wrap items-center gap-2'>
        {confirming ? (
          <>
            <span className='text-sm font-medium text-sky-900'>{`¿Marcar ${piecesLabel(batch.pieces)} como hechas?`}</span>
            <button type='button' onClick={() => { onMarkPrinted(batch.ids); setConfirming(false) }} className='min-h-9 rounded-lg bg-green-600 px-3 text-xs font-semibold text-white hover:bg-green-700'>Sí, marcar</button>
            <button type='button' onClick={() => setConfirming(false)} className='min-h-9 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50'>Cancelar</button>
          </>
        ) : (
          <>
            <button type='button' onClick={() => setConfirming(true)} className='min-h-9 rounded-lg bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-700'>Marcar como impresa</button>
            <button type='button' onClick={() => onClearBatch()} className='min-h-9 rounded-lg border border-sky-200 bg-white px-3 text-xs font-semibold text-sky-800 hover:bg-sky-100'>Vaciar tanda</button>
          </>
        )}
      </div>
    </section>
  )
}

function printLabel({ pieces, piecesDone }) {
  if (!pieces) return 'Sin piezas'
  if (piecesDone >= pieces) return 'Todo impreso ✓'
  if (!piecesDone) return `${piecesLabel(pieces)} por imprimir`
  return `Faltan imprimir ${pieces - piecesDone} de ${pieces} piezas`
}

function Count({ label, total, className }) {
  return (
    <div className={`rounded-xl px-4 py-2 ${className}`}>
      <span className='block text-xs font-semibold'>{label}</span>
      <span className='flex items-baseline gap-1'>
        <span className='text-xl font-bold'>{total.orders}</span>
        <span className='text-xs'>{total.orders === 1 ? 'pedido' : 'pedidos'}</span>
      </span>
      <span className='block text-xs'>{printLabel(total)}</span>
    </div>
  )
}

/** Orders with a design state, as compact rows in delivery-day batches, to plan what to design today and tomorrow. */
export default function DesignGallery({
  orders, today, onAdvance, onOpen, businessId, onPiecesChange,
  printBatch, onAddToBatch, onRemoveFromBatch, onTogglePiece, onClearBatch, onMarkPrinted,
}) {
  const { batches } = designBatches(orders, today)
  const totals = designTotals(orders)
  return (
    <div className='space-y-4'>
      <div className='grid grid-cols-3 gap-2'>
        <Count label='✏️ Por diseñar' total={totals.design_todo} className='bg-orange-50 text-orange-800' />
        <Count label='🎨 En diseño' total={totals.design_in_progress} className='bg-violet-50 text-violet-800' />
        <Count label='✅ Aprobados' total={totals.design_approved} className='bg-green-50 text-green-800' />
      </div>
      <MachineBatch batch={printBatch} onTogglePiece={onTogglePiece} onClearBatch={onClearBatch} onMarkPrinted={onMarkPrinted} />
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
                    printBatch={printBatch}
                    onAddToBatch={onAddToBatch}
                    onRemoveFromBatch={onRemoveFromBatch}
                    onTogglePiece={onTogglePiece}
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
