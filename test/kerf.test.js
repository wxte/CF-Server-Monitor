import test from 'node:test'
import assert from 'node:assert/strict'
import { readKerf, kerfDefaults, expiryWarning, filterNodes } from '../src/frontend/utils/kerf.js'

test('Kerf normalizes the 15 settings without losing false and blank fields', () => {
  assert.equal(Object.keys(kerfDefaults).length, 15)
  for (const kerf of [null, [], 1, {}, { terminal_rows: 20.5, show_map: 'false', layout: 'bad', accent: 'missing', notice: {} }]) {
    assert.deepEqual(readKerf({ kerf }), kerfDefaults)
  }
  const kerf = { show_terminal: false, terminal_input: false, hero_subtitle: '', show_price: false, terminal_rows: 20, accent: 'violet' }
  assert.deepEqual(readKerf({ kerf }), { ...kerfDefaults, ...kerf })
})

test('Kerf expiry includes overdue and seven days, not missing dates', () => {
  const date = Date.parse('2026-12-01')
  assert.equal(expiryWarning('2026-12-08',date), true)
  assert.equal(expiryWarning('2026-12-09',date), false)
  assert.equal(expiryWarning('2026-11-05',date), true)
  assert.equal(expiryWarning('',date), false)
})

test('Terminal sorting leaves the original order intact and matches region, name and group', () => {
  const a = { name: 'Tokyo', region: 'JP', cpu: 10 }
  const b = { name: 'Osaka', region: 'jp', cpu: 90, server_group: 'Edge' }
  const nodes = [a,b]
  assert.deepEqual(filterNodes(nodes,'JP','cpu'), [b,a])
  assert.deepEqual(filterNodes(nodes,'edge',''), [b])
  assert.deepEqual(filterNodes(nodes,'Tokyo',''), [a])
  assert.deepEqual(filterNodes(nodes,'',''), [a,b])
})
