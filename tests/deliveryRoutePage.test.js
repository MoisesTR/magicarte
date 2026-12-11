import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { transform } from 'esbuild'
import React from 'react'

const require = createRequire(import.meta.url)
const Route = () => null
const Login = () => null

function pathTo(tree, predicate) {
  if (Array.isArray(tree)) return tree.map(child => pathTo(child, predicate)).find(Boolean)
  if (!React.isValidElement(tree)) return null
  return predicate(tree) ? tree : pathTo(tree.props.children, predicate)
}

async function routePage(state, storage = { getItem: () => null, setItem() {} }) {
  const source = await readFile(new URL('../src/pages/DeliveryRoutePage.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs' })
  const names = [...source.matchAll(/const \[(\w+),\s*\w+\] = useState/g)].map(match => match[1])
  const overrides = { user: { id: 'owner' }, checkingAuth: false, loading: false, ...state }
  const updates = new Map()
  const navigated = []
  let cursor = 0
  const resolve = name => {
    if (name === 'react') return {
      useEffect() {},
      useState(initial) {
        const key = names[cursor++]
        const value = key in overrides ? overrides[key] : typeof initial === 'function' ? initial() : initial
        return [value, next => updates.set(key, next)]
      },
    }
    if (name === 'react-router-dom') return { useNavigate: () => to => navigated.push(to) }
    if (name.endsWith('/BusinessContext')) return { useBusiness: () => ({ currentBusinessId: 1, currentBusiness: { slug: 'magicarte', name: 'Negocio de prueba' } }) }
    if (name.endsWith('/supabaseClient')) return { supabase: {} }
    if (name.endsWith('/data/orders')) return { fetchOrdersForBusiness: async () => ({ data: [], error: null }) }
    if (name.endsWith('/DeliveryRoute')) return Route
    if (name.endsWith('/AdminLogin')) return Login
    if (name === 'react-hot-toast') return { error() {}, success() {} }
    if (name.includes('/utils/')) return require(`../src/utils/${name.split('/').pop()}.js`)
    return require(name)
  }
  const module = { exports: {} }
  new Function('require', 'module', 'exports', 'localStorage', code)(resolve, module, module.exports, storage)
  return { tree: module.exports.default(), updates, navigated }
}

test('the route page asks to sign in first', async () => {
  const { tree } = await routePage({ user: null })
  assert.ok(pathTo(tree, node => node.type === Login))
})

test('the route page shows the loaded orders and opens an order in Pedidos', async () => {
  const order = { id: 'o1', order_number: 1 }
  const { tree, navigated } = await routePage({ orders: [order] })
  const route = pathTo(tree, node => node.type === Route)
  assert.deepEqual(route.props.orders, [order])
  assert.match(route.props.today, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(typeof route.props.mapsKey, 'string', 'the embed key comes from the environment')
  route.props.onOpen(order)
  assert.deepEqual(navigated, ['/admin/magicarte/orders?order=o1'])
})

test('the stop order and the removed stops are kept on this device, for today and tomorrow only', async () => {
  const saved = []
  const storage = {
    getItem: key => ({ deliveryRouteOrder: '{"2026-12-01":["x"]}', deliveryRouteHidden: '{"2026-12-01":["y"]}' })[key] ?? null,
    setItem: (key, value) => saved.push([key, JSON.parse(value)]),
  }
  const { tree, updates } = await routePage({ orders: [] }, storage)
  const route = pathTo(tree, node => node.type === Route)
  assert.deepEqual(route.props.routeOrder, { '2026-12-01': ['x'] })
  assert.deepEqual(route.props.hidden, { '2026-12-01': ['y'] })
  route.props.onRouteOrderChange(route.props.today, ['a'])
  route.props.onHiddenChange(route.props.today, ['b'])
  assert.deepEqual(updates.get('routeOrder'), { [route.props.today]: ['a'] })
  assert.deepEqual(updates.get('hidden'), { [route.props.today]: ['b'] })
  assert.deepEqual(saved, [['deliveryRouteOrder', { [route.props.today]: ['a'] }], ['deliveryRouteHidden', { [route.props.today]: ['b'] }]])
})

test('the app has a route page for each business', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(app, /const DeliveryRoutePage = lazy\(\(\) => import\('\.\/pages\/DeliveryRoutePage'\)\)/)
  assert.match(app, /<Route path='\/admin\/:business\/route' element=\{<BusinessScopedPage page=\{DeliveryRoutePage\} \/>\} \/>/)
})
