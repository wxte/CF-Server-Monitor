<template>
  <button type="button" class="btn kerf-open" @click="open" aria-haspopup="dialog">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
      <path d="M2 7h4m6 0h10M2 17h10m6 0h4"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>
    </svg>Kerf {{ zh ? '主题设置' : 'settings' }}
  </button>
  <Teleport to="body">
    <dialog ref="dialog" class="kerf-editor" aria-labelledby="kerf-editor-title" @cancel="saving && $event.preventDefault()">
      <form @submit.prevent="save">
        <header>
          <h2 id="kerf-editor-title">Kerf {{ zh ? '主题设置' : 'settings' }}</h2>
          <button type="button" class="modal-close" :disabled="saving" :aria-label="trans.close" @click="dialog.close()">✕</button>
        </header>
        <div class="fields" :inert="saving">
          <section>
            <h3>{{ zh ? '首页' : 'Overview' }}</h3>
            <label>{{ zh ? '大标题' : 'Title' }}
              <input class="form-input" v-model="draft.hero_title" :placeholder="settings.site_title || 'Kerf Status'">
            </label>
            <label>{{ zh ? '副标题' : 'Subtitle' }}
              <textarea class="form-textarea" rows="2" v-model="draft.hero_subtitle"></textarea>
            </label>
            <label>{{ zh ? '公告' : 'Notice' }}
              <textarea class="form-textarea" rows="3" v-model="draft.notice" :placeholder="zh ? '可换行，留空隐藏' : 'Leave blank to hide'"></textarea>
            </label>
            <label class="check"><input type="checkbox" v-model="draft.show_map">{{ zh ? '显示点阵世界地图' : 'Show world map' }}</label>
          </section>
          <section>
            <h3>{{ zh ? '节点显示' : 'Nodes' }}</h3>
            <label>{{ zh ? '默认节点布局' : 'Default layout' }}
              <select class="form-select" v-model="draft.layout"><option value="cards">{{ zh ? '卡片' : 'Cards' }}</option><option value="list">{{ zh ? '列表' : 'List' }}</option></select>
            </label>
            <small>{{ zh ? '访客可在首页切换视图，选择会保存在当前浏览器。' : 'Visitors can switch views on the dashboard. Their choice stays in this browser.' }}</small>
            <label>{{ zh ? '国家显示' : 'Country' }}
              <select class="form-select" v-model="draft.country_style">
                <option value="text">{{ zh ? '文字（JP）' : 'Code (JP)' }}</option>
                <option value="color">{{ zh ? '彩色国旗' : 'Color flag' }}</option>
                <option value="grey">{{ zh ? '灰色国旗' : 'Grayscale flag' }}</option>
              </select>
            </label>
            <label class="check" v-for="(labels,key) in toggles" :key="key">
              <input type="checkbox" v-model="draft[key]">{{ labels[zh ? 0 : 1] }}
            </label>
            <small>{{ zh ? '价格和到期信息同时受站点显示选项控制。到期提醒仅显示 7 天内到期和已过期的节点。' : 'Site visibility rules apply. Alerts cover expired nodes and the next 7 days.' }}</small>
          </section>
          <section>
            <h3>{{ zh ? '终端报告' : 'Terminal' }}</h3>
            <label class="check"><input type="checkbox" v-model="draft.show_terminal">{{ zh ? '显示终端报告' : 'Show report' }}</label>
            <label class="check">{{ zh ? '终端报告行数（1–20）' : 'Rows (1–20)' }}
              <input type="number" v-model.number="draft.terminal_rows" class="form-input" required min="1" max="20" step="1">
            </label>
            <label class="check"><input type="checkbox" v-model="draft.terminal_input">{{ zh ? '终端可以输入命令' : 'Enable commands' }}</label>
            <small>{{ zh ? '按 / 聚焦，输入 help 查看命令。' : 'Press / to focus. Type help for commands.' }}</small>
          </section>
          <section>
            <h3>{{ zh ? '强调色' : 'Accent' }}</h3>
            <div class="swatches">
              <label v-for="(colors,key,index) in accents" :key="key" :class="{ chosen: draft.accent === key }">
                <input type="radio" name="accent" v-model="draft.accent" :value="key">
                <i :style="{ background: colors[0] }"></i>{{ zh ? names[index] : key }}
              </label>
            </div>
            <label>{{ zh ? '页脚说明' : 'Footer' }}<input class="form-input" v-model="draft.footer_text"></label>
          </section>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
        <footer>
          <button type="button" class="btn" :disabled="saving" @click="draft = { ...defaults }">{{ trans.themeConfigReset }}</button>
          <button type="button" class="btn" :disabled="saving" @click="dialog.close()">{{ trans.cancel }}</button>
          <button type="submit" class="btn btn-primary" :disabled="saving">{{ saving ? trans.saving : trans.save }}</button>
        </footer>
      </form>
    </dialog>
  </Teleport>
</template>

<script setup>
import { computed, ref } from 'vue'
import { currentLang, useTranslation } from '../../../utils/i18n'
import { http, DEFAULT_REQUEST_TIMEOUT_MS } from '../../../utils/http'
import { accents, kerfDefaults, readKerf, validRows } from '../../../utils/kerf'
const props = defineProps({ settings: Object, apiIndex: Number })
const emit = defineEmits(['saved'])
const trans = useTranslation()
const zh = computed(() => currentLang.value.startsWith('zh'))
const defaults = computed(() => ({ ...kerfDefaults, hero_subtitle: trans.value.kerfTitle }))
const names = ['黑白','绿','蓝','琥珀','紫','玫红']
const toggles = {
  show_price: ['显示价格','Show price'], show_latency: ['显示延迟','Show latency'],
  show_specs: ['显示规格清单','Show specifications'], show_expiry: ['到期提醒','Expiry alerts']
}
const draft = ref({ ...defaults.value })
const dialog = ref(null)
const saving = ref(false)
const error = ref('')
function options() {
  const obj = JSON.parse(props.settings.theme_options?.trim() || '{}')
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new SyntaxError()
  return obj
}
function open() {
  error.value = ''
  try {
    const raw = options()
    draft.value = readKerf(raw)
    if (typeof raw.kerf?.hero_subtitle !== 'string') draft.value.hero_subtitle = trans.value.kerfTitle
  } catch {
    error.value = trans.value.invalidThemeOptionsFormat
  }
  dialog.value.showModal()
  dialog.value.querySelector('.fields').scrollTop = 0
}
async function save() {
  if (saving.value || !validRows(draft.value.terminal_rows)) return
  error.value = ''
  saving.value = true
  try {
    const raw = options()
    const theme_options = { ...raw, kerf: { ...(typeof raw.kerf === 'object' ? raw.kerf : {}), ...draft.value } }
    const result = await http.postByIndex('/admin/api', {
      action: 'save_theme_options', theme_scope: 'kerf', theme_options
    }, props.apiIndex, { timeoutMs: DEFAULT_REQUEST_TIMEOUT_MS })
    if (result.error || !result.data?.success) {
      error.value = trans.value[result.error] || result.error || trans.value.saveFailed
      return
    }
    emit('saved', result.data.theme_options || theme_options)
    dialog.value?.close()
  } catch (e) {
    error.value = e instanceof SyntaxError ? trans.value.invalidThemeOptionsFormat : trans.value.saveFailed
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.kerf-open { display:inline-flex; align-items:center; gap:7px; margin:0; border-radius:20px; padding:7px 13px; font-size:13px }
.kerf-editor { margin:auto; padding:0; overflow:hidden; border:1px solid var(--border-active); border-radius:20px; background:var(--bg-card-solid); color:var(--text-primary); width:min(760px,95vw) }
.kerf-editor::backdrop { background:#0007; backdrop-filter:blur(4px) }
form { display:flex; flex-direction:column; max-height:88vh; max-height:88dvh }
header,footer { flex:none; display:flex; align-items:center; gap:10px; padding:16px 24px }
header { border-bottom:1px solid var(--border-color); justify-content:space-between }
h2 { font-size:19px }
footer { border-top:1px solid var(--border-color) }
footer button { margin:0; white-space:nowrap; padding:8px 15px }
footer button:first-child { margin-right:auto }
.fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:24px; padding:22px 24px; overflow:auto; border:0; min-width:0; min-height:0; overscroll-behavior:contain }
section,label { display:grid; align-content:start; gap:7px; min-width:0; font-size:13px }
section { gap:11px }
h3 { font-size:15px }
.check { display:flex; align-items:center; min-height:26px; cursor:pointer }
input[type=checkbox] { width:17px; height:17px; accent-color:var(--text-primary); cursor:pointer }
input[type=number] { width:80px; margin-left:auto }
textarea.form-textarea { min-height:55px; resize:vertical; font:inherit }
small { font-size:12px; line-height:1.65; color:var(--text-secondary) }
.swatches { display:grid; grid-template-columns:repeat(3,1fr); gap:6px }
.swatches label { display:flex; align-items:center; justify-content:center; cursor:pointer; padding:10px 0; border:1px solid var(--border-color); border-radius:10px; position:relative }
.swatches input { position:absolute; opacity:0; width:1px; height:1px }
.swatches label.chosen,.swatches label:focus-within { border-color:var(--text-primary); background:var(--bg-hover) }
.swatches i { width:13px; height:13px; border-radius:50%; border:1px solid var(--border-active) }
p { color:var(--accent-red); padding:8px 24px }
@media(max-width:620px) { .fields { grid-template-columns:minmax(0,1fr); padding:18px } header,footer { padding:14px } }
</style>
