<template>
  <svg v-if="path" class="kerf-trend" viewBox="0 0 120 24" preserveAspectRatio="none" aria-hidden="true">
    <path :d="path" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
  </svg>
</template>
<script setup>
import { computed } from 'vue'
const props = defineProps({ points: Array })
const path = computed(() => {
  const series = props.points.map(p => p.ping)
  const valid = n => Number.isFinite(n) && n >= 0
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
</script>
<style scoped>
.kerf-trend { display:block; width:100%; height:22px; color:var(--kerf-accent); min-width:0 }
</style>
