<template>
  <div class="container kerf-dashboard" @click.capture="rememberNode" :style="accentStyle(kerf.accent)" :data-country="kerf.country_style" :class="{ 'mikus-dashboard': isMikusTheme, 'kerf-list-mode': listMode, restoring: restored }">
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
      :list-rows="listMode ? filteredServers : null" :node-sort="nodeSort"
      @query="query = $event" @sort="nodeSort = $event" :title="sysConfig.site_title" :stats="listMode ? listStats : stats" :filter="currentFilter"
      :live="liveConnected" :busy="refreshing" :failed="loadFailed" :at="lastSync" :link="getServerLink"
      :paused="showLiveTimeoutModal || liveConnectionClosedByUser" :polling="polling"
      @region="setFilter" @refresh="refreshData" />

    <div class="kerf-section" id="nodes">
      <h2>{{ trans.kerfNodes }}</h2>
      <p v-if="listMode">{{ listCaption }}</p>
      <p v-else>{{ trans.servers }} {{ filteredServers.length }} · {{ trans.group }} {{ groupedServers.length }}</p>
      <button v-if="query || nodeSort || currentFilter !== 'all'" class="kerf-reset" type="button"
        @click="query = ''; nodeSort = ''; currentFilter = 'all'">
        {{ [currentFilter !== 'all' ? currentFilter.toUpperCase() : '',query,nodeSort].filter(Boolean).join(' · ') }} · {{ trans.themeConfigReset }} ×
      </button>
    </div>
    <div class="nav-area">
      <div class="header-row">
        <div class="controls-group">
          <div ref="viewToggle" class="view-toggle" role="group" :aria-label="trans.displayMode">
            <button v-for="view in views" :key="view.id" type="button" class="toggle-btn"
              :class="{ active: currentView === view.id }" :aria-pressed="currentView === view.id"
              :data-view="view.id" @click="switchView(view.id)">
              <span aria-hidden="true">{{ view.icon }}</span>{{ view.label }}
            </button>
          </div>
        </div>
      </div>
      <div v-show="!listMode && filterOptionEntries.length" class="filter-wrap" ref="filterWrap">
        <div class="filter-bar" id="ajax-filters">
          <button
            v-for="item in visibleFilterOptions"
            :key="item.code"
            type="button"
            class="filter-tag"
            :class="{ active: currentFilter === item.code, 'filter-tag-unknown': item.code === 'unknown' }"
            :data-filter="item.code"
            @click="setFilter(item.code)"
          >
            <span v-if="item.code === 'unknown'" class="filter-tag-icon">🏳️</span>
            <img v-else-if="item.flagCode && kerf.country_style !== 'text'" :src="getPublicAssetUrl('flags/' + item.flagCode + '.svg')" :alt="item.code">
            <span class="filter-tag-label">{{ item.label }}</span>
            <span class="filter-tag-count">{{ item.count }}</span>
          </button>
          <div v-if="overflowFilterOptions.length > 0" class="filter-more" :class="{ active: isOverflowFilterActive }">
            <button
              type="button"
              class="filter-tag filter-more-btn"
              :class="{ active: isOverflowFilterActive }"
              @click.stop="toggleFilterMore"
            >
              <span class="filter-tag-label">{{ filterMoreLabel }}</span>
              <span class="filter-tag-count">{{ overflowFilterOptions.length }}</span>
            </button>
            <div v-if="filterMoreOpen" class="filter-more-menu">
              <button
                v-for="item in overflowFilterOptions"
                :key="item.code"
                type="button"
                class="filter-tag filter-more-item"
                :class="{ active: currentFilter === item.code, 'filter-tag-unknown': item.code === 'unknown' }"
                :data-filter="item.code"
                @click="setFilter(item.code)"
              >
                <span v-if="item.code === 'unknown'" class="filter-tag-icon">🏳️</span>
                <img v-else-if="item.flagCode && kerf.country_style !== 'text'" :src="getPublicAssetUrl('flags/' + item.flagCode + '.svg')" :alt="item.code">
                <span class="filter-tag-label">{{ item.label }}</span>
                <span class="filter-tag-count">{{ item.count }}</span>
              </button>
            </div>
          </div>
        </div>
        <div ref="filterMeasure" class="filter-measure" aria-hidden="true">
          <button
            v-for="item in filterOptionEntries"
            :key="item.code"
            type="button"
            class="filter-tag filter-measure-tag"
          >
            <span v-if="item.code === 'unknown'" class="filter-tag-icon">🏳️</span>
            <img v-else-if="item.flagCode && kerf.country_style !== 'text'" :src="getPublicAssetUrl('flags/' + item.flagCode + '.svg')" :alt="item.code">
            <span class="filter-tag-label">{{ item.label }}</span>
            <span class="filter-tag-count">{{ item.count }}</span>
          </button>
          <button ref="filterMoreMeasure" type="button" class="filter-tag filter-more-btn">
            <span class="filter-tag-label">{{ filterMoreLabel }}</span>
            <span class="filter-tag-count">{{ filterOptionEntries.length }}</span>
          </button>
        </div>
      </div>
    </div>

    <KerfListSummary v-if="listMode" :groups="listGroups" :stats="listStats" :selected="listGroup"
      @select="selectListGroup" />
    <div v-else class="global-stats" :class="{ 'mikus-global-stats': isMikusTheme }">
      <div v-if="isMikusTheme" class="mikus-stats-mascot" aria-hidden="true">
        <img class="mikus-stats-mascot-img" :src="mikusAsset('QWQ.webp')" alt="">
      </div>
      <div class="stat-item">
        <div class="stat-label">{{ trans.servers }}</div>
        <div class="stat-main-value stat-main-value-sm stat-sub-info">
          <span class="stat-online-color">{{ trans.online }}:{{ stats.online }}</span>
          <span class="stat-sep">|</span>
          <span class="stat-offline-color">{{ trans.offline }}:{{ stats.offline }}</span>
        </div>
      </div>
      <div class="stat-item">
        <div class="stat-label">{{ trans.totalTraffic }}</div>
        <div class="stat-main-value stat-main-value-sm">
          <span>↓ {{ formatBytes(stats.globalNetRx) }}</span>
          <span class="stat-sep">|</span>
          <span>↑ {{ formatBytes(stats.globalNetTx) }}</span>
        </div>
      </div>
      <div class="stat-item" :class="{ 'stat-item-full': !cardConfig.show_price }">
        <div class="stat-label">{{ trans.realtimeSpeed }}</div>
        <div class="stat-main-value stat-main-value-sm">
          <span class="stat-net-down-color">↓ {{ formatBytes(stats.globalSpeedIn) }}/s</span>
          <span class="stat-sep">|</span>
          <span class="stat-net-up-color">↑ {{ formatBytes(stats.globalSpeedOut) }}/s</span>
        </div>
      </div>
      <div
        v-if="cardConfig.show_price"
        class="stat-item stat-action-item"
        @click="financeModalOpen = true"
      >
        <div class="stat-label">{{ trans.remainingValue }}</div>
        <div class="stat-main-value stat-main-value-sm">
          {{ formattedRemainingValue.symbol }}{{ formattedRemainingValue.value }}
          <span class="finance-currency-code">{{ formattedRemainingValue.currency }}</span>
        </div>
      </div>
    </div>

    <div v-if="listMode" id="view-list" class="kerf-list">
      <div v-if="!filteredServers.length" class="empty-state">{{ servers.length ? trans.noData : trans.noServer }}</div>
      <KerfListRow v-for="(server, i) in filteredServers" :key="serverKey(server)"
        :style="restored ? null : { '--row-index': Math.min(i, 12) }"
        :server="server" :sys-config="cardConfig" :data-kerf-node="getServerLink(server)" :to="getServerLink(server)" />
    </div>
    <div id="view-card" v-else-if="isCardView" class="view-panel" :class="{ active: isCardView, 'high-density': filteredServers.length > 12 }">
      <div v-if="groupedServers.length === 0" class="empty-state">
        <template v-if="servers.length">{{ trans.noData }}</template>
        <template v-else>[!] {{ trans.noServer }} <a href="/admin#/admin" class="admin-link-color">{{ trans.backToAdmin }}</a>{{ trans.noServerSuffix }}</template>
      </div>
      <div v-else>
        <div v-for="group in groupedServers" :key="group.name" class="group-section">
          <div class="group-header" :data-group="group.name">
            <span class="prompt-sign">#</span> {{ group.name }} <span class="group-count">[{{ group.servers.length }}]</span>
          </div>
          <div class="servers-grid">
            <component
              :is="currentCardComponent"
              v-for="server in group.servers"
              :key="serverKey(server) + currentView"
              :server="server"
              :sys-config="cardConfig"
              :data-kerf-node="getServerLink(server)"
              :to="getServerLink(server)"
            />
          </div>
        </div>
      </div>
    </div>

    <div id="view-table" v-if="currentView === 'table'" class="view-panel" :class="{ active: currentView === 'table' }">
      <div class="table-container">
        <table class="terminal-table">
          <thead>
            <tr>
              <th></th>
              <th>{{ trans.hostname }}</th>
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
              <td class="table-empty-state" colspan="12">
                <div class="loading-spinner-small"></div>
                <span>$ {{ trans.loading }}</span>
              </td>
            </tr>
            <tr v-else-if="filteredServers.length === 0">
              <td class="table-empty-state" colspan="12">[*] {{ trans.noData }}</td>
            </tr>
            <tr 
              v-for="server in filteredServers" 
              :key="getServerLink(server)"
              :data-kerf-node="getServerLink(server)"
              @click="goToServer(server)"
              class="table-cursor-pointer"
              :data-region="(server.region || 'xx').toLowerCase()"
            >
              <td class="table-center-cell">
                <div class="status-indicator table-status-indicator-inline" :style="{ background: getStatusColor(server) }"></div>
              </td>
              <td><b class="table-server-name">{{ server.name }}</b></td>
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
              <td>{{ formatBytes(server.net_in_speed) }}/s</td>
              <td>{{ formatBytes(server.net_out_speed) }}/s</td>
              <td class="update-time label-small">{{ getUpdateTime(server.last_updated) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div id="view-map" class="view-panel" :class="{ active: currentView === 'map' }">
      <div class="map-wrapper">
        <div ref="mapContainer" id="map-container"></div>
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

    <div v-if="financeModalOpen" class="modal-overlay active" @click.self="financeModalOpen = false">
      <div class="modal-dialog finance-modal-dialog">
        <div class="modal-header">
          <div class="modal-title">$ finance --summary</div>
          <button class="modal-close" @click="financeModalOpen = false">✕</button>
        </div>

        <div class="finance-summary-grid">
          <div v-for="item in financeSummaryItems" :key="item.label" class="finance-summary-card">
            <div class="finance-summary-label">{{ item.label }}</div>
            <div class="finance-summary-value">
              <span class="finance-summary-symbol">{{ item.symbol }}</span>{{ item.value }}
            </div>
          </div>
        </div>

        <div class="finance-rate-toolbar">
          <div>
            <div class="finance-section-label">{{ trans.todayExchangeRates }}</div>
            <div class="finance-source-text">{{ trans.exchangeRateSource }}: {{ financeRateSourceText }}</div>
          </div>
          <label class="finance-currency-picker">
            <span>{{ trans.exchangeRateBase }}</span>
            <select :value="financeCurrency" class="form-select" @change="setFinanceCurrency">
              <option v-for="currency in financeRateCurrencies" :key="currency" :value="currency">
                {{ currency }}
              </option>
            </select>
          </label>
        </div>

        <div class="finance-rate-grid">
          <div v-for="row in exchangeRateRows" :key="row.currency" class="finance-rate-row">
            <span>{{ row.currency }}</span>
            <b>{{ row.targetSymbol }}{{ row.rate }}</b>
          </div>
        </div>

        <div class="finance-modal-meta">
          <span>{{ trans.configuredPrices }}: {{ financeSummary.configuredCount }}</span>
          <span>{{ trans.expired }}: {{ financeSummary.expiredCount }}</span>
          <span>{{ trans.financeMissingExpire }}: {{ financeSummary.missingExpireCount }}</span>
        </div>

        <div class="modal-footer flex-justify-end">
          <button @click="financeModalOpen = false" class="btn">OK</button>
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
import { readKerf, filterNodes, accentStyle, accents, listGroups as collectGroups, listSummary } from '../utils/kerf.js'
import KerfListSummary from '../components/KerfListSummary.vue'
import KerfListRow from '../components/KerfListRow.vue'
import KerfOverview from '../components/KerfOverview.vue'
import { dashboardSnapshot, nextRefreshDelay } from '../utils/dashboardSnapshot.js'
import { historyRefreshMs, reconcileServer, sampleTime, serverKey } from '../utils/dashboardRealtime.js'
import TerminalHeader from '../components/TerminalHeader.vue'
import ServerBarCard from '../components/ServerBarCard.vue'
import ServerRingCard from '../components/ServerRingCard.vue'
import Footer from '../components/Footer.vue'
import OsIcon from '../components/OsIcon.vue'
import LiveConnectionTimeoutModal from '../components/LiveConnectionTimeoutModal.vue'
import { fetchConfig, fetchServersAll, fetchServersAllWithProgress, formatBytes, createLiveSocket, getFlagRegionCode, isServerOnline, normalizeLiveSocketTimeoutMinutes } from '../utils/api.js'
import { calcTrafficUsagePercent, getUsageColor, getTrafficUsageBytes } from '../composables/useServerCardData'
import { getTitle, hasMultipleApiBases, getApiBases, getPublicAssetUrl } from '../utils/config'
import { currentLang, useTranslation } from '../utils/i18n.js'
import { TIME, DEFAULT_SITE_TITLE, STORAGE, LATENCY_WINDOW } from '../utils/constants'
import { normalizeTimestamp as normalizeMetricTimestamp } from '../utils/time.js'
import { normalizeDashboardView, normalizeDisplayMode, resolveDisplayMode } from '../utils/displayMode.js'
import { getPlaybackElapsedMs, resolvePlaybackCursor } from '../utils/playback.js'
import { getMikusAssetUrl, isMikusThemeEnabled, normalizeThemeOptions, setMikusThemeClass } from '../utils/themeOptions.js'
import {
  CURRENCY_SYMBOLS,
  DEFAULT_EXCHANGE_RATES,
  DISPLAY_FINANCE_CURRENCIES,
  calculateFinanceSummary,
  convertCnyAmount,
  formatFinanceAmount,
  getDailyExchangeRates,
  getStoredFinanceCurrency,
  normalizeFinanceCurrency,
  setStoredFinanceCurrency
} from '../utils/finance.js'

const servers = ref([])
const stats = ref({ total: '-', online: 0, offline: 0, globalNetRx: 0, globalNetTx: 0, globalSpeedIn: 0, globalSpeedOut: 0 })
const unknownStats = ref(0)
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
let ratesRequested = false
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
  ...sysConfig.value, kerf: kerf.value, show_price: sysConfig.value.show_price && kerf.value.show_price
}))
const query = ref('')
const nodeSort = ref('')
const regionStats = ref({})
const currentView = ref('bar')
const viewToggle = ref(null)
const listMode = computed(() => currentView.value === 'list')
const listGroup = ref(null)
const reportLimit = ref(null)
const currentFilter = ref('all')
const filterWrap = ref(null)
const filterMeasure = ref(null)
const filterMoreMeasure = ref(null)
const filterVisibleCount = ref(Number.POSITIVE_INFINITY)
const filterMoreOpen = ref(false)
const mapInitialized = ref(false)
const liveConnected = ref(false)
const isLoading = ref(true)
const sitesRemaining = ref(0)
const hasCorsError = ref(null)
const financeModalOpen = ref(false)
const showLiveTimeoutModal = ref(false)
const financeCurrency = ref('CNY')
const exchangeRates = ref(DEFAULT_EXCHANGE_RATES)
const exchangeRateSource = ref('default')
const now = ref(Date.now())
const router = useRouter()

const trans = useTranslation()
const financeRateCurrencies = DISPLAY_FINANCE_CURRENCIES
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

const financeSummary = computed(() => calculateFinanceSummary(servers.value, exchangeRates.value, now.value))
const formattedRemainingValue = computed(() => formatFinanceMetric(financeSummary.value.remainingValueCNY))
const formattedTotalValue = computed(() => formatFinanceMetric(financeSummary.value.totalValueCNY))
const formattedMonthlyAverageCost = computed(() => formatFinanceMetric(financeSummary.value.monthlyAverageCostCNY))

const createFinanceSummaryItem = (label, metric) => ({
  label,
  symbol: metric.symbol,
  value: metric.value
})

const financeSummaryItems = computed(() => [
  createFinanceSummaryItem(trans.value.totalValue, formattedTotalValue.value),
  createFinanceSummaryItem(trans.value.remainingValue, formattedRemainingValue.value),
  createFinanceSummaryItem(trans.value.monthlyAverageCost, formattedMonthlyAverageCost.value)
])

const exchangeRateRows = computed(() => {
  const baseRate = exchangeRates.value[financeCurrency.value] || DEFAULT_EXCHANGE_RATES[financeCurrency.value] || 1
  return financeRateCurrencies.map(currency => {
    const targetRate = exchangeRates.value[currency] || DEFAULT_EXCHANGE_RATES[currency] || 1
    const rate = targetRate / baseRate
    return {
      currency,
      targetSymbol: CURRENCY_SYMBOLS[currency] || '',
      rate: new Intl.NumberFormat('zh-CN', {
        maximumFractionDigits: 6,
        minimumFractionDigits: 6
      }).format(rate)
    }
  })
})

const financeRateSourceText = computed(() => {
  const sourceText = {
    network: trans.value.financeRateNetwork,
    cache: trans.value.financeRateCache,
    'stale-cache': trans.value.financeRateStaleCache,
    default: trans.value.financeRateDefault
  }
  return sourceText[exchangeRateSource.value] || sourceText.default
})

const formatFinanceMetric = (amountCNY) => {
  return formatFinanceAmount(convertCnyAmount(amountCNY, financeCurrency.value, exchangeRates.value), financeCurrency.value)
}

const setFinanceCurrency = (event) => {
  const currency = normalizeFinanceCurrency(event?.target?.value)
  financeCurrency.value = currency
  setStoredFinanceCurrency(currency)
}

const loadFinanceRates = async () => {
  if (ratesRequested || listMode.value || !cardConfig.value.show_price || !servers.value.length) return
  ratesRequested = true
  try {
    const { rates, source } = await getDailyExchangeRates()
    exchangeRates.value = rates
    exchangeRateSource.value = source
  } catch (e) {
    console.log('[INFO] Finance rates fallback:', e)
    exchangeRates.value = DEFAULT_EXCHANGE_RATES
    exchangeRateSource.value = 'default'
  }
}

const filterOptions = computed(() => {
  const normalizedStats = {}
  for (const code in regionStats.value) {
    const lower = code.toLowerCase()
    if (lower === 'xx') continue
    normalizedStats[lower] = regionStats.value[code]
  }
  const sortedRegionStats = Object.fromEntries(
    Object.entries(normalizedStats).sort(([codeA, countA], [codeB, countB]) => {
      if (countB !== countA) return countB - countA
      return codeA.localeCompare(codeB)
    })
  )
  const opts = { ...sortedRegionStats }
  if (unknownStats.value > 0) opts.unknown = unknownStats.value
  return opts
})

const getFilterLabel = (code) => {
  if (code === 'unknown') return '?'
  return code.toUpperCase()
}

const filterOptionEntries = computed(() => Object.entries(filterOptions.value).map(([code, count]) => ({
  code,
  count,
  label: getFilterLabel(code),
  flagCode: code !== 'all' && code !== 'unknown' ? getFlagRegionCode(code) : ''
})))

const filterMoreLabel = computed(() => trans.value.filterMore)
const visibleFilterOptions = computed(() => filterOptionEntries.value.slice(0, filterVisibleCount.value))
const overflowFilterOptions = computed(() => filterOptionEntries.value.slice(filterVisibleCount.value))
const isOverflowFilterActive = computed(() => overflowFilterOptions.value.some(item => item.code === currentFilter.value))

let filterResizeObserver = null
let filterMeasureTimer = null

const getFilterMaxRows = () => window.matchMedia('(max-width: 768px)').matches ? 2 : 1

const getWrappedRowCount = (widths, wrapWidth, gap) => {
  if (widths.length === 0) return 0

  let rows = 1
  let rowWidth = 0

  for (const width of widths) {
    const nextWidth = rowWidth > 0 ? rowWidth + gap + width : width
    if (nextWidth <= wrapWidth || rowWidth === 0) {
      rowWidth = nextWidth
    } else {
      rows += 1
      rowWidth = width
    }
  }

  return rows
}

const updateFilterVisibleCount = () => {
  const entries = filterOptionEntries.value
  const wrapEl = filterWrap.value
  const measureEl = filterMeasure.value
  if (!wrapEl || !measureEl || entries.length === 0) {
    filterVisibleCount.value = entries.length
    return
  }

  const wrapWidth = wrapEl.clientWidth
  const itemEls = Array.from(measureEl.querySelectorAll('.filter-measure-tag'))
  if (wrapWidth <= 0 || itemEls.length === 0) return

  const gap = Number.parseFloat(window.getComputedStyle(measureEl).columnGap) || 0
  const itemWidths = itemEls.map(el => el.offsetWidth)
  const maxRows = getFilterMaxRows()

  if (getWrappedRowCount(itemWidths, wrapWidth, gap) <= maxRows) {
    filterVisibleCount.value = entries.length
    filterMoreOpen.value = false
    return
  }

  const moreWidth = filterMoreMeasure.value?.offsetWidth || 70
  let visibleCount = 0

  for (let index = 0; index < itemWidths.length; index += 1) {
    const nextVisibleCount = index + 1
    const testWidths = [...itemWidths.slice(0, nextVisibleCount), moreWidth]
    if (getWrappedRowCount(testWidths, wrapWidth, gap) > maxRows) break
    visibleCount = nextVisibleCount
  }

  filterVisibleCount.value = Math.max(1, Math.min(visibleCount, entries.length - 1))
}

const scheduleFilterMeasurement = () => {
  if (filterMeasureTimer) clearTimeout(filterMeasureTimer)
  filterMeasureTimer = setTimeout(async () => {
    filterMeasureTimer = null
    await nextTick()
    updateFilterVisibleCount()
  }, 0)
}

const toggleFilterMore = () => {
  filterMoreOpen.value = !filterMoreOpen.value
}

const closeFilterMoreOnOutsideClick = (event) => {
  if (!filterWrap.value?.contains(event.target)) filterMoreOpen.value = false
}

watch(
  () => filterOptionEntries.value.map(item => `${item.code}:${item.count}:${item.label}`).join('|'),
  scheduleFilterMeasurement,
  { flush: 'post' }
)

watch(filterMoreLabel, scheduleFilterMeasurement, { flush: 'post' })

// In Kerf's list, the selected group scopes the overview, stats and report.
// Search and region filters further narrow the rows and the report only.
const listGroups = computed(() => collectGroups(servers.value))
const listMetrics = {
  online: s => isServerOnline(s, s.current_timestamp || now.value),
  usage: getTrafficUsageBytes
}
const groupServers = computed(() => listMode.value && listGroup.value !== null
  ? servers.value.filter(s => (s.server_group || '') === listGroup.value)
  : servers.value)
const listStats = computed(() => listSummary(groupServers.value, listMetrics.online, listMetrics.usage))
const region = s => s.region && s.region.toLowerCase() !== 'xx' ? s.region.toLowerCase() : 'unknown'
const selectListGroup = name => {
  listGroup.value = name
  if (!groupServers.value.some(s => region(s) === currentFilter.value)) currentFilter.value = 'all'
}
watch([listGroups, sitesRemaining, lastSync], ([groups, remaining, synced]) => {
  if (remaining || !synced) return
  if (listGroup.value !== null && !groups.some(g => g.name === listGroup.value)) listGroup.value = null
  if (currentFilter.value !== 'all' && !servers.value.some(s => region(s) === currentFilter.value)) currentFilter.value = 'all'
})
const filteredServers = computed(() => {
  const matches = currentFilter.value === 'all' ? groupServers.value : groupServers.value.filter(s =>
    region(s) === currentFilter.value)
  return filterNodes(matches, query.value, nodeSort.value, listMode.value ? listMetrics : null)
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

const groupedServers = computed(() => {
  const groups = new Map()
  for (const server of filteredServers.value) {
    const name = nodeSort.value ? trans.value.kerfNodes : (server.server_group || 'Default')
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push(server)
  }
  return Array.from(groups, ([name, servers]) => ({ name, servers }))
})

// Old list preferences used "bar" to mean compact rows. Keep card choices separate.
const viewKey = () => STORAGE.VIEW_PREFERENCE + (kerf.value.layout === 'list' ? ':list:v2' : '')
const isCardView = computed(() => currentView.value === 'bar' || currentView.value === 'ring')
const currentCardComponent = computed(() => currentView.value === 'ring' ? ServerRingCard : ServerBarCard)

const switchView = (viewName) => {
  const normalizedView = normalizeDashboardView(viewName, sysConfig.value.display_mode)
  const crossingList = (normalizedView === 'list') !== listMode.value
  const top = crossingList ? viewToggle.value?.getBoundingClientRect().top : undefined
  currentView.value = normalizedView
  // The user may have chosen a different region outside this group's scope.
  if (listMode.value && listGroup.value !== null && currentFilter.value !== 'all' &&
      !groupServers.value.some(s => region(s) === currentFilter.value)) listGroup.value = null
  filterMoreOpen.value = false
  localStorage.setItem(viewKey(), normalizedView)
  if (crossingList) nextTick(() => {
    if (!listMode.value) {
      scheduleFilterMeasurement()
      loadFinanceRates()
    }
    // Keep the view buttons under the user's finger as the overview changes height.
    if (viewToggle.value && top >= 0 && top < window.innerHeight) {
      window.scrollBy({ top: viewToggle.value.getBoundingClientRect().top - Math.max(top, listMode.value ? 64 : 0), behavior: 'instant' })
    }
  })
  if (normalizedView === 'map' && !mapInitialized.value) {
    initMap()
    mapInitialized.value = true
  } else if (normalizedView === 'map' && window.myMap) {
    nextTick(() => window.myMap?.invalidateSize())
  }
}

const setFilter = (code) => {
  const nextFilter = code.toLowerCase()
  currentFilter.value = currentFilter.value === nextFilter ? 'all' : nextFilter
  filterMoreOpen.value = false
}

const getStatusColor = (server) => {
  return isServerOnline(server) ? 'var(--accent-green)' : 'var(--accent-red)'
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

const recomputeStats = (currentTs = Date.now()) => {
  const list = servers.value || []
  let online = 0
  let speedIn = 0, speedOut = 0, netRx = 0, netTx = 0
  const regionCounts = Object.create(null)
  let unknownCount = 0
  for (const s of list) {
    if (isServerOnline(s, currentTs)) {
      online++
      speedIn += parseFloat(s.net_in_speed) || 0
      speedOut += parseFloat(s.net_out_speed) || 0
    }
    netRx += parseFloat(s.net_rx) || 0
    netTx += parseFloat(s.net_tx) || 0
    if (s.region && s.region.toLowerCase() !== 'xx') {
      const key = String(s.region).toUpperCase()
      regionCounts[key] = (regionCounts[key] || 0) + 1
    } else {
      unknownCount++
    }
  }
  stats.value = {
    total: list.length,
    online,
    offline: list.length - online,
    globalNetRx: netRx,
    globalNetTx: netTx,
    globalSpeedIn: speedIn,
    globalSpeedOut: speedOut
  }
  const codes = Object.keys(regionCounts)
  if (codes.length !== Object.keys(regionStats.value).length || codes.some(k => regionCounts[k] !== regionStats.value[k])) {
    regionStats.value = regionCounts
  }
  unknownStats.value = unknownCount
}

const runDashboardTick = () => {
  now.value = Date.now()
  advanceServerClocks()
  recomputeStats(now.value)
  if (currentView.value === 'map') drawMarkers()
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
  recomputeStats(now.value)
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
  drawMarkers()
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
      summary.save(stats.value, lastSync.value)
    }
    if (firstLoad || failures) {
      await nextTick()
      if (obsolete()) return
      scheduleFilterMeasurement()
      if (currentView.value === 'map' && !mapInitialized.value) switchView('map')
    }
    loadFinanceRates()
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
let themeObserver = null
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

const initMap = () => {
  if (!window.L) {
    const script = document.createElement('script')
    script.src = getPublicAssetUrl('files/leaflet.js')
    script.onload = () => {
      loadLeafletCSS()
    }
    document.head.appendChild(script)
  } else {
    loadLeafletCSS()
  }
}

const loadLeafletCSS = () => {
  if (disposed) return
  if (document.querySelector('link[data-kerf-leaflet]')?.sheet) return createMap()
  const link = document.createElement('link')
  link.dataset.kerfLeaflet = ''
  link.rel = 'stylesheet'
  link.href = getPublicAssetUrl('files/leaflet.css')
  document.head.appendChild(link)
  link.onload = () => {
    createMap()
  }
}

const isMobile = () => /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768

const createMap = () => {
  if (disposed) return
  const mobileView = isMobile()
  window.myMap = window.L.map('map-container', {
    zoomControl: false,
    attributionControl: false,
    minZoom: mobileView ? 1 : 1
  }).setView(mobileView ? [35, 105] : [30, 10], mobileView ? 1 : 2)

  window.L.control.zoom({ position: 'bottomright' }).addTo(window.myMap)

  fetch(getPublicAssetUrl('files/world.zh.json'))
    .then(res => res.json())
    .then(worldGeoJson => {
      if (disposed) return
      window.worldGeoJson = worldGeoJson
      drawMarkers()
    })
    .catch(e => console.error('[ERROR] Map load failed', e))
}

const regionCoords = {
  'US': [37.09, -95.71], 'CN': [35.86, 104.19], 'JP': [36.20, 138.25], 'HK': [22.31, 114.16],
  'SG': [1.35, 103.81], 'KR': [35.90, 127.76], 'DE': [51.16, 10.45], 'GB': [55.37, -3.43],
  'NL': [52.13, 5.29], 'FR': [46.22, 2.21], 'CA': [56.13, -106.34], 'AU': [-25.27, 133.77],
  'IN': [20.59, 78.96], 'BR': [-14.23, -51.92], 'RU': [61.52, 105.31], 'ZA': [-30.55, 22.93],
  'TW': [23.69, 120.96], 'IT': [41.87, 12.56], 'SE': [60.12, 18.64], 'CH': [46.81, 8.22],
  'ES': [40.46, -3.74], 'PL': [51.91, 19.14], 'FI': [61.92, 25.74], 'NO': [60.47, 8.46],
  'DK': [56.26, 9.50], 'IE': [53.14, -7.69], 'AT': [47.51, 14.55], 'TR': [38.96, 35.24],
  'AE': [23.42, 53.84], 'MY': [4.21, 101.97], 'TH': [15.87, 100.99], 'VN': [14.05, 108.27],
  'PH': [12.87, 121.77], 'ID': [-0.78, 113.92]
}

let markersLayer, geoJsonLayer, currentMapDataStr = ""

const getThemeColors = () => {
  const isLight = document.body.classList.contains('light')
  return {
    bgPrimary: isLight ? '#0a0e14' : '#0a0e14',
    bgSecondary: isLight ? '#e8e8e0' : '#12171f',
    borderColor: isLight ? '#1e2a3a' : '#1e2a3a',
    accentGreen: accents[kerf.value.accent][isLight ? 0 : 1],
    colorBlack: isLight ? '#fff' : '#000',
    colorWhite: isLight ? '#fff' : '#fff'
  }
}

const drawMarkers = () => {
  if (!window.myMap || !window.worldGeoJson) return

  const newDataStr = JSON.stringify(regionStats.value)
  if (currentMapDataStr === newDataStr) return
  currentMapDataStr = newDataStr

  if (geoJsonLayer) window.myMap.removeLayer(geoJsonLayer)
  if (markersLayer) markersLayer.clearLayers()
  else markersLayer = window.L.layerGroup().addTo(window.myMap)

  const colors = getThemeColors()
  const activeIso2 = {}
  for (const code in regionStats.value) {
    const upperCode = code.toUpperCase()
    activeIso2[upperCode] = true
    if (upperCode === 'HK' || upperCode === 'TW' || upperCode === 'MO') {
      activeIso2['CN'] = true
    }
  }

  geoJsonLayer = window.L.geoJSON(window.worldGeoJson, {
    style: function(feature) {
      const isActive = activeIso2[feature.properties.iso_a2]
      return {
        fillColor: isActive ? colors.accentGreen : colors.borderColor,
        weight: 1,
        opacity: 0.8,
        color: colors.bgPrimary,
        fillOpacity: isActive ? 0.4 : 0.2
      }
    }
  }).addTo(window.myMap)

  for (const [code, count] of Object.entries(regionStats.value)) {
    const upperCode = code.toUpperCase()
    if (regionCoords[upperCode]) {
      const icon = window.L.divIcon({
        className: 'custom-map-marker',
        html: `<div style="background:${colors.accentGreen}; color:${colors.colorBlack}; border-radius:50%; width:22px; height:22px; display:flex; align-items:center; justify-content:center; font-size:10px; font-weight:bold; border:2px solid ${colors.bgPrimary}; box-shadow:0 0 10px ${colors.accentGreen}80; font-family:JetBrains Mono,monospace;">${count}</div>`,
        iconSize: [22,22]
      })
      window.L.marker(regionCoords[upperCode], {icon: icon}).addTo(markersLayer)
    }
  }
}

const getServerLink = (server) => {
  const bases = getApiBases()
  const path = `/server/${encodeURIComponent(server.id)}`
  const apiIndex = bases.indexOf(server.source)
  return apiIndex > 0 ? `${path}?apiIndex=${apiIndex}` : path
}

const goToServer = (server) => {
  router.push(getServerLink(server))
}

const handleThemeOptionsChanged = (event) => {
  sysConfig.value = {
    ...sysConfig.value,
    theme_options: normalizeThemeOptions(event.detail)
  }
}

onMounted(async () => {
  financeCurrency.value = getStoredFinanceCurrency()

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
  scheduleFilterMeasurement()
  if (window.ResizeObserver && filterWrap.value) {
    filterResizeObserver = new ResizeObserver(scheduleFilterMeasurement)
    filterResizeObserver.observe(filterWrap.value)
  } else {
    window.addEventListener('resize', scheduleFilterMeasurement)
  }
  document.addEventListener('click', closeFilterMoreOnOutsideClick)
  window.addEventListener('theme-options-changed', handleThemeOptionsChanged)

  startClock()

  if (currentView.value === 'map' && !isLoading.value && !loadFailed.value && !mapInitialized.value) {
    switchView('map')
  }

  themeObserver = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      if (mutation.attributeName === 'class' && currentView.value === 'map') {
        currentMapDataStr = ''
        drawMarkers()
      }
    })
  })
  themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] })
})

onUnmounted(() => {
  disposed = true
  document.removeEventListener('visibilitychange', handleVisibility)
  document.removeEventListener('click', closeFilterMoreOnOutsideClick)
  window.removeEventListener('theme-options-changed', handleThemeOptionsChanged)
  window.removeEventListener('resize', scheduleFilterMeasurement)
  if (filterMeasureTimer) clearTimeout(filterMeasureTimer)
  if (filterResizeObserver) filterResizeObserver.disconnect()
  if (timeUpdateInterval) clearInterval(timeUpdateInterval)
  stopLiveSockets()
  if (themeObserver) themeObserver.disconnect()
  if (mapInitialized.value && window.myMap) {
    window.myMap.remove()
    window.myMap = null
  }
})
const { rememberNode, restored } = useDashboardReturn({ currentFilter, query, nodeSort, listGroup, reportLimit, lastSync, sitesRemaining })
</script>
