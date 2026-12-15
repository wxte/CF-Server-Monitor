import { normalizeTimestamp } from './time.js'
import { LATENCY_WINDOW } from './constants.js'

// The Worker caches the history window for five minutes. One request per
// bucket refreshes both membership and trends without polling each node.
export function historyRefreshMs(window) {
  const bucket = Number(window?.hours) * 3_600_000 / Number(window?.points)
  const fallback = LATENCY_WINDOW.HOURS * 3_600_000 / LATENCY_WINDOW.POINTS
  return Number.isFinite(bucket) && bucket > 0 ? Math.max(300_000, bucket) : fallback
}

export function probeValue(value) {
  if (value === false || value === 'false') return false
  if (value == null || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

// An explicit zero means timeout for ping and no packet loss for loss.
// A disabled probe must not resurrect a historical reading.
export function pingReading(value, loss) {
  const ping = probeValue(value)
  const dropped = probeValue(loss)
  if (ping === false || dropped === false) return false
  // A failed probe can report a null duration and 100% loss. A time slot
  // before the agent was installed has neither value.
  return ping === null && dropped === 100 ? 0 : ping
}

export function currentPing(value, history, loss) {
  const current = pingReading(value, loss)
  if (current !== null) return current
  for (let i = history.length - 1; i >= 0; i--) {
    const past = probeValue(history[i])
    if (past !== null) return past
  }
  return null
}

export const serverKey = server => JSON.stringify([server.source, server.id])
// The D1 server row's timestamp is its creation time, not the metrics timestamp.
export const sampleTime = row => normalizeTimestamp(row?.sample_timestamp ?? row?.last_updated ?? row?.timestamp)

// A D1 response can trail a live report. Still accept the new settings,
// membership and history while retaining the fresher stream measurements.
const metadata = [
  'name', 'tags', 'server_group', 'region', 'price', 'currency', 'billing_cycle',
  'expire_date', 'auto_renewal', 'traffic_limit', 'traffic_calc_type', 'ping', 'loss'
]

// The Worker omits these metrics from WebSocket frames (BROADCAST_DELETE_FIELDS).
// An empty report shouldn't erase a known value. Zero traffic after a monthly
// reset and a '0' reachability flag are both valid readings.
const listMetrics = [
  'net_rx_monthly', 'net_tx_monthly', 'os', 'arch', 'kernel_version',
  'cpu_info', 'cpu_cores', 'boot_time', 'ip_v4', 'ip_v6'
]
function hasListMetric(key, value) {
  if (typeof value === 'string' ? !value.trim() : !Number.isFinite(value)) return false
  if (key === 'cpu_cores') return Number(value) > 0
  if (key === 'boot_time') return Number(value) !== 0 && !!normalizeTimestamp(value)
  if (key === 'net_rx_monthly' || key === 'net_tx_monthly') return Number.isFinite(+value) && +value >= 0
  return true
}

export function reconcileServer(previous, incoming) {
  if (!previous) return incoming
  const current = sampleTime(previous)
  const sample = sampleTime(incoming)
  const keepLive = current && sample <= current
  const merged = keepLive ? { ...incoming, ...previous } : { ...incoming }
  if (keepLive) {
    // Settings such as expiry can be intentionally cleared with null.
    for (const key of metadata) {
      if (Object.hasOwn(incoming, key)) merged[key] = incoming[key]
    }
  }
  for (const key of listMetrics) {
    if (Object.hasOwn(incoming, key) && hasListMetric(key, incoming[key])) merged[key] = incoming[key]
    else if (Object.hasOwn(previous, key)) merged[key] = previous[key]
  }
  return merged
}
