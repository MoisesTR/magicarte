import { useState } from 'react'
import { missingItems } from '../utils/orderNotes'

const pillClass = 'inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors'

/**
 * A 📝 pill on a board card that opens the order's note in place, without
 * opening the editor. With `onSave`, the note can also be added or edited there.
 * Lines starting with "Falta:" stay visible on the card as a reminder.
 */
export default function OrderNotePeek({ notes, onSave, defaultOpen = false, defaultEditing = false }) {
  const [open, setOpen] = useState(defaultOpen)
  const [editing, setEditing] = useState(defaultEditing)
  const [draft, setDraft] = useState(() => (defaultEditing ? String(notes || '').trim() : ''))
  const [saving, setSaving] = useState(false)
  const text = String(notes || '').trim()
  if (!text && !onSave) return null

  const startEditing = () => { setDraft(text); setEditing(true) }
  const save = async () => {
    setSaving(true)
    const saved = await onSave(draft)
    setSaving(false)
    if (saved) { setEditing(false); setOpen(true) }
  }

  const missing = missingItems(text)

  return (
    <div className='mt-2' onClick={(event) => event.stopPropagation()} onTouchStart={(event) => event.stopPropagation()}>
      {!editing && missing.length > 0 && (
        <ul className='mb-1.5 space-y-1'>
          {missing.map((item, index) => (
            <li key={index} className='rounded-lg bg-orange-50 px-2 py-1 text-xs font-semibold text-orange-800 [overflow-wrap:anywhere]'>
              <span aria-hidden='true'>⚠️</span> Falta: {item}
            </li>
          ))}
        </ul>
      )}
      {editing ? (
        <div className='space-y-1.5'>
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            aria-label='Nota del pedido'
            rows={3}
            autoFocus
            className='w-full min-w-0 cursor-text select-text rounded-lg border border-amber-200 bg-white px-2.5 py-2 text-xs text-gray-700 focus:border-amber-400 focus:outline-none'
          />
          <div className='flex justify-end gap-1.5'>
            <button type='button' onClick={() => setEditing(false)} disabled={saving} className='min-h-8 rounded-lg px-2.5 text-xs font-semibold text-gray-500 hover:bg-gray-100'>Cancelar</button>
            <button type='button' onClick={save} disabled={saving} className='min-h-8 rounded-lg bg-amber-500 px-2.5 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-60'>{saving ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </div>
      ) : !text ? (
        <button type='button' onClick={startEditing} aria-label='Agregar nota al pedido' className={`${pillClass} text-gray-400 hover:bg-gray-50 hover:text-gray-600`}>
          ＋ Nota
        </button>
      ) : (
        <>
          <button
            type='button'
            onClick={() => setOpen(value => !value)}
            aria-expanded={open}
            aria-label='Ver nota del pedido'
            className={`${pillClass} ${open ? 'bg-amber-100 text-amber-800' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'}`}
          >
            <span aria-hidden='true'>📝</span> Nota
          </button>
          {open && (
            <div className='mt-1.5 rounded-lg bg-amber-50 px-2.5 py-2'>
              <p role='note' className='cursor-text select-text whitespace-pre-wrap text-xs text-gray-700 [overflow-wrap:anywhere]'>{text}</p>
              {onSave && (
                <div className='mt-1.5 flex justify-end'>
                  <button type='button' onClick={startEditing} aria-label='Editar nota del pedido' className='min-h-8 rounded-lg px-2 text-xs font-semibold text-amber-700 hover:bg-amber-100'>
                    Editar
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
