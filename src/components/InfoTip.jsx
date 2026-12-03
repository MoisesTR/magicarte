import { useId, useState } from 'react'

/** A small ⓘ that opens a one-line explanation on tap (works on phones, unlike hover tooltips). */
export default function InfoTip({ label, text }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <>
      <button
        type='button'
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        aria-controls={id}
        aria-label={`Qué significa: ${label}`}
        className={`ml-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full border text-[11px] font-bold normal-case align-middle transition-colors ${open ? 'border-[#51c879] bg-[#51c879] text-white' : 'border-gray-300 text-gray-400 hover:border-gray-400 hover:text-gray-600'}`}
      >
        i
      </button>
      {open && (
        <span id={id} role='note' className='mt-2 block rounded-lg bg-gray-50 px-3 py-2 text-xs font-normal normal-case tracking-normal text-gray-600'>
          {text}
        </span>
      )}
    </>
  )
}
