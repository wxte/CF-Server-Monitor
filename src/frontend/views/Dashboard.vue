<template>
  <div class="container kerf-dashboard" @click.capture="rememberNode" :style="accentStyle(kerf.accent)" :data-country="kerf.country_style" :class="{ 'mikus-dashboard': isMikusTheme, restoring: restored }">
    <TerminalHeader :title="sysConfig.site_title || DEFAULT_SITE_TITLE" />
    
    <div v-if="isLoading || (loadFailed && !lastSync)" class="kerf-wait" role="status">
      <h1>{{ sysConfig.site_title }}</h1>
      <div v-if="snapshot && now - snapshot.at < 300000" class="kerf-snapshot">
        <span>{{ trans.kerfSnapshot }} · {{ new Date(snapshot.at).toLocaleTimeString() }}</span>
        <strong>{{ snapshot.online }} {{ trans.online }} · {{ snapshot.offline }} {{ trans.offline }}</strong>
      </div>
      <template v-if="loadFailed">
        <p>{{ trans.kerfRetry }}</p>
        <button type="button" class="btn btn-primary" :disabled="refreshing" @click="refreshData">{{ trans.refresh }}</button>
      </template>
      <div v-else class="loading-state" :class="{ 'mikus-loading-state': isMikusTheme }">
        <template v-if="isMikusTheme">
          <div class="mikus-loading-inner">
            <img class="mikus-loading-gif" :src="mikusAsset('loli.gif')" alt="Loading">
            <div class="mikus-loading-brand">
              <img class="mikus-loading-logo" :src="mikusAsset('miku.png')" alt="">
              <span>{{ sysConfig.site_title || 'Kerf Status' }}</span>
            </div>
            <div class="mikus-loading-progress" aria-hidden="true">
              <div class="mikus-loading-progress-fill"></div>
            </div>
            <div class="mikus-loading-status">$ {{ trans.loading }}</div>
          </div>
        </template>
        <template v-else>
          <div class="loading-spinner"></div>
          <div class="loading-text">$ {{ trans.loading }}</div>
        </template>
      </div>
    </div>
    <template v-else>
    <KerfOverview v-model:report-limit="reportLimit" :options="kerf" :config="cardConfig" :servers="groupServers"
      :rows="filteredServers" :node-sort="nodeSort"
      @query="query = $event" @sort="nodeSort = $event" :title="sysConfig.site_title" :stats="stats" :filter="currentFilter"
      :live="liveConnected" :busy="refreshing" :failed="loadFailed" :at="lastSync" :link="getServerLink"
      :paused="showLiveTimeoutModal || liveConnectionClosedByUser" :polling="polling"
      @region="setFilter" @refresh="refreshData" />

    <div class="kerf-section" id="nodes">
      <h2>{{ trans.kerfNodes }}</h2>
      <p>{{ listCaption }}</p>
      <button v-if="query || nodeSort || currentFilter !== 'all'" class="kerf-reset" type="button"
        @click="query = ''; nodeSort = ''; currentFilter = 'all'">
        {{ [currentFilter !== 'all' ? currentFilter.toUpperCase() : '',query,nodeSort].filter(Boolean).join(' · ') }} · {{ trans.themeConfigReset }} ×
      </button>
    </div>
    <div ref="deck" class="kerf-deck">
      <div class="nav-area">
        <div class="header-row">
          <div class="controls-group">
            <div class="view-toggle" role="group" :aria-label="trans.displayMode">
              <button v-for="view in views" :key="view.id" type="button" class="toggle-btn"
                :class="{ active: currentView === view.id }" :aria-pressed="currentView === view.id"
                :data-view="view.id" @click="switchView(view.id)">
                <span aria-hidden="true">{{ view.icon }}</span>{{ view.label }}
              </button>
            </div>
          </div>
        </div>
      </div>
      <KerfListSummary :groups="listGroups" :stats="stats" :selected="listGroup" @select="selectListGroup" />

      <div class="kerf-results">
        <div v-if="currentView === 'list'" id="view-list" class="kerf-list">
          <div v-if="!filteredServers.length" class="empty-state">{{ servers.length ? trans.noData : trans.noServer }}</div>
          <KerfListRow v-for="(server, i) in filteredServers" :key="serverKey(server)"
            :style="restored ? null : { '--row-index': Math.min(i, 12) }"
            :server="server" :sys-config="cardConfig" :data-kerf-node="getServerLink(server)" :to="getServerLink(server)" />
        </div>
        <div id="view-card" v-else-if="isCardView" class="view-panel" :class="{ active: isCardView, 'high-density': filteredServers.length > 12 }">
          <div v-if="!filteredServers.length" class="empty-state">
            <template v-if="servers.length">{{ trans.noData }}</template>
            <template v-else>{{ trans.noServer }} <a href="/admin#/admin" class="admin-link-color">{{ trans.backToAdmin }}</a>{{ trans.noServerSuffix }}</template>
          </div>
          <div v-else class="servers-grid">
            <component :is="currentCardComponent" v-for="server in filteredServers" :key="serverKey(server)"
              :server="server" :sys-config="cardConfig" :data-kerf-node="getServerLink(server)" :to="getServerLink(server)" />
          </div>
        </div>

        <div id="view-table" v-if="currentView === 'table'" class="view-panel" :class="{ active: currentView === 'table' }">
          <div class="table-container">
            <table class="terminal-table">
              <thead>
                <tr>
                  <th></th>
                  <th>{{ trans.hostname }}</th>
                  <th v-if="cardConfig.showLatency" class="latency-heading">{{ trans.latencyTab }}</th>
                  <th>{{ trans.region }}</th>
                  <th>{{ trans.osArch }}</th>
                  <th>CPU</th>
                  <th>{{ trans.ram }}</th>
                  <th>{{ trans.disk }}</th>
                  <th>{{ trans.use }}</th>
                  <th class="table-col-conn">TCP/UDP</th>
                  <th width="95">{{ trans.dl }}</th>
                  <th width="95">{{ trans.ul }}</th>
                  <th width="70">{{ trans.update }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="isLoading">
                  <td class="table-empty-state" :colspan="cardConfig.showLatency ? 13 : 12">
                    <div class="loading-spinner-small"></div>
                    <span>$ {{ trans.loading }}</span>
                  </td>
                </tr>
                <tr v-else-if="filteredServers.length === 0">
                  <td class="table-empty-state" :colspan="cardConfig.showLatency ? 13 : 12">[*] {{ trans.noData }}</td>
                </tr>
                <tr
                  v-for="server in filteredServers"
                  :key="getServerLink(server)"
                  :data-kerf-node="getServerLink(server)"
                  @click="goToServer(server, $event)" @keydown.enter.self.prevent="goToServer(server)"
                  tabindex="0" class="table-cursor-pointer" :class="{ 'is-off': !listMetrics.online(server) }"
                  :data-region="(server.region || 'xx').toLowerCase()"
                >
                  <td class="table-center-cell">
                    <KerfStatusDot :state="nodeStatus(server, listMetrics.online(server))" />
                  </td>
                  <td><b class="table-server-name" :title="server.name">{{ server.name }}</b></td>
                  <td v-if="cardConfig.showLatency" class="table-latency">
                    <KerfLatencyLines table :server="server" :sys-config="cardConfig" :to="getServerLink(server)"
                      :reporting="nodeStatus(server, listMetrics.online(server)) === 'online'" />
                  </td>
                  <td>
                    <span v-if="kerf.country_style !== 'text' && server.region && server.region !== 'xx'" class="country-os-icons">
                      <img :src="getPublicAssetUrl('flags/' + getFlagRegionCode(server.region) + '.svg')" :alt="server.region" class="flag-img">
                    </span>
                    <span v-else-if="!server.region" class="country-os-icons">
                      <span class="flag-fallback">🏳️</span>
                    </span>
                    {{ (server.region || 'XX').toUpperCase() }}
                  </td>
                  <td>
                    <span class="table-system-info">
                      <OsIcon :os="server.os" />
                      <span class="os-label">{{ formatSystemOs(server.os) }} / {{ server.arch || 'N/A' }} </span>
                    </span>
                  </td>
                  <td>
                    <div class="table-stat">
                      <div class="stat-bar-container stat-bar-small table-usage-bar">
                        <div class="stat-bar-fill" :style="{ width: (parseFloat(server.cpu) || 0) + '%', background: getUsageColor(parseFloat(server.cpu) || 0) }"></div>
                      </div>
                      <span>{{ (parseFloat(server.cpu) || 0).toFixed(1) }}%</span>
                    </div>
                  </td>
                  <td>
                    <div class="table-stat">
                      <div class="stat-bar-container table-usage-bar">
                        <div class="stat-bar-fill" :style="{ width: (server.ram_total > 0 ? ((server.ram_used / server.ram_total) * 100).toFixed(2) : 0) + '%', background: getUsageColor(server.ram_total > 0 ? ((server.ram_used / server.ram_total) * 100) : 0) }"></div>
                      </div>
                      <span>{{ server.ram_total > 0 ? ((server.ram_used / server.ram_total) * 100).toFixed(2) : '0.00' }}%</span>
                    </div>
                  </td>
                  <td>
                    <div class="table-stat">
                      <div class="stat-bar-container table-usage-bar">
                        <div class="stat-bar-fill" :style="{ width: (server.disk_total > 0 ? ((server.disk_used / server.disk_total) * 100).toFixed(2) : 0) + '%', background: getUsageColor(server.disk_total > 0 ? ((server.disk_used / server.disk_total) * 100) : 0) }"></div>
                      </div>
                      <span>{{ server.disk_total > 0 ? ((server.disk_used / server.disk_total) * 100).toFixed(2) : '0.00' }}%</span>
                    </div>
                  </td>
                  <td v-if="sysConfig.show_tf && server.traffic_limit">
                    <div class="table-stat">
                      <div class="stat-bar-container stat-bar-small table-usage-bar">
                        <div class="stat-bar-fill" :style="{ width: Math.min(100, calcTrafficUsagePercent(server)) + '%', background: getUsageColor(calcTrafficUsagePercent(server)) }"></div>
                      </div>
                      <span>{{ calcTrafficUsagePercent(server).toFixed(1) }}%</span>
                    </div>
                  </td>
                  <td v-else>-</td>
                  <td class="table-conn-cell">
                    <span class="conn-pair">{{ formatConnPair(server) }}</span>
                  </td>
                  <td>{{ nodeStatus(server, listMetrics.online(server)) === 'online' ? formatBytes(server.net_in_speed) + '/s' : '—' }}</td>
                  <td>{{ nodeStatus(server, listMetrics.online(server)) === 'online' ? formatBytes(server.net_out_speed) + '/s' : '—' }}</td>
                  <td class="update-time label-small">{{ getUpdateTime(server.last_updated) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div id="view-map" class="view-panel" :class="{ active: currentView === 'map' }">
          <KerfMap v-if="mapVisited" :active="currentView === 'map'" :servers="filteredServers" :accent="kerf.accent" />
        </div>
      </div>
    </div>
    </template>

    <div v-if="!isLoading && sitesRemaining > 0" class="loading-more">
      <div class="loading-spinner-small"></div>
      <span>Loading remaining sites... ({{ sitesRemaining }})</span>
    </div>

    <div v-if="hasCorsError" class="modal-overlay active">
      <div class="modal-dialog">
        <div class="modal-header">
          <div class="modal-title">$ cors --error</div>
          <button class="modal-close" @click="hasCorsError = null">✕</button>
        </div>
        <div v-for="site in hasCorsError" :key="site" class="danger-box mb-4">
          <div class="flex-center-gap-sm">
            <span class="danger-label">❌ {{ site }} {{ trans.corsBlocked }}</span>
          </div>
        </div>
        <div class="modal-footer flex-justify-end">
          <button @click="hasCorsError = null" class="btn">OK</button>
        </div>
      </div>
    </div>

    <LiveConnectionTimeoutModal
      :show="showLiveTimeoutModal"
      :trans="trans"
      @close="closeLiveConnection"
      @continue="continueLiveConnection"
    />

    <Footer :note="kerf.footer_text" />
  </div>
</template>

<script setup>
import { ref, computed, inject, nextTick, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useDashboardReturn } from '../composables/useDashboardReturn.js'
import { readKerf, filterNodes, nodeStatus, latencyLink, accentStyle, listGroups as collectGroups, listSummary } from '../utils/kerf.js'
import KerfListSummary from '../components/KerfListSummary.vue'
import KerfListRow from '../components/KerfListRow.vue'
import KerfLatencyLines from '../components/KerfLatencyLines.vue'
import KerfMap from '../components/KerfMap.vue'
import KerfOverview from '../components/KerfOverview.vue'
import { dashboardSnapshot, nextRefreshDelay } from '../utils/dashboardSnapshot.js'
import { historyRefreshMs, reconcileServer, sampleTime, serverKey } from '../utils/dashboardRealtime.js'
import TerminalHeader from '../components/TerminalHeader.vue'
import ServerBarCard from '../components/ServerBarCard.vue'
import ServerRingCard from '../components/ServerRingCard.vue'
import Footer from '../components/Footer.vue'
import OsIcon from '../components/OsIcon.vue'
import KerfStatusDot from '../components/KerfStatusDot.vue'
import LiveConnectionTimeoutModal from '../components/LiveConnectionTimeoutModal.vue'
import { fetchConfig, fetchServersAll, fetchServersAllWithProgress, formatBytes, createLiveSocket, getFlagRegionCode, isServerOnline, normalizeLiveSocketTimeoutMinutes } from '../utils/api.js'
import { calcTrafficUsagePercent, getUsageColor, getTrafficUsageBytes } from '../composables/useServerCardData'
import { getTitle, hasMultipleApiBases, getApiBases, getPublicAssetUrl } from '../utils/config'
import { currentLang, useTranslation } from '../utils/i18n.js'
import { TIME, DEFAULT_SITE_TITLE, STORAGE, LATENCY_WINDOW } from '../utils/constants'
import { normalizeTimestamp as normalizeMetricTimestamp } from '../utils/time.js'
import { normalizeDashboardView, normalizeDisplayMode, resolveDisplayMode } from '../utils/displayMode.js'
import { getPlaybackElapsedMs, resolvePlaybackCursor } from '../utils/playback.js'
import { getThreeNetPanelCount, getMikusAssetUrl, isMikusThemeEnabled, normalizeThemeOptions, setMikusThemeClass } from '../utils/themeOptions.js'

const servers = ref([])
const appConfig = inject('appConfig', null)
const takeServerPrefetch = inject('takeServerPrefetch', () => null)
const summary = dashboardSnapshot(appConfig, getApiBases(), localStorage)
const snapshot = summary.read()
const lastSync = ref(0)
const refreshing = ref(false)
const loadFailed = ref(false)
const polling = ref(false)
const liveConnectionClosedByUser = ref(false)
let disposed = false
let failures = 0
let refreshTimer = null
let lastListRead = 0
let visibilityEpoch = 0
let allSitesRead = true
let subscribedIds = ''
const sysConfig = ref({
  show_price: true,
  show_expire: true,
  show_tf: true,
  show_three_net_details: true,
  custom_ct_name: appConfig?.custom_ct_name || '电信',
  custom_cu_name: appConfig?.custom_cu_name || '联通',
  custom_cm_name: appConfig?.custom_cm_name || '移动',
  custom_bd_name: appConfig?.custom_bd_name || 'BGP',
  node_1_name: appConfig?.node_1_name || 'Node 1',
  node_2_name: appConfig?.node_2_name || 'Node 2',
  node_3_name: appConfig?.node_3_name || 'Node 3',
  node_4_name: appConfig?.node_4_name || 'Node 4',
  frontend_ws_timeout_minutes: normalizeLiveSocketTimeoutMinutes(appConfig?.frontend_ws_timeout_minutes),
  display_mode: 'bar',
  site_title: DEFAULT_SITE_TITLE,
  theme_options: normalizeThemeOptions(appConfig?.theme_options),
  latency_window: appConfig?.latency_window || {
    points: LATENCY_WINDOW.POINTS,
    hours: LATENCY_WINDOW.HOURS
  }
})
const kerf = computed(() => {
  const options = sysConfig.value.theme_options
  const result = readKerf(options)
  if (typeof options.kerf?.hero_subtitle !== 'string') result.hero_subtitle = trans.value.kerfTitle
  return result
})
const cardConfig = computed(() => ({
  ...sysConfig.value, kerf: kerf.value,
  showLatency: kerf.value.show_latency && getThreeNetPanelCount(sysConfig.value.theme_options) > 0,
  show_price: sysConfig.value.show_price && kerf.value.show_price
}))
const query = ref('')
const nodeSort = ref('')
const currentView = ref('bar')
const deck = ref(null)
const listGroup = ref(null)
const reportLimit = ref(null)
const currentFilter = ref('all')
const mapVisited = ref(false)
watch(currentView, view => { if (view === 'map') mapVisited.value = true })
const liveConnected = ref(false)
const isLoading = ref(true)
const sitesRemaining = ref(0)
const hasCorsError = ref(null)
const showLiveTimeoutModal = ref(false)
const now = ref(Date.now())
const router = useRouter()

const trans = useTranslation()
const views = computed(() => [
  { id: 'bar', icon: '▤', label: trans.value.barChart },
  { id: 'ring', icon: '◌', label: trans.value.ringChart },
  { id: 'list', icon: '≡', label: trans.value.kerfList },
  { id: 'table', icon: '▦', label: trans.value.kerfTable },
  { id: 'map', icon: '◉', label: trans.value.map }
])
const isMikusTheme = computed(() => isMikusThemeEnabled(sysConfig.value.theme_options))

const mikusAsset = (filename) => getMikusAssetUrl(filename)

watch(isMikusTheme, (enabled) => {
  setMikusThemeClass(enabled)
}, { immediate: true })

// All views use the same selected group and the same region/search filters.
// The counters describe the whole group, even when a query narrows the results.
const listGroups = computed(() => collectGroups(servers.value))
const listMetrics = {
  online: s => isServerOnline(s, s.current_timestamp || now.value),
  usage: getTrafficUsageBytes
}
const groupServers = computed(() => listGroup.value !== null
  ? servers.value.filter(s => (s.server_group || '') === listGroup.value)
  : servers.value)
const stats = computed(() => listSummary(groupServers.value, listMetrics.online))
const region = s => s.region && s.region.toLowerCase() !== 'xx' ? s.region.toLowerCase() : 'unknown'
// A short result (especially a single table row) must not clamp the viewport
// to the end of the page. Reserve only the height that was already visible.
function keepDeckPosition() {
  const el = deck.value
  if (!el) return
  const { top, bottom } = el.getBoundingClientRect()
  const tail = el.parentElement.getBoundingClientRect().bottom - bottom
  el.style.setProperty('--deck-offset', Math.floor(top + tail) + 'px')
  return top
}

const selectListGroup = async name => {
  if (name === listGroup.value) return
  const top = keepDeckPosition()
  listGroup.value = name
  if (currentFilter.value !== 'all' && !groupServers.value.some(s => region(s) === currentFilter.value)) currentFilter.value = 'all'
  // The report above the tabs can change height with the selected group.
  await nextTick()
  if (deck.value && Number.isFinite(top)) {
    const dy = deck.value.getBoundingClientRect().top - top
    if (Math.abs(dy) >= 1) window.scrollBy({ top: dy, behavior: 'instant' })
  }
}
watch([listGroups, sitesRemaining, lastSync], ([groups, remaining, synced]) => {
  if (remaining || !synced) return
  if (listGroup.value !== null && !groups.some(g => g.name === listGroup.value)) listGroup.value = null
  if (currentFilter.value !== 'all' && !groupServers.value.some(s => region(s) === currentFilter.value)) currentFilter.value = 'all'
})
const filteredServers = computed(() => {
  const matches = currentFilter.value === 'all' ? groupServers.value : groupServers.value.filter(s =>
    region(s) === currentFilter.value)
  return filterNodes(matches, query.value, nodeSort.value, listMetrics)
})
const listCaption = computed(() => {
  const zh = currentLang.value.startsWith('zh')
  const label = zh ? '个节点' : trans.value.kerfNodes
  const total = groupServers.value.length
  const found = filteredServers.value.length
  if (query.value || currentFilter.value !== 'all') return `${found} / ${total} ${label}`
  if (listGroup.value !== null) return `${listGroup.value || (zh ? '未分组' : 'Ungrouped')} · ${total} ${label}`
  const n = listGroups.value.length
  return `${total} ${label}` + (n ? ` · ${n} ${zh ? '个分组' : trans.value.group}` : '')
})

// Old list preferences used "bar" to mean compact rows. Keep card choices separate.
const viewKey = () => STORAGE.VIEW_PREFERENCE + (kerf.value.layout === 'list' ? ':list:v2' : '')
const isCardView = computed(() => currentView.value === 'bar' || currentView.value === 'ring')
const currentCardComponent = computed(() => currentView.value === 'ring' ? ServerRingCard : ServerBarCard)

const switchView = (viewName) => {
  const normalizedView = normalizeDashboardView(viewName, sysConfig.value.display_mode)
  if (currentView.value === normalizedView) return
  keepDeckPosition()
  currentView.value = normalizedView
  localStorage.setItem(viewKey(), normalizedView)
}

const setFilter = (code) => {
  const nextFilter = code.toLowerCase()
  currentFilter.value = currentFilter.value === nextFilter ? 'all' : nextFilter
}

const formatConnCount = (value) => {
  const number = Number.parseInt(value, 10)
  if (!Number.isFinite(number) || number < 0) return '0'
  return number.toLocaleString('en-US')
}

const formatConnPair = (server) => `${formatConnCount(server.tcp_conn)} / ${formatConnCount(server.udp_conn)}`

const formatSystemOs = (value) => {
  const raw = String(value || '').trim()
  if (!raw) return 'N/A'
  return raw
    .replace(/\s+gnu\/linux(?=\s|$)/gi, '')
    .replace(/\s+linux(?=\s|$)/gi, '')
    .replace(/\s+/g, ' ')
    .trim() || raw
}

const getUpdateTime = (lastUpdated) => {
  if (!lastUpdated) return '-'
  const date = new Date(lastUpdated)
  const diff = now.value - date.getTime()

  const lang = currentLang.value
  // 时间差为负或小于1秒时，显示0秒前
  if (diff < 1000) {
    return lang === 'zh' ? `0${trans.value.secondsAgo}` : `0 ${trans.value.secondsAgo}`
  }

  const seconds = Math.floor(diff / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (seconds < 60) {
    return lang === 'zh' ? `${seconds}${trans.value.secondsAgo}` : `${seconds} ${trans.value.secondsAgo}`
  } else if (minutes < 60) {
    return lang === 'zh' ? `${minutes}${trans.value.minutesAgo}` : `${minutes} ${trans.value.minutesAgo}`
  } else if (hours < 24) {
    return lang === 'zh' ? `${hours}${trans.value.hoursAgo}` : `${hours} ${trans.value.hoursAgo}`
  } else if (days < 30) {
    return lang === 'zh' ? `${days}${trans.value.daysAgo}` : `${days} ${trans.value.daysAgo}`
  } else {
    return date.toLocaleString(undefined, { hour12: false })
  }
}

const PLAYBACK_TICK_MS = 1000
const MAX_BUFFER_SAMPLES_PER_SERVER = 600
const playbackBuffers = new Map()
const nodesByKey = computed(() => new Map(servers.value.map(row => [serverKey(row), row])))

const getServerReportTimestamp = (server, fallback = null) => {
  return normalizeMetricTimestamp(server?.report_timestamp ?? server?.last_updated, fallback)
}

const getServerDisplayTimestamp = (server) => {
  return normalizeMetricTimestamp(server?.display_timestamp, null)
}

const withDisplayTiming = (server, displayTs = null, currentTs = Date.now()) => {
  const reportTs = getServerReportTimestamp(server, null)
  const sampleTs = sampleTime(server) || displayTs || reportTs
  const ownTs = normalizeMetricTimestamp(displayTs, getServerDisplayTimestamp(server) || sampleTs || reportTs)
  const timed = {
    ...server,
    current_timestamp: currentTs
  }
  if (reportTs) {
    timed.report_timestamp = reportTs
    timed.last_updated = reportTs
  }
  if (!sampleTs || !ownTs) return timed
  return {
    ...timed,
    sample_timestamp: sampleTs,
    display_timestamp: ownTs,
    sample_lag_seconds: Math.max(0, Math.floor((ownTs - sampleTs) / 1000))
  }
}

const toLiveSample = (serverId, data, timestamp, reportTs) => {
  if (!serverId || !data) return
  const ts = normalizeMetricTimestamp(timestamp ?? data.sample_timestamp ?? data.last_updated ?? data.timestamp, null)
  if (!ts) return null
  return {
    serverId,
    ts,
    data,
    reportTs
  }
}

const queueLiveSamples = (key, samples, reportTs, { replayCachedReport = false, reportAgeMs = 0 } = {}) => {
  const current = nodesByKey.value.get(key)
  if (!current || !samples.length) return

  const normalized = samples
    .map(sample => toLiveSample(current.id, sample.data, sample.ts, reportTs))
    .filter(Boolean)
    .sort((a, b) => a.ts - b.ts)

  if (normalized.length === 0) return

  const currentTs = sampleTime(current)
  if (replayCachedReport && normalized.at(-1).ts < currentTs) return
  const currentDisplayTs = getServerDisplayTimestamp(current)
  const incoming = replayCachedReport
    ? normalized
    : normalized.filter(sample => !currentTs || sample.ts > currentTs)
  if (incoming.length === 0) return

  const playbackStartTs = resolvePlaybackCursor(incoming[0].ts, currentDisplayTs, {
    replayCachedReport,
    reportAgeMs
  })
  if (playbackStartTs === null) return

  if (incoming.length === 1) {
    playbackBuffers.delete(key)
    const sample = incoming[0]
    applyServerSample(current, sample.data, sample.ts, playbackStartTs, reportTs)
    return
  }

  const unique = []
  const seen = new Set()
  for (const sample of incoming) {
    if (seen.has(sample.ts)) continue
    seen.add(sample.ts)
    unique.push(sample)
  }
  playbackBuffers.set(key, unique.slice(-MAX_BUFFER_SAMPLES_PER_SERVER))
  applyPlaybackSamplesForServer(key, playbackStartTs)
}

const queueLiveMessage = (msg, { replayCachedReport = false, source } = {}) => {
  if (!msg || msg.type !== 'batchUpdate') return

  const messageReportTs = normalizeMetricTimestamp(msg.ts, Date.now())

  const updates = Array.isArray(msg.updates) ? msg.updates : []
  if (!replayCachedReport && updates.length) {
    lastSync.value = Date.now()
    loadFailed.value = false
    failures = 0
  }

  for (const update of updates) {
    if (!update || !update.serverId) continue
    const samples = Array.isArray(update.samples) ? update.samples : []
    const reportTs = normalizeMetricTimestamp(update.reportTs ?? update.report_timestamp, messageReportTs)
    const reportAgeMs = replayCachedReport ? update.reportAgeMs : 0

    const liveSamples = []
    for (const sample of samples) {
      if (!sample || typeof sample !== 'object') continue
      const data = sample.data || sample.payload || sample.metrics
      if (!data) continue
      liveSamples.push({
        ts: sample.ts ?? sample.timestamp ?? data.sample_timestamp ?? data.last_updated ?? data.timestamp ?? update.ts ?? msg.ts,
        data
      })
    }
    const key = serverKey({ source: source ?? update.source, id: update.serverId })
    queueLiveSamples(key, liveSamples, reportTs, { replayCachedReport, reportAgeMs })
  }
}

const replayLatestReportUpdates = (data) => {
  const updates = Array.isArray(data?.latestReportUpdates) ? data.latestReportUpdates : []
  if (updates.length === 0) return
  queueLiveMessage({ type: 'batchUpdate', ts: Date.now(), updates }, { replayCachedReport: true })
}

const applyServerSample = (existing, data, sampleTs, displayTs, reportTs = null) => {
  const currentReportTs = getServerReportTimestamp(existing, null)
  const nextReportTs = normalizeMetricTimestamp(reportTs, currentReportTs || now.value)
  const merged = withDisplayTiming({
    ...data,
    id: existing.id,
    source: existing.source,
    report_timestamp: nextReportTs,
    last_updated: nextReportTs,
    sample_timestamp: sampleTs,
    timestamp: sampleTs
  }, displayTs, now.value)

  Object.assign(existing, merged)
}

const applyPlaybackSamplesForServer = (key, displayTs = null) => {
  const samples = playbackBuffers.get(key)
  if (!samples || samples.length === 0) return
  const server = nodesByKey.value.get(key)
  if (!server) return
  const ownTs = normalizeMetricTimestamp(displayTs, getServerDisplayTimestamp(server))
  if (!ownTs) return

  let selected = null
  while (samples.length > 0 && samples[0].ts <= ownTs) {
    selected = samples.shift()
  }
  if (selected) {
    applyServerSample(server, selected.data, selected.ts, ownTs, selected.reportTs)
  }
  if (samples.length === 0) playbackBuffers.delete(key)
}

const applyPlaybackSamples = () => {
  for (const serverId of Array.from(playbackBuffers.keys())) {
    applyPlaybackSamplesForServer(serverId)
  }
}

const advanceServerClocks = () => {
  const currentTs = now.value
  // Keep row identities stable. Only the clock and any buffered metrics change
  // on a tick; rebuilding the row would recompute every historical chart.
  for (const server of servers.value) {
    const reportTs = getServerReportTimestamp(server, null)
    const isOnline = reportTs && (currentTs - reportTs) < TIME.ONLINE_THRESHOLD_MS
    const sampleTs = sampleTime(server)
    const currentDisplayTs = getServerDisplayTimestamp(server) || sampleTs || reportTs
    const elapsedMs = getPlaybackElapsedMs(currentTs, server.current_timestamp, PLAYBACK_TICK_MS)
    const nextDisplayTs = isOnline && currentDisplayTs ? currentDisplayTs + elapsedMs : currentDisplayTs
    server.current_timestamp = currentTs
    if (nextDisplayTs && sampleTs) {
      server.display_timestamp = nextDisplayTs
      server.sample_lag_seconds = Math.max(0, Math.floor((nextDisplayTs - sampleTs) / 1000))
    }
  }
  applyPlaybackSamples()
}

const runDashboardTick = () => {
  now.value = Date.now()
  advanceServerClocks()
  // Live frames contain metrics for subscribed IDs only. Reconcile the roster
  // and history once per bucket even if the socket never disconnects.
  if (canAutoRefresh() && liveConnected.value && refreshTimer === null &&
      now.value - lastListRead >= historyRefreshMs(sysConfig.value.latency_window)) {
    refreshData()
  }
}

const mergeServersIntoList = (rawServers) => {
  const existing = nodesByKey.value
  return rawServers.map(s => {
    const row = reconcileServer(existing.get(serverKey(s)), s)
    return withDisplayTiming(row, getServerDisplayTimestamp(row) || sampleTime(row), now.value)
  })
}

const loadDashboardConfig = async () => {
  try {
    const localTitle = String(getTitle() || '').trim()
    const config = appConfig || await fetchConfig()
    const siteTitle = String(config?.site_title || '').trim()
    sysConfig.value = {
      ...sysConfig.value,
      site_title: hasMultipleApiBases() && localTitle ? localTitle : (siteTitle || sysConfig.value.site_title),
      display_mode: resolveDisplayMode(config),
      frontend_ws_timeout_minutes: normalizeLiveSocketTimeoutMinutes(config?.frontend_ws_timeout_minutes),
      theme_options: normalizeThemeOptions(config?.theme_options),
      latency_window: config?.latency_window || sysConfig.value.latency_window
    }
  } catch (e) {
    console.log('[INFO] Dashboard config pending...', e)
  }
}

const canAutoRefresh = () => !disposed && !document.hidden &&
  !showLiveTimeoutModal.value && !liveConnectionClosedByUser.value

function scheduleFallback() {
  if (!canAutoRefresh() || (allSitesRead && liveConnected.value && !loadFailed.value)) {
    clearTimeout(refreshTimer)
    refreshTimer = null
    polling.value = false
    return
  }
  if (lastSync.value && !liveConnected.value) polling.value = true
  // Repeated socket errors must not postpone a pending HTTP refresh.
  if (refreshTimer !== null) return
  refreshTimer = setTimeout(() => {
    refreshTimer = null
    if (!canAutoRefresh()) return
    polling.value = true
    refreshData()
  }, nextRefreshDelay(failures, lastSync.value))
}

function displayData(data) {
  now.value = Date.now()
  servers.value = mergeServersIntoList(data.servers)
  sysConfig.value = {
    show_price: data.sysConfig?.show_price ?? true,
    show_expire: data.sysConfig?.show_expire ?? true,
    show_tf: data.sysConfig?.show_tf ?? true,
    show_three_net_details: data.sysConfig?.show_three_net_details ?? false,
    custom_ct_name: data.sysConfig?.custom_ct_name || sysConfig.value.custom_ct_name,
    custom_cu_name: data.sysConfig?.custom_cu_name || sysConfig.value.custom_cu_name,
    custom_cm_name: data.sysConfig?.custom_cm_name || sysConfig.value.custom_cm_name,
    custom_bd_name: data.sysConfig?.custom_bd_name || sysConfig.value.custom_bd_name,
    node_1_name: data.sysConfig?.node_1_name || sysConfig.value.node_1_name,
    node_2_name: data.sysConfig?.node_2_name || sysConfig.value.node_2_name,
    node_3_name: data.sysConfig?.node_3_name || sysConfig.value.node_3_name,
    node_4_name: data.sysConfig?.node_4_name || sysConfig.value.node_4_name,
    frontend_ws_timeout_minutes: sysConfig.value.frontend_ws_timeout_minutes,
    display_mode: normalizeDisplayMode(data.sysConfig?.display_mode),
    site_title: sysConfig.value.site_title || DEFAULT_SITE_TITLE,
    theme_options: sysConfig.value.theme_options,
    latency_window: data.sysConfig?.latency_window || sysConfig.value.latency_window
  }

  lastSync.value = now.value
  loadFailed.value = false
  isLoading.value = false
}

async function refreshData() {
  if (refreshing.value || disposed) return
  const epoch = visibilityEpoch
  const obsolete = () => disposed || epoch !== visibilityEpoch
  const firstLoad = !lastSync.value
  refreshing.value = true
  lastListRead = Date.now()
  clearTimeout(refreshTimer)
  refreshTimer = null
  const bases = getApiBases()
  const multi = bases.length > 1
  try {
    let data
    if (multi) {
      sitesRemaining.value = bases.length
      data = await fetchServersAllWithProgress(partial => {
        if (obsolete()) return
        sitesRemaining.value--
        allSitesRead = partial.received === bases.length
        // Only progressive-render the first load. During refresh, don't make
        // every slow site vanish each time the fastest one returns.
        if (firstLoad && partial.received) displayData(partial)
        if (partial.corsErrorSites.length && !hasCorsError.value) hasCorsError.value = [...partial.corsErrorSites]
      })
      if (obsolete()) return
      if (!firstLoad) displayData(data)
    } else {
      data = await fetchServersAll(takeServerPrefetch())
      if (obsolete()) return
      displayData(data)
      summary.save(listGroup.value === null ? stats.value : listSummary(servers.value, listMetrics.online), lastSync.value)
    }
    failures = 0
    for (const [key, samples] of playbackBuffers) {
      const row = nodesByKey.value.get(key)
      if (!row || samples.at(-1)?.ts <= sampleTime(row)) playbackBuffers.delete(key)
    }
    replayLatestReportUpdates(data)
    const ids = JSON.stringify(servers.value.map(serverKey).sort())
    if (canAutoRefresh() && (ids !== subscribedIds || !liveSockets.length)) {
      subscribedIds = ids
      startLiveSocket()
    }
  } catch {
    if (obsolete()) return
    failures++
    loadFailed.value = true
    isLoading.value = false
  } finally {
    if (!obsolete()) {
      refreshing.value = false
      sitesRemaining.value = 0
      scheduleFallback()
    }
  }
}

// -------------------------------------------------------------------------
// 实时推送：
//   - 订阅 "all"，收到任何服务器的更新都会合并对应 server 的指标
// -------------------------------------------------------------------------
let liveSockets = []
let timeUpdateInterval = null

const stopLiveSockets = () => {
  clearTimeout(refreshTimer)
  refreshTimer = null
  if (liveSockets.length === 0) return
  liveSockets.forEach(socket => {
    if (socket) socket.close()
  })
  liveSockets = []
  liveConnected.value = false
}

const startLiveSocket = () => {
  if (typeof document !== 'undefined' && document.hidden) {
    stopLiveSockets()
    return
  }

  stopLiveSockets()
  const bases = getApiBases()

  // 按 source 分组，每个 apiBase 只传自己的 server IDs
  const idsByIndex = new Map()
  for (const s of servers.value) {
    if (!s.id || !s.source) continue
    const idx = bases.indexOf(s.source)
    if (idx === -1) continue
    if (!idsByIndex.has(idx)) idsByIndex.set(idx, [])
    idsByIndex.get(idx).push(s.id)
  }

  // 为每个 API base 创建独立的 WebSocket 连接，跳过没有服务器的 base
  liveSockets = bases.map((_, index) => {
    const ids = idsByIndex.get(index)
    if (!ids || ids.length === 0) return null
    return createLiveSocket('all', {
      replay: false,
      timeoutMinutes: sysConfig.value.frontend_ws_timeout_minutes,
      onMessage: msg => queueLiveMessage(msg, { source: bases[index] }),
      onTimeout: () => {
        showLiveTimeoutModal.value = true
      },
      onStatus: () => {
        liveConnected.value = liveSockets.length > 0 && liveSockets.every(s => s.isConnected)
        if (!refreshing.value) scheduleFallback()
      }
    }, index, ids)
  }).filter(Boolean)
  if (!refreshing.value) scheduleFallback()
}

const closeLiveConnection = () => {
  showLiveTimeoutModal.value = false
  liveConnectionClosedByUser.value = true
  stopLiveSockets()
}

const continueLiveConnection = () => {
  showLiveTimeoutModal.value = false
  liveConnectionClosedByUser.value = false
  if (liveSockets.length === 0) {
    startLiveSocket()
    return
  }
  liveSockets.forEach(socket => socket?.reconnect())
}

const startClock = () => {
  if (disposed || document.hidden || timeUpdateInterval !== null) return
  runDashboardTick()
  timeUpdateInterval = setInterval(runDashboardTick, PLAYBACK_TICK_MS)
}

const handleVisibility = () => {
  if (document.hidden) {
    visibilityEpoch++
    refreshing.value = false
    sitesRemaining.value = 0
    clearInterval(timeUpdateInterval)
    timeUpdateInterval = null
    stopLiveSockets()
  } else {
    startClock()
    if (canAutoRefresh()) refreshData()
  }
}

const getServerLink = (server) => {
  const bases = getApiBases()
  const path = `/server/${encodeURIComponent(server.id)}`
  const apiIndex = bases.indexOf(server.source)
  return apiIndex > 0 ? `${path}?apiIndex=${apiIndex}` : path
}

const goToServer = (server, event) => {
  // The probe link handles its own navigation, including modified clicks.
  if (event?.target.closest('a')) return
  const path = getServerLink(server)
  router.push(event?.target.closest('.table-latency') ? latencyLink(path) : path)
}

const handleThemeOptionsChanged = (event) => {
  sysConfig.value = {
    ...sysConfig.value,
    theme_options: normalizeThemeOptions(event.detail)
  }
}

onMounted(async () => {
  await loadDashboardConfig()
  if (disposed) return
  const rawSavedView = localStorage.getItem(viewKey())
  const savedView = normalizeDashboardView(rawSavedView, kerf.value.layout === 'list' ? 'list' : sysConfig.value.display_mode)
  currentView.value = savedView
  if (rawSavedView && rawSavedView !== savedView) {
    localStorage.setItem(viewKey(), savedView)
  }
  document.addEventListener('visibilitychange', handleVisibility)
  await refreshData()
  await nextTick()
  if (disposed) return
  window.addEventListener('theme-options-changed', handleThemeOptionsChanged)

  startClock()
})

onUnmounted(() => {
  disposed = true
  document.removeEventListener('visibilitychange', handleVisibility)
  window.removeEventListener('theme-options-changed', handleThemeOptionsChanged)
  if (timeUpdateInterval) clearInterval(timeUpdateInterval)
  stopLiveSockets()
})
const { rememberNode, restored } = useDashboardReturn({ currentFilter, query, nodeSort, listGroup, reportLimit, lastSync, sitesRemaining })
</script>
