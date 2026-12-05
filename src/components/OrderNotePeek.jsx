import { useState } from 'react'

/** A 📝 pill on a board card that opens the order's note in place, without opening the editor. */
export default function OrderNotePeek({ notes, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  const text = String(notes || '').trim()
  if (!text) return null

  return (
    <div className='mt-2' onClick={(event) => event.stopPropagation()} onTouchStart={(event) => event.stopPropagation()}>
      <button
        type='button'
        onClick={(event) => { event.stopPropagation(); setOpen(value => !value) }}
        aria-expanded={open}
        aria-label='Ver nota del pedido'
        className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors ${open ? 'bg-amber-100 text-amber-800' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'}`}
      >
        <span aria-hidden='true'>📝</span> Nota
      </button>
      {open && (
        <p role='note' className='mt-1.5 cursor-text select-text whitespace-pre-wrap rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-gray-700 [overflow-wrap:anywhere]'>
          {text}
        </p>
      )}
    </div>
  )
}
