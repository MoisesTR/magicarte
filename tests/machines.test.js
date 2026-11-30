import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

async function machinesWithClient(client, uuid = 'machine-uuid') {
  const source = (await readFile(new URL('../src/data/machines.js', import.meta.url), 'utf8'))
    .replace(/^import .*supabaseClient.*$/m, '')
    .replaceAll('export ', '')
  return new Function('supabase', 'crypto', `${source}; return { createMachine }`)(client, { randomUUID: () => uuid })
}

function mockClient(results = []) {
  const requests = []
  return { requests, from(table) {
    const request = { table }
    requests.push(request)
    const query = {
      select(columns = '*') { request.select = columns; return this },
      insert(value) { request.insert = value; return this },
      single() { request.single = true; return this },
      then(resolve, reject) {
        return Promise.resolve(results[requests.indexOf(request)] ?? { data: null, error: null }).then(resolve, reject)
      },
    }
    return query
  } }
}

test('creating a machine never asks to read the row back before its business links exist', async () => {
  // RLS only lets a user read a machine through its links, so INSERT … RETURNING
  // fails with "new row violates row-level security policy" on the first insert.
  const client = mockClient()
  const { createMachine } = await machinesWithClient(client)
  const result = await createMachine({ name: 'P2S', monthly_amount: 5000 }, [1, 3])

  assert.deepEqual(result, { data: { id: 'machine-uuid' }, error: null })
  const [machineInsert, linkInsert] = client.requests
  assert.equal(machineInsert.table, 'business_machines')
  assert.equal(machineInsert.select, undefined)
  assert.equal(machineInsert.single, undefined)
  assert.deepEqual(machineInsert.insert, [{ id: 'machine-uuid', name: 'P2S', monthly_amount: 5000, business_id: 1 }])
  assert.equal(linkInsert.table, 'business_machine_links')
  assert.deepEqual(linkInsert.insert, [
    { machine_id: 'machine-uuid', business_id: 1 },
    { machine_id: 'machine-uuid', business_id: 3 },
  ])
})

test('a failed machine insert stops before creating links', async () => {
  const error = { message: 'boom' }
  const client = mockClient([{ data: null, error }])
  const { createMachine } = await machinesWithClient(client)
  assert.deepEqual(await createMachine({ name: 'P2S' }, [1]), { data: null, error })
  assert.equal(client.requests.length, 1)
})

test('a failed link insert is reported', async () => {
  const error = { message: 'link failed' }
  const client = mockClient([{ data: null, error: null }, { data: null, error }])
  const { createMachine } = await machinesWithClient(client)
  assert.deepEqual(await createMachine({ name: 'P2S' }, [1]), { data: { id: 'machine-uuid' }, error })
})
