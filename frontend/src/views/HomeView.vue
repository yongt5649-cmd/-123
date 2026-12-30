<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import HomeAssessmentGate from '../components/HomeAssessmentGate.vue'
import { fetchHealth, getGraph, getHome, healthErrorMessage } from '../api/client'
import { useAuth } from '../composables/useAuth'
import { useLearnerPortrait } from '../composables/useLearnerPortrait'
import { useWorkspaceData } from '../composables/useWorkspaceData'
import type { GraphResponse, HomeResponse } from '../types/api'
import type { HealthResponse } from '../types/health'

const { currentUser } = useAuth()
const workspace = useWorkspaceData()
const { isCompleted: portraitReady } = useLearnerPortrait()

const state = ref<'idle' | 'loading' | 'success' | 'error'>('idle')
const health = ref<HealthResponse | null>(null)
const home = ref<HomeResponse | null>(null)
const graph = ref<GraphResponse | null>(null)
const message = ref('')
const latency = ref(0)
let controller: AbortController | null = null

const indexedChunkCount = computed(() => {
  const unique = new Set<string>()
  for (const n of graph.value?.nodes ?? []) {
    for (const c of n.chunks) unique.add(c)
  }
  return unique.size
})

const prereqEdgeCount = computed(() =>
  (graph.value?.edges ?? []).filter((e) => e.kind === 'requires_before').length,
)

async function refreshHomeOnly() {
  try {
    const h = await getHome()
    home.value = h
    workspace.setHome(h)
  } catch {
    // keep current state
  }
}

async function checkConnection() {
  if (state.value === 'loading') return
  controller = new AbortController()
  state.value = 'loading'
  health.value = null
  message.value = ''
  const started = performance.now()
  try {
    health.value = await fetchHealth(controller.signal)
    latency.value = Math.round(performance.now() - started)
    state.value = 'success'
    workspace.setHealthResult(health.value, 'success', latency.value)
    const [h, g] = await Promise.allSettled([getHome(controller.signal), getGraph(controller.signal)])
    home.value = h.status === 'fulfilled' ? h.value : null
    graph.value = g.status === 'fulfilled' ? g.value : null
    workspace.setHome(home.value)
    workspace.setGraph(graph.value)
  } catch (error) {
    if (controller.signal.aborted) return
    message.value = healthErrorMessage(error)
    state.value = 'error'
    workspace.setHealthResult(null, 'error')
  }
}

onMounted(checkConnection)
onUnmounted(() => controller?.abort())
</script>

<template>
  <section class="hero-minimal">
    <div class="hero-copy">
      <div class="eyebrow">
        <span class="small-line"></span>
        欢迎回来，{{ currentUser?.username || '学习者' }}
      </div>
      <h1>以科学画像，开启每一步深度学习<span class="yellow-dot">。</span></h1>
      <p class="page-intro">
        先通过摸底考核建立五维能力画像，再沿知识图谱先修路径精读讲义与巩固练习。
      </p>
    </div>

    <div class="hero-stat-strip" aria-label="核心学习数据">
      <div class="hero-stat-cell">
        <span>课程体系</span>
        <strong>{{ graph ? `${graph.nodes.length} 考点` : '42 考点' }}</strong>
      </div>
      <div class="hero-stat-divider" aria-hidden="true"></div>
      <div class="hero-stat-cell">
        <span>原文溯源</span>
        <strong>{{ graph ? `${indexedChunkCount} 片段` : '19 片段' }}</strong>
      </div>
      <div class="hero-stat-divider" aria-hidden="true"></div>
      <div class="hero-stat-cell">
        <span>画像状态</span>
        <strong :class="{ 'accent-ok': portraitReady }">{{ portraitReady ? '已生成' : '待考核' }}</strong>
      </div>
    </div>
  </section>

  <!-- 首页核心焦点：目标设定 -> 入学摸底考核 -> 五维学习画像与下一步 -->
  <div class="home-primary-flow">
    <HomeAssessmentGate :home="home" :graph="graph" @profile-saved="refreshHomeOnly" />
  </div>

  <!-- 极简三入口导览 -->
  <section class="home-modules-grid" aria-label="核心学习模块">
    <RouterLink to="/diagnosis" class="module-entry-card">
      <div class="module-entry-top">
        <span class="module-num">01</span>
        <span class="module-arrow" aria-hidden="true">↗</span>
      </div>
      <h3>能力诊断与热力矩阵</h3>
      <p>一览七章 42 个知识点掌握状态，精准追踪错因与未测盲区。</p>
    </RouterLink>

    <RouterLink to="/plan" class="module-entry-card">
      <div class="module-entry-top">
        <span class="module-num">02</span>
        <span class="module-arrow" aria-hidden="true">↗</span>
      </div>
      <h3>交互式课程知识图谱</h3>
      <p>可视化探索先修依赖拓扑（{{ prereqEdgeCount }} 条正式先修边），支持任意跨章选学。</p>
    </RouterLink>

    <RouterLink to="/learn" class="module-entry-card">
      <div class="module-entry-top">
        <span class="module-num">03</span>
        <span class="module-arrow" aria-hidden="true">↗</span>
      </div>
      <h3>KaTeX 精读讲义与 AI 视频</h3>
      <p>智能直达推荐考点，含数学推导、PyTorch 代码、随堂自测与 1 分钟 AI 动画讲解视频。</p>
    </RouterLink>

    <RouterLink to="/sprint" class="module-entry-card sprint-highlight">
      <div class="module-entry-top">
        <span class="module-num">04</span>
        <span class="module-arrow" aria-hidden="true">↗</span>
      </div>
      <h3>期末考前冲刺（资料投喂）</h3>
      <p>不想按部就班？直接上传老师发的 Word/PPT/PDF/笔记，一键生成考前复习方案与定向模拟卷。</p>
    </RouterLink>
  </section>

  <!-- 仅在服务异常中断时提示用户重试，正常连接不向用户展示底层遥测 -->
  <section v-if="state === 'error'" class="quiet-status-bar error" aria-live="polite">
    <div class="quiet-status-left">
      <span class="live-dot" aria-hidden="true"></span>
      <strong>暂时无法连接学习服务</strong>
      <span class="quiet-meta">{{ message }}</span>
    </div>
    <button type="button" class="quiet-check-btn" @click="checkConnection">
      重新连接
    </button>
  </section>
</template>
