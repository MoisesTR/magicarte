import test from 'node:test'
import assert from 'node:assert/strict'
import { contactTelUrl, contactWhatsAppUrl, localPhoneDisplay } from '../src/utils/contactPhone.js'

test('the business number is shown the way Nicaraguans write it', () => {
  assert.equal(localPhoneDisplay(), '8779-5222')
  assert.equal(localPhoneDisplay('505 8779 5222'), '8779-5222')
  assert.equal(localPhoneDisplay('87795222'), '8779-5222')
})

test('contact links open WhatsApp with a greeting and dial the international number', () => {
  assert.equal(contactWhatsAppUrl('Hola!'), 'https://wa.me/50587795222?text=Hola!')
  assert.match(contactWhatsAppUrl(), /^https:\/\/wa\.me\/50587795222\?text=.+MagicArte/)
  assert.equal(contactTelUrl(), 'tel:+50587795222')
})
