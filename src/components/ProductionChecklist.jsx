import { useState } from 'react'
import toast from 'react-hot-toast'
import { buildPieces, productionProgress, rebuildPieces } from '../utils/productionChecklist'
import { createProductionPieces, replaceProductionPieces, updateProductionPiece } from '../data/productionPieces'

const byPosition = (a, b) => (a.position ?? 0) - (b.position ?? 0)

/**
 * 🖨️ done/total pill on an order card that opens a checklist of every piece to
 * make, so multi-design orders show which pieces are printed and which are left.
 */
export default function ProductionChecklist({ order, businessId, onPiecesChange, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  const [busy, setBusy] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [draft, setDraft] = useState('')
  const progress = productionProgress(order)
  if (!progress.total) return null

  const pieces = [...(order.order_production_pieces || [])].sort(byPosition)
  const expected = buildPieces(order).length
  const finished = progress.started && progress.done === progress.total

  const save = async (request, failure) => {
    setBusy(true)
    const { data, error } = await request
    setBusy(false)
    if (error) {
      toast.error(`${failure}: ${error.message}`)
      return
    }
    onPiecesChange(order.id, data || [])
  }

  const createList = () => save(createProductionPieces(order.id, buildPieces(order), businessId), 'No se pudo crear la lista')
  const updateList = () => save(replaceProductionPieces(order.id, rebuildPieces(order, pieces), businessId), 'No se pudo actualizar la lista')

  const patchPiece = async (piece, fields, failure) => {
    const previous = pieces
    onPiecesChange(order.id, pieces.map(row => (row.id === piece.id ? { ...row, ...fields } : row)))
    const { error } = await updateProductionPiece(piece.id, fields, businessId)
    if (error) {
      onPiecesChange(order.id, previous)
      toast.error(`${failure}: ${error.message}`)
    }
  }

  const toggle = piece => {
    const done = !piece.done
    patchPiece(piece, { done, done_at: done ? new Date().toISOString() : null }, 'No se pudo guardar')
  }

  const rename = piece => {
    const label = draft.trim()
    setEditingId(null)
    if (label && label !== piece.label) patchPiece(piece, { label }, 'No se pudo renombrar')
  }

  return (
    <div className='mt-2' onClick={(event) => event.stopPropagation()} onTouchStart={(event) => event.stopPropagation()}>
      <button
        type='button'
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        aria-label={`Piezas producidas: ${progress.done} de ${progress.total}`}
        className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors ${finished ? 'bg-green-100 text-green-800' : 'bg-sky-50 text-sky-800 hover:bg-sky-100'}`}
      >
        <span aria-hidden='true'>🖨️</span> {progress.done}/{progress.total}
      </button>

      {open && (
        <div className='mt-1.5 rounded-lg border border-sky-100 bg-white p-2'>
          {!progress.started ? (
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <p className='text-xs text-gray-500'>Aún no hay lista de piezas.</p>
              <button type='button' onClick={createList} disabled={busy} className='min-h-8 rounded-lg bg-sky-600 px-2.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-60'>
                {busy ? 'Creando…' : `Crear lista (${progress.total} piezas)`}
              </button>
            </div>
          ) : (
            <>
              <ul className='max-h-64 space-y-0.5 overflow-y-auto'>
                {pieces.map(piece => (
                  <li key={piece.id} className='flex min-h-8 items-center gap-2'>
                    <input
                      type='checkbox'
                      checked={Boolean(piece.done)}
                      onChange={() => toggle(piece)}
                      aria-label={`${piece.label}: ${piece.done ? 'hecha' : 'pendiente'}`}
                      className='h-4 w-4 shrink-0 rounded border-gray-300 text-green-600 focus:ring-green-500'
                    />
                    {editingId === piece.id ? (
                      <input
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        onBlur={() => rename(piece)}
                        onKeyDown={(event) => { if (event.key === 'Enter') rename(piece); if (event.key === 'Escape') setEditingId(null) }}
                        aria-label='Nombre de la pieza'
                        autoFocus
                        className='min-w-0 flex-1 rounded border border-sky-200 px-1.5 py-0.5 text-xs select-text'
                      />
                    ) : (
                      <button
                        type='button'
                        onClick={() => { setEditingId(piece.id); setDraft(piece.label) }}
                        title='Cambiar nombre'
                        className={`min-w-0 flex-1 text-left text-xs [overflow-wrap:anywhere] ${piece.done ? 'text-gray-400 line-through' : 'text-gray-700'}`}
                      >
                        {piece.label}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {expected !== pieces.length && (
                <div className='mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-2'>
                  <p className='text-xs text-amber-700'>{`El pedido cambió: ahora son ${expected} piezas.`}</p>
                  <button type='button' onClick={updateList} disabled={busy} className='min-h-8 rounded-lg border border-amber-200 px-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-60'>
                    {busy ? 'Actualizando…' : 'Actualizar lista'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
