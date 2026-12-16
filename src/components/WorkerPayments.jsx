import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import InfoTip from './InfoTip'
import { addWorkerPayment, deleteWorkerPayment, fetchWorkerPayments } from '../data/workerPayments'
import { moneyNIO as money } from '../utils/finance'
import { cleanWorkerName, monthName, shortDay, workerMonthSummary, workerNames, workerPaymentError } from '../utils/workerPayments'

const INPUT = 'w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-[#51c879]'
const emptyForm = today => ({ worker_name: '', amount: '', paid_on: today, note: '' })

/** Daily pay to helpers: register it, see who got what this month, and what is left of the money that came in. */
export default function WorkerPayments({ businessId, month, cashIn, today }) {
  const [payments, setPayments] = useState([])
  const [form, setForm] = useState(() => emptyForm(today))
  const [saving, setSaving] = useState(false)
  const [confirmingId, setConfirmingId] = useState(null)

  useEffect(() => {
    if (!businessId) return
    let active = true
    fetchWorkerPayments(businessId).then(({ data, error }) => {
      if (!active) return
      if (error) toast.error('No se pudieron cargar los pagos a personal')
      else setPayments(data || [])
    })
    return () => { active = false }
  }, [businessId])

  const summary = workerMonthSummary(payments, month)
  const names = workerNames(payments)

  const submit = async event => {
    event.preventDefault()
    const problem = workerPaymentError(form)
    if (problem) {
      toast.error(problem)
      return
    }
    const name = cleanWorkerName(form.worker_name)
    setSaving(true)
    const { data, error } = await addWorkerPayment(
      { worker_name: name, amount: Number(form.amount), paid_on: form.paid_on || today, note: form.note.trim() || null },
      businessId,
    )
    setSaving(false)
    if (error) {
      toast.error(`No se pudo registrar el pago: ${error.message}`)
      return
    }
    setPayments(prev => [data[0], ...prev])
    setForm(emptyForm(today))
    toast.success(`Pago a ${name} registrado`)
  }

  const remove = async id => {
    const { error } = await deleteWorkerPayment(id)
    if (error) {
      toast.error('No se pudo eliminar el pago')
      return
    }
    setPayments(prev => prev.filter(payment => payment.id !== id))
    setConfirmingId(null)
    toast.success('Pago eliminado')
  }

  return (
    <div className='space-y-4 rounded-2xl bg-white p-5 shadow-soft'>
      <p className='text-xs font-semibold uppercase tracking-wide text-gray-400'>👷 Pagos a personal en {monthName(month)}</p>

      <div className='grid grid-cols-2 gap-3'>
        <div className='rounded-xl bg-rose-50 p-3'>
          <p className='text-xs font-semibold text-rose-700'>Pagado a personal</p>
          <p className='text-2xl font-bold tabular-nums text-rose-800'>{money(summary.total)}</p>
        </div>
        <div className='rounded-xl bg-emerald-50 p-3'>
          <p className='text-xs font-semibold text-emerald-700'>
            Te queda
            <InfoTip label='Te queda' text='El dinero que entró este mes (sin la comisión de tarjeta) menos lo que pagó a personal.' />
          </p>
          <p className='text-2xl font-bold tabular-nums text-emerald-800'>{money(cashIn - summary.total)}</p>
        </div>
      </div>

      <form onSubmit={submit} className='grid grid-cols-2 gap-2 sm:grid-cols-[1.4fr_1fr_1fr_1.6fr_auto]'>
        <input
          aria-label='Nombre'
          placeholder='Nombre'
          list='worker-names'
          value={form.worker_name}
          onChange={event => setForm({ ...form, worker_name: event.target.value })}
          className={INPUT}
        />
        <datalist id='worker-names'>
          {names.map(name => <option key={name} value={name} />)}
        </datalist>
        <input
          aria-label='Monto'
          placeholder='Monto C$'
          type='number'
          min='0'
          step='0.01'
          inputMode='decimal'
          value={form.amount}
          onChange={event => setForm({ ...form, amount: event.target.value })}
          className={INPUT}
        />
        <input aria-label='Fecha' type='date' value={form.paid_on} onChange={event => setForm({ ...form, paid_on: event.target.value })} className={INPUT} />
        <input aria-label='Nota' placeholder='Nota (opcional)' value={form.note} onChange={event => setForm({ ...form, note: event.target.value })} className={INPUT} />
        <button type='submit' disabled={saving} className='col-span-2 rounded-xl bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-60 sm:col-span-1'>
          {saving ? 'Guardando…' : 'Registrar pago'}
        </button>
      </form>

      {summary.workers.length > 0 && (
        <div className='space-y-1 border-t border-gray-100 pt-3 text-sm'>
          {summary.workers.map(worker => (
            <div key={worker.name} className='flex justify-between gap-3'>
              <span className='font-medium text-gray-800'>{worker.name}</span>
              <span className='tabular-nums text-gray-600'>{`${money(worker.amount)} · ${worker.count} ${worker.count === 1 ? 'pago' : 'pagos'}`}</span>
            </div>
          ))}
        </div>
      )}

      {summary.payments.length === 0 ? (
        <p className='text-sm text-gray-500'>Todavía no hay pagos a personal en {monthName(month)}.</p>
      ) : (
        <ul className='divide-y divide-gray-100 border-t border-gray-100 text-sm'>
          {summary.payments.map(payment => {
            const name = cleanWorkerName(payment.worker_name)
            const day = shortDay(String(payment.paid_on))
            return (
              <li key={payment.id} className='flex items-center justify-between gap-3 py-2'>
                <div className='min-w-0'>
                  <p className='font-medium text-gray-800'>{`${name} · ${money(payment.amount)}`}</p>
                  <p className='truncate text-xs text-gray-500'>{[day, payment.note].filter(Boolean).join(' · ')}</p>
                </div>
                {confirmingId === payment.id ? (
                  <div className='flex shrink-0 gap-1'>
                    <button type='button' onClick={() => remove(payment.id)} className='rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700'>Sí, eliminar</button>
                    <button type='button' onClick={() => setConfirmingId(null)} className='rounded-lg px-2.5 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-100'>Cancelar</button>
                  </div>
                ) : (
                  <button
                    type='button'
                    aria-label={`Eliminar pago a ${name} del ${day}`}
                    onClick={() => setConfirmingId(payment.id)}
                    className='flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-red-600'
                  >✕</button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
