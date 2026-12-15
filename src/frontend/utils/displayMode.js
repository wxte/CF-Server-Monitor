export const DEFAULT_DISPLAY_MODE = 'bar'
export const ADMIN_DISPLAY_MODES = ['bar', 'ring', 'table']
export const DASHBOARD_VIEWS = ['bar', 'ring', 'list', 'table', 'map']

export const normalizeDisplayMode = (value, fallback = DEFAULT_DISPLAY_MODE) => {
  const mode = String(value || '').trim().toLowerCase()
  if (mode === 'list') return 'table'
  if (ADMIN_DISPLAY_MODES.includes(mode)) return mode
  return ADMIN_DISPLAY_MODES.includes(fallback) ? fallback : DEFAULT_DISPLAY_MODE
}

export const normalizeDashboardView = (value, fallback = DEFAULT_DISPLAY_MODE) => {
  const view = String(value || '').trim().toLowerCase()
  if (DASHBOARD_VIEWS.includes(view)) return view
  return DASHBOARD_VIEWS.includes(fallback) ? fallback : normalizeDisplayMode(fallback)
}

export const resolveDisplayMode = (source, fallback = DEFAULT_DISPLAY_MODE) => {
  if (source?.display_mode) {
    return normalizeDisplayMode(source.display_mode, fallback)
  }
  return normalizeDisplayMode(fallback)
}
