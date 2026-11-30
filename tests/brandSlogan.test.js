import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { SLOGAN } from '../src/utils/constants.js'

const publicFiles = [
  'index.html',
  'src/components/Header.jsx',
  'src/components/Footer.jsx',
  'src/pages/About.jsx',
  'src/pages/FAQ.jsx',
  'src/pages/ShippingPolicy.jsx',
]

test('the brand slogan covers everything the workshop makes', () => {
  assert.equal(SLOGAN, 'Lo que imaginas, lo creamos')
})

test('no public page still limits the brand to woodwork', async () => {
  for (const file of publicFiles) {
    const source = await readFile(new URL(`../${file}`, import.meta.url), 'utf8')
    assert.doesNotMatch(source, /Artesanía en Madera|Regalos Personalizados en Madera/i, file)
  }
})

test('header and footer show the shared slogan', async () => {
  for (const file of ['src/components/Header.jsx', 'src/components/Footer.jsx']) {
    const source = await readFile(new URL(`../${file}`, import.meta.url), 'utf8')
    assert.match(source, /\{SLOGAN\}/, file)
  }
})
