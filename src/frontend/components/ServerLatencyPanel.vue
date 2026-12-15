<template>
  <router-link v-if="threeNetDetails.length" :to="latencyLink(to)" class="card-latency latency-link"
    :aria-label="server.name + ' · ' + trans.latencyTab + ' · ' + trans.packetLoss">
    <div v-if="sysConfig.show_three_net_details" class="three-net-panel">
      <div class="three-net-columns">
        <div class="three-net-column">
          <span class="latency-caption">{{ trans.latencyTab }}</span>
          <div class="three-net-row" v-for="row in threeNetDetails" :key="'ping-' + row.key">
            <div class="three-net-head">
              <span class="three-net-name">{{ row.label }}</span>
              <div class="kerf-mini"><KerfTrend compact :points="row.points" /></div>
              <strong class="three-net-value" :style="{ color: getPingColor(row.latestPing) }">{{ formatPingValue(row.latestPing) }}</strong>
            </div>
            <div class="three-net-buckets">
              <span
                v-for="(point, index) in row.points"
                :key="index"
                class="three-net-bucket"
                :data-tooltip="point.pingTooltip"
              >
                <span class="three-net-bucket-fill" :style="{ height: point.pingHeight + '%', background: point.pingColor, opacity: point.pingOpacity }"></span>
              </span>
            </div>
          </div>
        </div>
        <div class="three-net-column">
          <span class="latency-caption">{{ trans.packetLoss }} <span aria-hidden="true">→</span></span>
          <div class="three-net-row" v-for="row in threeNetDetails" :key="'loss-' + row.key">
            <div class="three-net-head three-net-head-loss">
              <strong class="three-net-value" :style="{ color: getLossColor(row.averageLoss) }">{{ formatLossValue(row.averageLoss) }}</strong>
            </div>
            <div class="three-net-buckets">
              <span
                v-for="(point, index) in row.points"
                :key="index"
                class="three-net-bucket"
                :data-tooltip="point.lossTooltip"
              >
                <span class="three-net-bucket-fill" :style="{ height: point.lossHeight + '%', background: point.lossColor, opacity: point.lossOpacity }"></span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div v-else class="ping-panel">
      <span class="latency-caption">{{ trans.latencyTab }} <span aria-hidden="true">→</span></span>
      <div class="ping-item" v-for="row in threeNetDetails" :key="row.key">
        <span class="ping-label">{{ row.label }}</span>
        <span class="ping-value" :style="{ color: getPingColor(row.latestPing) }">{{ formatPingValue(row.latestPing) }}</span>
      </div>
    </div>
  </router-link>
</template>

<script setup>
import KerfTrend from './KerfTrend.vue'
import { useServerLatency } from '../composables/useServerCardData'
import { latencyLink } from '../utils/kerf'

const props = defineProps({ to: String, server: Object, sysConfig: Object })
const { trans, threeNetDetails, getPingColor, getLossColor, formatPingValue, formatLossValue } = useServerLatency(props)
</script>

<style scoped>
.card-latency { display:block; padding:0 var(--card-pad) var(--card-pad); color:inherit; text-decoration:none }
.latency-caption { font:500 12px/18px var(--kerf-sans); color:var(--text-secondary); overflow-wrap:anywhere }
.three-net-panel { padding:10px 12px 12px; border-radius:9px }
.three-net-column:last-child .latency-caption { text-align:right }
.three-net-head { align-items:center; min-height:16px }
.three-net-name { font:normal 11px/16px var(--kerf-sans); max-width:38%; flex-shrink:0 }
.three-net-value,.ping-value { font:500 11px/16px var(--kerf-mono) }
.kerf-mini { flex:1; height:12px; min-width:0; align-self:center; margin-inline:2px }
.ping-panel { flex-wrap:wrap; gap:8px 12px; align-items:center; padding:10px; min-height:44px; margin:0; border-radius:9px }
.ping-item { min-width:0; max-width:100%; overflow-wrap:anywhere; white-space:normal }
/* A touch on a bucket opens latency. Hover tooltips must not widen tablet cards. */
@media(hover:none) {
  .three-net-bucket::before,.three-net-bucket::after { content:none }
}
@media(max-width:380px) {
  .three-net-panel { padding:8px }
  .three-net-columns { gap:12px }
  .three-net-head { gap:4px }
  .three-net-buckets { gap:1px }
}
</style>
