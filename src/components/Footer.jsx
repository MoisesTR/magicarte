import { Link } from 'react-router-dom'
import { MAGIC_ARTE } from '../utils/constants'
import { contactTelUrl, contactWhatsAppUrl, localPhoneDisplay } from '../utils/contactPhone'
import WhatsAppIcon from './WhatsAppIcon'
export default function Footer() {
  return (
    <footer className='bg-gradient-to-r from-gray-800 via-gray-900 to-gray-800 py-8'>
      <div className='container mx-auto px-6 text-center'>
        <div className='mb-6'>
          <h3 className='text-xl font-bold mb-2'>
            <span className='text-[#51c879]'>Magic</span><span className='text-[#50bfe6]'>Arte</span>
          </h3>
          <p className='text-gray-400 text-sm mb-4'>Artesanía en Madera</p>

          <a
            href={contactWhatsAppUrl()}
            target='_blank'
            rel='noopener noreferrer'
            className='mb-2 inline-flex items-center gap-3 rounded-full bg-[#25D366] px-6 py-3 text-white shadow-lg transition-opacity hover:opacity-90'
          >
            <WhatsAppIcon className='h-7 w-7' />
            <span className='text-left leading-tight'>
              <span className='block text-xs font-medium opacity-90'>Pedidos y consultas por WhatsApp</span>
              <span className='block text-xl font-bold tracking-wide'>{localPhoneDisplay()}</span>
            </span>
          </a>
          <p className='mb-5 text-sm text-gray-400'>
            ¿Prefiere llamar? <a href={contactTelUrl()} className='font-semibold text-white hover:text-[#51c879]'>{localPhoneDisplay()}</a>
          </p>

          {/* Social Media Links */}
          <div className='flex justify-center space-x-4 mb-4'>
            <a
              href={contactWhatsAppUrl()}
              target='_blank'
              rel='noopener noreferrer'
              aria-label='WhatsApp'
              className='text-gray-400 hover:text-[#25D366] transition-colors duration-200'
            >
              <WhatsAppIcon className='w-6 h-6' />
            </a>

            <a
              aria-label='Instagram'
              href='https://www.instagram.com/magicarte.ni/'
              target='_blank'
              rel='noopener noreferrer'
              className='text-gray-400 hover:text-[#51c879] transition-colors duration-200'
            >
              <svg className='w-6 h-6' fill='currentColor' viewBox='0 0 24 24'>
                <path d='M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z'/>
              </svg>
            </a>
            
            <a
              href='https://www.facebook.com/profile.php?id=61556667861230'
              target='_blank'
              rel='noopener noreferrer'
              className='text-gray-400 hover:text-[#50bfe6] transition-colors duration-200'
            >
              <svg className='w-6 h-6' fill='currentColor' viewBox='0 0 24 24'>
                <path d='M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z'/>
              </svg>
            </a>
          </div>
        </div>
        <div className='mb-3 flex flex-wrap justify-center gap-6'>
          <Link to='/acerca-de-nosotros' className='text-gray-400 hover:text-[#51c879] text-sm transition-colors'>
            Acerca de Nosotros
          </Link>
          <Link to='/politica-de-envio' className='text-gray-400 hover:text-[#51c879] text-sm transition-colors'>
            Políticas
          </Link>
          <Link to='/faq' className='text-gray-400 hover:text-[#51c879] text-sm transition-colors'>
            Preguntas Frecuentes
          </Link>
        </div>
        <p className='text-gray-400'>&copy; {new Date().getFullYear()} {MAGIC_ARTE}. Todos los derechos reservados.</p>
      </div>
    </footer>
  )
}
