import WhatsAppIcon from './WhatsAppIcon'
import { FacebookIcon, InstagramIcon } from './SocialIcons'
import { FACEBOOK_URL, INSTAGRAM_URL } from '../utils/constants'
import { contactTelUrl, contactWhatsAppUrl, localPhoneDisplay } from '../utils/contactPhone'

const socialLinkClass = 'flex h-7 w-7 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white'

/** Always-visible strip with the business number in plain text and the social links. */
export default function ContactBar() {
  return (
    <div className='bg-gray-900 text-white' style={{ height: 'var(--contact-bar-height)' }}>
      <div className='container mx-auto flex h-full items-center justify-between gap-3 px-4 sm:px-6'>
        <a href={contactTelUrl()} className='flex min-w-0 items-center gap-2 text-sm hover:text-[#51c879]'>
          <svg className='h-4 w-4 shrink-0 text-[#51c879]' fill='none' stroke='currentColor' strokeWidth={2} viewBox='0 0 24 24' aria-hidden='true'>
            <path strokeLinecap='round' strokeLinejoin='round' d='M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z' />
          </svg>
          <span className='truncate'>
            <span className='hidden text-white/70 sm:inline'>Teléfono y WhatsApp: </span>
            <span className='text-white/70 sm:hidden'>Tel./WhatsApp: </span>
            <span className='font-bold tracking-wide'>{localPhoneDisplay()}</span>
          </span>
        </a>
        <div className='flex shrink-0 items-center gap-1'>
          <a href={contactWhatsAppUrl()} target='_blank' rel='noopener noreferrer' aria-label='WhatsApp' className={socialLinkClass}>
            <WhatsAppIcon className='h-4 w-4' />
          </a>
          <a href={INSTAGRAM_URL} target='_blank' rel='noopener noreferrer' aria-label='Instagram' className={socialLinkClass}>
            <InstagramIcon className='h-4 w-4' />
          </a>
          <a href={FACEBOOK_URL} target='_blank' rel='noopener noreferrer' aria-label='Facebook' className={socialLinkClass}>
            <FacebookIcon className='h-4 w-4' />
          </a>
        </div>
      </div>
    </div>
  )
}
