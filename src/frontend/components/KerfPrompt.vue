<template>
  <form class="kerf-prompt" @submit.prevent="run">
    <p v-if="message" role="status">{{ message }}</p>
    <template v-if="comparison.length === 2">
      <svg viewBox="0 0 300 56" aria-label="Ping · ms">
        <path v-for="(path,i) in paths" :key="i" :d="path" fill="none" stroke-width="1.8"
          :stroke="i ? 'var(--text-muted)' : 'var(--kerf-accent)'" :stroke-dasharray="i ? '4 3' : null"/>
      </svg>
    </template>
    <label><b>$</b><input ref="input" v-model="line" spellcheck="false" autocomplete="off" maxlength="180"
      aria-label="Kerf command" placeholder="help" @keydown.up.prevent="recall(-1)" @keydown.down.prevent="recall(1)" @keydown.esc="input.blur()"></label>
  </form>
</template>
<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { filterNodes, validRows } from '../utils/kerf'
import { useTheme } from '../composables/useTheme'
import { currentLang } from '../utils/i18n'
import { getThreeNetPanelCount } from '../utils/themeOptions'
const props = defineProps({ servers: Array, config: Object, stats: Object })
const emit = defineEmits(['query', 'sort', 'limit', 'reset'])
const { setTheme } = useTheme()
const input = ref(null)
const line = ref('')
const message = ref('')
const comparison = ref([])
const history = []
let cursor = 0
const zh = computed(() => currentLang.value.startsWith('zh'))
const routes = ['ct','cu','cm','bd','node_1','node_2','node_3','node_4']
const series = (server, key) => {
  const samples = Array.isArray(server.ping) && props.config.show_three_net_details
    ? server.ping.map(p => p?.[key]) : []
  return samples.some(validPing) ? samples : [server['ping_' + key]]
}
const validPing = value => Number.isFinite(value) && value > 0
const paths = computed(() => {
  const peak = Math.max(1, ...comparison.value.flat().filter(validPing))
  return comparison.value.map(samples => samples.map((v,i) => {
    if (!validPing(v)) return ''
    const y = 52 - 48 * v / peak
    if (samples.length === 1) return 'M0 ' + y + 'H300'
    return (validPing(samples[i-1]) ? 'L' : 'M') + i*300/(samples.length-1) + ' ' + y
  }).join(''))
})
function ping(cmd, arg) {
  if (!props.config.kerf.show_latency || !getThreeNetPanelCount(props.config.theme_options)) return zh.value ? '延迟显示已关闭' : 'Latency disabled'
  const names = arg.match(/"[^"]+"|[^\s]+/g) || []
  const diff = cmd === 'diff'
  if (diff && names.length !== 2) return 'diff "Tokyo North" Singapore'
  const find = name => filterNodes(props.servers, name.replace(/^"|"$/g,''))[0]
  const nodes = diff ? names.map(find) : filterNodes(props.servers, arg).slice(0,20)
  if (!nodes.length || nodes.includes(undefined)) return zh.value ? '没有匹配的节点' : 'No matching nodes'
  const keys = routes.filter(key => nodes.every(s => series(s,key).some(validPing))).slice(0,getThreeNetPanelCount(props.config.theme_options))
  if (!keys.length) return zh.value ? '暂无可比较的延迟数据' : 'No matching samples'
  if (diff) comparison.value = nodes.map(s => series(s,keys[0]))
  return nodes.map(s => s.name + ' · ' + (diff ? keys.slice(0,1) : keys).map(k => k.toUpperCase() + ' ' + series(s,k).filter(validPing).at(-1) + 'ms').join('  ')).join('\n')
}
function run() {
  const text = line.value.trim()
  if (!text) return
  history.push(text)
  if (history.length > 40) history.shift()
  cursor = history.length
  line.value = message.value = ''
  comparison.value = []
  const [verb, ...args] = text.split(/\s+/)
  const cmd = verb.toLowerCase()
  const arg = args.join(' ')
  const sorts = 'cpu mem disk speed traffic expiry name'
  switch (cmd) {
    case 'help': case '?':
      message.value = 'sort ' + sorts.split(' ').join('|') + '\ngrep JP · top 1–20 · ping JP · diff A B\nneofetch · theme · clear'
      break
    case 'sort':
      if (!arg || arg === 'default') emit('sort', '')
      else if (sorts.split(' ').includes(arg)) emit('sort',arg)
      else message.value = 'sort ' + sorts
      break
    case 'grep': emit('query',arg.replace(/^"|"$/g,'')); break
    case 'top':
      if (validRows(Number(arg))) emit('limit',Number(arg))
      else message.value = 'top 1–20'
      break
    case 'ping': case 'diff': message.value = ping(cmd,arg); break
    case 'neofetch': message.value = props.config.site_title + ' · ' + props.stats.online + '/' + props.stats.total + ' online'; break
    case 'theme': setTheme(document.body.classList.contains('light') ? 'dark' : 'light'); break
    case 'reset': case 'clear': emit('reset'); break
    default: message.value = zh.value ? '未知命令，输入 help 查看帮助' : 'Unknown command. Try help.'
  }
}
function recall(step) {
  cursor = Math.max(0,Math.min(history.length,cursor+step))
  line.value = history[cursor] || ''
}
function focus(event) {
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey ||
    event.target.isContentEditable || event.target.closest('input,textarea,select,dialog')) return
  event.preventDefault()
  input.value?.focus()
}
onMounted(() => document.addEventListener('keydown',focus))
onUnmounted(() => document.removeEventListener('keydown',focus))
</script>
<style scoped>
.kerf-prompt { margin-top:8px }
label { display:flex; gap:9px; align-items:center; color:var(--kerf-accent) }
input { width:100%; background:none; border:0; outline:none; font:inherit; color:var(--text-primary); caret-color:var(--kerf-accent); padding:5px 0 }
p { white-space:pre-wrap; overflow-wrap:anywhere; color:var(--text-secondary); max-height:14em; overflow:auto }
svg { display:block; width:min(300px,100%) }
</style>
