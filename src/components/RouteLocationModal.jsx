import { useState } from 'react'

const inputClass = 'w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:border-transparent focus:ring-2 focus:ring-[#51c879]'

/** Small dialog to fix a delivery's written address and map link from the route. */
export default function RouteLocationModal({ order, onSave, onClose }) {
  const [address, setAddress] = useState(order.delivery_address || '')
  const [location, setLocation] = useState(order.delivery_location || '')
  const [saving, setSaving] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    await onSave({
      delivery_address: String(address || '').trim() || null,
      delivery_location: String(location || '').trim() || null,
    })
    setSaving(false)
  }

  return (
    <div className='fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4'>
      <form
        role='dialog'
        aria-modal='true'
        aria-label={`Dirección del pedido #${order.order_number}`}
        onSubmit={submit}
        className='w-full max-w-md space-y-4 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl'
      >
        <div>
          <h2 className='text-lg font-bold text-gray-900'>{`Dirección · #${order.order_number}`}</h2>
          <p className='text-sm text-gray-500'>{order.recipient_name || order.clients?.name || order.customer_name}</p>
        </div>
        <div>
          <label htmlFor='route-address' className='mb-1.5 block text-xs font-medium text-gray-600'>Dirección de entrega</label>
          <textarea id='route-address' rows={3} value={address} onChange={(e) => setAddress(e.target.value)} className={inputClass} autoFocus />
        </div>
        <div>
          <label htmlFor='route-location' className='mb-1.5 block text-xs font-medium text-gray-600'>Ubicación (link de Google Maps)</label>
          <input
            id='route-location'
            type='text'
            inputMode='url'
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className={inputClass}
            placeholder='Opcional: pegue el link o la ubicación de WhatsApp'
          />
        </div>
        <div className='flex justify-end gap-2'>
          <button type='button' onClick={() => onClose()} className='min-h-10 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50'>Cancelar</button>
          <button type='submit' disabled={saving} className='min-h-10 rounded-xl bg-gradient-to-r from-[#51c879] to-[#50bfe6] px-4 text-sm font-semibold text-white disabled:opacity-60'>
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  )
}
