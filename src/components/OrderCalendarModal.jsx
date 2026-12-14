import { useEffect } from 'react'
import toast from 'react-hot-toast'
import OrderReceiptButton from './OrderReceiptButton'
import { printOrderLabels } from '../utils/orderLabels'
import { deliveryTag } from '../utils/deliveryTag'
import { longDateLabel, moneyNIO } from '../utils/finance'
import { getOrderChargeTotal, getPaymentSummary } from '../utils/orderPayments'
import { CALENDAR_TONES, calendarTone, deliveryDay } from '../utils/orderCalendar'

/** A compact look at one order from the calendar, without leaving the month. */
export default function OrderCalendarModal({ order, today, onClose, onOpenFull }) {
  useEffect(() => {
    const closeOnEscape = event => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  const tone = CALENDAR_TONES[calendarTone(order, today) || 'pending']
  const name = order.clients?.name || order.customer_name || ''
  const total = getOrderChargeTotal(order)
  const { paid, balance } = getPaymentSummary(order.order_payments, total)
  const items = order.order_items || []
  const where = deliveryTag(order)
  const delivery = `${where.icon} ${where.text}`
  const printLabel = size => {
    if (!printOrderLabels([order], size)) toast.error('El navegador bloqueó la ventana de impresión. Permita las ventanas emergentes e intente de nuevo.')
  }
  const PRINT_BUTTON = 'min-h-9 rounded-lg border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50'

  return (
    <div className='fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4' onClick={onClose}>
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='calendar-order-title'
        onClick={event => event.stopPropagation()}
        className='max-h-[85vh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl'
      >
        <div className='flex items-start justify-between gap-3'>
          <div className='min-w-0'>
            <h2 id='calendar-order-title' className='text-lg font-bold text-gray-900'>{`#${order.order_number} · ${name}`}</h2>
            <p className='text-sm font-medium text-gray-700'>{`Entrega: ${longDateLabel(deliveryDay(order))}`}</p>
          </div>
          <button type='button' aria-label='Cerrar' onClick={() => onClose()} className='flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100'>
            <svg aria-hidden='true' className='h-4 w-4' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.5' strokeLinecap='round'><path d='M6 6l12 12M18 6L6 18' /></svg>
          </button>
        </div>

        <div className='flex flex-wrap gap-1.5'>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${tone.chip}`}>
            <span className={`h-2 w-2 rounded-full ${tone.dot}`} />
            {tone.label}
          </span>
          {order.priority === 'urgent' && <span className='rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-800'>🔥 Urgente</span>}
        </div>

        <dl className='space-y-2 text-sm'>
          {order.customer_phone && (
            <div className='flex gap-2'>
              <dt className='w-20 shrink-0 text-gray-500'>Teléfono</dt>
              <dd><a href={`tel:${order.customer_phone}`} className='font-medium text-blue-700 hover:underline'>{order.customer_phone}</a></dd>
            </div>
          )}
          <div className='flex gap-2'>
            <dt className='w-20 shrink-0 text-gray-500'>Entrega</dt>
            <dd className='min-w-0 break-words text-gray-800'>{delivery}</dd>
          </div>
          {items.length > 0 && (
            <div className='flex gap-2'>
              <dt className='w-20 shrink-0 text-gray-500'>Artículos</dt>
              <dd className='min-w-0'>
                <ul className='space-y-0.5 text-gray-800'>
                  {items.map((item, index) => <li key={item.id || index}>{`${item.quantity || 1} × ${item.product_name || 'Artículo'}`}</li>)}
                </ul>
              </dd>
            </div>
          )}
          <div className='flex gap-2'>
            <dt className='w-20 shrink-0 text-gray-500'>Pago</dt>
            <dd className='flex flex-wrap gap-x-3 gap-y-0.5 text-gray-800'>
              <span>{`Total ${moneyNIO(total)}`}</span>
              {balance > 0 ? (
                <>
                  <span>{`Pagado ${moneyNIO(paid)}`}</span>
                  <span className='font-semibold text-red-700'>{`Saldo ${moneyNIO(balance)}`}</span>
                </>
              ) : (
                <span className='font-semibold text-green-700'>Pagado completo</span>
              )}
            </dd>
          </div>
          {order.notes && (
            <div className='flex gap-2'>
              <dt className='w-20 shrink-0 text-gray-500'>Notas</dt>
              <dd className='min-w-0 whitespace-pre-line break-words text-gray-800'>{order.notes}</dd>
            </div>
          )}
        </dl>

        <div className='flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3'>
          <OrderReceiptButton order={order} />
          <button type='button' title='Imprimir etiqueta de entrega de 4×2 pulgadas' onClick={() => printLabel('4x2')} className={PRINT_BUTTON}>Etiqueta 4×2</button>
          <button type='button' title='Imprimir etiqueta de entrega de 4×6 pulgadas' onClick={() => printLabel('4x6')} className={PRINT_BUTTON}>Etiqueta 4×6</button>
        </div>

        <div className='flex justify-end gap-2 pt-1'>
          <button type='button' onClick={() => onClose()} className='min-h-10 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50'>Cerrar</button>
          <button type='button' onClick={() => onOpenFull(order)} className='min-h-10 rounded-xl bg-gradient-to-r from-[#51c879] to-[#50bfe6] px-4 text-sm font-semibold text-white'>Ver pedido completo</button>
        </div>
      </div>
    </div>
  )
}
