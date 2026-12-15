<template>
  <ul class="kerf-specs">
    <li v-if="server.cpu_info || server.cpu_cores">{{ server.cpu_info }} <span v-if="server.cpu_cores">× {{ server.cpu_cores }}</span></li>
    <li v-if="server.ram_total">RAM · {{ formatBytes(server.ram_total * 1048576) }}</li>
    <li v-if="server.disk_total">DISK · {{ formatBytes(server.disk_total * 1048576) }}</li>
    <li>↓ {{ formatBytes(server.net_in_speed) }}/s · ↑ {{ formatBytes(server.net_out_speed) }}/s</li>
    <li v-if="server.os">{{ server.os }} {{ server.arch }}</li>
    <li v-if="server.boot_time">{{ trans.uptime }} · {{ uptime }}</li>
    <li v-if="expiry">{{ expiry }}</li>
  </ul>
</template>
<script setup>
import { formatBytes } from '../utils/api'
import { useTranslation } from '../utils/i18n'
defineProps({ server: Object, uptime: String, expiry: String })
const trans = useTranslation()
</script>
<style scoped>
.kerf-specs { list-style:none; border-top:1px solid var(--border-color); margin-top:14px; padding-top:12px; color:var(--text-secondary); font-size:13px; line-height:1.9; overflow-wrap:anywhere }
li:before { content:'✓'; margin-right:8px; color:var(--kerf-accent) }
</style>
