import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { combineMachineGoals, monthRange, parseStoredMachineSelection } from '../src/utils/machineGoals.js'

const business = (id, name) => ({ businesses: { id, name, slug: name.toLowerCase() } })
const p2s = { id: 'p2s', name: 'P2S', monthly_amount: '9156.08', cycle_day: 4, business_machine_links: [business(1, 'Magic Arte')] }
const omni = { id: 'omni', name: 'Omni', monthly_amount: 7000.1, cycle_day: 4, business_machine_links: [business(1, 'Magic Arte'), business(3, 'Ema')] }
const laser = { id: 'laser', name: 'Láser', monthly_amount: 3000, cycle_day: 15, business_machine_links: [business(2, 'Joyería')] }

test('selected machines combine into one goal with summed amounts and shared businesses', () => {
  const goal = combineMachineGoals([p2s, omni, laser], ['omni', 'p2s'])
  assert.deepEqual(goal.machines.map(m => m.id), ['p2s', 'omni'])
  assert.equal(goal.target, 16156.18)
  assert.equal('cycleDay' in goal, false)
  assert.deepEqual(goal.businesses.map(b => b.id), [1, 3])
})

test('machines with different cut days still combine into one monthly goal', () => {
  const goal = combineMachineGoals([p2s, laser], ['laser', 'p2s'])
  assert.equal('mixedCycleDays' in goal, false)
  assert.equal(goal.target, 12156.08)
})

test('the goal period is the calendar month, shifted by whole months', () => {
  assert.deepEqual(monthRange(0, '2026-12-10'), { month: '2026-12', start: '2026-12-01', end: '2026-12-31' })
  assert.deepEqual(monthRange(-1, '2026-12-10'), { month: '2026-11', start: '2026-11-01', end: '2026-11-30' })
  assert.deepEqual(monthRange(-12, '2026-03-31'), { month: '2025-03', start: '2025-03-01', end: '2025-03-31' })
  assert.deepEqual(monthRange(-1, '2028-03-15'), { month: '2028-02', start: '2028-02-01', end: '2028-02-29' })
})

test('the machine goal card speaks in months and no longer asks for a cut day', async () => {
  const source = await readFile(new URL('../src/components/MachineGoals.jsx', import.meta.url), 'utf8')
  assert.match(source, /Meta del mes/)
  assert.match(source, /Neto en el mes/)
  assert.match(source, /monthRange\(monthOffset, today\)/)
  assert.doesNotMatch(source, /ciclo|Ciclo|Día de corte|cycleRange|mixedCycleDays/)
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
