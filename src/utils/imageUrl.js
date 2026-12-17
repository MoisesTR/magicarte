// Product photos live in Supabase Storage, whose Free plan has a small monthly
// egress quota and no resizing. Sized images go through Vercel's image
// optimizer instead: it fetches each original from Supabase once, then serves
// a cached, resized WebP to every visitor.

/** Widths and qualities vercel.json allows; the optimizer rejects any other. */
export const IMAGE_WIDTHS = [256, 384, 640, 1080, 1920]
export const IMAGE_QUALITIES = [60, 75]

const PLACEHOLDER = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500" viewBox="0 0 500 500">
      <defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#51c879" stop-opacity="0.15"/>
        <stop offset="100%" stop-color="#50bfe6" stop-opacity="0.15"/>
      </linearGradient></defs>
      <rect width="500" height="500" fill="url(#g)"/>
      <text x="250" y="230" text-anchor="middle" font-family="sans-serif" font-size="48" fill="#51c879" opacity="0.6">🎨</text>
      <text x="250" y="290" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#9ca3af">Imagen no disponible</text>
    </svg>`,
)}`

const allowedWidth = width => IMAGE_WIDTHS.find(size => size >= width) ?? IMAGE_WIDTHS.at(-1)
const allowedQuality = quality => (IMAGE_QUALITIES.includes(quality) ? quality : 75)

/** URL of a stored image; `optimize` is off in local development, where no optimizer runs. */
export function imageUrlFor(path, { width, quality } = {}, { supabaseUrl, optimize }) {
  if (!path) return PLACEHOLDER
  const original = `${supabaseUrl}/storage/v1/object/public/images/${path}`
  if (!width || !optimize) return original
  return `/_vercel/image?url=${encodeURIComponent(original)}&w=${allowedWidth(width)}&q=${allowedQuality(quality ?? 75)}`
}
