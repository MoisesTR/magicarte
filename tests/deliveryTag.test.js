import test from 'node:test'
import assert from 'node:assert/strict'
import { deliveryGroups, deliveryTag, pickupPointOf } from '../src/utils/deliveryTag.js'

test('a Managua delivery shows its address and fee', () => {
  const tag = deliveryTag({ delivery_method: 'delivery', delivery_address: ' Barrio Ejemplo, casa 5 ', delivery_fee: 100 })
  assert.deepEqual(tag, { key: 'delivery', icon: '🛵', text: 'Delivery · Barrio Ejemplo, casa 5', fee: 100, pending: false })
})

test('a delivery without an address still needs to be confirmed', () => {
  const tag = deliveryTag({ delivery_method: 'delivery', delivery_address: '', delivery_fee: 0 })
  assert.equal(tag.key, 'pending')
  assert.equal(tag.text, 'Delivery · falta dirección')
  assert.equal(tag.pending, true)
})

test('a CargoTrans shipment is its own kind', () => {
  const tag = deliveryTag({ delivery_method: 'delivery', delivery_address: 'Cargo Trans a Estelí' })
  assert.equal(tag.key, 'shipping')
  assert.equal(tag.text, 'CargoTrans · Cargo Trans a Estelí')
})

test('a pickup names the agreed point', () => {
  assert.equal(deliveryTag({ delivery_method: 'pickup', delivery_address: 'retira en el puente el eden' }).text, 'Retira · Puente El Edén')
  assert.equal(deliveryTag({ delivery_method: 'pickup', delivery_address: 'Campo Bruce' }).key, 'pickup:Campo Bruce')
})

test('a pickup without a named point is a store pickup, not an undecided delivery', () => {
  const tag = deliveryTag({ delivery_method: 'pickup', delivery_address: null })
  assert.deepEqual(tag, { key: 'pickup:Tienda', icon: '📍', text: 'Retira · Tienda', fee: 0, pending: false })
  const written = deliveryTag({ delivery_method: 'pickup', delivery_address: ' Local de ejemplo ' })
  assert.deepEqual(written, { key: 'pickup:Tienda', icon: '📍', text: 'Retira · Tienda · Local de ejemplo', fee: 0, pending: false })
})

test('pickup points are recognized from free text', () => {
  assert.equal(pickupPointOf('Edén'), 'Puente El Edén')
  assert.equal(pickupPointOf('donde sea'), null)
})

test('groups count orders per delivery kind, with undecided ones last', () => {
  const groups = deliveryGroups([
    { delivery_method: 'pickup', delivery_address: '' },
    { delivery_method: 'delivery', delivery_address: 'Bolonia', delivery_fee: 100 },
    { delivery_method: 'pickup', delivery_address: 'Puente El Edén' },
    { delivery_method: 'delivery', delivery_address: 'Altamira' },
    { delivery_method: 'pickup', delivery_address: 'Campo Bruce' },
    { delivery_method: 'delivery', delivery_address: '' },
  ])
  assert.deepEqual(groups, [
    { key: 'delivery', icon: '🛵', label: 'Delivery', count: 2 },
    { key: 'pickup:Campo Bruce', icon: '📍', label: 'Campo Bruce', count: 1 },
    { key: 'pickup:Puente El Edén', icon: '📍', label: 'Puente El Edén', count: 1 },
    { key: 'pickup:Tienda', icon: '📍', label: 'Tienda', count: 1 },
    { key: 'pending', icon: '❓', label: 'Por confirmar', count: 1 },
  ])
})

test('no orders means no groups', () => {
  assert.deepEqual(deliveryGroups([]), [])
})
