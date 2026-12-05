import { useState } from 'react'
import toast from 'react-hot-toast'
import { moneyNIO } from '../utils/finance'
import { drawReceipt, orderReceipt, shareReceiptImage } from '../utils/orderReceipt'
import { localPhoneDisplay } from '../utils/contactPhone'
import { MAGIC_ARTE } from '../utils/constants'

const RESULT_MESSAGES = {
  shared: 'Comprobante listo para enviar',
  downloaded: 'Comprobante descargado: arrástrelo al chat de WhatsApp',
}

/** Builds the order's receipt image and opens the share sheet (or downloads it on desktop). */
export default function OrderReceiptButton({ order }) {
  const [busy, setBusy] = useState(false)

  const share = async () => {
    if (busy) return
    setBusy(true)
    try {
      const canvas = document.createElement('canvas')
      await drawReceipt(canvas, orderReceipt(order), moneyNIO, {
        logoUrl: '/assets/android-chrome-192x192.png',
        business: MAGIC_ARTE,
        contact: `WhatsApp ${localPhoneDisplay()}`,
      })
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('No se pudo crear la imagen')
      const result = await shareReceiptImage(blob, `Comprobante-${order.order_number}.png`)
      if (RESULT_MESSAGES[result]) toast.success(RESULT_MESSAGES[result])
    } catch (error) {
      toast.error(`No se pudo generar el comprobante: ${error.message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type='button'
      onClick={share}
      disabled={busy}
      aria-label='Comprobante para WhatsApp'
      title='Comprobante para WhatsApp'
      className='inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold border border-emerald-200 text-emerald-700 bg-emerald-50 rounded-lg hover:bg-emerald-100 disabled:opacity-60 transition-colors'
    >
      <svg className='w-4 h-4' fill='none' stroke='currentColor' viewBox='0 0 24 24' aria-hidden='true'>
        <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M9 14h6m-6-4h6M7 3h10a2 2 0 012 2v16l-3-2-2 2-2-2-2 2-2-2-3 2V5a2 2 0 012-2z' />
      </svg>
      {busy ? 'Generando…' : 'Comprobante'}
    </button>
  )
}
