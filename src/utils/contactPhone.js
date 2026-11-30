import { CONTACT_PHONE } from './constants.js'

const DEFAULT_GREETING = 'Hola! Me gustaría más información sobre MagicArte.'

/** Local 8-digit display (e.g. 8779-5222) from a number with or without the 505 prefix. */
export function localPhoneDisplay(phone = CONTACT_PHONE) {
  const local = String(phone).replace(/\D/g, '').replace(/^505(?=\d{8}$)/, '')
  return local.length === 8 ? `${local.slice(0, 4)}-${local.slice(4)}` : local
}

/** WhatsApp chat link with a prefilled greeting. */
export function contactWhatsAppUrl(message = DEFAULT_GREETING, phone = CONTACT_PHONE) {
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
}

/** Phone dial link in international format. */
export function contactTelUrl(phone = CONTACT_PHONE) {
  return `tel:+${phone}`
}
