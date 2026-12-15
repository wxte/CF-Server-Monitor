<template>
  <router-link v-if="lanes.length" :to="latencyLink(to)" class="lines latency-link" :class="{ 'wide-labels': wideLabels }"
    :aria-label="server.name + ' · ' + trans.latencyTab + ' · ' + lanes.map(row => row.title).join(', ')">
    <div v-for="row in lanes" :key="row.key" class="lane" :title="row.title" :aria-label="row.title">
      <span class="probe">{{ row.short }}</span>
      <span class="spark"><KerfTrend v-if="sysConfig.show_three_net_details" compact :points="row.points" :reading="row.ping" /></span>
      <span class="reading" :class="row.tone"><span v-ping-bump="row.points.at(-1)?.ping">{{ row.ms }}</span><i v-if="row.loss">·{{ row.loss }}</i></span>
    </div>
  </router-link>
  <span v-else class="no-probes">{{ table ? '—' : '' }}</span>
</template>

<script setup>
import { computed } from 'vue'
import { useServerLatency } from '../composables/useServerCardData'
import { currentLang } from '../utils/i18n'
import { compactProbeLabel, latencyLink } from '../utils/kerf'
import KerfTrend from './KerfTrend.vue'

const props = defineProps({ to: String, server: Object, sysConfig: Object, reporting: Boolean, table: Boolean })
const { trans, threeNetDetails, formatPingValue } = useServerLatency(props)
const zh = computed(() => currentLang.value.startsWith('zh'))

const lanes = computed(() => {
  if (!props.reporting) return []
  return threeNetDetails.value.slice(0, 3).map(row => {
    const { latestPing: ping, averageLoss: loss, key, label, points } = row
    const ms = ping == null ? '—' : ping > 0 ? Math.round(ping) : zh.value ? '超时' : 'T/O'
    const lossText = Number.isFinite(loss) ? (loss < 10 ? Math.round(loss * 10) / 10 : Math.round(loss)) + '%' : ''
    const title = [label + ' ' + formatPingValue(ping), lossText && (zh.value ? '丢包 ' : 'Loss ') + lossText].filter(Boolean).join(' · ')
    const tone = ping === 0 || loss >= 5 ? 'bad' : loss >= 1 ? 'warn' : ''
    return { key, title, short: compactProbeLabel(label), ping, ms, loss: lossText, tone, points }
  })
})

const wideLabels = computed(() => lanes.value.some(row => row.short.length > 2))

const canAnimate = el => el.animate && !document.hidden && matchMedia('(prefers-reduced-motion: no-preference)').matches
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
.lines {
  position:relative; min-width:0; display:flex; flex-direction:column; justify-content:center;
  gap:3px; min-height:44px; border-radius:5px; text-decoration:none; color:inherit;
}
.wide-labels { --label:38px }
.lane { display:grid; grid-template-columns:var(--label,28px) minmax(0,1fr) minmax(70px,max-content); align-items:center; gap:6px; height:12px }
.probe { font-size:10.5px; line-height:12px; color:var(--text-muted); white-space:nowrap; overflow:hidden }
.spark { display:block; min-width:0; height:12px; margin-right:4px }
.reading { font:11.5px/12px var(--kerf-mono); text-align:right; white-space:nowrap }
.reading>span { display:inline-block }
.reading i { font-size:10px; font-style:normal; color:var(--text-muted) }
.bad,.reading.bad i { color:var(--accent-red) }
.warn,.reading.warn i { color:var(--accent-yellow) }
@media(min-width:1024px) {
  .lines { gap:4px }
  .lane { grid-template-columns:var(--label,32px) minmax(0,1fr) minmax(76px,max-content); gap:8px; height:14px }
}
@media(max-width:768px) {
  .wide-labels { --label:34px }
  .lane { grid-template-columns:var(--label,20px) minmax(0,1fr) minmax(54px,max-content); gap:4px }
  .probe { font-size:10px }
  .reading { font-size:11px }
  .reading i { font-size:9.5px }
}
@media(max-width:400px) {
  .lane { grid-template-columns:var(--label,20px) minmax(0,1fr) minmax(50px,max-content); gap:3px }
}
@media(max-width:359px) {
  .wide-labels { --label:31px }
  .wide-labels .probe { font-size:9px }
  .lane { grid-template-columns:var(--label,20px) minmax(0,1fr); gap:2px }
  .spark { display:none }
  .reading { font-size:10px }
}
</style>
