<template>
  <section id="overview" class="kerf-overview">
    <div class="kerf-hero">
      <svg v-if="options.show_map" class="kerf-atlas" viewBox="0 0 84 31" role="group" aria-label="Regions">
        <path :d="land" fill="none" stroke="currentColor" stroke-width=".52" stroke-linecap="round" />
        <g v-if="listRows" aria-hidden="true" class="marker-rings">
          <circle v-for="[code, x, y] in markers" :key="code" :cx="x" :cy="y" r="1.45"
            :class="{ offline: !onlineRegions.has(code) }" />
        </g>
        <circle v-for="([code, x, y], index) in markers" :key="code" :cx="x" :cy="y"
          :style="listRows ? { '--pin-index': Math.min(index,12) } : null" :r="listRows ? .64 : .78"
          class="kerf-marker" :class="{ offline: !onlineRegions.has(code) }" role="button" tabindex="0" :aria-label="code"
          :aria-pressed="filter === code.toLowerCase()" @click="emit('region',code)"
          @keydown.enter.prevent="emit('region',code)" @keydown.space.prevent="emit('region',code)" />
      </svg>
      <p v-if="options.notice" class="kerf-notice">{{ options.notice }}</p>
      <h1>{{ options.hero_title.trim() || title }}</h1>
      <p v-if="options.hero_subtitle">{{ options.hero_subtitle }}</p>
      <div class="kerf-counts">
        <b>{{ stats.online }} {{ trans.online }}</b>
        <template v-if="!listRows || stats.offline"><span>·</span><b>{{ stats.offline }} {{ trans.offline }}</b></template>
        <span v-if="regions.length" class="kerf-region-sep">—</span>
        <span v-if="listRows && regions.length" class="report-regions">
          <button v-for="code in expanded ? regions : regions.slice(0, 5)" :key="code" type="button"
            :aria-pressed="filter === code.toLowerCase()" @click="$emit('region', code)">
            <img v-if="options.country_style !== 'text' && getFlagRegionCode(code)" class="flag-img"
              :src="getPublicAssetUrl('flags/' + getFlagRegionCode(code) + '.svg')" :alt="code" width="17" height="13">
            <template v-else>{{ code }}</template>
          </button>
          <button v-if="regions.length > 5" type="button" class="regions-more" :aria-expanded="expanded"
            @click="expanded = !expanded">{{ expanded ? trans.collapse : '+' + (regions.length - 5) }}</button>
        </span>
        <template v-else>
          <button v-for="code in regions.slice(0, 5)" :key="code" type="button"
            :aria-pressed="filter === code.toLowerCase()" @click="$emit('region', code)">{{ code }}</button>
          <button v-if="regions.length > 5" type="button" @click="jumpToNodes">+{{ regions.length - 5 }}</button>
        </template>
      </div>
    </div>
    <div :class="options.show_terminal ? 'kerf-terminal' : 'kerf-compact'">
      <template v-if="options.show_terminal">
        <div class="kerf-traffic-lights">
          <i class="terminal-dot red"></i><i class="terminal-dot yellow"></i><i class="terminal-dot green"></i>
          <span>monitor — {{ title }}</span>
        </div>
        <template v-if="listRows">
          <div class="kerf-command"><span>$</span> monitor top --sort {{ nodeSort || 'speed' }} --limit {{ limit }}</div>
          <div class="report-host">HOST: {{ host }} ({{ stats.online }} online · {{ stats.total }} nodes)</div>
          <router-link v-for="(s, index) in listReport" :key="link(s)" class="kerf-host compact-host"
            :to="link(s)" :data-kerf-node="'report:' + link(s)">
            <span>{{ index + 1 }}.</span>
            <span>{{ s.name }} <small>{{ s.region?.toUpperCase() }}</small></span>
            <template v-if="online(s)">
              <span><i>cpu</i> {{ s.cpu == null ? '—' : metric(s, 'cpu').toFixed(1) + '%' }}</span>
              <span class="wide"><i>mem</i> {{ s.ram_total > 0 ? metric(s, 'memory').toFixed(0) + '%' : '—' }}</span>
              <span><i>↓</i>{{ s.net_in_speed == null ? '—' : rateShort(s.net_in_speed) }}</span>
              <span class="wide"><i>↑</i>{{ s.net_out_speed == null ? '—' : rateShort(s.net_out_speed) }}</span>
            </template>
            <span v-else class="report-offline">{{ trans.offline }}</span>
          </router-link>
          <p v-if="!listReport.length" class="kerf-muted">{{ trans.noData }}</p>
        </template>
        <template v-else>
          <div class="kerf-command"><span>$</span> monitor top --sort {{ sort }} --limit {{ limit }}</div>
          <div class="kerf-line kerf-columns">
            <span>#</span><span>{{ trans.kerfNodes }}</span>
            <button v-for="key in ['cpu', 'memory', 'traffic']" :key="key" type="button"
              :aria-pressed="sort === key" :aria-label="sortLabels[key]" @click="sort = key">
              {{ key === 'memory' ? 'MEM' : key.toUpperCase() }}{{ sort === key ? ' ↓' : '' }}
            </button>
          </div>
          <router-link v-for="(s, index) in ranked" :key="(s.source || '') + s.id" class="kerf-line kerf-host" :to="link(s)" :data-kerf-node="'report:' + link(s)">
            <span>{{ index + 1 }}.</span>
            <span>{{ s.name }} <small>{{ s.region?.toUpperCase() }}</small></span>
            <span>{{ metric(s, 'cpu').toFixed(1) }}%</span>
            <span>{{ metric(s, 'memory').toFixed(0) }}%</span>
            <span>↓{{ speed(s.net_in_speed) }}</span><span>↑{{ speed(s.net_out_speed) }}</span>
          </router-link>
          <p v-if="!ranked.length" class="kerf-muted">{{ trans.online }} · 0</p>
        </template>
        <KerfPrompt v-if="options.terminal_input" :servers="servers" :config="config" :stats="stats"
          @limit="override = $event" @query="emit('query',$event)" @sort="emit('sort',$event)" @reset="reset" />
      </template>
      <div class="kerf-sync" role="status">
        <i :class="{ connected: live && !failed && !paused }"></i>
        <span>{{ paused ? trans.kerfPaused : failed ? trans.kerfRetry : live ? trans.kerfLive : polling ? trans.kerfPolling : trans.kerfConnecting }}</span>
        <span v-if="at">{{ trans.kerfSync }} {{ clock(at) }}</span>
        <button type="button" :disabled="busy" @click="$emit('refresh')">{{ trans.refresh }} ↻</button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, computed } from 'vue'
import KerfPrompt from './KerfPrompt.vue'
import { MAP } from '../utils/kerfMap.js'
import { useTranslation } from '../utils/i18n'
import { formatBytes, getFlagRegionCode, isServerOnline } from '../utils/api'
import { getPublicAssetUrl } from '../utils/config'
import { rateShort } from '../utils/kerf'

const props = defineProps({
  listRows: { type: Array, default: null }, nodeSort: String,
  options: Object, config: Object, servers: Array, title: String, stats: Object, link: Function, filter: String,
  live: Boolean, failed: Boolean, paused: Boolean, polling: Boolean, busy: Boolean, at: Number
})
const emit = defineEmits(['region', 'refresh', 'query', 'sort'])
const expanded = ref(false)
const override = defineModel('reportLimit', { type: Number, default: null })
const limit = computed(() => override.value ?? props.options.terminal_rows)
function reset() {
  override.value = null
  sort.value = 'traffic'
  emit('query','')
  emit('sort','')
  emit('region','all')
}
const trans = useTranslation()
const sort = ref('traffic')
const sortLabels = computed(() => ({ cpu: trans.value.kerfCpu, memory: trans.value.kerfMemory, traffic: trans.value.kerfTraffic }))
const regions = computed(() => [...new Set(props.servers.map(s => String(s.region || '').toUpperCase()).filter(c => c && c !== 'XX'))])
const places = MAP.places.split(';').map(item => [item.slice(0, 2), ...item.slice(2).split(',').map(Number)])
const host = window.location.host
const online = s => isServerOnline(s, s.current_timestamp || Date.now())
const onlineRegions = computed(() => new Set(props.servers.filter(online).map(s => s.region?.toUpperCase())))
const markers = computed(() => places.filter(([code]) => regions.value.includes(code)))
// Kerf's Natural Earth map uses a four-cell bitmask per hex digit.
let land = ''
for (let i = 0; i < MAP.cols * MAP.rows; i++) {
  if ((parseInt(MAP.land[i >> 2], 16) >> (3 - (i & 3))) & 1) {
    land += 'M' + (i % MAP.cols + 0.5) + ' ' + (Math.floor(i / MAP.cols) + 0.5) + 'h0'
  }
}
const jumpToNodes = () => document.getElementById('nodes')?.scrollIntoView()
const clock = at => new Date(at).toLocaleTimeString([], { hour12: false })
const speed = n => formatBytes(n).replace(' ', '') + '/s'
function metric(server, key) {
  if (key === 'memory') return server.ram_total > 0 ? 100 * (Number(server.ram_used) || 0) / server.ram_total : 0
  if (key === 'cpu') return Number(server.cpu) || 0
  return (Number(server.net_in_speed) || 0) + (Number(server.net_out_speed) || 0)
}
const listReport = computed(() => {
  const rows = props.listRows || []
  const speed = s => online(s) ? metric(s, 'traffic') : -1
  return (props.nodeSort ? rows : [...rows].sort((a,b) => speed(b) - speed(a))).slice(0, limit.value)
})
const ranked = computed(() => props.servers.filter(online)
  .sort((a, b) => metric(b, sort.value) - metric(a, sort.value)).slice(0, limit.value))
</script>
