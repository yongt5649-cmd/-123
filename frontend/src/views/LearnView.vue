<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import CodingLabCard from '../components/CodingLabCard.vue'
import ComputationGraphDiagram from '../components/ComputationGraphDiagram.vue'
import MathFormula from '../components/MathFormula.vue'
import StatePanel from '../components/StatePanel.vue'
import { createPaper, getChunk, getGraph, parseApiError } from '../api/client'
import { useAiTutor } from '../composables/useAiTutor'
import { useAiVideo } from '../composables/useAiVideo'
import { useAuth } from '../composables/useAuth'
import { useLearnerPortrait } from '../composables/useLearnerPortrait'
import { usePracticeTracker } from '../composables/usePracticeTracker'
import { useWorkspaceData } from '../composables/useWorkspaceData'
import type { DiagnosticQuestion } from '../data/assessmentBank'
import { getExtraPracticePack } from '../data/codingChallenges'
import { getConceptLecture } from '../data/courseLectures'
import { CHAPTER_NAMES } from '../types/api'
import type { ApiErrorBody, GraphNode, GraphResponse, UiState } from '../types/api'
import { buildLectureSections, splitHighlight, splitLocator } from '../utils/chunkFormatter'
import type { LoadedChunk } from '../utils/chunkFormatter'

const route = useRoute()
const router = useRouter()
const { currentUser } = useAuth()
const { openMistakeAnalysis, askAboutSelection } = useAiTutor()
const { openAiVideo } = useAiVideo()
const { isCompleted: portraitReady, summary: portraitSummary } = useLearnerPortrait()
const { recordPractice, clearConceptPractice } = usePracticeTracker()
const workspace = useWorkspaceData()
const conceptId = computed(() => String(route.params.id || 'K01'))

const isPortraitRecommended = computed(
  () => portraitReady.value && portraitSummary.value.nextConcept === conceptId.value,
)

const loadState = ref<UiState>('loading')
const graph = ref<GraphResponse | null>(null)
const errorInfo = ref<ApiErrorBody | null>(null)

const loadedChunks = ref<LoadedChunk[]>([])
const activeTab = ref<'lecture' | 'practice'>('lecture')
const focusMode = ref(false)
const fontScale = ref<'sm' | 'md' | 'lg'>('md')
const keyword = ref('')
const copiedBadge = ref('')
const auditChunkId = ref<string | null>(null)
const lectureArticleRef = ref<HTMLElement | null>(null)
const selPopover = ref<{ visible: boolean; text: string; x: number; y: number }>({
  visible: false,
  text: '',
  x: 0,
  y: 0,
})

function handleLectureMouseUp() {
  const sel = window.getSelection()
  const raw = sel?.toString().trim() || ''
  if (raw.length < 2 || raw.length > 220 || !sel || sel.rangeCount === 0) {
    selPopover.value.visible = false
    return
  }
  const range = sel.getRangeAt(0)
  if (lectureArticleRef.value && !lectureArticleRef.value.contains(range.commonAncestorContainer)) {
    selPopover.value.visible = false
    return
  }
  const rect = range.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) return
  const clampedX = Math.max(150, Math.min(window.innerWidth - 150, rect.left + rect.width / 2))
  const clampedY = Math.max(76, rect.top - 12)
  selPopover.value = {
    visible: true,
    text: raw,
    x: clampedX,
    y: clampedY,
  }
}

function triggerSelectionAsk(action: 'explain' | 'formula' | 'analogy') {
  const text = selPopover.value.text
  selPopover.value.visible = false
  window.getSelection()?.removeAllRanges()
  if (text) askAboutSelection(conceptId.value, text, action)
}

function hideSelectionPopover() {
  if (selPopover.value.visible) selPopover.value.visible = false
}

function askAiAboutWrongQuiz(q: DiagnosticQuestion) {
  const chosen = practiceAnswers.value[q.id]
  if (!chosen) return
  const chosenOpt = q.options.find((o) => o.key === chosen)
  const correctOpt = q.options.find((o) => o.key === q.answer)
  openMistakeAnalysis({
    conceptId: q.concept,
    conceptName: q.conceptName,
    prompt: q.prompt,
    userChoice: chosenOpt ? `${chosenOpt.key}. ${chosenOpt.text}` : chosen,
    correctAnswer: correctOpt ? `${correctOpt.key}. ${correctOpt.text}` : q.answer,
    cause: q.causes[chosen] || '概念理解偏差',
    explanation: q.explanation,
  })
}

const practiceAnswers = ref<Record<string, string | null>>({})
const openHints = ref<Record<number, boolean>>({})
const backendPaperNotice = ref<string>('')
const requestingBackendPaper = ref(false)

let controller: AbortController | null = null

const nodeMap = computed(() => {
  const map: Record<string, GraphNode> = {}
  for (const n of graph.value?.nodes ?? []) map[n.id] = n
  return map
})

const orderedNodes = computed(() => graph.value?.nodes ?? [])
const node = computed<GraphNode | null>(() => nodeMap.value[conceptId.value] ?? null)
const lecture = computed(() => getConceptLecture(conceptId.value))
const extraPack = computed(() => getExtraPracticePack(conceptId.value))

const chapterGroups = computed(() => {
  const map = new Map<number, GraphNode[]>()
  for (const n of orderedNodes.value) {
    const list = map.get(n.chapter) ?? []
    list.push(n)
    map.set(n.chapter, list)
  }
  return Array.from(map.entries()).sort((a, b) => a[0] - b[0])
})

const chapterSiblings = computed(() => {
  if (!node.value) return []
  return orderedNodes.value.filter((n) => n.chapter === node.value!.chapter)
})

function handleSelectConcept(event: Event) {
  const target = (event.target as HTMLSelectElement).value
  if (target && target !== conceptId.value) {
    void router.push(`/learn/${target}`)
  }
}

const prevNextNodes = computed(() => {
  const idx = orderedNodes.value.findIndex((n) => n.id === conceptId.value)
  return {
    prev: idx > 0 ? orderedNodes.value[idx - 1] : null,
    next: idx >= 0 && idx < orderedNodes.value.length - 1 ? orderedNodes.value[idx + 1] : null,
  }
})

const prereqs = computed(() =>
  (graph.value?.edges ?? []).filter((e) => e.dst === conceptId.value && e.kind === 'requires_before'),
)

const unlocks = computed(() =>
  (graph.value?.edges ?? []).filter((e) => e.src === conceptId.value && e.kind === 'requires_before'),
)

const allSections = computed(() => buildLectureSections(loadedChunks.value))
const lectureSections = computed(() => allSections.value.filter((s) => !s.isExercise))
const textbookExerciseSections = computed(() => allSections.value.filter((s) => s.isExercise))

/** 每个知识点精确汇集 5 道随堂选择题（2 道基础讲义题 + 3 道进阶扩展题），全 42 考点统一覆盖。 */
const practiceQuestions = computed<DiagnosticQuestion[]>(() => {
  const list: DiagnosticQuestion[] = []
  const seenPrompts = new Set<string>()
  const sources = [
    ...(lecture.value?.exercises ?? []),
    ...(extraPack.value?.extraQuestions ?? []),
  ]
  for (const q of sources) {
    const key = q.prompt.slice(0, 24)
    if (!seenPrompts.has(key)) {
      seenPrompts.add(key)
      list.push(q)
    }
    if (list.length >= 5) break
  }
  return list
})

function handleCodingPassed(challengeId: string) {
  recordPractice({
    qid: challengeId,
    concept: conceptId.value,
    choice: 'CODE_PASS',
    correct: true,
    cause: '',
  })
}

const practiceStats = computed(() => {
  const qs = practiceQuestions.value
  let answered = 0
  let correct = 0
  for (const q of qs) {
    if (q.id in practiceAnswers.value) {
      const ch = practiceAnswers.value[q.id]
      if (ch !== null) {
        answered += 1
        if (ch === q.answer) correct += 1
      }
    }
  }
  return { total: qs.length, answered, correct }
})

const auditedChunk = computed(() =>
  auditChunkId.value ? loadedChunks.value.find((c) => c.id === auditChunkId.value) ?? null : null,
)

const auditedRawLines = computed(() =>
  auditedChunk.value ? auditedChunk.value.body.replace(/\r\n/g, '\n').split('\n') : [],
)

const totalMatches = computed(() => {
  const q = keyword.value.trim()
  if (!q) return 0
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(escaped, 'gi')
  let count = loadedChunks.value.reduce((acc, c) => acc + (c.body.match(re)?.length ?? 0), 0)
  if (lecture.value) {
    const guideText = [
      lecture.value.summary,
      lecture.value.intuition,
      ...lecture.value.keyPoints,
      ...lecture.value.pitfalls,
    ].join('\n')
    count += guideText.match(re)?.length ?? 0
  }
  return count
})

const textbookHints = [
  '标量函数对矩阵 X 的梯度与 X 同形（仍为 n × m），每个位置 (i, j) 对应 ∂f / ∂X_{i,j}。',
  '添加偏置项 b⁽¹⁾ 后，z = W⁽¹⁾x + b⁽¹⁾；计算图中新增 b⁽¹⁾ 指向 z，反向梯度 ∂J/∂b⁽¹⁾ = ∂J/∂z。',
  '训练需保存所有前向中间激活（z、h、o 等），显存近似与“批量大小 × 层数”成正比；推理无需保留中间激活，可用 no_grad 释放。',
  '二阶导数需要对“反向传播计算图”再次建图求导，计算图节点数与内存翻倍增长，耗时显著增加。',
  '模型并行将不同层拆分到多张 GPU，可突破单卡显存上限，但跨卡激活与梯度通信开销较大；数据并行（小批量切分）通信更规则、吞吐通常更高。',
]

async function loadConcept() {
  controller?.abort()
  controller = new AbortController()
  loadState.value = 'loading'
  errorInfo.value = null
  loadedChunks.value = []
  auditChunkId.value = null
  keyword.value = ''
  practiceAnswers.value = {}
  openHints.value = {}
  backendPaperNotice.value = ''

  try {
    graph.value = await getGraph(controller.signal)
    workspace.setGraph(graph.value)
    if (!node.value) {
      errorInfo.value = { code: 'UNKNOWN_CONCEPT', message: `知识点 ${conceptId.value} 不在课程七章目录中。`, retryable: false }
      loadState.value = 'error'
      return
    }

    if (node.value.chunks.length > 0) {
      const fetched = await Promise.all(
        node.value.chunks.map(async (cid) => {
          const res = await getChunk(cid, controller!.signal)
          const { section, lineRange } = splitLocator(res.locator)
          return {
            id: cid,
            title: res.title,
            version: res.version,
            locator: res.locator,
            section,
            lineRange,
            body: res.body,
          } satisfies LoadedChunk
        }),
      )
      loadedChunks.value = fetched
    }
    loadState.value = 'ready'
    // 记录最近学习的知识点，供智能入口 /learn 续读
    const uid = currentUser.value?.userId
    if (uid && node.value) {
      try {
        const store = currentUser.value?.isGuest ? sessionStorage : localStorage
        store.setItem(`deeptutor.last_learn.v1:${uid}`, node.value.id)
      } catch {
        // ignore storage errors
      }
    }
  } catch (err) {
    if (controller.signal.aborted) return
    errorInfo.value = parseApiError(err)
    loadState.value = 'error'
  }
}

function scrollToAnchor(anchorId: string) {
  activeTab.value = 'lecture'
  window.requestAnimationFrame(() => {
    const el = document.getElementById(anchorId)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
}

function jumpToSectionByTitle(title?: string) {
  if (!title) {
    activeTab.value = 'lecture'
    return
  }
  const found = lectureSections.value.find((s) => s.title.includes(title))
  if (found) scrollToAnchor(found.key)
  else scrollToAnchor('guide-overview')
}

function answerPractice(qid: string, choice: string | null) {
  if (qid in practiceAnswers.value) return
  practiceAnswers.value = { ...practiceAnswers.value, [qid]: choice }
  const q = practiceQuestions.value.find((item) => item.id === qid)
  if (q) {
    const correct = choice === null ? null : choice === q.answer
    const cause = choice !== null && correct === false ? (q.causes[choice] || '') : ''
    recordPractice({
      qid: q.id,
      concept: q.concept,
      choice,
      correct,
      cause,
    })
  }
}

function resetPractice() {
  practiceAnswers.value = {}
  clearConceptPractice(conceptId.value)
}

async function tryBackendPracticePaper() {
  if (requestingBackendPaper.value) return
  requestingBackendPaper.value = true
  backendPaperNotice.value = ''
  try {
    const paper = await createPaper({ kind: 'practice', concept: conceptId.value })
    backendPaperNotice.value = `已从后端获取正式练习卷 ${paper.id}（共 ${paper.items.length} 题）。`
  } catch (err) {
    const parsed = parseApiError(err)
    backendPaperNotice.value = `后端题库校验（${parsed.code}）：${parsed.message}`
  } finally {
    requestingBackendPaper.value = false
  }
}

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text)
    copiedBadge.value = label
    window.setTimeout(() => {
      if (copiedBadge.value === label) copiedBadge.value = ''
    }, 1800)
  } catch {
    copiedBadge.value = ''
  }
}

onMounted(() => {
  void loadConcept()
  window.addEventListener('scroll', hideSelectionPopover, { passive: true })
})
watch(conceptId, loadConcept)
onUnmounted(() => {
  controller?.abort()
  window.removeEventListener('scroll', hideSelectionPopover)
})
</script>

<template>
  <section class="page-head-flex learn-page-head">
    <div>
      <div class="eyebrow">
        <span class="small-line"></span>
        {{ node ? CHAPTER_NAMES[node.chapter] : '深度学习 · 讲义与练习' }}
        <span v-if="isPortraitRecommended" class="chip-dot-badge warm">画像推荐优先学习</span>
      </div>
      <h1>{{ node ? `${node.id} · ${node.name}` : `知识点 ${conceptId}` }}<span class="yellow-dot">。</span></h1>
      <div v-if="node && (prereqs.length || unlocks.length)" class="prereq-trail" aria-label="先修上下文链路">
        <RouterLink v-for="edge in prereqs" :key="`pre-${edge.src}`" :to="`/learn/${edge.src}`" class="trail-chip upstream">
          前置 {{ edge.src }} {{ nodeMap[edge.src]?.name }} →
        </RouterLink>
        <span class="trail-chip current">{{ node.id }} 当前学习</span>
        <RouterLink v-for="edge in unlocks" :key="`next-${edge.dst}`" :to="`/learn/${edge.dst}`" class="trail-chip downstream">
          → 进阶 {{ edge.dst }} {{ nodeMap[edge.dst]?.name }}
        </RouterLink>
      </div>
    </div>

    <div v-if="node" class="learn-pill-switch" role="tablist" aria-label="讲义与练习切换">
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'lecture'"
        :class="{ active: activeTab === 'lecture' }"
        @click="activeTab = 'lecture'"
      >
        精读讲义
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'practice'"
        :class="{ active: activeTab === 'practice' }"
        @click="activeTab = 'practice'"
      >
        随堂练习
        <span class="pill-count">{{ practiceQuestions.length }}题+编程</span>
      </button>
    </div>
  </section>

  <div class="entry-stack">
    <StatePanel
      v-if="loadState === 'loading'"
      state="loading"
      title="正在加载知识点讲义与练习"
      description="正在准备结构化讲义、KaTeX 公式、PyTorch 示例与可回查原文出处。"
    />
    <StatePanel
      v-else-if="loadState === 'error'"
      state="error"
      title="知识点读取失败"
      :description="errorInfo?.message || '请检查地址或本机服务状态。'"
      :code="errorInfo?.code"
      :retryable="Boolean(errorInfo?.retryable)"
      @retry="loadConcept"
    >
      <template #actions>
        <RouterLink to="/plan" class="secondary-link">返回知识图谱</RouterLink>
      </template>
    </StatePanel>

    <!-- ==================== TAB 1：结构化精读讲义（全 42 点均详尽覆盖） ==================== -->
    <div v-else-if="activeTab === 'lecture' && node" class="learn-grid" :class="{ 'focus-layout': focusMode }">
      <!-- 左侧：清晰大纲 + 同章知识点速切 -->
      <aside v-if="!focusMode" class="surface-card toc-sidebar">
        <div class="toc-head">
          <span class="section-kicker">COURSE SWITCHER</span>
          <label class="course-switcher-label">
            <select
              class="course-switcher-select"
              :value="conceptId"
              aria-label="切换七章 42 个知识点"
              @change="handleSelectConcept"
            >
              <optgroup v-for="[ch, nodes] in chapterGroups" :key="ch" :label="CHAPTER_NAMES[ch] || `第 ${ch} 章`">
                <option v-for="n in nodes" :key="n.id" :value="n.id">
                  {{ n.id }} · {{ n.name }}{{ n.chunks.length ? ' ★ 附原文溯源' : '' }}
                </option>
              </optgroup>
            </select>
          </label>
          <h2 style="margin-top:14px">本考点讲义大纲</h2>
        </div>

        <nav class="toc-list" aria-label="讲义小节目录">
          <template v-if="lecture">
            <button type="button" class="toc-item" @click="scrollToAnchor('guide-overview')">
              <span class="toc-num">01</span>
              <span class="toc-copy"><strong>核心本质与直觉</strong><small>概念定义与形象类比</small></span>
            </button>
            <button type="button" class="toc-item" @click="scrollToAnchor('guide-formulas')">
              <span class="toc-num">02</span>
              <span class="toc-copy"><strong>核心数学公式</strong><small>KaTeX 推导与要点</small></span>
            </button>
            <button type="button" class="toc-item" @click="scrollToAnchor('guide-code')">
              <span class="toc-num">03</span>
              <span class="toc-copy"><strong>PyTorch 代码实战</strong><small>可运行示例与避坑</small></span>
            </button>
          </template>

          <button
            v-for="(sec, idx) in lectureSections"
            :key="sec.key"
            type="button"
            class="toc-item"
            @click="scrollToAnchor(sec.key)"
          >
            <span class="toc-num">{{ String(idx + 4).padStart(2, '0') }}</span>
            <span class="toc-copy">
              <strong>教材 · {{ sec.title }}</strong>
              <small>{{ sec.chunks.length }} 段原文可核验</small>
            </span>
          </button>

          <button type="button" class="toc-item practice-shortcut" @click="activeTab = 'practice'">
            <span class="toc-num">✎</span>
            <span class="toc-copy">
              <strong>进入随堂巩固练习</strong>
              <small>{{ practiceQuestions.length }} 道选择题 + 1 道手动编程题</small>
            </span>
          </button>
        </nav>

        <!-- 同章知识点快速切换 -->
        <div v-if="chapterSiblings.length > 1" class="chapter-sibling-nav">
          <span class="section-kicker">本章其他知识点</span>
          <div class="sibling-links">
            <RouterLink
              v-for="sib in chapterSiblings"
              :key="sib.id"
              :to="`/learn/${sib.id}`"
              class="sibling-chip"
              :class="{ active: sib.id === node.id }"
            >
              <code>{{ sib.id }}</code>
              <span>{{ sib.name }}</span>
            </RouterLink>
          </div>
        </div>
      </aside>

      <!-- 右侧：连贯详尽精读画布 -->
      <section class="surface-card reader-surface" :class="`font-${fontScale}`">
        <div class="reader-toolbar">
          <div class="reader-title-meta">
            <span class="chip-dot-badge" :class="loadedChunks.length ? 'ok' : 'warm'">
              {{ loadedChunks.length ? `核心精讲 · 附 ${loadedChunks.length} 条教材原文溯源` : '核心精讲（D2L & PyTorch）' }}
            </span>
          </div>

          <div class="reader-controls">
            <div class="reader-search-box">
              <input
                v-model="keyword"
                type="search"
                class="inline-search compact"
                placeholder="高亮关键词…"
                aria-label="高亮讲义关键词"
              />
              <span v-if="keyword.trim()" class="match-pill">{{ totalMatches }} 处</span>
            </div>

            <div class="font-switcher" aria-label="字号调节">
              <button type="button" :class="{ active: fontScale === 'sm' }" @click="fontScale = 'sm'">A-</button>
              <button type="button" :class="{ active: fontScale === 'md' }" @click="fontScale = 'md'">A</button>
              <button type="button" :class="{ active: fontScale === 'lg' }" @click="fontScale = 'lg'">A+</button>
            </div>

            <button type="button" class="filter-pill-btn" :class="{ active: focusMode }" @click="focusMode = !focusMode">
              {{ focusMode ? '显示大纲' : '专注阅读' }}
            </button>

            <button
              type="button"
              class="ai-inline-trigger-btn video"
              @click="openAiVideo(node.id)"
            >
              🎬 AI 视频讲解
            </button>
          </div>
        </div>

        <article ref="lectureArticleRef" class="lecture-article" @mouseup="handleLectureMouseUp">
          <!-- 模块 A：结构化核心导学精讲（42 个考点全覆盖） -->
          <template v-if="lecture">
            <section id="guide-overview" class="lecture-section">
              <header class="lecture-section-head">
                <span class="sec-index">01</span>
                <h2>核心本质与直觉理解</h2>
              </header>

              <div class="rich-reader">
                <p class="guide-lead">
                  <mark v-for="(part, idx) in splitHighlight(lecture.summary, keyword)" :key="idx" :class="{ 'no-mark': !part.hit }">
                    {{ part.text }}
                  </mark>
                </p>

                <div class="intuition-callout">
                  <span class="intuition-label">形象直觉类比</span>
                  <p>
                    <mark v-for="(part, idx) in splitHighlight(lecture.intuition, keyword)" :key="idx" :class="{ 'no-mark': !part.hit }">
                      {{ part.text }}
                    </mark>
                  </p>
                </div>
              </div>
            </section>

            <section id="guide-formulas" class="lecture-section">
              <header class="lecture-section-head">
                <span class="sec-index">02</span>
                <h2>核心数学公式与知识要点</h2>
              </header>

              <div class="formula-stack">
                <div v-for="(f, fIdx) in lecture.formulas" :key="fIdx" class="math-card">
                  <div class="formula-title">{{ f.title }}</div>
                  <MathFormula :expr="f.latex" display />
                  <p class="formula-note">{{ f.note }}</p>
                </div>
              </div>

              <ul class="keypoints-list">
                <li v-for="(pt, pIdx) in lecture.keyPoints" :key="pIdx">
                  <mark v-for="(part, sIdx) in splitHighlight(pt, keyword)" :key="sIdx" :class="{ 'no-mark': !part.hit }">
                    {{ part.text }}
                  </mark>
                </li>
              </ul>
            </section>

            <section id="guide-code" class="lecture-section">
              <header class="lecture-section-head">
                <span class="sec-index">03</span>
                <h2>PyTorch 代码实战与高频避坑</h2>
              </header>

              <div class="code-card">
                <div class="code-card-bar">
                  <span>python · {{ lecture.code.title }}</span>
                  <button type="button" class="mini-copy-btn" @click="copyText(lecture.code.snippet, `guide-code-${node.id}`)">
                    {{ copiedBadge === `guide-code-${node.id}` ? '已复制 ✓' : '复制代码' }}
                  </button>
                </div>
                <pre><code>{{ lecture.code.snippet }}</code></pre>
              </div>

              <div class="pitfall-box">
                <span class="pitfall-label">高频易错与避坑指南</span>
                <ul>
                  <li v-for="(pit, pitIdx) in lecture.pitfalls" :key="pitIdx">
                    <mark v-for="(part, sIdx) in splitHighlight(pit, keyword)" :key="sIdx" :class="{ 'no-mark': !part.hit }">
                      {{ part.text }}
                    </mark>
                  </li>
                </ul>
              </div>

              <p class="guide-ref-note">{{ lecture.referenceNote }}</p>
            </section>
          </template>

          <!-- 模块 B：本地已审核入库教材原文连贯精读（K06 / K29 / K30 含完整原文 + 交互计算图 + 逐行溯源） -->
          <template v-if="lectureSections.length > 0">
            <div class="verified-textbook-divider">
              <span>教材原文溯源精读 · 《{{ loadedChunks[0]?.title }}》</span>
            </div>

            <section
              v-for="(sec, sIdx) in lectureSections"
              :id="sec.key"
              :key="sec.key"
              class="lecture-section"
            >
              <header class="lecture-section-head">
                <span class="sec-index">{{ String(sIdx + 4).padStart(2, '0') }}</span>
                <h2>{{ sec.title }}</h2>
              </header>

              <div
                v-for="seg in sec.chunks"
                :key="seg.id"
                class="lecture-segment"
                :class="{ 'is-audited': auditChunkId === seg.id }"
              >
                <div class="segment-blocks rich-reader">
                  <template v-for="(block, bIdx) in seg.blocks" :key="bIdx">
                    <h3 v-if="block.type === 'heading'" class="reader-h" :class="`h-${block.level}`">
                      <template v-for="(tok, tIdx) in block.tokens" :key="tIdx">
                        <strong v-if="tok.type === 'bold'">{{ tok.value }}</strong>
                        <em v-else-if="tok.type === 'term'" class="term-highlight">{{ tok.value }}</em>
                        <code v-else-if="tok.type === 'code'" class="inline-code">{{ tok.value }}</code>
                        <MathFormula v-else-if="tok.type === 'math'" :expr="tok.value" />
                        <span v-else-if="tok.type === 'ref'" class="ref-badge">{{ tok.value }}</span>
                        <template v-else>
                          <mark v-for="(part, pIdx) in splitHighlight(tok.value, keyword)" :key="pIdx" :class="{ 'no-mark': !part.hit }">
                            {{ part.text }}
                          </mark>
                        </template>
                      </template>
                    </h3>

                    <div v-else-if="block.type === 'math'" class="math-card" aria-label="数学公式">
                      <MathFormula :expr="block.content" display />
                    </div>

                    <ComputationGraphDiagram v-else-if="block.type === 'diagram'" />

                    <div v-else-if="block.type === 'code'" class="code-card">
                      <div class="code-card-bar">
                        <span>{{ block.lang }}</span>
                        <button type="button" class="mini-copy-btn" @click="copyText(block.content, `code-${seg.id}-${bIdx}`)">
                          {{ copiedBadge === `code-${seg.id}-${bIdx}` ? '已复制 ✓' : '复制代码' }}
                        </button>
                      </div>
                      <pre><code>{{ block.content }}</code></pre>
                    </div>

                    <component :is="block.ordered ? 'ol' : 'ul'" v-else-if="block.type === 'list'" class="reader-list">
                      <li v-for="(itemTokens, lIdx) in block.items" :key="lIdx">
                        <template v-for="(tok, tIdx) in itemTokens" :key="tIdx">
                          <strong v-if="tok.type === 'bold'">{{ tok.value }}</strong>
                          <em v-else-if="tok.type === 'term'" class="term-highlight">{{ tok.value }}</em>
                          <code v-else-if="tok.type === 'code'" class="inline-code">{{ tok.value }}</code>
                          <MathFormula v-else-if="tok.type === 'math'" :expr="tok.value" />
                          <span v-else-if="tok.type === 'ref'" class="ref-badge">{{ tok.value }}</span>
                          <template v-else>
                            <mark v-for="(part, pIdx) in splitHighlight(tok.value, keyword)" :key="pIdx" :class="{ 'no-mark': !part.hit }">
                              {{ part.text }}
                            </mark>
                          </template>
                        </template>
                      </li>
                    </component>

                    <p v-else class="reader-p">
                      <template v-for="(tok, tIdx) in block.tokens" :key="tIdx">
                        <strong v-if="tok.type === 'bold'">{{ tok.value }}</strong>
                        <em v-else-if="tok.type === 'term'" class="term-highlight">{{ tok.value }}</em>
                        <code v-else-if="tok.type === 'code'" class="inline-code">{{ tok.value }}</code>
                        <MathFormula v-else-if="tok.type === 'math'" :expr="tok.value" />
                        <span v-else-if="tok.type === 'ref'" class="ref-badge">{{ tok.value }}</span>
                        <a v-else-if="tok.type === 'link'" :href="tok.href" target="_blank" rel="noreferrer" class="ext-link">{{ tok.value }} ↗</a>
                        <template v-else>
                          <mark v-for="(part, pIdx) in splitHighlight(tok.value, keyword)" :key="pIdx" :class="{ 'no-mark': !part.hit }">
                            {{ part.text }}
                          </mark>
                        </template>
                      </template>
                    </p>
                  </template>
                </div>

                <div class="segment-citation-bar">
                  <button
                    type="button"
                    class="citation-chip"
                    :class="{ active: auditChunkId === seg.id }"
                    @click="auditChunkId = auditChunkId === seg.id ? null : seg.id"
                  >
                    <span>原文溯源 · {{ seg.lineRange || seg.locator }}</span>
                    <span aria-hidden="true">{{ auditChunkId === seg.id ? '▴' : '▾' }}</span>
                  </button>
                </div>

                <div v-if="auditChunkId === seg.id && auditedChunk" class="inline-audit-drawer">
                  <div class="raw-audit-bar">
                    <span>
                      来源：<strong>{{ auditedChunk.title }}</strong> · 定位：{{ auditedChunk.locator }} · 版本：<code>{{ auditedChunk.version.slice(0, 12) }}</code>
                    </span>
                    <div class="audit-bar-btns">
                      <button type="button" class="mini-copy-btn" @click="copyText(auditedChunk.id, `cid-${seg.id}`)">
                        {{ copiedBadge === `cid-${seg.id}` ? '已复制编号 ✓' : '复制引用 ID' }}
                      </button>
                      <button type="button" class="mini-copy-btn" @click="copyText(auditedChunk.body, `raw-${seg.id}`)">
                        {{ copiedBadge === `raw-${seg.id}` ? '已复制原文 ✓' : '复制原文' }}
                      </button>
                    </div>
                  </div>
                  <div class="raw-lines compact-lines">
                    <div v-for="(line, idx) in auditedRawLines" :key="idx" class="raw-line">
                      <span class="raw-ln">{{ idx + 1 }}</span>
                      <span class="raw-text">{{ line || ' ' }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </template>
        </article>

        <!-- 讲义底部：自然过渡到练习 + 上下考点连贯翻页 -->
        <div class="lecture-finish-cta">
          <div>
            <h3>学完「{{ node.id }} · {{ node.name }}」了吗？</h3>
            <p>立即完成本考点配套的 {{ practiceQuestions.length }} 道随堂选择题与 1 道 PyTorch 手动编程题，检验真实掌握程度。</p>
          </div>
          <button type="button" class="primary-cta" @click="activeTab = 'practice'">
            开始随堂练习 →
          </button>
        </div>

        <nav class="concept-pager" aria-label="相邻知识点切换">
          <RouterLink v-if="prevNextNodes.prev" :to="`/learn/${prevNextNodes.prev.id}`" class="pager-card">
            <small>← 上一知识点</small>
            <strong>{{ prevNextNodes.prev.id }} · {{ prevNextNodes.prev.name }}</strong>
          </RouterLink>
          <span v-else></span>
          <RouterLink v-if="prevNextNodes.next" :to="`/learn/${prevNextNodes.next.id}`" class="pager-card right">
            <small>下一知识点 →</small>
            <strong>{{ prevNextNodes.next.id }} · {{ prevNextNodes.next.name }}</strong>
          </RouterLink>
        </nav>
      </section>
    </div>

    <!-- ==================== TAB 2：随堂练习与思考 ==================== -->
    <div v-else-if="activeTab === 'practice' && node" class="practice-workspace">
      <section class="surface-card">
        <div class="practice-head">
          <div>
            <span class="section-kicker">INTERACTIVE PRACTICE · 随堂 5 题巩固自测</span>
            <h2>{{ node.id }} · {{ node.name }} 随堂选择题（共 {{ practiceQuestions.length }} 题）</h2>
            <p class="muted-note">
              即时判分、定位错因并支持一键回跳讲义复习；下方还配有本考点专属 PyTorch 手动编程实战题。
            </p>
          </div>
          <div class="practice-head-actions">
            <span v-if="practiceQuestions.length" class="practice-score-pill">
              已答 {{ practiceStats.answered }}/{{ practiceStats.total }} · 正确 {{ practiceStats.correct }}
            </span>
            <button v-if="Object.keys(practiceAnswers).length" type="button" class="mini-copy-btn" @click="resetPractice">
              重做练习
            </button>
            <el-button class="retry-button" type="primary" :loading="requestingBackendPaper" @click="tryBackendPracticePaper">
              向后端拉取正式练习卷
            </el-button>
          </div>
        </div>

        <div v-if="backendPaperNotice" class="backend-notice-strip">
          {{ backendPaperNotice }}
        </div>

        <div class="practice-card-list">
          <article v-for="(q, qIdx) in practiceQuestions" :key="q.id" class="practice-q-card">
            <div class="practice-q-top">
              <div class="runner-meta">
                <el-tag type="warning" effect="light">第 {{ qIdx + 1 }} 题</el-tag>
                <el-tag type="info" effect="light">{{ q.concept }} · {{ q.conceptName }}</el-tag>
                <span class="difficulty-pill">{{ q.difficulty }}</span>
              </div>
              <button
                type="button"
                class="mini-copy-btn"
                @click="jumpToSectionByTitle(q.relatedSection)"
              >
                回看讲义 ↗
              </button>
            </div>

            <h3 class="practice-q-prompt">{{ q.prompt }}</h3>

            <div v-if="q.formula" class="runner-formula-box compact">
              <MathFormula :expr="q.formula" display />
            </div>

            <div class="runner-options">
              <button
                v-for="opt in q.options"
                :key="opt.key"
                type="button"
                class="runner-option"
                :class="{
                  selected: practiceAnswers[q.id] === opt.key,
                  correct: q.id in practiceAnswers && opt.key === q.answer,
                  wrong: q.id in practiceAnswers && practiceAnswers[q.id] === opt.key && opt.key !== q.answer,
                }"
                :disabled="q.id in practiceAnswers"
                @click="answerPractice(q.id, opt.key)"
              >
                <span class="opt-key">{{ opt.key }}</span>
                <span class="opt-text">{{ opt.text }}</span>
              </button>
            </div>

            <div v-if="!(q.id in practiceAnswers)" class="runner-skip-bar">
              <button type="button" class="secondary-link ghost-btn" @click="answerPractice(q.id, null)">
                先看解析 / 跳过本题（不计错）
              </button>
            </div>

            <div
              v-else
              class="runner-feedback"
              :class="practiceAnswers[q.id] === q.answer ? 'ok' : practiceAnswers[q.id] === null ? 'skip' : 'err'"
            >
              <div class="feedback-title">
                <strong>
                  {{ practiceAnswers[q.id] === q.answer
                    ? '✓ 掌握准确！'
                    : practiceAnswers[q.id] === null
                      ? '○ 已跳过，请参考下方解析'
                      : `✕ 正确答案是 ${q.answer}` }}
                </strong>
                <span v-if="practiceAnswers[q.id] && practiceAnswers[q.id] !== q.answer && q.causes[practiceAnswers[q.id]!]" class="cause-chip">
                  错因剖析：{{ q.causes[practiceAnswers[q.id]!] }}
                </span>
              </div>
              <p>{{ q.explanation }}</p>
              <button
                v-if="practiceAnswers[q.id] && practiceAnswers[q.id] !== q.answer"
                type="button"
                class="ai-inline-trigger-btn subtle"
                @click="askAiAboutWrongQuiz(q)"
              >
                ✦ 让 AI 导师深度剖析这道错题 →
              </button>
            </div>
          </article>
        </div>
      </section>

      <!-- 2. 本考点专属 PyTorch 手动编程实战工作台（42 知识点全覆盖） -->
      <CodingLabCard
        v-if="extraPack?.coding"
        :challenge="extraPack.coding"
        :concept-id="node.id"
        :concept-name="node.name"
        @passed="handleCodingPassed"
      />

      <!-- 3. 教材原版开放思考题（K06 / K29 / K30 含完整 D2L 原版思考题 + 思路点拨） -->
      <section v-if="textbookExerciseSections.length" class="surface-card">
        <div class="section-heading">
          <div>
            <span class="section-kicker">TEXTBOOK EXERCISES · 教材原版思考题</span>
            <h2 style="margin-top:4px">《动手学深度学习》本节课后思考题（含思路点拨）</h2>
          </div>
          <button type="button" class="secondary-link ghost-btn" @click="activeTab = 'lecture'">
            ← 返回精读讲义
          </button>
        </div>

        <div class="thought-grid">
          <template v-for="sec in textbookExerciseSections" :key="sec.key">
            <template v-for="seg in sec.chunks" :key="seg.id">
              <template v-for="(block, bIdx) in seg.blocks" :key="bIdx">
                <div v-if="block.type === 'list'" class="thought-list">
                  <div v-for="(itemTokens, lIdx) in block.items" :key="lIdx" class="thought-card">
                    <div class="thought-q">
                      <span class="thought-num">思考 {{ lIdx + 1 }}</span>
                      <div class="thought-text">
                        <template v-for="(tok, tIdx) in itemTokens" :key="tIdx">
                          <strong v-if="tok.type === 'bold'">{{ tok.value }}</strong>
                          <em v-else-if="tok.type === 'term'" class="term-highlight">{{ tok.value }}</em>
                          <code v-else-if="tok.type === 'code'" class="inline-code">{{ tok.value }}</code>
                          <MathFormula v-else-if="tok.type === 'math'" :expr="tok.value" />
                          <template v-else>{{ tok.value }}</template>
                        </template>
                      </div>
                    </div>
                    <div v-if="textbookHints[lIdx]" class="thought-hint-wrap">
                      <button
                        type="button"
                        class="mini-copy-btn"
                        @click="openHints = { ...openHints, [lIdx]: !openHints[lIdx] }"
                      >
                        {{ openHints[lIdx] ? '收起思路点拨 ▴' : '展开解题思路点拨 ▾' }}
                      </button>
                      <p v-if="openHints[lIdx]" class="thought-hint-body">{{ textbookHints[lIdx] }}</p>
                    </div>
                  </div>
                </div>
              </template>
            </template>
          </template>
        </div>
      </section>
    </div>
  </div>

  <!-- 讲义页划词即问悬浮工具条 -->
  <Teleport to="body">
    <div
      v-if="selPopover.visible"
      class="selection-ask-popover"
      :style="{ left: `${selPopover.x}px`, top: `${selPopover.y}px` }"
      role="toolbar"
      aria-label="划词即问 AI 导师"
      @mousedown.prevent
    >
      <button type="button" @click="triggerSelectionAsk('explain')">✦ 大白话解释</button>
      <button type="button" @click="triggerSelectionAsk('formula')">📐 拆解原理</button>
      <button type="button" @click="triggerSelectionAsk('analogy')">💡 举个例子</button>
    </div>
  </Teleport>
</template>
