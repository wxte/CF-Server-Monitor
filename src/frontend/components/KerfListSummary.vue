<template>
  <div v-if="groups.length" ref="strip" class="list-tabs" role="group" :aria-label="trans.group">
    <i aria-hidden="true" :style="pill"></i>
    <button v-for="g in tabs" :key="JSON.stringify(g.name)" type="button"
      :aria-pressed="selected === g.name" @click="emit('select',g.name)">
      {{ g.label }}<small>{{ g.count }}</small>
    </button>
  </div>
  <div class="list-stats">
    <div><b>{{ stats.online }}/{{ stats.total }}</b>{{ zh ? '在线节点' : trans.online }}</div>
    <div><b>{{ bytes(stats.globalSpeedIn) }}/s</b>{{ zh ? '实时下行' : trans.trafficIn }}</div>
    <div><b>{{ bytes(stats.globalSpeedOut) }}/s</b>{{ zh ? '实时上行' : trans.trafficOut }}</div>
    <div><b>{{ bytes(stats.month) }}</b>{{ zh ? '本期流量' : trans.monthlyTraffic }}</div>
  </div>
</template>

<script setup>
import { computed, ref, watch, onUnmounted } from 'vue'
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
function align() {
  const current = strip.value?.querySelector('[aria-pressed=true]')
  if (!current) return
  const { offsetLeft, offsetWidth } = current
  pill.value = { width: offsetWidth + 'px', transform: `translateX(${offsetLeft}px)` }
  strip.value.scrollLeft = offsetLeft - (strip.value.clientWidth - offsetWidth) / 2
}
let observer
watch(strip, el => {
  observer?.disconnect()
  if (el && window.ResizeObserver) {
    observer = new ResizeObserver(align)
    observer.observe(el)
  }
}, { flush: 'post' })
// Live reports replace server objects frequently. Leave a manually scrolled strip alone.
const labels = computed(() => JSON.stringify(tabs.value.map(g => [g.label, g.count])))
watch([strip,labels,() => props.selected],align,{ flush: 'post' })
onUnmounted(() => observer?.disconnect())

function bytes(value) {
  const units = ['B','KB','MB','GB','TB','PB']
  let i = 0
  while (value >= 1024 && i < units.length-1) { value /= 1024; i++ }
  return value.toFixed(!i || value >= 100 ? 0 : value >= 10 ? 1 : 2) + ' ' + units[i]
}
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
.list-stats { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:1px; border-radius:12px; margin-bottom:18px; overflow:hidden; border:1px solid var(--border-color); background:var(--border-color) }
.list-stats div { background:var(--bg-primary); color:var(--text-secondary); text-align:center; padding:20px 12px; font:13px/20px var(--kerf-sans) }
.list-stats b { display:block; color:var(--text-primary); font:600 20px/28px var(--kerf-sans); letter-spacing:-.01em; white-space:nowrap; margin-bottom:2px; overflow:hidden; text-overflow:ellipsis }
@media(max-width:767px) {
  .list-stats { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .list-stats div { padding:15px 8px }
  .list-stats b { font-size:18px }
  .list-stats div:nth-child(3) { order:4 }
  .list-stats div:nth-child(4) { order:3 }
}
@media(max-width:359px) { .list-stats b { font-size:17px } .list-tabs button { padding-inline:10px } }
</style>
