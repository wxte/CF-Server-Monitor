<template>
  <span class="kerf-status-dot" :data-state="state" :title="label"
    :role="decorative ? undefined : 'img'" :aria-label="decorative ? undefined : label"
    :aria-hidden="decorative ? 'true' : undefined" />
</template>

<script setup>
import { computed } from 'vue'
import { t } from '../utils/i18n'

const props = defineProps({
  state: { type: String, required: true },
  decorative: Boolean
})
const label = computed(() => t(props.state))
</script>

<style scoped>
/* Kerf's status colors stay independent of the selected theme accent. */
.kerf-status-dot {
  display:inline-block; position:relative; vertical-align:middle; flex:none;
  width:8px; height:8px; border-radius:50%; background:#ff5f56;
}
.kerf-status-dot[data-state="waiting"] { background:#ffbd2e }
.kerf-status-dot[data-state="online"] {
  background:#27c93f; box-shadow:0 0 0 3px rgb(39 201 63 / 18%);
}
@media (prefers-reduced-motion:no-preference) {
  .kerf-status-dot[data-state="online"]::after {
    content:''; position:absolute; inset:0; border-radius:inherit; background:inherit;
    pointer-events:none; animation:breathe 2.8s ease-out infinite;
  }
  @keyframes breathe {
    from { transform:scale(1); opacity:.35 }
    80%,to { transform:scale(2.4); opacity:0 }
  }
}
</style>
