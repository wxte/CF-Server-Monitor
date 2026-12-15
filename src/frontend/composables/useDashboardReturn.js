import { onUnmounted, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'

// Keep only one round trip in memory. Avoid persisting node IDs and searches on disk.
let previous = null
export function useDashboardReturn({ currentFilter, query, nodeSort, lastSync, sitesRemaining }) {
  const saved = previous
  previous = null
  let frame = 0
  if (saved) {
    currentFilter.value = saved.region
    query.value = saved.query
    nodeSort.value = saved.sort
    // The route mounts before the server list. Wait for rows and filter measurement.
    const stop = watch([lastSync, sitesRemaining], ([synced, remaining]) => {
      if (!synced || remaining) return
      stop()
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          const target = [...document.querySelectorAll('[data-kerf-node]')].find(
            el => el.dataset.kerfNode === saved.node)
          const top = target ? window.scrollY + target.getBoundingClientRect().top - saved.offset : saved.y
          window.scrollTo({ top, behavior: 'instant' })
          const table = document.querySelector('#view-table .table-container')
          if (table) table.scrollLeft = saved.x
        })
      })
    }, { flush: 'post' })
  }
  let target
  onBeforeRouteLeave(to => {
    if (to.name !== 'Server') return
    previous = {
      y: window.scrollY, x: document.querySelector('#view-table .table-container')?.scrollLeft || 0,
      node: target?.dataset.kerfNode, offset: target?.getBoundingClientRect().top,
      region: currentFilter.value, query: query.value, sort: nodeSort.value
    }
  })
  onUnmounted(() => cancelAnimationFrame(frame))
  // The same server can be visible in both the report and the list.
  return event => { target = event.target.closest?.('[data-kerf-node]') }
}
