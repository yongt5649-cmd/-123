<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import InteractiveKnowledgeGraph from '../components/InteractiveKnowledgeGraph.vue'
import StatePanel from '../components/StatePanel.vue'
import { getGraph, getHome, parseApiError } from '../api/client'
import { useAuth } from '../composables/useAuth'
import { useWorkspaceData } from '../composables/useWorkspaceData'
import { CHAPTER_NAMES } from '../types/api'
import type { ApiErrorBody, GraphNode, GraphResponse, HomeResponse, UiState } from '../types/api'

const { currentUser } = useAuth()
const workspace = useWorkspaceData()
const loadState = ref<UiState>('loading')
const home = ref<HomeResponse | null>(null)
const graph = ref<GraphResponse | null>(null)
const errorInfo = ref<ApiErrorBody | null>(null)
const searchText = ref('')
const activeChapter = ref<number | 'all'>('all')
const onlyChunks = ref(false)
let controller: AbortController | null = null

const activeGoalConcept = computed(() => {
  if (currentUser.value?.isGuest) {
    try {
      const raw = sessionStorage.getItem(`deeptutor.guest_profile.v1:${currentUser.value.userId}`)
      if (raw) return (JSON.parse(raw) as { goal?: string }).goal
    } catch {
      return undefined
    }
    return undefined
  }
  return home.value?.profile?.goal
})

const chapters = computed(() => {
  const q = searchText.value.trim().toLowerCase()
  const groups = new Map<number, GraphNode[]>()
  for (const node of graph.value?.nodes ?? []) {
    if (activeChapter.value !== 'all' && node.chapter !== activeChapter.value) continue
    if (onlyChunks.value && node.chunks.length === 0) continue
    if (q && !`${node.id} ${node.name}`.toLowerCase().includes(q)) continue
    const list = groups.get(node.chapter) ?? []
    list.push(node)
    groups.set(node.chapter, list)
  }
  return Array.from(groups.entries()).sort((a, b) => a[0] - b[0])
})

const statByConcept = computed(() => {
  const map: Record<string, { answered: number; hits: number }> = {}
  for (const s of home.value?.stats ?? []) map[s.concept] = { answered: s.answered, hits: s.hits }
  return map
})

const prereqEdges = computed(() => (graph.value?.edges ?? []).filter((e) => e.kind === 'requires_before'))

async function load() {
  controller?.abort()
  controller = new AbortController()
  loadState.value = 'loading'
  errorInfo.value = null
  try {
    const [h, g] = await Promise.all([getHome(controller.signal), getGraph(controller.signal)])
    home.value = h
    graph.value = g
    workspace.setHome(h)
    workspace.setGraph(g)
    loadState.value = h.active_id ? 'ready' : 'empty'
  } catch (err) {
    if (controller.signal.aborted) return
    errorInfo.value = parseApiError(err)
    loadState.value = 'error'
  }
}

onMounted(load)
onUnmounted(() => controller?.abort())
</script>

<template>
  <section class="page-head-flex">
    <div>
      <div class="eyebrow"><span class="small-line"></span> 知识图谱与学习路径</div>
      <h1>看清前置依赖与学习顺序<span class="yellow-dot">。</span></h1>
      <p class="page-intro">
        点击星图任意节点即可检视上下游依赖与教材出处，支持按先修链路推进或跨章自由选学。
      </p>
    </div>

    <div v-if="graph" class="compact-kpi-strip">
      <div class="kpi-mini">
        <span>知识节点</span>
        <strong>{{ graph.nodes.length }}</strong>
      </div>
      <div class="kpi-mini">
        <span>正式先修边</span>
        <strong>{{ prereqEdges.length }}</strong>
      </div>
      <div class="kpi-mini">
        <span>生效计划</span>
        <strong>{{ home?.active_id ? '已采纳' : '自由探索' }}</strong>
      </div>
    </div>
  </section>

  <div class="entry-stack">
    <StatePanel
      v-if="loadState === 'loading'"
      state="loading"
      title="正在加载课程知识图谱"
      description="正在读取七章 42 个知识点结构与已发布先修关系。"
    />
    <StatePanel
      v-else-if="loadState === 'error'"
      state="error"
      title="图谱加载失败"
      :description="errorInfo?.message || '请确认本机后端服务运行正常。'"
      :code="errorInfo?.code"
      :retryable="true"
      @retry="load"
    />

    <InteractiveKnowledgeGraph
      v-if="graph"
      :nodes="graph.nodes"
      :edges="graph.edges"
      :stats="statByConcept"
      :goal-concept="activeGoalConcept"
    />

    <section v-if="graph" class="surface-card">
      <div class="directory-header">
        <div>
          <h2>七章课程知识目录</h2>
          <p class="muted-note">按章节或关键词检索任意考点，点击进入对应精读讲义与练习。</p>
        </div>
        <div class="directory-tools">
          <input
            v-model="searchText"
            type="search"
            class="inline-search"
            placeholder="过滤编号或名称…"
            aria-label="过滤知识点"
          />
          <button type="button" class="filter-pill-btn" :class="{ active: onlyChunks }" @click="onlyChunks = !onlyChunks">
            仅看附原文溯源
          </button>
        </div>
      </div>

      <div class="chapter-pills" role="tablist" aria-label="按章节筛选">
        <button type="button" class="filter-chip" :class="{ active: activeChapter === 'all' }" @click="activeChapter = 'all'">
          全部七章
        </button>
        <button
          v-for="ch in [1, 2, 3, 4, 5, 6, 7]"
          :key="ch"
          type="button"
          class="filter-chip"
          :class="{ active: activeChapter === ch }"
          @click="activeChapter = ch"
        >
          第 {{ ch }} 章
        </button>
      </div>

      <div v-if="chapters.length" class="chapter-list">
        <article v-for="[chapter, nodes] in chapters" :key="chapter" class="chapter-block">
          <h3>{{ CHAPTER_NAMES[chapter] || `第 ${chapter} 章` }} <span class="chapter-count">{{ nodes.length }}</span></h3>
          <div class="node-chips">
            <RouterLink
              v-for="node in nodes"
              :key="node.id"
              :to="`/learn/${node.id}`"
              class="node-chip"
              :class="{ 'has-chunks': node.chunks.length > 0, 'is-goal': home?.profile?.goal === node.id }"
            >
              <span class="node-id">{{ node.id }}</span>
              <span>{{ node.name }}</span>
              <span v-if="node.chunks.length > 0" class="chip-dot-badge warm">{{ node.chunks.length }} 片段</span>
              <span v-else-if="(statByConcept[node.id]?.answered ?? 0) > 0" class="chip-dot-badge ok">已测</span>
            </RouterLink>
          </div>
        </article>
      </div>
      <p v-else class="muted-note">没有符合当前筛选条件的知识点。</p>
    </section>
  </div>
</template>
