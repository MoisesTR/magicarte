import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const page = () => readFile(new URL('../src/pages/Finances.jsx', import.meta.url), 'utf8')

test('each main money figure says, in plain words, which question it answers', async () => {
  const source = await page()
  for (const question of ['¿Cuánto dinero entró este mes?', '¿Cuánto vendió este mes?', '¿Quién le debe?']) {
    assert.match(source, new RegExp(question.replace(/[?¿]/g, '\\$&')))
  }
})

test('the main figures have a tap-to-open explanation, not a hover-only tooltip', async () => {
  const source = await page()
  assert.match(source, /import InfoTip from '\.\.\/components\/InfoTip'/)
  assert.ok((source.match(/<InfoTip/g) || []).length >= 3, 'cash, sales and owed each explain themselves')
  const tip = await readFile(new URL('../src/components/InfoTip.jsx', import.meta.url), 'utf8')
  assert.match(tip, /aria-expanded/)
  assert.match(tip, /onClick/)
  assert.doesNotMatch(tip, /onMouseEnter|title=/)
})

test('who owes money is listed right below the total owed, before machine goals', async () => {
  const source = await page()
  const owed = source.indexOf('Te deben en total')
  const list = source.indexOf('Cuentas por cobrar')
  const goals = source.indexOf('<MachineGoals')
  assert.ok(owed < list && list < goals, 'Cuentas por cobrar sits between the owed total and machine goals')
})

test('the trend says it shows money received per month', async () => {
  const source = await page()
  assert.match(source, /Dinero que entró por mes/)
  assert.doesNotMatch(source, /Tendencia \(6 meses\)/)
})
