import { moneyNIO } from '../utils/finance'
import { getOrderChargeTotal, getPaymentSummary } from '../utils/orderPayments'
import OrderReceiptButton from './OrderReceiptButton'

export default function OrderCompactRow({ order, customerName, statusLabel, statusColor, showSeller, selected, onSelect, onEdit }) {
  const total = getOrderChargeTotal(order)
  const { balance } = getPaymentSummary(order.order_payments, total)
  const deliveryDate = order.estimated_delivery_date
    ? new Date(order.estimated_delivery_date + 'T00:00:00').toLocaleDateString('es-NI')
    : 'Sin fecha'

  return (
    <div className={`flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-white px-3 py-2 shadow-soft ${selected ? 'ring-2 ring-amber-400' : ''}`}>
      <input
        type='checkbox'
        aria-label={`Seleccionar pedido #${order.order_number}`}
        checked={selected}
        onChange={onSelect}
        className='h-4 w-4 shrink-0 rounded border-gray-300 text-amber-500 focus:ring-amber-500'
      />
      <button
        type='button'
        onClick={onEdit}
        title='Editar pedido'
        className='flex min-w-0 flex-1 basis-52 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg py-1 text-left text-xs text-gray-600 hover:bg-gray-50'
      >
        <span className='min-w-0 font-semibold text-gray-800 [overflow-wrap:anywhere]'>#{order.order_number} · {customerName}</span>
        <span className={`rounded-full px-2 py-0.5 font-semibold ${statusColor}`}>{statusLabel}</span>
        <span>Entrega: {deliveryDate}</span>
        <span>Total: {moneyNIO(total)}</span>
        <span>Saldo pendiente: {moneyNIO(balance)}</span>
        {showSeller && order.sold_by && <span className='min-w-0 [overflow-wrap:anywhere]'>Vendido por: {order.sold_by}</span>}
      </button>
      <OrderReceiptButton order={order} />
    </div>
  )
}
