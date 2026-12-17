import { useState } from 'react'

/** Fades in once loaded; an image the optimizer cannot serve falls back to `fallbackSrc` once. */
function LazyImage({ src, fallbackSrc, alt, className = '', ...props }) {
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)

  return (
    <div className='relative w-full h-full'>
      {!loaded && (
        <div className='absolute inset-0 flex items-center justify-center bg-gray-50'>
          <svg
            className='h-8 w-8 animate-spin text-[#51c879]'
            xmlns='http://www.w3.org/2000/svg'
            fill='none'
            viewBox='0 0 24 24'
          >
            <circle
              className='opacity-25'
              cx='12'
              cy='12'
              r='10'
              stroke='currentColor'
              strokeWidth='4'
            ></circle>
            <path
              className='opacity-75'
              fill='currentColor'
              d='M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z'
            ></path>
          </svg>
        </div>
      )}

      <img
        src={failed && fallbackSrc ? fallbackSrc : src}
        alt={alt}
        loading='lazy'
        onError={() => setFailed(true)}
        className={`${className} ${loaded ? 'opacity-100' : 'opacity-0'} transition-opacity duration-500`}
        onLoad={() => setLoaded(true)}
        {...props}
      />
    </div>
  )
}

export default LazyImage
