import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPieces, namesFromDescription, productionProgress, rebuildPieces } from '../src/utils/productionChecklist.js'
import { summarizePiecesToProduce } from '../src/utils/productionPieces.js'

test('a listed description after a colon gives one name per piece', () => {
  assert.deepEqual(
    namesFromDescription('Lista final: Pikachu, Squirtle, Charmander (sin pokébola), Gengar.', 4),
    ['Pikachu', 'Squirtle', 'Charmander (sin pokébola)', 'Gengar'],
  )
})

test('names joined with "y" are split, and their notes kept', () => {
  assert.deepEqual(
    namesFromDescription('Mascotas con gorrito: Max (perro), Kira (gata negra) y Toby (gato).', 3),
    ['Max (perro)', 'Kira (gata negra)', 'Toby (gato)'],
  )
  assert.deepEqual(namesFromDescription('Naruto y Sasuke (Naruto), Goku (Dragon Ball).', 3), ['Naruto', 'Sasuke (Naruto)', 'Goku (Dragon Ball)'])
})

test('sentences in lowercase after the names are ignored', () => {
  assert.deepEqual(namesFromDescription('Lola y Bruno, cada uno con su gorrito navideño 🎄', 2), ['Lola', 'Bruno'])
})

test('only the first sentence after the colon is read', () => {
  assert.deepEqual(namesFromDescription('Con foto y gorrito. Nombres: Nala, Simba, Coco. Diseño pendiente.', 3), ['Nala', 'Simba', 'Coco'])
})

test('a description that does not list exactly as many names as pieces gives none', () => {
  assert.deepEqual(namesFromDescription('Tres adornos con foto. Uno con ella, se llama Nala. Otro con Coco', 3), [])
  assert.deepEqual(namesFromDescription('6 adornitos de 5 cm; foto de cada mascota; nombre de cada una', 6), [])
  assert.deepEqual(namesFromDescription(null, 2), [])
})

test('pieces come from each item quantity, named from the description when it lists them', () => {
  const pieces = buildPieces({
    order_items: [
      { product_id: 'p1', product_name: 'Adornos con gorrito Navideño', quantity: 3, product_description: 'Mascotas: Max, Kira y Toby.' },
      { product_id: 'p2', product_name: 'Esfera de anime', quantity: 1, units_per_presentation: 3, product_description: 'Naruto y Sasuke, Goku.' },
    ],
  })
  assert.deepEqual(pieces.map(piece => piece.label), ['Max', 'Kira', 'Toby', 'Naruto', 'Sasuke', 'Goku'])
  assert.deepEqual(pieces.map(piece => piece.position), [0, 1, 2, 3, 4, 5])
  assert.equal(pieces[3].product_id, 'p2')
  assert.equal(pieces[3].product_name, 'Esfera de anime')
})

test('unnamed pieces are numbered, and a single piece takes the product name', () => {
  const pieces = buildPieces({
    order_items: [
      { product_name: 'Imagen religiosa', quantity: 3, product_description: null },
      { product_name: 'Esfera con foto', quantity: 1, product_description: 'Con gorrito, para la perrita Nala.' },
    ],
  })
  assert.deepEqual(pieces.map(piece => piece.label), ['Imagen religiosa · 1 de 3', 'Imagen religiosa · 2 de 3', 'Imagen religiosa · 3 de 3', 'Esfera con foto'])
})

test('progress counts finished pieces, or the pieces to make when no list exists yet', () => {
  const order = { order_items: [{ product_name: 'Esfera', quantity: 4 }] }
  assert.deepEqual(productionProgress(order), { done: 0, total: 4, started: false })
  assert.deepEqual(productionProgress({ ...order, order_production_pieces: [{ done: true }, { done: false }, { done: true }, { done: false }] }), { done: 2, total: 4, started: true })
})

test('rebuilding a list keeps what was already marked done with the same name', () => {
  const order = { order_items: [{ product_name: 'Esfera', quantity: 3, product_description: 'Nombres: Nala, Simba, Coco.' }] }
  const rebuilt = rebuildPieces(order, [{ label: 'Simba', done: true, done_at: '2026-12-06T10:00:00Z' }])
  assert.deepEqual(rebuilt.map(piece => [piece.label, piece.done]), [['Nala', false], ['Simba', true], ['Coco', false]])
  assert.equal(rebuilt[1].done_at, '2026-12-06T10:00:00Z')
})

test('pieces already made no longer count as pieces to produce', () => {
  const summary = summarizePiecesToProduce([
    {
      id: 'o1', order_number: 1, status: 'in_progress',
      order_items: [{ product_id: 'p1', product_name: 'Esfera', quantity: 4 }],
      order_production_pieces: [
        { product_id: 'p1', product_name: 'Esfera', done: true },
        { product_id: 'p1', product_name: 'Esfera', done: true },
        { product_id: 'p1', product_name: 'Esfera', done: false },
      ],
    },
    {
      id: 'o2', order_number: 2, status: 'confirmed',
      order_items: [{ product_id: 'p1', product_name: 'Esfera', quantity: 2 }],
      order_production_pieces: [{ product_id: 'p1', product_name: 'Esfera', done: true }, { product_id: 'p1', product_name: 'Esfera', done: true }],
    },
  ])
  assert.equal(summary.totalPieces, 2)
  assert.equal(summary.rows[0].pieces, 2)
  assert.deepEqual(summary.rows[0].orderNumbers, [1])
  assert.equal(summary.orderCount, 1)
})
