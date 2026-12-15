<template>
  <div class="map-wrapper" :style="accentStyle(accent)">
    <div id="map-container" ref="container" role="region" :aria-label="trans.map" :aria-busy="loading"></div>
    <div v-if="failed" class="map-message" role="alert">
      <span>{{ trans.map }} · {{ trans.noData }}</span>
      <button type="button" @click="showMap">{{ trans.refresh }} ↻</button>
    </div>
    <div v-else-if="loading" class="map-message" role="status">{{ trans.loading }}</div>
    <div v-else-if="!located" class="map-message" role="status">{{ trans.region }} · {{ trans.noData }}</div>
  </div>
</template>

<script>
// Reuse successful local assets across detail-page visits. A failed request
// should allow a retry without loading the other two assets a second time.
const assets = new Map()
function cached(name, load) {
  if (!assets.has(name)) {
    assets.set(name, load().catch(error => {
      assets.delete(name)
      throw error
    }))
  }
  return assets.get(name)
}

function loadTag(tag, attributes) {
  return new Promise((resolve, reject) => {
    const element = Object.assign(document.createElement(tag), attributes)
    const timer = setTimeout(fail, 15_000)
    function fail() {
      clearTimeout(timer)
      element.remove()
      reject(new Error('Map asset unavailable'))
    }
    element.dataset.kerfLeaflet = ''
    element.onerror = fail
    element.onload = () => {
      clearTimeout(timer)
      if (tag === 'script' && !window.L?.map) return fail()
      resolve()
    }
    document.head.appendChild(element)
  })
}
</script>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getPublicAssetUrl } from '../utils/config'
import { useTranslation } from '../utils/i18n'
import { accentStyle } from '../utils/kerf'

const props = defineProps({
  active: Boolean,
  servers: { type: Array, default: () => [] },
  accent: { type: String, default: 'mono' }
})
const trans = useTranslation()
const container = ref(null)
const loading = ref(false)
const failed = ref(false)
const located = ref(false)

function loadAssets() {
  return Promise.all([
    cached('world', async () => {
      const response = await fetch(getPublicAssetUrl('files/world.zh.json'), { signal: AbortSignal.timeout?.(15_000) })
      if (!response.ok) throw new Error('Map data unavailable')
      const world = await response.json()
      if (!world?.features?.length) throw new Error('Invalid map data')
      return world
    }),
    window.L?.map || cached('script', () => loadTag('script', { src: getPublicAssetUrl('files/leaflet.js') })),
    cached('css', () => loadTag('link', { rel: 'stylesheet', href: getPublicAssetUrl('files/leaflet.css') }))
  ])
}

// Country counts, independent of CPU updates and live sort order.
const regions = computed(() => {
  const counts = new Map()
  for (const server of props.servers) {
    const code = String(server.region || '').trim().toUpperCase()
    if (code !== 'XX' && /^[A-Z]{2}$/.test(code)) counts.set(code, (counts.get(code) || 0) + 1)
  }
  return [...counts].sort(([a], [b]) => a.localeCompare(b))
})

// Overrides for wide multipolygons, outlying islands and regions sharing a
// polygon. Other markers use the bounds from the bundled world data.
const centers = new Map(Object.entries({
  US: [37.09, -95.71], CN: [35.86, 104.19], JP: [36.2, 138.25], HK: [22.31, 114.16],
  MO: [22.2, 113.55], TW: [23.69, 120.96], SG: [1.35, 103.81], GB: [55.37, -3.43],
  FR: [46.22, 2.21], CA: [56.13, -106.34], AU: [-25.27, 133.77], RU: [61.52, 105.31],
  NZ: [-40.9, 174.88], NO: [60.47, 8.46], ES: [40.46, -3.74], ID: [-.79, 113.92]
}))
let map, land, markers, observer
let lastRegions = ''
let disposed = false

function createMap(world) {
  const L = window.L
  map = L.map(container.value, {
    zoomControl: false, attributionControl: false, scrollWheelZoom: false,
    // One finger scrolls the page. Leaflet still supports two-finger zoom.
    dragging: !window.matchMedia('(pointer: coarse)').matches,
    zoomSnap: .25, minZoom: 0, maxZoom: 8, maxBounds: [[-84, -180], [84, 180]]
  }).setView([25, 10], 1)
  L.control.zoom({ position: 'bottomright' }).addTo(map)
  land = L.geoJSON(world, {
    interactive: false,
    onEachFeature(feature, layer) {
      const code = feature.properties.iso_a2
      if (!centers.has(code)) centers.set(code, layer.getBounds().getCenter())
    }
  }).addTo(map)
  markers = L.layerGroup().addTo(map)
}

function updateRegions() {
  const selected = new Set(regions.value.map(([code]) => code))
  const places = [...selected].join(',')
  if (selected.has('HK') || selected.has('MO') || selected.has('TW')) selected.add('CN')
  // SVG and the markers inherit the palette, including theme changes while hidden.
  land.setStyle(feature => {
    const active = selected.has(feature.properties.iso_a2)
    return {
      color: 'var(--bg-primary)', weight: .8,
      fillColor: active ? 'var(--map-accent)' : 'var(--border-color)',
      fillOpacity: active ? .46 : .75
    }
  })
  markers.clearLayers()
  const points = []
  for (const [code, count] of regions.value) {
    const point = centers.get(code)
    if (!point) continue
    points.push(point)
    const icon = window.L.divIcon({ className: 'custom-map-marker', html: String(count), iconSize: [24, 24] })
    window.L.marker(point, { icon, title: `${code} · ${count}`, keyboard: false }).addTo(markers)
  }
  located.value = !!points.length
  if (places !== lastRegions || !points.length) {
    map.fitBounds(points.length ? points : [[-56, -175], [75, 175]], {
      padding: [26, 26], maxZoom: container.value.clientWidth < 640 ? 1.5 : 2.25, animate: false
    })
    lastRegions = places
  }
}

const visible = () => !disposed && props.active && container.value?.clientWidth > 0
async function showMap() {
  if (!visible() || loading.value) return
  failed.value = false
  try {
    if (!map) {
      loading.value = true
      const [world] = await loadAssets()
      if (!visible()) return
      createMap(world)
    } else {
      map.invalidateSize({ animate: false })
    }
    updateRegions()
  } catch {
    if (disposed) return
    map?.remove()
    map = null
    lastRegions = ''
    failed.value = true
  } finally {
    loading.value = false
  }
}

watch(() => props.active, active => { if (active) showMap() }, { flush: 'post' })
watch(() => props.active && JSON.stringify(regions.value), (next, old) => {
  if (next && old && map && visible()) updateRegions()
}, { flush: 'post' })
onMounted(() => {
  showMap()
  if (window.ResizeObserver) {
    observer = new ResizeObserver(() => {
      if (!visible() || failed.value) return
      if (map) map.invalidateSize({ animate: false })
      else showMap()
    })
    observer.observe(container.value)
  }
})
onBeforeUnmount(() => {
  disposed = true
  observer?.disconnect()
  map?.remove()
})
</script>

<style scoped>
.map-wrapper {
  --map-accent:var(--kerf-night);
  isolation:isolate; position:relative; border:1px solid var(--border-color);
  padding:0; border-radius:12px; overflow:hidden; background:var(--bg-secondary);
}
body.light .map-wrapper { --map-accent:var(--kerf-day) }
#map-container { height:clamp(260px,46vw,500px); border-radius:0; background:var(--bg-secondary); font-family:var(--kerf-sans) }
.map-wrapper :deep(.custom-map-marker) {
  display:grid; place-items:center; border-radius:50%; color:var(--bg-primary); background:var(--map-accent);
  font:600 12px var(--kerf-mono); box-shadow:0 0 0 2px var(--bg-secondary); cursor:default;
}
.map-wrapper :deep(.leaflet-bar) { border:1px solid var(--border-color); border-radius:9px; box-shadow:none; overflow:hidden }
.map-wrapper :deep(.leaflet-bar a) {
  background:var(--bg-primary); border-color:var(--border-color); color:var(--text-primary);
  width:36px; height:36px; line-height:36px;
}
.map-wrapper :deep(.leaflet-bar a:hover) { background:var(--bg-hover) }
.map-wrapper :deep(.leaflet-bar a.leaflet-disabled) { color:var(--text-muted) }
.map-message {
  position:absolute; z-index:1001; inset:50% auto auto 50%; transform:translate(-50%,-50%);
  display:flex; align-items:center; gap:12px; white-space:nowrap; padding:10px 14px;
  border-radius:10px; background:var(--bg-primary); color:var(--text-secondary); font-size:14px;
}
.map-message button { background:none; border:0; padding:6px; cursor:pointer; color:var(--text-primary) }
</style>
