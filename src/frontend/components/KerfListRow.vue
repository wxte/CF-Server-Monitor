<template>
  <article v-row-enter class="kerf-row" :class="{ 'is-off': !isOnline, 'no-report': !reporting, 'no-latency': !sysConfig.showLatency }">
    <router-link class="row-link" :to="to">
      <div class="identity">
        <div class="nm">
          <KerfStatusDot :state="status" />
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
        <div v-if="reporting" class="sub" :title="summary">
          <span class="metrics">
            <span v-for="part in parts" :key="part.label" :class="part.tone">
              <span v-if="part.label" class="label">{{ part.label }}</span>{{ part.text }}
            </span>
          </span>
          <span v-if="expiry" class="due" :class="expiry.tone" :title="expireDateTitle">{{ expiry.text }}</span>
          <span v-if="osName && osLow" class="sub-os" :title="osTitle"><OsIcon :os="server.os" /></span>
        </div>
      </div>
      <div v-if="!reporting" class="report-state">
        <span :class="{ warn: isOnline }">{{ reportStatus() }}</span>
        <span v-if="expiry" :class="expiry.tone" :title="expireDateTitle">{{ expiry.text }}</span>
      </div>
    </router-link>
    <div class="system" :title="osTitle">
      <OsIcon v-if="osName" :os="server.os" />
      <div v-if="osName" class="os-text">
        <span>{{ osName }}</span>
        <small v-if="server.arch">{{ server.arch }}</small>
      </div>
    </div>
    <KerfLatencyLines v-if="reporting && sysConfig.showLatency" :server="server" :sys-config="sysConfig" :to="to" :reporting="reporting" />
    <div v-if="reporting" class="rate">
      <span>↓ {{ rateShort(server.net_in_speed) }}</span>
      <span>↑ {{ rateShort(server.net_out_speed) }}</span>
    </div>
    <span class="go" aria-hidden="true">→</span>
  </article>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useServerCardData } from '../composables/useServerCardData'
import { currentLang } from '../utils/i18n'
import { normalizeTimestamp } from '../utils/time'
import { rateShort, regionLabel } from '../utils/kerf'
import KerfLatencyLines from './KerfLatencyLines.vue'
import OsIcon from './OsIcon.vue'
import KerfStatusDot from './KerfStatusDot.vue'

const props = defineProps({ to: String, server: Object, sysConfig: Object })
const { kerf, regionCode, getPublicAssetUrl, isOnline, status, currentTime, cpuPercent, ramPercent,
  diskPercent, trafficLimitSummary, expireDateTitle } = useServerCardData(props)

const zh = computed(() => currentLang.value.startsWith('zh'))
const country = computed(() => regionLabel(props.server.region))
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

const reporting = computed(() => status.value === 'online')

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
</script>

<style scoped>
.kerf-row {
  position:relative; display:grid; grid-template-columns:minmax(0,1fr) 232px 96px 16px; align-items:center; gap:24px;
  padding:14px 4px; border-bottom:1px solid var(--border-color); text-decoration:none;
  color:var(--text-primary); transition:background .15s; content-visibility:auto; contain-intrinsic-size:auto 45px;
}
.kerf-row:first-child { border-top:1px solid var(--border-color) }
.kerf-row:hover,.kerf-row:active { background:var(--bg-hover) }
.row-link,.identity,.os-text,.rate { min-width:0 }
.row-link { display:block; color:inherit; text-decoration:none }
.row-link::after { content:''; position:absolute; inset:0 }
.row-link:focus-visible::after { outline:2px solid var(--text-secondary); outline-offset:-2px }
.kerf-row:is(.no-latency,:has(> .no-probes)) { grid-template-columns:minmax(0,1fr) 96px 16px }
/* Only the probe column opens latency. Include its vertical padding in the hit area. */
.kerf-row > .lines { align-self:stretch; z-index:1; margin-block:-14px; padding-block:14px }
.kerf-row > .no-probes { display:none }
.kerf-row.no-report { grid-template-columns:minmax(0,1fr) 16px; contain-intrinsic-size:auto 24px }
.no-report .row-link { display:flex; align-items:center; gap:12px; min-height:24px }
.no-report .identity { flex:1; min-width:0 }
.report-state {
  display:flex; flex-direction:column; align-items:flex-end; max-width:55%; text-align:right;
  font:12px/18px var(--kerf-sans); color:var(--text-secondary); overflow-wrap:anywhere
}
.identity { position:relative; container-type:inline-size }
.nm { display:flex; align-items:center; gap:10px; font-weight:500; font-size:17px; line-height:24px }
.nm .kerf-status-dot { margin-left:5px }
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
.bad { color:var(--accent-red) }
.warn { color:var(--accent-yellow) }
.system { display:none; align-items:center; gap:10px; min-width:0 }
.system :deep(.os-icon-img) { width:20px; height:20px; opacity:.72 }
.os-text { display:flex; flex-direction:column; font-size:13px; line-height:18px }
.os-text small { font:11px/16px var(--kerf-mono); color:var(--text-muted) }
.rate { display:flex; flex-direction:column; align-items:flex-end; font:13px/19px var(--kerf-mono); white-space:nowrap }
.rate span:last-child { color:var(--text-secondary) }
.go { font-size:18px; color:var(--text-muted) }
@media(min-width:1024px) {
  .kerf-row { grid-template-columns:minmax(0,1fr) 150px 340px 104px 16px; gap:28px }
  .kerf-row:is(.no-latency,:has(> .no-probes)) { grid-template-columns:minmax(0,1fr) 150px 104px 16px }
  .kerf-row.no-report { grid-template-columns:minmax(0,1fr) 150px 16px }
  .system { display:flex }
  .inline-os,.sub-os { display:none }
}
@media(max-width:768px) {
  .kerf-row { grid-template-columns:minmax(0,1fr) 132px 60px; gap:8px; padding:14px 2px; contain-intrinsic-size:auto 43px }
  .kerf-row:is(.no-latency,:has(> .no-probes)) { grid-template-columns:minmax(0,1fr) auto }
  .kerf-row.no-report { grid-template-columns:minmax(0,1fr); padding-block:10px; contain-intrinsic-size:auto 32px }
  .no-report .row-link { min-height:32px }
  .report-state { font-size:var(--node-small) }
  .go,.wide { display:none }
  .nm { font:var(--node-font); gap:var(--node-gap) }
  .inline-os { margin-left:0 }
  .sub { margin-left:19px; font-size:12px }
  .metrics>span+span::before,.due::before { margin-inline:.12em }
  .rate { font-size:11.5px }
}
@media(max-width:400px) {
  .kerf-row { grid-template-columns:minmax(0,1fr) 112px 60px; gap:5px }
  .rate,.sub { font-size:11px }
  .rate { letter-spacing:-.02em }
}
@media(max-width:380px) {
  .sub { font-size:10.5px; margin-left:17px }
}
@media(max-width:359px) {
  .kerf-row { grid-template-columns:minmax(0,1fr) 88px 57px; gap:4px }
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
}
</style>
