import { onUnmounted, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'

// Keep only one round trip in memory. Avoid persisting node IDs and searches on disk.
let previous = null

// Animate a short, successful list → detail navigation without delaying data
// or holding the page while waiting for the network.
export const vNodeTitle = {
  mounted(el) {
    const from = previous?.title
    if (!from || !el.animate || performance.now() - from.at > 650 ||
        el.textContent !== from.text || !matchMedia('(prefers-reduced-motion: no-preference)').matches) return
    const to = el.getBoundingClientRect()
    if (!to.width || to.height > 40 || to.top < 0 || to.top > innerHeight) return
    const x = from.left - to.left, y = from.top - to.top
    el.animate([
      { transformOrigin: '0 0', transform: `translate(${x}px,${y}px) scale(${Math.min(1, from.width / to.width)})` },
      { transformOrigin: '0 0', transform: 'none' }
    ], { duration: 380, easing: 'cubic-bezier(.3,1.12,.45,1)' })
  }
}

export function useDashboardReturn({ currentFilter, query, nodeSort, listGroup, reportLimit, lastSync, sitesRemaining }) {
  const saved = previous
  previous = null
  let frame = 0
  if (saved) {
    currentFilter.value = saved.region
    listGroup.value = saved.group
    reportLimit.value = saved.limit
    query.value = saved.query
    nodeSort.value = saved.sort
    // The route mounts before the server list. Wait for the rows and their final dimensions.
    const stop = watch([lastSync, sitesRemaining], ([synced, remaining]) => {
      if (!synced || remaining) return
      stop()
      // A single table or list row can be shorter than the previous card
      // view. Keep the space reserved on switch even after a round trip.
      const deck = document.querySelector('.kerf-deck')
      if (deck && saved.deckOffset) deck.style.setProperty('--deck-offset', saved.deckOffset)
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
    const name = target?.querySelector('.node-name,.server-name,.table-server-name')
    const rect = name?.getBoundingClientRect()
    previous = {
      title: rect && { left: rect.left, top: rect.top, width: rect.width, text: name.textContent, at: performance.now() },
      deckOffset: document.querySelector('.kerf-deck')?.style.getPropertyValue('--deck-offset'),
      y: window.scrollY, x: document.querySelector('#view-table .table-container')?.scrollLeft || 0,
      node: target?.dataset.kerfNode, offset: target?.getBoundingClientRect().top,
      region: currentFilter.value, group: listGroup.value, limit: reportLimit.value, query: query.value, sort: nodeSort.value
    }
  })
  onUnmounted(() => cancelAnimationFrame(frame))
  // The same server can be visible in both the report and the list.
  const rememberNode = event => { target = event.target.closest?.('[data-kerf-node]') }
  return { rememberNode, restored: !!saved }
}
