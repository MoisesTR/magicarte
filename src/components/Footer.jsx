import { Link } from 'react-router-dom'
import { FACEBOOK_URL, INSTAGRAM_URL, MAGIC_ARTE } from '../utils/constants'
import { FacebookIcon, InstagramIcon } from './SocialIcons'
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
              href={INSTAGRAM_URL}
              target='_blank'
              rel='noopener noreferrer'
              className='text-gray-400 hover:text-[#51c879] transition-colors duration-200'
            >
              <InstagramIcon className='w-6 h-6' />
            </a>
            
            <a
              aria-label='Facebook'
              href={FACEBOOK_URL}
              target='_blank'
              rel='noopener noreferrer'
              className='text-gray-400 hover:text-[#50bfe6] transition-colors duration-200'
            >
              <FacebookIcon className='w-6 h-6' />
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
