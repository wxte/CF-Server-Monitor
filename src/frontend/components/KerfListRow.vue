<template>
  <router-link :to="to" class="kerf-row">
    <div class="identity">
      <b><i :style="{background: statusColor}" :title="statusText"></i>{{ server.name }}
        <template v-if="regionCode && regionCode !== 'xx'">
          <small v-if="kerf.country_style === 'text'">{{ server.region.toUpperCase() }}</small>
          <img v-else class="flag-img" :src="getPublicAssetUrl('flags/' + regionCode + '.svg')" :alt="server.region">
        </template>
      </b>
      <small>CPU {{ Math.round(cpuPercent) }}% · RAM {{ Math.round(ramPercent) }}% · DISK {{ Math.round(diskPercent) }}%</small>
      <small v-if="sysConfig.show_price && priceText">{{ priceText }}</small>
      <small v-if="showExpiry" class="due">{{ expireText }}</small>
    </div>
    <div class="system">{{ server.os }}<small>{{ server.arch }}</small></div>
    <div v-if="kerf.show_latency && threeNetPanelCount" class="lines">
      <div v-for="row in threeNetDetails.slice(0,3)" :key="row.key">
        <span>{{ row.label }}</span>
        <div><KerfTrend v-if="sysConfig.show_three_net_details" :points="row.points"/></div>
        <span>{{ formatPingValue(row.latestPing) }} · {{ formatLossValue(row.averageLoss) }}</span>
      </div>
    </div>
    <div class="rate">↓ {{ netInSpeed }}/s<br>↑ {{ netOutSpeed }}/s</div>
  </router-link>
</template>
<script setup>
import { useServerCardData } from '../composables/useServerCardData'
import KerfTrend from './KerfTrend.vue'
const props = defineProps({ to: String, server: Object, sysConfig: Object })
const { kerf, regionCode, getPublicAssetUrl, statusColor, statusText, cpuPercent, ramPercent, diskPercent,
  priceText, showExpiry, expireText, threeNetDetails, threeNetPanelCount, formatPingValue, formatLossValue,
  netInSpeed, netOutSpeed } = useServerCardData(props)
</script>
<style scoped>
.kerf-row { display:grid; gap:18px; grid-template-columns:minmax(0,1.4fr) 16% minmax(0,1.6fr) 16%; align-items:center; text-decoration:none; color:var(--text-primary); border-bottom:1px solid var(--border-color); padding:17px 12px; font-size:14px; overflow-wrap:anywhere }
.kerf-row:hover { background:var(--bg-hover) }
.identity b { font-size:16px }
.identity i { display:inline-block; width:7px; height:7px; border-radius:50%; margin:0 7px 2px 0 }
small,.rate,.lines { font:12px/1.8 var(--kerf-mono) }
small { display:block; color:var(--text-secondary) }
b small { display:inline; margin-left:4px }
.due { color:var(--accent-red) }
.rate { grid-column:-2; text-align:right }
.lines>div { display:grid; grid-template-columns:23% minmax(0,1fr) auto; align-items:center; gap:8px }
@media(max-width:1023px) {
  .system { display:none }
  .kerf-row { grid-template-columns:minmax(0,1fr) minmax(0,1fr) 20% }
}
@media(max-width:780px) {
  .kerf-row { grid-template-columns:minmax(0,1fr) auto; padding:14px 2px; gap:8px }
  .rate { grid-area:1 / 2; font-size:11px }
  .lines { grid-column:1/-1 }
  small { font-size:10px }
}
</style>
