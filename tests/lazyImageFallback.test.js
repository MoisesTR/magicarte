import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { transform } from 'esbuild'

const require = createRequire(import.meta.url)

async function lazyImage(props) {
  const source = await readFile(new URL('../src/components/LazyImage.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  const states = []
  let cursor = 0
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(name => name === 'react'
    ? { useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = value }] } }
    : require(name), module, module.exports)
  const render = () => { cursor = 0; return module.exports.default(props) }
  const img = tree => {
    if (!tree || typeof tree !== 'object') return null
    if (Array.isArray(tree)) return tree.map(img).find(Boolean)
    return tree.type === 'img' ? tree : img(tree.props?.children)
  }
  return { img: () => img(render()) }
}

test('an image the optimizer cannot serve falls back to the original once', async () => {
  const view = await lazyImage({ src: '/_vercel/image?x', fallbackSrc: 'original.jpg', alt: 'Taza' })
  assert.equal(view.img().props.src, '/_vercel/image?x')
  view.img().props.onError()
  assert.equal(view.img().props.src, 'original.jpg')
  view.img().props.onError()
  assert.equal(view.img().props.src, 'original.jpg', 'no loop when the original fails too')
})
