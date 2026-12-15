import assert from 'node:assert/strict'
import test from 'node:test'
import { dashboardSnapshot, nextRefreshDelay } from '../src/frontend/utils/dashboardSnapshot.js'

const config = { is_public: true, authorization: false, turnstile_enabled: false }
const bases = ['https://a.example']
const memory = () => {
  const values = new Map()
  return {
    getItem: key => values.get(key),
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  }
}

test('only public counts are retained for less than five minutes and isolated per API', () => {
  const storage = memory()
  const cache = dashboardSnapshot(config, bases, storage)
  cache.save({ online: 8, offline: 2, names: ['not cached'] }, 100)
  assert.deepEqual(cache.read(101), { online: 8, offline: 2, at: 100 })
  assert.equal(dashboardSnapshot(config, ['https://b.example'], storage).read(101), null)
  assert.equal(cache.read(300100), null)
  assert.equal(cache.read(105), null)
})

test('private, authenticated, challenged and aggregated dashboards never reuse a summary', () => {
  for (const policy of [{ is_public: false }, { authorization: true }, { turnstile_enabled: true }, null]) {
    const storage = memory()
    const original = dashboardSnapshot(config, bases, storage)
    original.save({ online: 3, offline: 1 })
    const next = dashboardSnapshot({ ...config, ...policy }, policy ? bases : [...bases, 'https://b.example'], storage)
    assert.equal(next.read(), null)
    next.save({ online: 10, offline: 0 })
    assert.equal(original.read(), null)
  }
})

test('unavailable storage does not block the dashboard', () => {
  const cache = dashboardSnapshot(config, bases, null)
  assert.equal(cache.read(), null)
  cache.save({ online: 8, offline: 2 })
})

test('failed reads back off, reconnects cannot postpone fallback past the last sync plus 30 seconds', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 10].map(n => nextRefreshDelay(n)), [2000, 4000, 8000, 16000, 30000, 30000])
  assert.equal(nextRefreshDelay(0, 100, 100), 30000)
  assert.equal(nextRefreshDelay(0, 100, 25100), 5000)
  assert.equal(nextRefreshDelay(0, 100, 49100), 0)
})
