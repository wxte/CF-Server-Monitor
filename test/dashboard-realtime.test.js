import assert from 'node:assert/strict'
import test from 'node:test'
import { currentPing, historyRefreshMs, pingReading, probeValue, reconcileServer, sampleTime, serverKey } from '../src/frontend/utils/dashboardRealtime.js'

test('dashboard current readings take priority over history, including timeout and disabled states', () => {
  const history = [22, 37, null]
  assert.equal(currentPing('18', history), 18)
  assert.equal(currentPing(0, history), 0)
  assert.equal(currentPing('false', history), false)
  assert.equal(currentPing(null, history), 37)
  assert.equal(currentPing(undefined, [15, false]), false)
  assert.equal(currentPing(null, []), null)
  assert.equal(probeValue('0'), 0)
  assert.equal(probeValue(null), null)
})

test('dashboard reconciles membership once per history bucket with a cache floor', () => {
  assert.equal(historyRefreshMs({ hours: 2, points: 20 }), 360_000)
  assert.equal(historyRefreshMs({ hours: 2, points: 6 }), 1_200_000)
  assert.equal(historyRefreshMs({ hours: 1, points: 100 }), 300_000)
  assert.equal(historyRefreshMs({ hours: 0, points: 0 }), 360_000)
})

test('delayed list response can refresh history and labels but cannot roll back a live sample', () => {
  const now = Date.UTC(2026, 0, 1)
  const previous = { name: 'before', sample_timestamp: now, cpu: 60, ping_ct: 25, ping: [] }
  const stale = {
    name: 'after', timestamp: now - 100000, last_updated: now - 500,
    cpu: 10, ping_ct: 33, ping: [{ ts: now - 500, ct: 33 }]
  }
  assert.equal(sampleTime(stale), stale.last_updated)
  const merged = reconcileServer(previous, stale)
  assert.equal(merged.cpu, 60)
  assert.equal(merged.ping_ct, 25)
  assert.equal(merged.name, 'after')
  assert.deepEqual(merged.ping, stale.ping)
  assert.equal(reconcileServer(previous, { ...stale, last_updated: now + 500 }).cpu, 10)
  assert.equal(reconcileServer(undefined, stale), stale)
})

test('dashboard buffers separate identical server IDs from different sites', () => {
  const a = { source: 'https://a.example', id: 'abc' }
  const b = { source: 'https://b.example', id: 'abc' }
  assert.notEqual(serverKey(a), serverKey(b))
  assert.equal(serverKey(a), serverKey({ ...a, cpu: 99 }))
})

test('new nodes distinguish empty slots, disabled lines and timeouts', () => {
  assert.equal(pingReading(undefined, undefined), null)
  assert.equal(pingReading(null, null), null)
  assert.equal(pingReading('0', 0), 0)
  assert.equal(pingReading(0, 100), 0)
  assert.equal(pingReading(18, false), false)
  assert.equal(pingReading(false, 100), false)
  assert.equal(pingReading(null, '100'), 0)
  assert.equal(pingReading('19', 0), 19)
  assert.equal(currentPing(null, [45, 38], 100), 0)
  assert.equal(currentPing(undefined, [45, 38], undefined), 38)
})
