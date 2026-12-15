// Original Kerf keys, namespaced so other built-in and third-party options survive a save.
export const accents = {
  mono: ['#171717', '#f5f5f5'], green: ['#16a34a', '#3ddc84'],
  blue: ['#2563eb', '#6ea8ff'], amber: ['#c2700a', '#f5b54a'],
  violet: ['#7c3aed', '#b392ff'], rose: ['#e11d63', '#ff7aa8']
}
export const kerfDefaults = Object.freeze({
  hero_title: '', hero_subtitle: '实时服务器状态', notice: '',
  show_map: true, show_terminal: true, terminal_rows: 5, terminal_input: true,
  layout: 'cards', country_style: 'text', show_price: true, show_latency: true,
  show_specs: false, show_expiry: true, accent: 'mono', footer_text: ''
})
// A connected node can be waiting for its first metrics. Zero CPU is a valid reading.
export function nodeStatus(server, online) {
  if (!online) return 'offline'
  return server.cpu != null || server.ram_total > 0 || server.disk_total > 0 ? 'online' : 'waiting'
}

// Keep the protocol visible when e.g. 联通 and 联通V6 share a compact row.
export function compactProbeLabel(name) {
  const version = name.match(/(?:ip)?v\s*([46])(?!\d)/i)
  const suffix = version ? 'V' + version[1] : ''
  const base = version ? name.replace(version[0], '').trim() : name
  const carrier = /电信|联通|移动|广电|教育网|電信|聯通|移動|廣電|教育網|CT|CU|CM/i.exec(base)
  const text = carrier ? carrier[0].toUpperCase() : base
  const length = /[\u4e00-\u9fff]/.test(text) ? (suffix ? 2 : 3) : (suffix ? 3 : 4)
  return [...text].slice(0, length).join('').replace(/[-_ ]+$/, '') + suffix
}

// Server links are encoded router paths and can already include a site index.
export function latencyLink(path) {
  return path + (path.includes('?') ? '&' : '?') + 'tab=latency'
}

export function readKerf(options) {
  const raw = options?.kerf
  const result = { ...kerfDefaults }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result
  for (const [key, fallback] of Object.entries(kerfDefaults)) {
    if (typeof raw[key] === typeof fallback) result[key] = raw[key]
  }
  if (!Object.hasOwn(accents, result.accent)) result.accent = 'mono'
  if (!['text', 'color', 'grey'].includes(result.country_style)) result.country_style = 'text'
  if (result.layout !== 'list') result.layout = 'cards'
  if (!validRows(result.terminal_rows)) result.terminal_rows = 5
  return result
}
export const validRows = n => Number.isInteger(n) && n >= 1 && n <= 20
export const accentStyle = key => ({ '--kerf-day': accents[key][0], '--kerf-night': accents[key][1] })
export function expiryWarning(date, now) {
  return !!date && new Date(date).getTime() - now <= 7 * 86400000
}
export function filterNodes(list, query, sort, listMode) {
  const matches = query ? list.filter(s => [s.name, s.region, s.server_group, s.os].some(
    value => String(value || '').toLowerCase().includes(query.toLowerCase())
  )) : list
  if (!sort) return matches
  const metric = s => {
    if (listMode) {
      if (sort === 'traffic') return listMode.usage(s)
      if (sort !== 'expiry' && !listMode.online(s)) return -Infinity
    }
    switch (sort) {
      case 'cpu': return +s.cpu || 0
      case 'mem': return s.ram_total > 0 ? s.ram_used / s.ram_total || 0 : 0
      case 'disk': return s.disk_total > 0 ? s.disk_used / s.disk_total || 0 : 0
      case 'speed': return (+s.net_in_speed || 0) + (+s.net_out_speed || 0)
      case 'traffic': return (+s.net_rx || 0) + (+s.net_tx || 0)
      case 'expiry': return -(Date.parse(s.expire_date) || Infinity)
      default: return 0
    }
  }
  return [...matches].sort((a,b) => sort === 'name'
    ? String(a.name).localeCompare(String(b.name), undefined, { numeric: true })
    : metric(b) - metric(a))
}

// Match Kerf's narrow network column. The units must fit even on 360px screens.
export function rateShort(value) {
  let n = Math.max(0, Number(value) || 0)
  const digits = n < 1024 || n >= 102400 ? 0 : 1
  let unit = 0
  while (n >= 1024 && unit < 5) { n /= 1024; unit++ }
  return n.toFixed(digits) + 'BKMGTP'[unit] + '/s'
}

// An unset region is still a node, but it has no flag or map location.
export function regionLabel(region) {
  const code = String(region || '').trim().toUpperCase()
  return /^[A-Z]{2}$/.test(code) && code !== 'XX' ? code : ''
}

export function listGroups(servers) {
  const counts = new Map()
  for (const s of servers) {
    const key = s.server_group || ''
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  const ungrouped = counts.get('')
  counts.delete('')
  if (!counts.size) return []
  if (ungrouped) counts.set('', ungrouped)
  return Array.from(counts, ([name, count]) => ({ name, count }))
}

export function listSummary(servers, online) {
  const stats = { online: 0, total: servers.length, globalSpeedIn: 0, globalSpeedOut: 0, globalNetRx: 0, globalNetTx: 0 }
  for (const s of servers) {
    if (online(s)) {
      stats.online++
      stats.globalSpeedIn += Number(s.net_in_speed) || 0
      stats.globalSpeedOut += Number(s.net_out_speed) || 0
    }
    // The traffic counters are cumulative. Monthly usage is only for the quota.
    stats.globalNetRx += Number(s.net_rx) || 0
    stats.globalNetTx += Number(s.net_tx) || 0
  }
  stats.offline = stats.total - stats.online
  return stats
}
