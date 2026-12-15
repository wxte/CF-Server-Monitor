import test from 'node:test'
import { DASHBOARD_VIEWS, normalizeDashboardView, resolveDisplayMode } from '../src/frontend/utils/displayMode.js'
import assert from 'node:assert/strict'
import { compactProbeLabel, latencyLink, nodeStatus, readKerf, kerfDefaults, expiryWarning, filterNodes, regionLabel, listGroups, listSummary, rateShort } from '../src/frontend/utils/kerf.js'

test('Compact probe labels distinguish IPv4 and IPv6 carriers', () => {
  assert.equal(compactProbeLabel('上海联通'), '联通')
  assert.equal(compactProbeLabel('联通V6'), '联通V6')
  assert.equal(compactProbeLabel('广州电信 IPv6'), '电信V6')
  assert.equal(compactProbeLabel('CU-v4'), 'CUV4')
  assert.equal(compactProbeLabel('教育网'), '教育网')
})

test('Latency links retain the encoded node and optional API site on direct navigation', () => {
  assert.equal(latencyLink('/server/host1'), '/server/host1?tab=latency')
  assert.equal(latencyLink('/server/a%2Fb%3Fc?apiIndex=2'), '/server/a%2Fb%3Fc?apiIndex=2&tab=latency')
})

test('Kerf distinguishes a first report, idle CPU and stale metrics across views', () => {
  assert.equal(nodeStatus({ cpu: null, ram_total: 0, disk_total: 0 }, true), 'waiting')
  for (const metrics of [{ cpu: 0 }, { ram_total: 1024 }, { disk_total: 512 }]) {
    assert.equal(nodeStatus(metrics, true), 'online')
    assert.equal(nodeStatus(metrics, false), 'offline')
  }
  assert.equal(nodeStatus({}, null), 'offline')
})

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

test('dashboard list and table are independent while legacy admin list still selects table', () => {
  assert.deepEqual(DASHBOARD_VIEWS, ['bar', 'ring', 'list', 'table', 'map'])
  for (const view of DASHBOARD_VIEWS) assert.equal(normalizeDashboardView(view, 'list'), view)
  assert.equal(normalizeDashboardView(null, 'list'), 'list')
  assert.equal(normalizeDashboardView('bad', 'ring'), 'ring')
  assert.equal(resolveDisplayMode({ display_mode: 'list' }), 'table')
})

test('region labels ignore unset values and placeholders without suppressing the nodes', () => {
  const regions = [' hk ', '', ' xx ', 'DE', '?', null, undefined, '111', 'unknown']
  assert.deepEqual(regions.map(regionLabel).filter(Boolean), ['HK', 'DE'])
  const nodes = regions.map(region => ({ region }))
  const stats = listSummary(nodes, n => Boolean(regionLabel(n.region)))
  assert.deepEqual([stats.online, stats.offline, stats.total], [2, 7, 9])
})

test('group tabs preserve ordering, distinguish ungrouped nodes and count every node once', () => {
  assert.deepEqual(listGroups([{}, { server_group: '' }]), [])
  const nodes = [{}, { server_group: 'Edge' }, { server_group: 'Compute' }, { server_group: 'Edge' }]
  assert.deepEqual(listGroups(nodes), [
    { name: 'Edge', count: 2 }, { name: 'Compute', count: 1 }, { name: '', count: 1 }
  ])
})

test('all views use cumulative counters, ignore stale bandwidth and sort live CPU first', () => {
  const live = { name: 'New', os: 'Debian', online: true, net_in_speed: '1024', net_out_speed: 0, cpu: 1, usage: 20, net_rx: 1500, net_tx: 20 }
  const old = { name: 'Old', online: false, net_in_speed: 5000, net_out_speed: 3000, cpu: 90, usage: 30, net_rx: 200, net_tx: 50 }
  const nodes = [old, live]
  const metrics = { online: n => n.online, usage: n => n.usage }
  assert.deepEqual(listSummary(nodes, metrics.online), {
    online: 1, offline: 1, total: 2, globalSpeedIn: 1024, globalSpeedOut: 0, globalNetRx: 1700, globalNetTx: 70
  })
  assert.deepEqual(filterNodes(nodes, '', 'cpu', metrics), [live, old])
  assert.deepEqual(filterNodes([live,old], '', 'traffic', metrics), [old, live])
  assert.deepEqual(filterNodes(nodes, 'DEBIAN', ''), [live])
  assert.deepEqual(nodes, [old, live])
})

test('list rates use Kerf short units', () => {
  assert.deepEqual([0, 512, 1536, 102400, 3 * 1024 ** 2].map(rateShort), ['0B/s', '512B/s', '1.5K/s', '100K/s', '3M/s'])
})
