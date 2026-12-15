<template>
  <div v-if="groups.length > 1" ref="strip" class="list-tabs" role="group" :aria-label="trans.group">
    <i aria-hidden="true" :style="pill"></i>
    <button v-for="g in tabs" :key="JSON.stringify(g.name)" type="button"
      :aria-pressed="selected === g.name" @click="emit('select',g.name)">
      {{ g.label }}<small>{{ g.count }}</small>
    </button>
  </div>
  <div class="global-stats list-stats">
    <div class="stat-item">
      <div class="stat-label">{{ trans.servers }}</div>
      <div class="stat-main-value">
        <span>{{ trans.online }}:{{ stats.online }}</span><span class="stat-sep">|</span><span>{{ trans.offline }}:{{ stats.offline }}</span>
      </div>
    </div>
    <div class="stat-item">
      <div class="stat-label">{{ trans.totalTraffic }}</div>
      <div class="stat-main-value">
        <span>↓ {{ formatBytes(stats.globalNetRx) }}</span><span class="stat-sep">|</span><span>↑ {{ formatBytes(stats.globalNetTx) }}</span>
      </div>
    </div>
    <div class="stat-item stat-item-full">
      <div class="stat-label">{{ trans.realtimeSpeed }}</div>
      <div class="stat-main-value">
        <span>↓ {{ formatBytes(stats.globalSpeedIn) }}/s</span><span class="stat-sep">|</span><span>↑ {{ formatBytes(stats.globalSpeedOut) }}/s</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch, onUnmounted } from 'vue'
import { formatBytes } from '../utils/api'
import { currentLang, useTranslation } from '../utils/i18n'
const props = defineProps({ groups: Array, stats: Object, selected: String })
const emit = defineEmits(['select'])
const zh = computed(() => currentLang.value.startsWith('zh'))
const trans = useTranslation()
const tabs = computed(() => [
  { name: null, label: trans.value.all, count: props.groups.reduce((n,g) => n + g.count,0) },
  ...props.groups.map(g => ({ ...g, label: g.name || (zh.value ? '未分组' : 'Ungrouped') }))
])
const strip = ref()
const pill = ref({})
function align(center = false) {
  const current = strip.value?.querySelector('[aria-pressed=true]')
  if (!current) return
  const { offsetLeft, offsetWidth } = current
  pill.value = { width: offsetWidth + 'px', transform: `translateX(${offsetLeft}px)` }
  if (center) strip.value.scrollLeft = offsetLeft - (strip.value.clientWidth - offsetWidth) / 2
}
let observer
watch(strip, el => {
  observer?.disconnect()
  if (el && window.ResizeObserver) {
    observer = new ResizeObserver(() => align())
    observer.observe(el)
  }
}, { flush: 'post' })
// Live reports replace server objects frequently. Leave a manually scrolled strip alone.
const labels = computed(() => JSON.stringify(tabs.value.map(g => [g.label, g.count])))
watch(labels, () => align(), { flush: 'post' })
watch([strip, () => props.selected], () => align(true), { flush: 'post' })
onUnmounted(() => observer?.disconnect())
</script>

<style scoped>
.list-tabs { width:fit-content; max-width:100%; display:flex; overflow-x:auto; scrollbar-width:none; position:relative; padding:4px; gap:4px; margin:0 auto 18px; background:var(--bg-secondary); border-radius:999px }
.list-tabs::-webkit-scrollbar { display:none }
.list-tabs button { flex:none; display:inline-flex; align-items:center; height:32px; padding:0 14px; gap:6px; position:relative; background:transparent; border:0; border-radius:999px; color:var(--text-secondary); font:500 14px/20px var(--kerf-sans); white-space:nowrap; cursor:pointer }
.list-tabs button:focus-visible { outline-offset:-2px }
.list-tabs small { font:12px var(--kerf-mono); opacity:.65 }
.list-tabs [aria-pressed=true] { color:var(--bg-primary) }
.list-tabs i { position:absolute; inset:4px auto 4px 0; background:var(--text-primary); border-radius:999px }
@media(prefers-reduced-motion:no-preference) {
  .list-tabs i { transition:transform .35s cubic-bezier(.34,1.2,.64,1),width .35s }
}
.global-stats.list-stats {
  grid-template-columns:repeat(3,minmax(0,1fr)); border-radius:12px; margin-bottom:18px;
  background:var(--bg-primary); align-items:stretch
}
.list-stats .stat-item { min-width:0; padding:16px 6px }
.list-stats .stat-label { margin:0 0 5px; font:12px/18px var(--kerf-sans) }
.list-stats .stat-main-value { display:flex; align-items:center; flex-wrap:wrap; justify-content:center; gap:0 6px }
.list-stats .stat-main-value span { white-space:nowrap; font:12px/18px var(--kerf-mono) }
.list-stats .stat-main-value .stat-sep { display:inline; margin:0; color:var(--border-active) }
@media(min-width:768px) {
  .list-stats .stat-item-full { grid-column:auto }
}
@media(max-width:767px) {
  .global-stats.list-stats { grid-template-columns:minmax(0,1fr) minmax(0,1.14fr); gap:14px 0; padding:14px 4px }
  .global-stats.list-stats .stat-item { padding:0 2px; border:0 }
  .list-stats .stat-item-full { grid-column:1/-1 }
  .list-stats .stat-main-value { gap:0 4px }
  .list-stats .stat-main-value span { font-size:clamp(10px,2.82vw,12px); line-height:17px }
}
@media(max-width:359px) {
  .list-tabs button { padding-inline:10px }
  .list-stats .stat-main-value { gap:0 2px }
}
</style>
