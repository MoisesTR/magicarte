import { imageUrlFor } from './imageUrl'

/** Public URL of a stored product image or video; pass a width for a resized, cached image. */
export function getImageUrl(productImage, options = {}) {
  return imageUrlFor(productImage, options, { supabaseUrl: import.meta.env.VITE_SUPABASE_URL, optimize: import.meta.env.PROD })
}
