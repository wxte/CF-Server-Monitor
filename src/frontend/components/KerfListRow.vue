<template>
  <router-link v-row-enter :to="to" class="kerf-row" :class="{ 'is-off': !isOnline, waiting: isOnline && !reporting }">
    <div class="identity">
      <div class="nm">
        <i class="dot" :title="statusText" />
        <span class="node-name" :title="server.name">{{ server.name }}</span>
        <span v-if="country" class="cc">
          <span v-if="kerf.country_style === 'text' || failedFlag === regionCode">{{ country }}</span>
          <img v-else :key="regionCode" class="flag-img" :class="kerf.country_style"
            :src="getPublicAssetUrl('flags/' + regionCode + '.svg')" :alt="country" :title="country"
            width="16" height="12" decoding="async" @error="failedFlag = regionCode">
        </span>
        <span v-if="osName" ref="osSlot" class="inline-os" :title="osTitle">
          <OsIcon v-if="!osLow" :os="server.os" />
        </span>
      </div>
      <div class="sub" :title="summary">
        <span class="metrics">
          <span v-for="part in parts" :key="part.label" :class="part.tone">
            <span v-if="part.label" class="label">{{ part.label }}</span>{{ part.text }}
          </span>
        </span>
        <span v-if="expiry" class="due" :class="expiry.tone" :title="expireDateTitle">{{ expiry.text }}</span>
        <span v-if="osName && osLow" class="sub-os" :title="osTitle"><OsIcon :os="server.os" /></span>
      </div>
    </div>
    <div class="system" :title="osTitle">
      <OsIcon v-if="osName" :os="server.os" />
      <div v-if="osName" class="os-text">
        <span>{{ osName }}</span>
        <small v-if="server.arch">{{ server.arch }}</small>
      </div>
    </div>
    <div class="lines">
      <div v-for="row in lanes" :key="row.key" class="lane" :title="row.title" :aria-label="row.title">
        <span class="probe">{{ row.short }}</span>
        <span class="spark"><KerfTrend v-if="sysConfig.show_three_net_details" compact :points="row.points" /></span>
        <span class="reading" :class="row.tone"><span v-ping-bump="row.points.at(-1)?.ping">{{ row.ms }}</span><i v-if="row.loss">·{{ row.loss }}</i></span>
      </div>
    </div>
    <div class="rate">
      <template v-if="reporting">
        <span>↓ {{ rateShort(server.net_in_speed) }}</span>
        <span>↑ {{ rateShort(server.net_out_speed) }}</span>
      </template>
    </div>
    <span class="go" aria-hidden="true">→</span>
  </router-link>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useServerCardData } from '../composables/useServerCardData'
import { currentLang } from '../utils/i18n'
import { normalizeTimestamp } from '../utils/time'
import { rateShort } from '../utils/kerf'
import KerfTrend from './KerfTrend.vue'
import OsIcon from './OsIcon.vue'

const props = defineProps({ to: String, server: Object, sysConfig: Object })
const { kerf, regionCode, getPublicAssetUrl, isOnline, statusText, currentTime, cpuPercent, ramPercent,
  diskPercent, trafficLimitSummary, expireDateTitle, threeNetDetails, formatPingValue } = useServerCardData(props)

const zh = computed(() => currentLang.value.startsWith('zh'))
const country = computed(() => /^[a-z]{2}$/i.test(regionCode.value) && regionCode.value !== 'xx'
  ? props.server.region.toUpperCase() : '')
const failedFlag = ref('')
const osName = computed(() => String(props.server.os || '').replace('GNU/Linux ', '')
  .replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+LTS$/, ''))
const osTitle = computed(() => [props.server.os, props.server.kernel_version].filter(Boolean).join(' · '))

// On smaller screens the icon can use spare width, but never shorten the name.
const osSlot = ref(null)
const osLow = ref(false)
watch(osSlot, (slot, _, onCleanup) => {
  if (!slot || typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(([entry]) => { osLow.value = entry.contentRect.width < 14 })
  observer.observe(slot)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

const reporting = computed(() => isOnline.value && (props.server.cpu != null ||
  props.server.ram_total > 0 || props.server.disk_total > 0))

function reportStatus() {
  if (isOnline.value) return zh.value ? '已连接，等待首次上报' : 'Waiting for first report'
  const timestamp = props.server.report_timestamp ?? props.server.last_updated
  const seen = Number(timestamp) === 0 ? null : normalizeTimestamp(timestamp)
  if (!seen) return zh.value ? '暂无上报记录' : 'No reports yet'
  const sec = Math.max(0, (currentTime.value - seen) / 1000)
  const index = sec >= 86400 ? 0 : sec >= 3600 ? 1 : sec >= 60 ? 2 : 3
  const value = Math.floor(sec / [86400, 3600, 60, 1][index])
  return zh.value ? `离线 ${value} ${['天', '小时', '分钟', '秒'][index]}` : `Offline ${value}${'dhms'[index]}`
}

// Compare calendar dates, so local midnight and daylight-saving offsets don't move the warning.
const expiry = computed(() => {
  if (!props.sysConfig.show_expire || !kerf.value.show_expiry) return null
  const day = String(props.server.expire_date || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const now = new Date(currentTime.value)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const days = (Date.parse(day) - today) / 86400000
  if (!Number.isFinite(days) || days > 7) return null
  const text = zh.value
    ? days < 0 ? `已过期 ${-days} 天` : days === 0 ? '今天到期' : `${days} 天后到期`
    : days < 0 ? `Expired ${-days}d ago` : days === 0 ? 'Due today' : `Due in ${days}d`
  return { text, tone: days < 0 ? 'bad' : 'warn' }
})

const pct = n => Number.isFinite(n) ? Math.round(n) + '%' : '—'
const parts = computed(() => {
  if (!reporting.value) return [{ label: '', text: reportStatus(), tone: isOnline.value ? 'warn' : 'bad' }]
  const items = [
    { label: 'CPU', text: pct(props.server.cpu == null ? null : cpuPercent.value) },
    { label: zh.value ? '内存' : 'RAM', text: pct(props.server.ram_total > 0 ? ramPercent.value : null) }
  ]
  if (props.sysConfig.show_tf && trafficLimitSummary.value) {
    const used = trafficLimitSummary.value.percent
    items.push({ label: zh.value ? '流量' : 'TRF', text: pct(used), tone: used >= 95 ? 'bad' : used >= 80 ? 'warn' : '' })
  }
  items.push({ label: zh.value ? '磁盘' : 'Disk', text: pct(props.server.disk_total > 0 ? diskPercent.value : null), tone: 'wide' })
  return items
})
const summary = computed(() => [...parts.value.map(p => [p.label, p.text].filter(Boolean).join(' ')), expiry.value?.text]
  .filter(Boolean).join(' · '))

function shortLabel(name) {
  const carrier = /电信|联通|移动|广电|教育网|電信|聯通|移動|廣電|教育網|CT|CU|CM/i.exec(name)
  if (carrier) return carrier[0].toUpperCase()
  return [...name].slice(0, /[\u4e00-\u9fff]/.test(name) ? 2 : 4).join('')
}

const lanes = computed(() => {
  if (!kerf.value.show_latency || !reporting.value) return []
  return threeNetDetails.value.filter(row => row.latestPing !== false &&
    (Number.isFinite(row.latestPing) || Number.isFinite(row.averageLoss))).slice(0, 3).map(row => {
    const { latestPing: ping, averageLoss: loss, key, label, points } = row
    const ms = ping == null ? '—' : ping > 0 ? Math.round(ping) : zh.value ? '超时' : 'T/O'
    const lossText = Number.isFinite(loss) ? (loss < 10 ? Math.round(loss * 10) / 10 : Math.round(loss)) + '%' : ''
    const title = [label + ' ' + formatPingValue(ping), lossText && (zh.value ? '丢包 ' : 'Loss ') + lossText].filter(Boolean).join(' · ')
    const tone = ping === 0 || loss >= 5 ? 'bad' : loss >= 1 ? 'warn' : ''
    return { key, title, short: shortLabel(label), ms, loss: lossText, tone, points }
  })
})

// Run the entrance once. Moving an existing row during a live sort must not fade it out.
const canAnimate = el => el.animate && !document.hidden && matchMedia('(prefers-reduced-motion: no-preference)').matches
const vRowEnter = {
  mounted(el) {
    const index = el.style.getPropertyValue('--row-index')
    if (!index || !canAnimate(el)) return
    el.animate([
      { opacity: 0, transform: 'translateY(14px) scale(.985)' },
      { opacity: 1, transform: 'none' }
    ], { duration: 700, delay: index * 45, easing: 'cubic-bezier(.22,1.2,.36,1)', fill: 'backwards' })
  }
}

// Only the historical samples should animate. Real-time values can change every second.
const vPingBump = {
  updated(el, { value, oldValue }) {
    if (value === oldValue || !(value > 0 && oldValue > 0) || !canAnimate(el)) return
    el.animate([
      { transform: 'none' }, { offset: .25, transform: 'translateY(-3px) scale(1.08)' }, { transform: 'none' }
    ], { duration: 900, easing: 'cubic-bezier(.34,1.56,.64,1)' })
  }
}
</script>

<style scoped>
.kerf-row {
  display:grid; grid-template-columns:minmax(0,1fr) 232px 96px 16px; align-items:center; gap:24px;
  padding:14px 4px; border-bottom:1px solid var(--border-color); text-decoration:none;
  color:var(--text-primary); transition:background .15s; content-visibility:auto; contain-intrinsic-size:auto 45px;
}
.kerf-row:first-child { border-top:1px solid var(--border-color) }
.kerf-row:hover,.kerf-row:active { background:var(--bg-hover) }
.identity,.lines,.spark,.os-text,.rate { min-width:0 }
.identity { container-type:inline-size }
.nm { display:flex; align-items:center; gap:10px; font-weight:500; font-size:17px; line-height:24px }
.dot { flex:none; width:8px; height:8px; margin-left:5px; border-radius:50%; background:var(--accent-green);
  box-shadow:0 0 0 3px color-mix(in srgb,var(--accent-green) 18%,transparent) }
.is-off .dot { background:var(--accent-red); box-shadow:none }
.waiting .dot { background:var(--accent-yellow); box-shadow:none }
.node-name,.os-text span,.os-text small,.metrics { white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
.cc { display:flex; align-items:center; flex:none; font:12px var(--kerf-mono); color:var(--text-muted); letter-spacing:.04em }
.cc .flag-img { width:16px; height:12px; object-fit:cover; border-radius:2px; filter:none;
  box-shadow:0 0 0 1px color-mix(in srgb,var(--text-primary) 14%,transparent) }
.cc .flag-img.grey,.is-off .cc .flag-img { filter:grayscale(1); opacity:.85 }
.is-off .node-name,.is-off .system { opacity:.5 }
.inline-os,.sub-os { flex:1 1 0; min-width:0; display:flex; align-items:center; overflow:hidden }
.inline-os { height:22px; margin-left:-2px }
.inline-os :deep(.os-icon-img) { width:14px; height:14px; opacity:.5 }
.sub-os { height:18px; container-type:inline-size }
.sub-os :deep(.os-icon-img) { width:13px; height:13px; margin-left:7px; opacity:.5 }
@container (width < 20px) {
  .sub-os :deep(.os-icon-img) { display:none }
}
.kerf-row :deep(.os-icon-img) { filter:grayscale(1) }
.sub { display:flex; align-items:center; margin:3px 0 0 23px; font-size:13px; line-height:18px; color:var(--text-secondary) }
.metrics>span+span::before,.due::before { content:'·'; color:var(--text-muted); margin-inline:.25em }
.label { margin-right:.23em }
.due { flex:none; white-space:nowrap }
.bad,.reading.bad i { color:var(--accent-red) }
.warn,.reading.warn i { color:var(--accent-yellow) }
.system { display:none; align-items:center; gap:10px; min-width:0 }
.system :deep(.os-icon-img) { width:20px; height:20px; opacity:.72 }
.os-text { display:flex; flex-direction:column; font-size:13px; line-height:18px }
.os-text small { font:11px/16px var(--kerf-mono); color:var(--text-muted) }
.lines { display:flex; flex-direction:column; justify-content:center; gap:3px }
.lane { display:grid; grid-template-columns:28px minmax(0,1fr) 70px; align-items:center; gap:6px; height:12px }
.probe { font-size:10.5px; line-height:12px; color:var(--text-muted); white-space:nowrap; overflow:hidden }
.spark { display:block; height:12px }
.reading { font:11.5px/12px var(--kerf-mono); text-align:right; white-space:nowrap }
.reading>span { display:inline-block }
.reading i { font-size:10px; font-style:normal; color:var(--text-muted) }
.rate { display:flex; flex-direction:column; align-items:flex-end; font:13px/19px var(--kerf-mono); white-space:nowrap }
.rate span:last-child { color:var(--text-secondary) }
.go { font-size:18px; color:var(--text-muted) }
@media(min-width:1024px) {
  .kerf-row { grid-template-columns:minmax(0,1fr) 150px 340px 104px 16px; gap:28px }
  .system { display:flex }
  .inline-os,.sub-os { display:none }
  .lines { gap:4px }
  .lane { grid-template-columns:32px minmax(0,1fr) 76px; gap:8px; height:14px }
}
@media(max-width:639px) {
  .kerf-row { grid-template-columns:minmax(0,1fr) 132px 60px; gap:8px; padding:14px 2px; contain-intrinsic-size:auto 43px }
  .lane { grid-template-columns:20px minmax(0,1fr) minmax(54px,max-content); gap:4px }
  .probe { font-size:10px }
  .reading { font-size:11px }
  .reading i { font-size:9.5px }
  .go,.wide { display:none }
  .nm { font-size:15px; line-height:22px; gap:6px }
  .inline-os { margin-left:0 }
  .sub { margin-left:19px; font-size:12px }
  .metrics>span+span::before,.due::before { margin-inline:.12em }
  .rate { font-size:11.5px }
}
@media(max-width:400px) {
  .kerf-row { grid-template-columns:minmax(0,1fr) 112px 56px; gap:5px }
  .lane { grid-template-columns:20px minmax(0,1fr) minmax(50px,max-content); gap:3px }
  .rate,.sub { font-size:11px }
}
@media(max-width:380px) {
  .sub { font-size:10.5px; margin-left:17px }
  .nm { gap:4px }
}
@media(max-width:359px) {
  .kerf-row { grid-template-columns:minmax(0,1fr) auto }
  .lines { display:none }
}
/* At grid breakpoints the name column can shrink even as the viewport grows. */
@container (max-width:205px) {
  .sub { margin-left:17px; font-size:clamp(10.5px,6.3cqi,12px) }
  .sub:not(:has(.due)) { margin-left:0 }
  .sub:not(:has(.due))::before { content:''; flex:0 1 17px }
  .sub:not(:has(.due)) .metrics { flex:none; max-width:100% }
  .metrics { letter-spacing:-.01em }
  .metrics>span+span::before { margin-inline:.08em }
  .label { margin-right:0 }
}
@container (max-width:330px) {
  .sub:has(.due) .wide { display:none }
}
@container (max-width:260px) {
  .wide,.sub:has(.due) .metrics>span:nth-child(n+3) { display:none }
}
@container (max-width:165px) {
  .sub:has(.due) { margin-left:0 }
}
@container (max-width:150px) {
  .sub:has(.due) .metrics>span:nth-child(n+2) { display:none }
}
@media(prefers-reduced-motion:no-preference) {
  .kerf-row { transition:background .15s,transform .4s cubic-bezier(.34,1.56,.64,1) }
  .kerf-row:active { transform:scale(.985) }
  .kerf-row:not(.is-off,.waiting) .dot { position:relative }
  .kerf-row:not(.is-off,.waiting) .dot::after {
    content:''; position:absolute; inset:0; border-radius:inherit; background:inherit; opacity:0;
    animation:alive 2.8s ease-out infinite;
  }
  @keyframes alive {
    from { transform:scale(1); opacity:.35 }
    80%,to { transform:scale(2.4); opacity:0 }
  }
}
</style>
