import { computed, ref } from 'vue'
import { fetchHealth, getGraph, getHome } from '../api/client'
import type { GraphResponse, HomeResponse } from '../types/api'
import type { HealthResponse } from '../types/health'

const health = ref<HealthResponse | null>(null)
const healthStatus = ref<'idle' | 'loading' | 'success' | 'error'>('idle')
const latencyMs = ref(0)
const home = ref<HomeResponse | null>(null)
const graph = ref<GraphResponse | null>(null)
const paletteOpen = ref(false)
let inflight: Promise<void> | null = null

export function useWorkspaceData() {
  const indexedChunkCount = computed(() => {
    const unique = new Set<string>()
    for (const node of graph.value?.nodes ?? []) {
      for (const cid of node.chunks) unique.add(cid)
    }
    return unique.size
  })

  const conceptMap = computed(() => {
    const map: Record<string, { id: string; name: string; chapter: number; chunks: string[] }> = {}
    for (const node of graph.value?.nodes ?? []) map[node.id] = node
    return map
  })

  async function refreshAll(force = false) {
    if (inflight && !force) return inflight
    const task = (async () => {
      healthStatus.value = 'loading'
      const started = performance.now()
      try {
        health.value = await fetchHealth()
        latencyMs.value = Math.round(performance.now() - started)
        healthStatus.value = 'success'
        const [h, g] = await Promise.allSettled([getHome(), getGraph()])
        if (h.status === 'fulfilled') home.value = h.value
        if (g.status === 'fulfilled') graph.value = g.value
      } catch {
        healthStatus.value = 'error'
      } finally {
        inflight = null
      }
    })()
    inflight = task
    return task
  }

  function setHome(next: HomeResponse | null) {
    home.value = next
  }

  function setGraph(next: GraphResponse | null) {
    graph.value = next
  }

  function setHealthResult(nextHealth: HealthResponse | null, status: 'idle' | 'loading' | 'success' | 'error', ms = 0) {
    health.value = nextHealth
    healthStatus.value = status
    if (ms > 0) latencyMs.value = ms
  }

  function openPalette() {
    paletteOpen.value = true
    if (!graph.value) void refreshAll()
  }

  function closePalette() {
    paletteOpen.value = false
  }

  function togglePalette() {
    if (paletteOpen.value) closePalette()
    else openPalette()
  }

  return {
    health,
    healthStatus,
    latencyMs,
    home,
    graph,
    paletteOpen,
    indexedChunkCount,
    conceptMap,
    refreshAll,
    setHome,
    setGraph,
    setHealthResult,
    openPalette,
    closePalette,
    togglePalette,
  }
}
