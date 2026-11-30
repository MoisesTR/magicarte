import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as contact from '../src/utils/contactPhone.js'
import { FACEBOOK_URL, INSTAGRAM_URL } from '../src/utils/constants.js'

async function renderContactBar() {
  const source = (await readFile(new URL('../src/components/ContactBar.jsx', import.meta.url), 'utf8'))
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\n/gm, '')
    .replace('export default function ContactBar', 'function ContactBar')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'transform', format: 'cjs' })
  const icon = name => () => React.createElement('i', { 'data-icon': name })
  const deps = { ...contact, FACEBOOK_URL, INSTAGRAM_URL, WhatsAppIcon: icon('whatsapp'), InstagramIcon: icon('instagram'), FacebookIcon: icon('facebook') }
  const ContactBar = new Function('React', 'deps', `const { ${Object.keys(deps).join(', ')} } = deps; ${code}; return ContactBar`)(React, deps)
  return renderToStaticMarkup(React.createElement(ContactBar))
}

test('the contact bar shows the business number as readable text that dials it', async () => {
  const html = await renderContactBar()
  assert.match(html, /8779-5222/)
  assert.match(html, /href="tel:\+50587795222"/)
})

test('the contact bar links WhatsApp, Instagram and Facebook', async () => {
  const html = await renderContactBar()
  assert.match(html, /href="https:\/\/wa\.me\/50587795222\?text=/)
  assert.ok(html.includes(`href="${INSTAGRAM_URL}"`))
  assert.ok(html.includes(`href="${FACEBOOK_URL}"`))
  assert.match(html, /aria-label="WhatsApp"/)
  assert.match(html, /aria-label="Instagram"/)
  assert.match(html, /aria-label="Facebook"/)
})
