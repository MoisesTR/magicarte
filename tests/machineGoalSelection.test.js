import test from 'node:test'
import assert from 'node:assert/strict'
import { combineMachineGoals, parseStoredMachineSelection } from '../src/utils/machineGoals.js'

const business = (id, name) => ({ businesses: { id, name, slug: name.toLowerCase() } })
const p2s = { id: 'p2s', name: 'P2S', monthly_amount: '9156.08', cycle_day: 4, business_machine_links: [business(1, 'Magic Arte')] }
const omni = { id: 'omni', name: 'Omni', monthly_amount: 7000.1, cycle_day: 4, business_machine_links: [business(1, 'Magic Arte'), business(3, 'Ema')] }
const laser = { id: 'laser', name: 'Láser', monthly_amount: 3000, cycle_day: 15, business_machine_links: [business(2, 'Joyería')] }

test('selected machines combine into one goal with summed amounts and shared businesses', () => {
  const goal = combineMachineGoals([p2s, omni, laser], ['omni', 'p2s'])
  assert.deepEqual(goal.machines.map(m => m.id), ['p2s', 'omni'])
  assert.equal(goal.target, 16156.18)
  assert.equal(goal.cycleDay, 4)
  assert.equal(goal.mixedCycleDays, false)
  assert.deepEqual(goal.businesses.map(b => b.id), [1, 3])
})

test('different cut days use the first machine cut day and flag the mismatch', () => {
  const goal = combineMachineGoals([p2s, laser], ['laser', 'p2s'])
  assert.equal(goal.cycleDay, 4)
  assert.equal(goal.mixedCycleDays, true)
  assert.equal(goal.target, 12156.08)
})

test('no valid selection yields no goal', () => {
  assert.equal(combineMachineGoals([p2s], []), null)
  assert.equal(combineMachineGoals([p2s], ['gone']), null)
  assert.equal(combineMachineGoals([], ['p2s']), null)
})

test('stored selection accepts the new list and the previous single id', () => {
  const ids = ['p2s', 'omni']
  assert.deepEqual(parseStoredMachineSelection('["omni","gone","p2s"]', ids), ['omni', 'p2s'])
  assert.deepEqual(parseStoredMachineSelection('p2s', ids), ['p2s'])
  assert.deepEqual(parseStoredMachineSelection('gone', ids), [])
  assert.deepEqual(parseStoredMachineSelection(null, ids), [])
  assert.deepEqual(parseStoredMachineSelection('{"bad":true}', ids), [])
  assert.deepEqual(parseStoredMachineSelection('["p2s","p2s"]', ids), ['p2s'])
})
