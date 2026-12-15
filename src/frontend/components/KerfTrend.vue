<template>
  <span v-if="compact" class="kerf-trend compact" aria-hidden="true">
    <svg v-if="spark.line || spark.timeouts" v-shift="spark.line" viewBox="0 0 160 12" preserveAspectRatio="none">
      <defs v-if="spark.area">
        <linearGradient :id="gradientId" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="12">
          <stop offset="0" stop-color="currentColor" stop-opacity=".14"/>
          <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <path v-if="spark.area" :d="spark.area" :fill="`url(#${gradientId})`"/>
      <path v-if="spark.line" class="line" :d="spark.line"/>
      <path v-if="spark.timeouts" class="timeouts" :d="spark.timeouts"/>
      <path v-if="spark.last" class="dot" :d="`M${spark.last.x},${spark.last.y}h0`"/>
    </svg>
    <i v-if="spark.last" class="halo" :style="{ left: spark.last.x / 160 * 100 + '%', top: spark.last.y + 'px' }"/>
  </span>
  <svg v-else-if="path" class="kerf-trend" viewBox="0 0 120 24" preserveAspectRatio="none" aria-hidden="true">
    <path :d="path" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
  </svg>
</template>
<script setup>
import { computed, useId } from 'vue'
const props = defineProps({ points: { type: Array, default: () => [] }, compact: Boolean, reading: Number })
const gradientId = `kerf-fade-${useId()}`
const path = computed(() => {
  const series = props.points.map(p => p.ping)
  const valid = n => Number.isFinite(n) && n > 0
  const values = series.filter(valid)
  if (!values.length) return ''
  const low = Math.min(...values)
  const range = Math.max(...values) - low
  return series.map((v,i) => {
    if (!valid(v)) return ''
    const x = i * 120 / Math.max(1, series.length - 1)
    const y = range ? 21 - (v - low) / range * 18 : 12
    return (valid(series[i-1]) ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1) + 'h0'
  }).join('')
})

// Move only when the history changes, never on an ordinary live heartbeat.
const vShift = {
  updated(el, { value, oldValue }) {
    if (!value || !oldValue || value === oldValue || document.hidden || !el.animate ||
      !matchMedia('(prefers-reduced-motion: no-preference)').matches) return
    el.animate([{ transform: 'translateX(4%)' }, { transform: 'none' }], { duration: 360, easing: 'ease-out' })
  }
}

// Average within each uninterrupted run. Splitting first keeps short gaps
// visible even when several samples fall into a single display bucket.
function smoothRun(values, start, total) {
  const count = Math.min(values.length, Math.max(2, Math.round(28 * values.length / total)))
  const buckets = Array.from({ length: count }, (_, i) => {
    const from = Math.floor(i * values.length / count)
    const to = Math.floor((i + 1) * values.length / count)
    let sum = 0
    for (let j = from; j < to; j++) sum += values[j]
    return sum / (to - from)
  })
  return buckets.map((value, i) => {
    const index = start + i * (values.length - 1) / Math.max(1, count - 1)
    const near = [buckets[i - 1], value, value, buckets[i + 1]].filter(Number.isFinite)
    return {
      x: total === 1 ? 160 : index * 160 / (total - 1),
      value: near.reduce((sum, v) => sum + v, 0) / near.length
    }
  })
}

// Catmull-Rom tangents keep the joins smooth without rounding across gaps.
const xy = (x, y) => `${x.toFixed(2)},${Math.max(0.5, Math.min(11.5, y)).toFixed(2)}`
function curve(run) {
  let d = 'M' + xy(run[0].x, run[0].y)
  if (run.length === 1) return d + 'h0'
  for (let i = 1; i < run.length; i++) {
    const a = run[i - 1], b = run[i]
    const before = run[i - 2] || a, after = run[i + 1] || b
    const first = xy(a.x + (b.x - before.x) / 6, a.y + (b.y - before.y) / 6)
    const second = xy(b.x - (after.x - a.x) / 6, b.y - (after.y - a.y) / 6)
    d += `C${first} ${second} ${xy(b.x, b.y)}`
  }
  return d
}

const spark = computed(() => {
  const runs = []
  const total = props.points.length
  let values = [], timeouts = ''
  for (let i = 0; i <= total; i++) {
    const ping = props.points[i]?.ping
    if (Number.isFinite(ping) && ping > 0) {
      values.push(ping)
      continue
    }
    if (values.length) {
      runs.push(smoothRun(values, i - values.length, total))
      values = []
    }
    // Zero is a confirmed timeout. Missing or disabled probes stay blank.
    if (ping === 0) timeouts += `M${xy(total === 1 ? 160 : i * 160 / (total - 1), 9)}V12`
  }
  if (!runs.length) return { timeouts }

  const readings = runs.flat().map(p => p.value)
  const low = Math.min(...readings), high = Math.max(...readings)
  const range = Math.max(10, high - low)
  const mid = (high + low) / 2
  let line = '', area = ''
  for (const run of runs) {
    for (const p of run) p.y = 6 - (p.value - mid) * 8 / range
    const segment = curve(run)
    line += segment
    if (run.length > 1) area += `${segment}V12H${run[0].x.toFixed(2)}Z`
  }
  // A previous run must not pulse as current after a gap or a fresh timeout.
  const last = props.points.at(-1)?.ping > 0 && props.reading > 0 ? runs.at(-1).at(-1) : null
  return { line, area, timeouts, last }
})
</script>
<style scoped>
.kerf-trend { display:block; width:100%; height:22px; color:var(--kerf-accent); min-width:0 }
.compact { position:relative; height:12px }
.compact svg { display:block; width:100%; height:100%; overflow:visible }
.line, .dot, .timeouts { fill:none; stroke:currentColor; vector-effect:non-scaling-stroke }
.line { stroke-width:1.2; stroke-opacity:.7; stroke-linejoin:round; stroke-linecap:round }
.dot { stroke-width:3.5; stroke-linecap:round }
.timeouts { stroke:var(--accent-red); stroke-width:1.5 }
.halo { display:none }
@media (prefers-reduced-motion: no-preference) {
  .compact svg { animation:draw 1.1s cubic-bezier(.65, 0, .35, 1) }
  .halo { display:block; position:absolute; margin:-5px; width:10px; height:10px; border-radius:50%;
    background:currentColor; pointer-events:none; opacity:0; animation:pulse 2.6s ease-out 1.2s 3 }
  @keyframes draw { from { clip-path:inset(-3px 100% -3px -3px) } to { clip-path:inset(-3px) } }
  @keyframes pulse { from { transform:scale(.35); opacity:.4 } 70%, 100% { transform:scale(1.6); opacity:0 } }
}
</style>
