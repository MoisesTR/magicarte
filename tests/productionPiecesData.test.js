import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

async function api() {
  const requests = []
  const client = { from(table) {
    const request = { table, filters: [] }; requests.push(request)
    return {
      update(fields) { request.update = fields; return this },
      select(columns) { request.columns = columns; return this },
      eq(...args) { request.filters.push(['eq', ...args]); return this },
      in(...args) { request.filters.push(['in', ...args]); return this },
      then(resolve, reject) { return Promise.resolve({ data: [], error: null }).then(resolve, reject) },
    }
  } }
  const source = (await readFile(new URL('../src/data/productionPieces.js', import.meta.url), 'utf8')).replace(/^import .*$/gm, '').replaceAll('export ', '')
  return { requests, ...new Function('supabase', 'TABLE', `${source}; return { markProductionPiecesDone }`)(client, { ORDER_PRODUCTION_PIECES: 'order_production_pieces' }) }
}

test('a printed batch marks exactly its pieces done in one request, scoped to the business', async () => {
  const h = await api()
  await h.markProductionPiecesDone(['p1', 'p2'], 1, '2026-12-10T20:00:00.000Z')
  assert.equal(h.requests.length, 1)
  const [request] = h.requests
  assert.equal(request.table, 'order_production_pieces')
  assert.deepEqual(request.update, { done: true, done_at: '2026-12-10T20:00:00.000Z' })
  assert.deepEqual(request.filters, [['in', 'id', ['p1', 'p2']], ['eq', 'business_id', 1]])
  assert.match(request.columns, /\bdone_at\b/)
})
