<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import StatePanel from '../components/StatePanel.vue'
import { createPaper, getGraph, getHome, parseApiError, submitAnswer } from '../api/client'
import { useAiTutor } from '../composables/useAiTutor'
import { useAuth } from '../composables/useAuth'
import { useLearnerPortrait } from '../composables/useLearnerPortrait'
import { usePracticeTracker } from '../composables/usePracticeTracker'
import { useWorkspaceData } from '../composables/useWorkspaceData'
import type { DiagnosticQuestion } from '../data/assessmentBank'
import { getExtraPracticePack } from '../data/codingChallenges'
import { getConceptLecture } from '../data/courseLectures'
import { getFullQuestionPool } from '../utils/adaptivePaperPlanner'
import { CHAPTER_NAMES } from '../types/api'
import type {
  AnswerResponse,
  ApiErrorBody,
  ConceptStat,
  GraphNode,
  GraphResponse,
  HomeResponse,
  PaperResponse,
  UiState,
} from '../types/api'

const workspace = useWorkspaceData()
const { currentUser } = useAuth()
const { openMistakeAnalysis } = useAiTutor()
const { portrait, isCompleted: portraitReady, summary: portraitSummary } = useLearnerPortrait()
const { records: practiceRecords, byConcept: practiceByConcept } = usePracticeTracker()

interface FormalLogEntry {
  qid: string
  concept: string
  prompt: string
  options: string[]
  choice: string | null
  correct: boolean | null
  answerKey: string
  explanation: string
  updatedAt: string
}

const FORMAL_LOG_PREFIX = 'deeptutor.formal_logs.v1'

function loadFormalLogs(): FormalLogEntry[] {
  const uid = currentUser.value?.userId
  if (!uid) return []
  try {
    const store = currentUser.value?.isGuest ? sessionStorage : localStorage
    const raw = store.getItem(`${FORMAL_LOG_PREFIX}:${uid}`)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as FormalLogEntry[]) : []
  } catch {
    return []
  }
}

const formalLogs = ref<FormalLogEntry[]>(loadFormalLogs())

function saveFormalLog(entry: FormalLogEntry) {
  const filtered = formalLogs.value.filter((item) => item.qid !== entry.qid)
  formalLogs.value = [entry, ...filtered]
  const uid = currentUser.value?.userId
  if (!uid) return
  try {
    const store = currentUser.value?.isGuest ? sessionStorage : localStorage
    store.setItem(`${FORMAL_LOG_PREFIX}:${uid}`, JSON.stringify(formalLogs.value))
  } catch {
    // ignore storage errors
  }
}

const loadState = ref<UiState>('loading')
const home = ref<HomeResponse | null>(null)
const graph = ref<GraphResponse | null>(null)
const errorInfo = ref<ApiErrorBody | null>(null)

const activeConceptId = ref('K30')
const detailConceptId = ref<string | null>(null)
const filterMode = ref<'all' | 'tested' | 'weak' | 'unknown'>('all')
const searchQuery = ref('')

// 真实后端正式测评会话（支持 15 题正式初测 + 同考点两错未见确认卷）
const paperLoading = ref(false)
const paperKind = ref<'initial' | 'confirm'>('initial')
const paperError = ref<ApiErrorBody | null>(null)
const activePaper = ref<PaperResponse | null>(null)
const currentQIndex = ref(0)
const selectedKey = ref<string | null>(null)
const submittingAnswer = ref(false)
const answerFeedback = ref<AnswerResponse | null>(null)
const completedBanner = ref('')

let controller: AbortController | null = null

const nodeMap = computed(() => {
  const map: Record<string, GraphNode> = {}
  for (const node of graph.value?.nodes ?? []) map[node.id] = node
  return map
})

const formalStatMap = computed(() => {
  const map: Record<string, ConceptStat> = {}
  for (const s of home.value?.stats ?? []) map[s.concept] = s
  return map
})

const portraitByConcept = computed(() => {
  const map: Record<string, { answered: number; hits: number; cause: string; skipped: boolean }> = {}
  for (const rec of portrait.value?.records ?? []) {
    const cur = map[rec.concept] ?? { answered: 0, hits: 0, cause: '', skipped: false }
    if (rec.choice === null) {
      cur.skipped = true
    } else {
      cur.answered += 1
      if (rec.correct === true) cur.hits += 1
      if (rec.correct === false && rec.cause) cur.cause = rec.cause
    }
    map[rec.concept] = cur
  }
  return map
})

/** 统一融合视图：优先展示后端正式核验统计，其次叠加首页摸底考核与讲义随堂练习，并保留明确来源标签。 */
interface UnifiedConceptEvidence {
  concept: string
  status: 'mastered' | 'weak' | 'unknown'
  sourceLabel: string
  badgeText: string
  detailText: string
  cause: string
  hasEvidence: boolean
}

const unifiedEvidenceMap = computed(() => {
  const map: Record<string, UnifiedConceptEvidence> = {}
  for (const node of graph.value?.nodes ?? []) {
    const formal = formalStatMap.value[node.id]
    const onboard = portraitByConcept.value[node.id]
    const practice = practiceByConcept.value[node.id]

    if (formal && formal.answered > 0) {
      const ratio = formal.hits / formal.answered
      map[node.id] = {
        concept: node.id,
        status: ratio >= 0.7 ? 'mastered' : 'weak',
        sourceLabel: '后端正式核验',
        badgeText: `正式 ${formal.hits}/${formal.answered}`,
        detailText: `正式核验题答对 ${formal.hits}/${formal.answered} 题`,
        cause: formal.last_cause || '',
        hasEvidence: true,
      }
    } else if (practice && practice.answered > 0) {
      const ratio = practice.hits / practice.answered
      map[node.id] = {
        concept: node.id,
        status: ratio >= 0.7 ? 'mastered' : 'weak',
        sourceLabel: '讲义随堂练习',
        badgeText: `随堂 ${practice.hits}/${practice.answered}`,
        detailText: `讲义随堂练习答对 ${practice.hits}/${practice.answered} 题（正式核验待测）`,
        cause: practice.lastCause || '',
        hasEvidence: true,
      }
    } else if (onboard && onboard.answered > 0) {
      const ratio = onboard.hits / onboard.answered
      map[node.id] = {
        concept: node.id,
        status: ratio >= 0.7 ? 'mastered' : 'weak',
        sourceLabel: '首页摸底考核',
        badgeText: ratio >= 0.7 ? '摸底通过' : '摸底薄弱',
        detailText: ratio >= 0.7 ? '首页入学摸底考核答对（正式核验待测）' : '首页入学摸底考核暴露薄弱点（正式核验待测）',
        cause: onboard.cause || '',
        hasEvidence: true,
      }
    } else {
      map[node.id] = {
        concept: node.id,
        status: 'unknown',
        sourceLabel: '未测未知',
        badgeText: '未知',
        detailText: onboard?.skipped ? '首页摸底跳过 · 诚实标为未知' : '尚无作答记录（未知）',
        cause: '',
        hasEvidence: false,
      }
    }
  }
  return map
})

const formalAnsweredCount = computed(() => (home.value?.stats ?? []).filter((s) => s.answered > 0).length)
const unifiedCoveredCount = computed(() => Object.values(unifiedEvidenceMap.value).filter((e) => e.hasEvidence).length)
const weakCount = computed(() => Object.values(unifiedEvidenceMap.value).filter((e) => e.status === 'weak').length)
const totalConceptsCount = computed(() => graph.value?.nodes.length ?? 42)
const unknownCount = computed(() => Math.max(0, totalConceptsCount.value - unifiedCoveredCount.value))

const chapterRows = computed(() => {
  const groups = new Map<number, GraphNode[]>()
  for (const node of graph.value?.nodes ?? []) {
    const list = groups.get(node.chapter) ?? []
    list.push(node)
    groups.set(node.chapter, list)
  }
  return Array.from(groups.entries()).sort((a, b) => a[0] - b[0])
})

const focusedNode = computed(() => nodeMap.value[activeConceptId.value] ?? graph.value?.nodes[0] ?? null)
const focusedEvidence = computed(() => (focusedNode.value ? unifiedEvidenceMap.value[focusedNode.value.id] ?? null : null))

const detailNode = computed(() => (detailConceptId.value ? nodeMap.value[detailConceptId.value] ?? null : null))
const detailEvidence = computed(() => (detailNode.value ? unifiedEvidenceMap.value[detailNode.value.id] ?? null : null))

interface AnswerDetailItem {
  id: string
  source: '后端正式核验' | '首页摸底考核' | '讲义随堂练习' | '手动编程实战'
  result: 'correct' | 'wrong' | 'skip' | 'code_pass'
  prompt: string
  userChoiceText: string
  correctText: string
  cause: string
  explanation: string
  timeLabel: string
}

function formatTimeLabel(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`
}

function findOptionText(options: { key: string; text: string }[] | undefined, key: string | null): string {
  if (!key) return '已跳过'
  const hit = options?.find((o) => o.key === key)
  return hit ? `${hit.key}. ${hit.text}` : key
}

const detailSummary = computed(() => {
  const cid = detailConceptId.value
  if (!cid) return null
  const formal = formalStatMap.value[cid]
  const onboard = portraitByConcept.value[cid]
  const practiceAll = Object.values(practiceRecords.value).filter((r) => r.concept === cid)
  const codingPassed = practiceAll.some((r) => r.choice === 'CODE_PASS' && r.correct === true)
  const quizRecs = practiceAll.filter((r) => r.choice !== 'CODE_PASS' && r.choice !== null)
  const quizHits = quizRecs.filter((r) => r.correct === true).length

  return {
    formalText: formal && formal.answered > 0 ? `答对 ${formal.hits} / ${formal.answered} 题` : '未参加正式核验',
    formalCause: formal?.last_cause || '',
    onboardText: onboard
      ? onboard.answered > 0
        ? onboard.hits / onboard.answered >= 0.7
          ? `答对 ${onboard.hits}/${onboard.answered} 题`
          : `暴露薄弱（${onboard.hits}/${onboard.answered}）`
        : onboard.skipped
          ? '摸底时已跳过'
          : '未涉及此考点'
      : '未涉及此考点',
    practiceText:
      quizRecs.length > 0
        ? `选择题 ${quizHits}/${quizRecs.length} · 编程${codingPassed ? '已通过' : '未完成'}`
        : codingPassed
          ? '编程实战已通过'
          : '尚未作答',
  }
})

const detailItems = computed<AnswerDetailItem[]>(() => {
  const cid = detailConceptId.value
  if (!cid) return []
  const items: AnswerDetailItem[] = []

  // 1. 后端正式核验逐题记录
  for (const log of formalLogs.value.filter((l) => l.concept === cid)) {
    const findRaw = (k: string | null) => {
      if (!k) return '已跳过'
      const matched = log.options.find((opt) => extractOptionKey(opt) === k)
      return matched || k
    }
    items.push({
      id: `formal-${log.qid}`,
      source: '后端正式核验',
      result: log.correct === null ? 'skip' : log.correct ? 'correct' : 'wrong',
      prompt: log.prompt,
      userChoiceText: findRaw(log.choice),
      correctText: findRaw(log.answerKey),
      cause: '',
      explanation: log.explanation || '已写入本地正式学习画像。',
      timeLabel: formatTimeLabel(log.updatedAt),
    })
  }

  // 2. 讲义随堂练习 + PyTorch 手动编程记录
  const lecture = getConceptLecture(cid)
  const extraPack = getExtraPracticePack(cid)
  const qMap = new Map<string, DiagnosticQuestion>()
  for (const q of [...(lecture?.exercises ?? []), ...(extraPack?.extraQuestions ?? [])]) {
    qMap.set(q.id, q)
  }

  const conceptPractice = Object.values(practiceRecords.value)
    .filter((r) => r.concept === cid)
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))

  for (const rec of conceptPractice) {
    if (rec.choice === 'CODE_PASS') {
      const coding = extraPack?.coding
      items.push({
        id: `code-${rec.qid}`,
        source: '手动编程实战',
        result: 'code_pass',
        prompt: coding ? coding.title : `${cid} PyTorch 手动编程实战`,
        userChoiceText: '核心代码要点自检全部通过',
        correctText: coding?.expectedOutput || '完成全部编程要点',
        cause: '',
        explanation: coding?.hint || '已完成本考点 PyTorch 实战编码练习。',
        timeLabel: formatTimeLabel(rec.updatedAt),
      })
      continue
    }
    const q = qMap.get(rec.qid)
    items.push({
      id: `prac-${rec.qid}`,
      source: '讲义随堂练习',
      result: rec.choice === null ? 'skip' : rec.correct ? 'correct' : 'wrong',
      prompt: q?.prompt || `随堂练习题（${rec.qid}）`,
      userChoiceText: findOptionText(q?.options, rec.choice),
      correctText: q ? findOptionText(q.options, q.answer) : '',
      cause: rec.cause || '',
      explanation: q?.explanation || '',
      timeLabel: formatTimeLabel(rec.updatedAt),
    })
  }

  // 3. 首页摸底考核记录（支持全站 210+ 动态组卷题库反查完整题干与解析）
  const onboardMap = new Map<string, DiagnosticQuestion>()
  for (const q of getFullQuestionPool()) onboardMap.set(q.id, q)
  for (const rec of (portrait.value?.records ?? []).filter((r) => r.concept === cid)) {
    const q = onboardMap.get(rec.qid)
    items.push({
      id: `ob-${rec.qid}`,
      source: '首页摸底考核',
      result: rec.choice === null ? 'skip' : rec.correct ? 'correct' : 'wrong',
      prompt: q?.prompt || rec.prompt || `摸底考核题（${rec.qid}）`,
      userChoiceText: findOptionText(q?.options, rec.choice),
      correctText: q ? findOptionText(q.options, q.answer) : '',
      cause: rec.cause || '',
      explanation: q?.explanation || '',
      timeLabel: formatTimeLabel(portrait.value?.completedAt),
    })
  }

  return items
})

function openConceptDetail(cid: string) {
  activeConceptId.value = cid
  detailConceptId.value = cid
}

function closeConceptDetail() {
  detailConceptId.value = null
}

function askAiFromDetailItem(item: AnswerDetailItem) {
  if (!detailNode.value) return
  closeConceptDetail()
  openMistakeAnalysis({
    conceptId: detailNode.value.id,
    conceptName: detailNode.value.name,
    prompt: item.prompt,
    userChoice: item.userChoiceText,
    correctAnswer: item.correctText,
    cause: item.cause || '概念理解偏差',
    explanation: item.explanation,
  })
}

function onWindowKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && detailConceptId.value) {
    closeConceptDetail()
  }
}

const filteredNodes = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return (graph.value?.nodes ?? []).filter((node) => {
    const ev = unifiedEvidenceMap.value[node.id]
    if (filterMode.value === 'tested' && !ev?.hasEvidence) return false
    if (filterMode.value === 'weak' && ev?.status !== 'weak') return false
    if (filterMode.value === 'unknown' && ev?.hasEvidence) return false
    if (q) {
      const hay = `${node.id} ${node.name} ${ev?.cause ?? ''} ${ev?.sourceLabel ?? ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
})

const currentQuestion = computed(() => {
  if (!activePaper.value) return null
  return activePaper.value.items[currentQIndex.value] ?? null
})

function extractOptionKey(optionText: string): string {
  const idx = optionText.indexOf('.')
  return (idx > 0 ? optionText.slice(0, idx) : optionText).trim()
}

function extractOptionBody(optionText: string): string {
  const idx = optionText.indexOf('.')
  return (idx > 0 ? optionText.slice(idx + 1) : optionText).trim()
}

async function load(silent = false) {
  controller?.abort()
  controller = new AbortController()
  if (!silent) loadState.value = 'loading'
  errorInfo.value = null
  try {
    const [h, g] = await Promise.all([getHome(controller.signal), getGraph(controller.signal)])
    home.value = h
    graph.value = g
    workspace.setHome(h)
    workspace.setGraph(g)
    if (!silent && h.profile?.goal && g.nodes.some((n) => n.id === h.profile?.goal)) {
      activeConceptId.value = h.profile.goal
    }
    loadState.value = 'ready'
  } catch (err) {
    if (controller.signal.aborted) return
    errorInfo.value = parseApiError(err)
    loadState.value = 'error'
  }
}

async function startPaper(kind: 'initial' | 'confirm', conceptOverride?: string) {
  if (paperLoading.value) return
  paperLoading.value = true
  paperKind.value = kind
  paperError.value = null
  completedBanner.value = ''
  activePaper.value = null
  answerFeedback.value = null
  selectedKey.value = null
  currentQIndex.value = 0
  try {
    // 若用户未指定且当前目标不是 K30，优先使用已入库 24 道核验题的 K30（覆盖 K06/K29/K30 先修闭包）
    const concept = conceptOverride || 'K30'
    activePaper.value = await createPaper({ kind, concept })
  } catch (err) {
    paperError.value = parseApiError(err)
  } finally {
    paperLoading.value = false
  }
}

async function handleChoice(optionKey: string | null) {
  if (!activePaper.value || !currentQuestion.value || submittingAnswer.value || answerFeedback.value) return
  submittingAnswer.value = true
  selectedKey.value = optionKey
  try {
    const res = await submitAnswer(activePaper.value.id, {
      qid: currentQuestion.value.id,
      choice: optionKey,
    })
    answerFeedback.value = res
    saveFormalLog({
      qid: currentQuestion.value.id,
      concept: res.concept,
      prompt: currentQuestion.value.prompt,
      options: currentQuestion.value.options,
      choice: optionKey,
      correct: res.correct,
      answerKey: res.key,
      explanation: res.explanation || '',
      updatedAt: new Date().toISOString(),
    })
    activeConceptId.value = res.concept
    // 静默刷新后端 mastery 统计，实时点亮下方热力矩阵！
    await load(true)
  } catch (err) {
    paperError.value = parseApiError(err)
  } finally {
    submittingAnswer.value = false
  }
}

function nextQuestion() {
  if (!activePaper.value) return
  answerFeedback.value = null
  selectedKey.value = null
  if (currentQIndex.value + 1 < activePaper.value.items.length) {
    currentQIndex.value += 1
  } else {
    completedBanner.value =
      paperKind.value === 'confirm'
        ? '已完成未见核验确认题，诊断状态已写入本地数据库并同步至热力矩阵。'
        : '已完成 15 题正式初测！所有有效答题记录已持久化写入本地数据库并实时点亮下方热力矩阵。'
    activePaper.value = null
  }
}

onMounted(() => {
  void load(false)
  window.addEventListener('keydown', onWindowKeydown)
})
onUnmounted(() => {
  controller?.abort()
  window.removeEventListener('keydown', onWindowKeydown)
})
</script>

<template>
  <section class="page-head-flex">
    <div>
      <div class="eyebrow"><span class="small-line"></span> 能力诊断与掌握热力</div>
      <h1>精准定位薄弱环节与未知盲区<span class="yellow-dot">。</span></h1>
      <p class="page-intro">
        热力矩阵已实时融合「后端正式核验」「首页摸底画像」与「讲义随堂练习」三类信号，未测知识点始终如实标为未知。
      </p>
    </div>

    <div v-if="home" class="page-head-actions">
      <RouterLink v-if="!home.profile" to="/" class="primary-cta compact">前往首页设定档案 →</RouterLink>
      <el-button v-else class="retry-button" type="primary" :loading="paperLoading" @click="startPaper('initial', 'K30')">
        发起 15 题正式初测（K06 / K29 / K30）→
      </el-button>
    </div>
  </section>

  <div class="entry-stack">
    <StatePanel
      v-if="loadState === 'loading'"
      state="loading"
      title="正在读取能力画像"
      description="正在获取当前学习档案与七章 42 个知识点的掌握统计。"
    />
    <StatePanel
      v-else-if="loadState === 'error'"
      state="error"
      title="无法读取能力诊断数据"
      :description="errorInfo?.message || '请确认本机后端服务已启动。'"
      :code="errorInfo?.code"
      :retryable="true"
      @retry="load(false)"
    />

    <!-- 紧凑四格总览条 -->
    <section v-if="home && graph" class="diag-summary-strip">
      <div class="diag-kpi">
        <span>综合掌握覆盖</span>
        <strong>{{ unifiedCoveredCount }} / {{ totalConceptsCount }} 点</strong>
      </div>
      <div class="diag-kpi">
        <span>后端正式核验</span>
        <strong>{{ formalAnsweredCount }} 点已入库</strong>
      </div>
      <div class="diag-kpi">
        <span>首页摸底画像</span>
        <strong>{{ portraitReady ? portraitSummary.archetype : '待完成考核' }}</strong>
      </div>
      <div class="diag-kpi">
        <span>未知待测盲区</span>
        <strong>{{ unknownCount }} 点</strong>
      </div>
    </section>

    <section v-if="completedBanner" class="surface-card diag-done-banner">
      <strong>✓ {{ completedBanner }}</strong>
    </section>

    <section v-if="paperError" class="surface-card diagnostic-callout">
      <div class="callout-head">
        <el-tag type="warning" effect="light">{{ paperError.code }}</el-tag>
        <h3>正式测评提示</h3>
      </div>
      <p>{{ paperError.message }}</p>
    </section>

    <!-- 真实后端 15 题正式初测 / 未见确认题作答面板 -->
    <section v-if="activePaper && currentQuestion" class="surface-card quiz-stage">
      <div class="runner-top">
        <div class="runner-meta">
          <el-tag type="warning" effect="light">
            {{ paperKind === 'confirm' ? '未见确认题' : `正式初测 · 第 ${currentQIndex + 1} / ${activePaper.items.length} 题` }}
          </el-tag>
          <el-tag type="success" effect="light">人工核验题 · 写入正式学习画像</el-tag>
        </div>
        <div class="runner-progress-track">
          <div
            class="runner-progress-fill"
            :style="{ width: `${((currentQIndex + 1) / activePaper.items.length) * 100}%` }"
          ></div>
        </div>
      </div>

      <h3 class="runner-prompt" style="margin-top:14px">{{ currentQuestion.prompt }}</h3>

      <div class="runner-options" style="margin-top:14px">
        <button
          v-for="opt in currentQuestion.options"
          :key="opt"
          type="button"
          class="runner-option"
          :class="{
            selected: selectedKey === extractOptionKey(opt),
            correct: Boolean(answerFeedback) && extractOptionKey(opt) === answerFeedback?.key,
            wrong: Boolean(answerFeedback) && selectedKey === extractOptionKey(opt) && extractOptionKey(opt) !== answerFeedback?.key,
          }"
          :disabled="submittingAnswer || Boolean(answerFeedback)"
          @click="handleChoice(extractOptionKey(opt))"
        >
          <span class="opt-key">{{ extractOptionKey(opt) }}</span>
          <span class="opt-text">{{ extractOptionBody(opt) }}</span>
        </button>
      </div>

      <div class="quiz-footer">
        <div v-if="!answerFeedback" class="runner-skip-bar">
          <button
            type="button"
            class="secondary-link ghost-btn"
            :disabled="submittingAnswer"
            @click="handleChoice(null)"
          >
            不太确定，跳过本题（不计错、不计入分母）
          </button>
        </div>
        <div
          v-else
          class="runner-feedback"
          :class="answerFeedback.correct === true ? 'ok' : answerFeedback.correct === false ? 'err' : 'skip'"
        >
          <div class="feedback-title">
            <strong>
              {{ answerFeedback.correct === null
                ? '○ 已跳过（不计错、不计入正式分母）'
                : answerFeedback.correct
                  ? `✓ 回答正确！已计入 ${answerFeedback.concept} 正式核验画像`
                  : `✕ 回答有误（正确答案：${answerFeedback.key}）· 已记录 ${answerFeedback.concept} 错因` }}
            </strong>
            <span v-if="answerFeedback.next === 'confirm'" class="cause-chip">
              系统触发：同考点连续两错，可立即发未见确认题！
            </span>
          </div>
          <p>{{ answerFeedback.explanation || '已记录本次反馈。' }}</p>
          <div class="quick-links" style="margin-top:4px">
            <el-button class="retry-button" type="primary" @click="nextQuestion">
              {{ currentQIndex + 1 < activePaper.items.length ? '进入下一题 →' : '完成本卷并查看画像 →' }}
            </el-button>
            <button
              v-if="answerFeedback.next === 'confirm'"
              type="button"
              class="primary-cta compact"
              @click="startPaper('confirm', answerFeedback.concept)"
            >
              立即加测 {{ answerFeedback.concept }} 未见确认题 →
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- 7 章 42 点实时融合能力热力矩阵 -->
    <section v-if="home && graph" class="surface-card heatmap-card">
      <div class="heatmap-header">
        <div>
          <div class="section-kicker">UNIFIED MASTERY HEATMAP MATRIX</div>
          <h2>七章 42 知识点能力热力矩阵</h2>
        </div>
        <div class="heatmap-legend">
          <span><i class="hm-swatch unknown"></i> 未知</span>
          <span><i class="hm-swatch weak"></i> 薄弱待巩固</span>
          <span><i class="hm-swatch mastered"></i> 达标掌握</span>
        </div>
      </div>

      <div class="heatmap-rows">
        <div v-for="[ch, nodes] in chapterRows" :key="ch" class="heatmap-row">
          <div class="heatmap-ch-label">
            <strong>CH{{ ch }}</strong>
            <span>{{ (CHAPTER_NAMES[ch] || '').replace(/^第.章 · /, '') }}</span>
          </div>
          <div class="heatmap-cells">
            <button
              v-for="n in nodes"
              :key="n.id"
              type="button"
              class="hm-cell"
              :class="[
                unifiedEvidenceMap[n.id]?.status || 'unknown',
                {
                  active: activeConceptId === n.id,
                  'is-goal': home.profile?.goal === n.id,
                },
              ]"
              :title="`${n.name}（${n.id}）· ${unifiedEvidenceMap[n.id]?.badgeText || '未知'}`"
              @click="activeConceptId = n.id"
            >
              <span>{{ n.name }}</span>
            </button>
          </div>
        </div>
      </div>

      <div v-if="focusedNode && focusedEvidence" class="heatmap-inspector">
        <div class="hm-inspector-copy">
          <div class="hm-inspector-top">
            <span class="hm-inspector-tag">{{ CHAPTER_NAMES[focusedNode.chapter] }}</span>
            <span class="chip-dot-badge" :class="focusedEvidence.status === 'mastered' ? 'ok' : focusedEvidence.status === 'weak' ? 'warm' : 'muted'">
              {{ focusedEvidence.sourceLabel }} · {{ focusedEvidence.badgeText }}
            </span>
          </div>
          <strong>{{ focusedNode.id }} · {{ focusedNode.name }}</strong>
          <span>
            {{ focusedEvidence.detailText }}
            {{ focusedEvidence.cause ? ` · 最近错因：${focusedEvidence.cause}` : '' }}
          </span>
        </div>
        <RouterLink :to="`/learn/${focusedNode.id}`" class="primary-cta compact">
          查看 {{ focusedNode.id }} 讲义与练习 →
        </RouterLink>
      </div>
    </section>

    <!-- 知识点掌握与答题明细 -->
    <section v-if="home && graph" class="surface-card">
      <div class="directory-header">
        <div>
          <h2>知识点掌握与答题明细（{{ filteredNodes.length }} / {{ totalConceptsCount }}）</h2>
          <p class="muted-note">同步展示正式核验、首页摸底与讲义随堂练习记录，点击任意考点查看完整答题明细。</p>
        </div>
        <input
          v-model="searchQuery"
          type="search"
          class="inline-search"
          placeholder="搜索编号、名称或错因…"
          aria-label="搜索知识点掌握明细"
        />
      </div>

      <div class="chapter-pills">
        <button type="button" class="filter-chip" :class="{ active: filterMode === 'all' }" @click="filterMode = 'all'">
          全部（{{ totalConceptsCount }}）
        </button>
        <button type="button" class="filter-chip" :class="{ active: filterMode === 'tested' }" @click="filterMode = 'tested'">
          已作答（{{ unifiedCoveredCount }}）
        </button>
        <button type="button" class="filter-chip" :class="{ active: filterMode === 'weak' }" @click="filterMode = 'weak'">
          薄弱待巩固（{{ weakCount }}）
        </button>
        <button type="button" class="filter-chip" :class="{ active: filterMode === 'unknown' }" @click="filterMode = 'unknown'">
          未测未知（{{ unknownCount }}）
        </button>
      </div>

      <div v-if="filteredNodes.length" class="concept-grid">
        <button
          v-for="n in filteredNodes"
          :key="n.id"
          type="button"
          class="concept-tile concept-tile-btn"
          :class="{
            'tile-mastered': unifiedEvidenceMap[n.id]?.status === 'mastered',
            'tile-weak': unifiedEvidenceMap[n.id]?.status === 'weak',
            'tile-selected': detailConceptId === n.id,
          }"
          @click="openConceptDetail(n.id)"
        >
          <div class="concept-tile-top">
            <strong>{{ n.id }} · {{ n.name }}</strong>
            <span
              class="chip-dot-badge"
              :class="unifiedEvidenceMap[n.id]?.status === 'mastered' ? 'ok' : unifiedEvidenceMap[n.id]?.status === 'weak' ? 'warm' : 'muted'"
            >
              {{ unifiedEvidenceMap[n.id]?.badgeText || '未知' }}
            </span>
          </div>
          <p class="concept-meta">
            {{ unifiedEvidenceMap[n.id]?.cause
              ? `错因：${unifiedEvidenceMap[n.id].cause}`
              : unifiedEvidenceMap[n.id]?.detailText }}
          </p>
          <span class="tile-detail-cue">查看答题明细 →</span>
        </button>
      </div>
      <p v-else class="muted-note">没有符合当前筛选条件的知识点。</p>
    </section>
  </div>

  <!-- 知识点答题明细右侧滑出抽屉（留在诊断页，不强行跳走） -->
  <Teleport to="body">
    <div v-if="detailNode && detailEvidence && detailSummary" class="diag-drawer-backdrop" @click.self="closeConceptDetail">
      <aside class="diag-detail-drawer" role="dialog" aria-modal="true" :aria-label="`${detailNode.name} 答题明细`">
        <header class="diag-drawer-head">
          <div>
            <div class="diag-drawer-badges">
              <span class="hm-inspector-tag">{{ CHAPTER_NAMES[detailNode.chapter] }}</span>
              <span
                class="chip-dot-badge"
                :class="detailEvidence.status === 'mastered' ? 'ok' : detailEvidence.status === 'weak' ? 'warm' : 'muted'"
              >
                {{ detailEvidence.sourceLabel }} · {{ detailEvidence.badgeText }}
              </span>
            </div>
            <h3>{{ detailNode.id }} · {{ detailNode.name }}</h3>
          </div>
          <button type="button" class="diag-drawer-close" aria-label="关闭答题明细" @click="closeConceptDetail">✕</button>
        </header>

        <div class="diag-drawer-body">
          <!-- 三类作答来源汇总 -->
          <div class="diag-source-cards">
            <div class="diag-source-card">
              <span>后端正式核验</span>
              <strong>{{ detailSummary.formalText }}</strong>
            </div>
            <div class="diag-source-card">
              <span>首页摸底考核</span>
              <strong>{{ detailSummary.onboardText }}</strong>
            </div>
            <div class="diag-source-card">
              <span>讲义随堂与编程</span>
              <strong>{{ detailSummary.practiceText }}</strong>
            </div>
          </div>

          <!-- 若历史后端正式库已有统计但本地尚未有逐题明细，给出清晰摘要 -->
          <div
            v-if="formalStatMap[detailNode.id]?.answered && !detailItems.some((i) => i.source === '后端正式核验')"
            class="diag-history-note"
          >
            <strong>后端正式核验汇总：</strong>
            已累计作答 {{ formalStatMap[detailNode.id].answered }} 题、答对 {{ formalStatMap[detailNode.id].hits }} 题
            <template v-if="detailSummary.formalCause"> · 最近错因：{{ detailSummary.formalCause }}</template>
          </div>

          <div class="diag-log-section-title">
            <span>逐题作答记录</span>
            <small>共 {{ detailItems.length }} 条</small>
          </div>

          <div v-if="detailItems.length" class="diag-log-list">
            <article v-for="item in detailItems" :key="item.id" class="diag-log-card" :class="`res-${item.result}`">
              <div class="diag-log-top">
                <div class="diag-log-tags">
                  <span class="diag-src-tag">{{ item.source }}</span>
                  <span class="diag-res-tag" :class="`res-${item.result}`">
                    {{ item.result === 'correct' ? '✓ 回答正确' : item.result === 'wrong' ? '✕ 回答有误' : item.result === 'code_pass' ? '✓ 编程通过' : '○ 已跳过' }}
                  </span>
                </div>
                <span v-if="item.timeLabel" class="diag-log-time">{{ item.timeLabel }}</span>
              </div>

              <p class="diag-log-prompt">{{ item.prompt }}</p>

              <div class="diag-log-answers">
                <div class="ans-row">
                  <span>{{ item.result === 'code_pass' ? '完成状态' : '你的作答' }}</span>
                  <strong>{{ item.userChoiceText }}</strong>
                </div>
                <div v-if="item.correctText && item.result !== 'correct' && item.result !== 'code_pass'" class="ans-row correct-ans">
                  <span>正确答案</span>
                  <strong>{{ item.correctText }}</strong>
                </div>
              </div>

              <p v-if="item.cause" class="diag-log-cause">错因定位：{{ item.cause }}</p>
              <p v-if="item.explanation" class="diag-log-exp">解析：{{ item.explanation }}</p>
              <button
                v-if="item.result === 'wrong'"
                type="button"
                class="ai-inline-trigger-btn subtle"
                @click="askAiFromDetailItem(item)"
              >
                ✦ 让 AI 剖析这道错题并溯源前置 →
              </button>
            </article>
          </div>

          <div v-else class="diag-log-empty">
            <strong>暂无逐题作答记录</strong>
            <p>该知识点当前处于「未知待测」状态。你可以点击下方按钮前往讲义页完成 5 道随堂题与 1 道 PyTorch 编程实战，或参加正式初测。</p>
          </div>
        </div>

        <footer class="diag-drawer-footer">
          <button type="button" class="secondary-link ghost-btn" @click="closeConceptDetail">关闭</button>
          <RouterLink :to="`/learn/${detailNode.id}`" class="primary-cta compact">
            前往复习讲义与做题 →
          </RouterLink>
        </footer>
      </aside>
    </div>
  </Teleport>
</template>
