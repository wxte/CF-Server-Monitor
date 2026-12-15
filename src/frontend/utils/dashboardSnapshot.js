// Store public totals only. Never persist identifiers, server objects or credentials.
const TTL_MS = 5 * 60_000

export function dashboardSnapshot(config, bases, storage) {
  const key = 'kerf:summary:v1:' + bases[0]
  const allowed = bases.length === 1 && config?.is_public === true &&
    config.authorization === false && config.turnstile_enabled === false
  function clear() {
    try { storage.removeItem(key) } catch { /* Storage may be blocked. */ }
  }
  return {
    read(now = Date.now()) {
      try {
        if (allowed) {
          const { at, online, offline } = JSON.parse(storage.getItem(key) || '{}')
          if ([at, online, offline].every(n => Number.isSafeInteger(n) && n >= 0) &&
              now >= at && now - at < TTL_MS) return { at, online, offline }
        }
      } catch { /* Corrupt or unavailable storage is a cache miss. */ }
      clear()
      return null
    },
    save({ online, offline }, at = Date.now()) {
      if (!allowed) return clear()
      try { storage.setItem(key, JSON.stringify({ at, online, offline })) } catch { /* Ignore quota errors. */ }
    }
  }
}

// Count from the last received data, not from the most recent socket handshake.
// Repeated short-lived connections must not keep pushing the poll into the future.
export function nextRefreshDelay(failures, lastSync, now = Date.now()) {
  if (failures) return Math.min(30_000, 2_000 * 2 ** (failures - 1))
  return Math.max(0, 30_000 - Math.max(0, now - lastSync))
}
