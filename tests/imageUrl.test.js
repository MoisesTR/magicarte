import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { IMAGE_QUALITIES, IMAGE_WIDTHS, imageUrlFor } from '../src/utils/imageUrl.js'

const SUPABASE = 'https://example.supabase.co'
const prod = { supabaseUrl: SUPABASE, optimize: true }
const original = path => `${SUPABASE}/storage/v1/object/public/images/${path}`

test('sized images go through the Vercel optimizer, so Supabase serves each photo once', () => {
  const url = imageUrlFor('products/a b.JPG', { width: 640 }, prod)
  assert.equal(url, `/_vercel/image?url=${encodeURIComponent(original('products/a b.JPG'))}&w=640&q=75`)
})

test('a width is rounded up to the next size the optimizer allows, and quality to an allowed one', () => {
  assert.match(imageUrlFor('x.jpg', { width: 300 }, prod), /&w=384&q=75$/)
  assert.match(imageUrlFor('x.jpg', { width: 200, quality: 60 }, prod), /&w=256&q=60$/)
  assert.match(imageUrlFor('x.jpg', { width: 5000, quality: 90 }, prod), /&w=1920&q=75$/)
})

test('without a width, or while developing locally, the original file is used', () => {
  assert.equal(imageUrlFor('x.jpg', {}, prod), original('x.jpg'))
  assert.equal(imageUrlFor('x.jpg', { width: 640 }, { supabaseUrl: SUPABASE, optimize: false }), original('x.jpg'))
})

test('a missing image shows the placeholder', () => {
  assert.match(imageUrlFor(null, { width: 640 }, prod), /^data:image\/svg\+xml,/)
})

test('vercel.json allows exactly the sizes and qualities the app asks for, only from this Supabase bucket', async () => {
  const { images } = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'))
  assert.deepEqual(images.sizes, IMAGE_WIDTHS)
  assert.deepEqual(images.qualities, IMAGE_QUALITIES)
  assert.deepEqual(images.remotePatterns, [{ protocol: 'https', hostname: 'nfdqkkvhudcmcgqupgsj.supabase.co', pathname: '^/storage/v1/object/public/images/.*$' }])
  assert.ok(images.minimumCacheTTL >= 2592000, 'cached at least 30 days')
})

test('the storefront asks for small images in cards and medium ones in the product gallery', async () => {
  const card = await readFile(new URL('../src/components/ProductCard.jsx', import.meta.url), 'utf8')
  assert.match(card, /src=\{getImageUrl\(product\.image_url, \{ width: 640 \}\)\}/)
  assert.match(card, /fallbackSrc=\{getImageUrl\(product\.image_url\)\}/)
  const detail = await readFile(new URL('../src/pages/ProductDetail.jsx', import.meta.url), 'utf8')
  assert.match(detail, /images=\{allImages\.map\(image => getImageUrl\(image, \{ width: 1080 \}\)\)\}/)
  assert.match(detail, /src=\{getImageUrl\(relatedProduct\.image_url, \{ width: 640 \}\)\}/)
  const admin = await readFile(new URL('../src/pages/Admin.jsx', import.meta.url), 'utf8')
  assert.match(admin, /src=\{getImageUrl\(product\.image_url, \{ width: 384 \}\)\}/)
})

test('the full-screen view shows the full-size copy of the photo on screen, so a copied photo is sendable', async () => {
  const { fullSizeSrc } = await import('../src/utils/storefrontGallery.js')
  const images = ['a-1080', 'b-1080']
  const full = ['a-1920', 'b-1920']
  assert.equal(fullSizeSrc('b-1080', images, full), 'b-1920')
  assert.equal(fullSizeSrc('a-1080', images, []), 'a-1080', 'no full list keeps the shown photo')
  assert.equal(fullSizeSrc('clip.mp4', images, full), 'clip.mp4')
  const gallery = await readFile(new URL('../src/components/StorefrontProductGallery.jsx', import.meta.url), 'utf8')
  assert.match(gallery, /src=\{fullSizeSrc\(item\?\.src, images, fullImages\)\}/)
  const detail = await readFile(new URL('../src/pages/ProductDetail.jsx', import.meta.url), 'utf8')
  assert.match(detail, /fullImages=\{allImages\.map\(image => getImageUrl\(image, \{ width: 1920 \}\)\)\}/)
})
