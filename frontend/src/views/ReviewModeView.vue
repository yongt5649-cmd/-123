<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import MathFormula from '../components/MathFormula.vue'
import { useAiTutor } from '../composables/useAiTutor'
import { useAuth } from '../composables/useAuth'
import { useLearnerPortrait } from '../composables/useLearnerPortrait'
import { usePracticeTracker } from '../composables/usePracticeTracker'
import { ALL_CONCEPT_LECTURES } from '../data/courseLectures'
import type { ConceptLecture } from '../data/courseLectures'
import { CHAPTER_NAMES } from '../types/api'
import {
  ALL_REVIEW_POOL_ITEMS,
  REVIEW_TYPE_LABELS,
  pickRandomPoolItem,
} from '../utils/reviewQuestionPool'
import type {
  DifficultyLevel,
  ReviewItemType,
  ReviewMark,
  ReviewPoolItem,
} from '../utils/reviewQuestionPool'

type ReviewGrade = 'again' | 'fuzzy' | 'mastered'
type DeckScope = 'smart' | 'all' | 'unmastered' | 'weak'
type ReviewSubMode = 'random' | 'flashcard' | 'cloze'

interface CardReviewState {
  status: ReviewGrade
  reviews: number
  updatedAt: string
}

const STORAGE_PREFIX = 'deeptutor.review_cards.v1'
const RANDOM_MARKS_KEY = 'deeptutor.review_random_marks.v1'

const { currentUser } = useAuth()
const { summary: portraitSummary } = useLearnerPortrait()
const { byConcept: practiceByConcept } = usePracticeTracker()
const { openCopilot } = useAiTutor()

function isGuest(uid?: string): boolean {
  return !uid || uid.startsWith('guest_')
}

function loadReviewMap(uid?: string): Record<string, CardReviewState> {
  if (!uid) return {}
  try {
    const store = isGuest(uid) ? sessionStorage : localStorage
    const raw = store.getItem(`${STORAGE_PREFIX}:${uid}`)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, CardReviewState>) : {}
  } catch {
    return {}
  }
}

function loadRandomMarks(): Record<string, ReviewMark> {
  try {
    const raw = localStorage.getItem(RANDOM_MARKS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, ReviewMark>) : {}
  } catch {
    return {}
  }
}

const reviewMap = ref<Record<string, CardReviewState>>(loadReviewMap(currentUser.value?.userId))
const randomMarks = ref<Record<string, ReviewMark>>(loadRandomMarks())

function persistReviewMap() {
  const uid = currentUser.value?.userId
  if (!uid) return
  try {
    const store = isGuest(uid) ? sessionStorage : localStorage
    store.setItem(`${STORAGE_PREFIX}:${uid}`, JSON.stringify(reviewMap.value))
  } catch {
    // ignore storage quota
  }
}

function persistRandomMarks() {
  try {
    localStorage.setItem(RANDOM_MARKS_KEY, JSON.stringify(randomMarks.value))
  } catch {
    // ignore storage quota
  }
}

watch(
  () => currentUser.value?.userId,
  (uid) => {
    reviewMap.value = loadReviewMap(uid)
    rebuildSessionQueue()
  },
)

const subMode = ref<ReviewSubMode>('random')
const deckScope = ref<DeckScope>('smart')
const selectedChapter = ref<number | 'all'>('all')

// ==================== 模式 0：全站 Q 卡与手写题随机抽题 ====================
const rdChapter = ref<number | 'all'>('all')
const rdType = ref<ReviewItemType | 'all'>('all')
const rdMinDifficulty = ref<DifficultyLevel>(1)
const rdOnlyUnmastered = ref(true)
const rdNoConsecutiveRepeat = ref(false)
const rdAutoNextOnMark = ref(true)

const drawnItem = ref<ReviewPoolItem | null>(null)
const rdRevealed = ref(false)
const rdShowHint = ref(false)
const rdSelectedOption = ref<string | null>(null)
const rdShowScratchpad = ref(false)
const rdScratchCode = ref('')
const rdToast = ref('')

// 30 秒口述倒计时
const oralSeconds = ref(30)
const oralRunning = ref(false)
let oralTimerId: number | null = null

function stopOralTimer() {
  oralRunning.value = false
  if (oralTimerId !== null) {
    window.clearInterval(oralTimerId)
    oralTimerId = null
  }
}

function startOralTimer(reset = true) {
  stopOralTimer()
  if (reset) oralSeconds.value = 30
  oralRunning.value = true
  oralTimerId = window.setInterval(() => {
    if (oralSeconds.value > 0) {
      oralSeconds.value -= 1
    } else {
      stopOralTimer()
    }
  }, 1000)
}

function toggleOralTimer() {
  if (oralRunning.value) {
    stopOralTimer()
  } else {
    startOralTimer(oralSeconds.value === 0)
  }
}

const randomStats = computed(() => {
  let know = 0
  let fuzzy = 0
  let unknown = 0
  const total = ALL_REVIEW_POOL_ITEMS.length
  for (const item of ALL_REVIEW_POOL_ITEMS) {
    const m = randomMarks.value[item.id]
    if (m === 'know') know += 1
    else if (m === 'fuzzy') fuzzy += 1
    else if (m === 'unknown') unknown += 1
  }
  const unmarked = Math.max(0, total - know - fuzzy - unknown)
  return { total, know, fuzzy, unknown, unmarked }
})

const activeRandomPool = computed<ReviewPoolItem[]>(() =>
  ALL_REVIEW_POOL_ITEMS.filter((item) => {
    if (rdChapter.value !== 'all' && item.chapter !== rdChapter.value) return false
    if (rdType.value !== 'all' && item.type !== rdType.value) return false
    if (item.difficulty < rdMinDifficulty.value) return false
    if (rdOnlyUnmastered.value && randomMarks.value[item.id] === 'know') return false
    return true
  }),
)

function showRandomToast(msg: string) {
  rdToast.value = msg
  window.setTimeout(() => {
    if (rdToast.value === msg) rdToast.value = ''
  }, 1800)
}

function drawRandomQuestion() {
  const picked = pickRandomPoolItem(activeRandomPool.value, randomMarks.value, {
    excludeId: drawnItem.value?.id ?? null,
    noRepeat: rdNoConsecutiveRepeat.value,
  })
  if (!picked) {
    drawnItem.value = null
    stopOralTimer()
    showRandomToast('当前筛选条件下没有可抽取的题目')
    return
  }
  drawnItem.value = picked
  rdRevealed.value = false
  rdShowHint.value = false
  rdSelectedOption.value = null
  rdShowScratchpad.value = false
  rdScratchCode.value = picked.starterCode ?? ''
  startOralTimer(true)
}

function revealRandomAnswer() {
  rdRevealed.value = true
  stopOralTimer()
}

function markDrawnItem(mark: ReviewMark) {
  const item = drawnItem.value
  if (!item) return
  randomMarks.value = {
    ...randomMarks.value,
    [item.id]: mark,
  }
  persistRandomMarks()

  const label = mark === 'know' ? '会' : mark === 'fuzzy' ? '模糊' : '不会'
  showRandomToast(`已标记「${label}」`)

  if (rdAutoNextOnMark.value) {
    const next = pickRandomPoolItem(activeRandomPool.value, randomMarks.value, {
      excludeId: item.id,
      noRepeat: true,
    })
    if (next) {
      drawnItem.value = next
      rdRevealed.value = false
      rdShowHint.value = false
      rdSelectedOption.value = null
      rdShowScratchpad.value = false
      rdScratchCode.value = next.starterCode ?? ''
      startOralTimer(true)
    } else {
      drawnItem.value = null
      stopOralTimer()
      showRandomToast('当前题池已全部标记为「会」🎉')
    }
  }
}

function clearRandomProgress() {
  randomMarks.value = {}
  persistRandomMarks()
  showRandomToast('已清空本机 localStorage 随机抽题进度')
}

function randomMarkLabel(mark?: ReviewMark): string {
  if (mark === 'know') return '会'
  if (mark === 'fuzzy') return '模糊'
  if (mark === 'unknown') return '不会'
  return '未标记'
}

// ==================== 模式 1 & 2：主动回忆闪卡与遮罩速刷 ====================
const allLectures = computed<ConceptLecture[]>(() =>
  Object.values(ALL_CONCEPT_LECTURES).sort((a, b) => a.id.localeCompare(b.id)),
)

const weakReasonMap = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {}
  for (const w of portraitSummary.value.wrongRecords) {
    map[w.concept] = w.cause || '摸底诊断曾答错'
  }
  for (const [cid, stat] of Object.entries(practiceByConcept.value)) {
    if (stat.answered > 0 && stat.hits / stat.answered < 0.7) {
      map[cid] = stat.lastCause || `练习正确率 ${Math.round((stat.hits / stat.answered) * 100)}%`
    }
  }
  return map
})

const statsSummary = computed(() => {
  let mastered = 0
  let fuzzy = 0
  let again = 0
  let todayCount = 0
  const todayStr = new Date().toISOString().slice(0, 10)

  for (const lec of allLectures.value) {
    const st = reviewMap.value[lec.id]
    if (!st) continue
    if (st.status === 'mastered') mastered += 1
    else if (st.status === 'fuzzy') fuzzy += 1
    else if (st.status === 'again') again += 1
    if (st.updatedAt.startsWith(todayStr)) todayCount += 1
  }
  const total = allLectures.value.length
  const unreviewed = Math.max(0, total - mastered - fuzzy - again)
  const pct = total > 0 ? Math.round((mastered / total) * 100) : 0
  return { total, mastered, needWork: fuzzy + again, unreviewed, todayCount, pct }
})

const filteredDeck = computed<ConceptLecture[]>(() => {
  const base = allLectures.value.filter(
    (lec) => selectedChapter.value === 'all' || lec.chapter === selectedChapter.value,
  )

  if (deckScope.value === 'all') return base

  if (deckScope.value === 'unmastered') {
    return base.filter((lec) => reviewMap.value[lec.id]?.status !== 'mastered')
  }

  if (deckScope.value === 'weak') {
    return base.filter((lec) => {
      const st = reviewMap.value[lec.id]?.status
      return Boolean(weakReasonMap.value[lec.id]) || st === 'again' || st === 'fuzzy'
    })
  }

  const rank = (lec: ConceptLecture) => {
    const st = reviewMap.value[lec.id]?.status
    const isWeak = Boolean(weakReasonMap.value[lec.id])
    if (st === 'again') return 0
    if (isWeak && st !== 'mastered') return 1
    if (st === 'fuzzy') return 2
    if (!st) return 3
    return 4
  }
  return [...base].sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))
})

const sessionQueue = ref<string[]>([])
const queueIndex = ref(0)
const isFlipped = ref(false)
const showHint = ref(false)
const sessionStreak = ref(0)
const sessionDoneCount = ref(0)
const sessionCompleted = ref(false)
const lastActionToast = ref('')

const clozeAllOpen = ref(false)
const clozeRevealed = ref<Record<string, boolean>>({})

function rebuildSessionQueue() {
  sessionQueue.value = filteredDeck.value.map((l) => l.id)
  queueIndex.value = 0
  isFlipped.value = false
  showHint.value = false
  sessionCompleted.value = false
  sessionDoneCount.value = 0
}

watch([deckScope, selectedChapter], () => {
  rebuildSessionQueue()
  clozeRevealed.value = {}
})

watch(subMode, (next) => {
  if (next !== 'random') stopOralTimer()
})

const currentCard = computed<ConceptLecture | null>(() => {
  const id = sessionQueue.value[queueIndex.value]
  return id ? ALL_CONCEPT_LECTURES[id] ?? null : null
})

const currentCardState = computed<CardReviewState | null>(() =>
  currentCard.value ? reviewMap.value[currentCard.value.id] ?? null : null,
)

const queueProgressPct = computed(() => {
  const len = sessionQueue.value.length
  if (!len) return 0
  if (sessionCompleted.value) return 100
  return Math.round(((queueIndex.value + 1) / len) * 100)
})

function setCardGrade(conceptId: string, grade: ReviewGrade) {
  const prev = reviewMap.value[conceptId]
  reviewMap.value = {
    ...reviewMap.value,
    [conceptId]: {
      status: grade,
      reviews: (prev?.reviews ?? 0) + 1,
      updatedAt: new Date().toISOString(),
    },
  }
  persistReviewMap()
}

function showToast(msg: string) {
  lastActionToast.value = msg
  window.setTimeout(() => {
    if (lastActionToast.value === msg) lastActionToast.value = ''
  }, 1800)
}

function gradeCurrentCard(grade: ReviewGrade) {
  const card = currentCard.value
  if (!card) return
  setCardGrade(card.id, grade)
  sessionDoneCount.value += 1

  if (grade === 'again') {
    sessionStreak.value = 0
    const insertAt = Math.min(sessionQueue.value.length, queueIndex.value + 4)
    sessionQueue.value.splice(insertAt, 0, card.id)
    showToast(`已将 ${card.id} 排入 3 张后再次强化`)
  } else if (grade === 'fuzzy') {
    sessionStreak.value += 1
    showToast(`${card.id} 标记为待强化`)
  } else {
    sessionStreak.value += 1
    showToast(`✓ ${card.id} 已标记彻底掌握！`)
  }

  isFlipped.value = false
  showHint.value = false
  if (queueIndex.value + 1 >= sessionQueue.value.length) {
    sessionCompleted.value = true
  } else {
    queueIndex.value += 1
  }
}

function stepCard(delta: -1 | 1) {
  if (!sessionQueue.value.length) return
  sessionCompleted.value = false
  const next = queueIndex.value + delta
  if (next >= 0 && next < sessionQueue.value.length) {
    queueIndex.value = next
    isFlipped.value = false
    showHint.value = false
  }
}

function resetAllReviewProgress() {
  reviewMap.value = {}
  persistReviewMap()
  sessionStreak.value = 0
  rebuildSessionQueue()
  showToast('已清空本账号复习记录')
}

function toggleClozeCard(id: string) {
  clozeRevealed.value = {
    ...clozeRevealed.value,
    [id]: !clozeRevealed.value[id],
  }
}

function toggleClozeAll() {
  clozeAllOpen.value = !clozeAllOpen.value
  clozeRevealed.value = {}
}

function statusLabel(status?: ReviewGrade) {
  if (status === 'mastered') return '已掌握'
  if (status === 'fuzzy') return '待强化'
  if (status === 'again') return '需重刷'
  return '未复习'
}

function handleKeydown(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return

  if (subMode.value === 'random') {
    if (e.code === 'Space') {
      e.preventDefault()
      if (!drawnItem.value) drawRandomQuestion()
      else if (!rdRevealed.value) revealRandomAnswer()
      else rdRevealed.value = false
    } else if (e.key === '1' && drawnItem.value && rdRevealed.value) {
      e.preventDefault()
      markDrawnItem('know')
    } else if (e.key === '2' && drawnItem.value && rdRevealed.value) {
      e.preventDefault()
      markDrawnItem('fuzzy')
    } else if (e.key === '3' && drawnItem.value && rdRevealed.value) {
      e.preventDefault()
      markDrawnItem('unknown')
    } else if ((e.key === 'n' || e.key === 'N') && drawnItem.value) {
      e.preventDefault()
      drawRandomQuestion()
    }
    return
  }

  if (subMode.value !== 'flashcard' || sessionCompleted.value || !currentCard.value) return

  if (e.code === 'Space') {
    e.preventDefault()
    isFlipped.value = !isFlipped.value
  } else if (e.key === '1' && isFlipped.value) {
    e.preventDefault()
    gradeCurrentCard('again')
  } else if (e.key === '2' && isFlipped.value) {
    e.preventDefault()
    gradeCurrentCard('fuzzy')
  } else if (e.key === '3' && isFlipped.value) {
    e.preventDefault()
    gradeCurrentCard('mastered')
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    stepCard(-1)
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    stepCard(1)
  }
}

onMounted(() => {
  rebuildSessionQueue()
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  stopOralTimer()
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <section class="review-mode-page">
    <!-- 顶部标题与三大复习子模式切换 -->
    <header class="review-header">
      <div class="review-header-top">
        <div>
          <h1>复习模式</h1>
          <p v-if="subMode === 'random'" class="review-lead">
            从全站 Q 卡与手写题里随机抽题：先自己口述 30 秒答案，再点开对照；用「会 / 模糊 / 不会」标记，下次优先抽未掌握的题。进度保存在当前浏览器的 localStorage 中，不会上传。
          </p>
          <p v-else class="review-lead">
            基于主动回忆与间隔强化，系统串联全部 42 个深度学习核心考点、公式与高频易错点。
          </p>
        </div>

        <div class="review-header-actions">
          <div class="review-mode-tabs" role="tablist" aria-label="复习展示形式">
            <button
              type="button"
              role="tab"
              :aria-selected="subMode === 'random'"
              :class="{ active: subMode === 'random' }"
              @click="subMode = 'random'"
            >
              🎲 随机抽题
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="subMode === 'flashcard'"
              :class="{ active: subMode === 'flashcard' }"
              @click="subMode = 'flashcard'"
            >
              🃏 主动回忆闪卡
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="subMode === 'cloze'"
              :class="{ active: subMode === 'cloze' }"
              @click="subMode = 'cloze'"
            >
              👀 遮罩速刷清单
            </button>
          </div>
        </div>
      </div>

      <!-- ==================== 模式 0：随机抽题控制面板 ==================== -->
      <template v-if="subMode === 'random'">
        <!-- 状态计数胶囊栏（会 / 模糊 / 不会 / 未标记 / 共 N 题 / 清空本地进度） -->
        <div class="rd-status-pills">
          <span class="rd-pill know">会 {{ randomStats.know }}</span>
          <span class="rd-pill fuzzy">模糊 {{ randomStats.fuzzy }}</span>
          <span class="rd-pill unknown">不会 {{ randomStats.unknown }}</span>
          <span class="rd-pill unmarked">未标记 {{ randomStats.unmarked }}</span>
          <span class="rd-pill total">共 {{ randomStats.total }} 题</span>
          <button
            type="button"
            class="rd-clear-btn"
            @click="clearRandomProgress"
          >
            清空本地进度
          </button>
          <span v-if="rdToast" class="review-toast-chip">{{ rdToast }}</span>
        </div>

        <!-- 筛选下拉框 + 复选框 + 蓝色「🎲 随机抽一题」按钮 -->
        <div class="rd-filter-row">
          <select
            v-model="rdChapter"
            class="rd-select"
            aria-label="筛选章节板块"
          >
            <option value="all">全部板块</option>
            <option v-for="(label, ch) in CHAPTER_NAMES" :key="ch" :value="Number(ch)">
              {{ label }}
            </option>
          </select>

          <select
            v-model="rdType"
            class="rd-select"
            aria-label="筛选题型"
          >
            <option value="all">全部题型</option>
            <option v-for="(label, key) in REVIEW_TYPE_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>

          <select
            v-model.number="rdMinDifficulty"
            class="rd-select"
            aria-label="筛选最低难度"
          >
            <option :value="1">难度 ≥ 1</option>
            <option :value="2">难度 ≥ 2</option>
            <option :value="3">难度 = 3</option>
          </select>

          <label class="rd-check-label">
            <input v-model="rdOnlyUnmastered" type="checkbox" />
            <span>只看未掌握</span>
          </label>

          <label class="rd-check-label">
            <input v-model="rdNoConsecutiveRepeat" type="checkbox" />
            <span>不连续重复</span>
          </label>

          <button
            type="button"
            class="rd-draw-btn"
            :disabled="activeRandomPool.length === 0"
            @click="drawRandomQuestion"
          >
            <span aria-hidden="true">🎲</span>
            <span>随机抽一题</span>
          </button>
        </div>

        <p class="rd-pool-meta">
          当前题池 <strong>{{ activeRandomPool.length }}</strong> 题（{{ rdOnlyUnmastered ? '已掌握的不再出现' : '包含已掌握题目' }}）。记录只保存在本机浏览器 localStorage，不上传。
        </p>
      </template>

      <!-- ==================== 模式 1 & 2 的原有顶部统计与筛选 ==================== -->
      <template v-else>
        <div class="review-kpi-strip">
          <div class="review-kpi-card">
            <span>总体掌握率</span>
            <strong>{{ statsSummary.pct }}%</strong>
            <small>{{ statsSummary.mastered }} / {{ statsSummary.total }} 考点已掌握</small>
          </div>
          <div class="review-kpi-card warn">
            <span>待强化卡片</span>
            <strong>{{ statsSummary.needWork }}</strong>
            <small>模糊 / 没想起来</small>
          </div>
          <div class="review-kpi-card">
            <span>尚未复习</span>
            <strong>{{ statsSummary.unreviewed }}</strong>
            <small>建议按薄弱优先逐一过关</small>
          </div>
          <div class="review-kpi-card accent">
            <span>本轮连击</span>
            <strong>{{ sessionStreak }}</strong>
            <small>今日已打卡 {{ statsSummary.todayCount }} 张</small>
          </div>
        </div>

        <div class="review-controls-bar">
          <div class="review-scope-pills" role="group" aria-label="复习卡组范围">
            <button
              type="button"
              :class="{ active: deckScope === 'smart' }"
              @click="deckScope = 'smart'"
            >
              🎯 薄弱优先
            </button>
            <button
              type="button"
              :class="{ active: deckScope === 'all' }"
              @click="deckScope = 'all'"
            >
              📚 全部 42 考点
            </button>
            <button
              type="button"
              :class="{ active: deckScope === 'unmastered' }"
              @click="deckScope = 'unmastered'"
            >
              📐 仅未掌握
            </button>
            <button
              type="button"
              :class="{ active: deckScope === 'weak' }"
              @click="deckScope = 'weak'"
            >
              ⚠️ 错题与待强化
            </button>
          </div>

          <div class="review-right-controls">
            <select
              v-model="selectedChapter"
              class="review-ch-select"
              aria-label="按章节筛选复习范围"
            >
              <option value="all">全部 7 章</option>
              <option v-for="(label, ch) in CHAPTER_NAMES" :key="ch" :value="Number(ch)">
                {{ label }}
              </option>
            </select>

            <button
              v-if="statsSummary.mastered + statsSummary.needWork > 0"
              type="button"
              class="review-reset-link"
              @click="resetAllReviewProgress"
            >
              重置闪卡进度
            </button>
          </div>
        </div>
      </template>
    </header>

    <!-- ==================== 模式 0 主舞台：随机抽题区 ==================== -->
    <div v-if="subMode === 'random'" class="rd-stage-wrap">
      <!-- 未抽题时的虚线提示框（高度还原参考图） -->
      <div v-if="!drawnItem" class="rd-empty-box">
        <p v-if="activeRandomPool.length > 0">
          还没有抽题。选择筛选条件后点击「随机抽一题」开始复习。
        </p>
        <div v-else class="rd-pool-exhausted">
          <p>当前筛选条件下的题目已全部标记为「会」！🎉</p>
          <div class="rd-exhausted-actions">
            <button type="button" class="review-secondary-btn" @click="rdOnlyUnmastered = false">
              取消「只看未掌握」继续抽题
            </button>
            <button
              type="button"
              class="review-secondary-btn"
              @click="rdChapter = 'all'; rdType = 'all'; rdMinDifficulty = 1"
            >
              重置全部筛选条件
            </button>
          </div>
        </div>
      </div>

      <!-- 已抽中题目卡片 -->
      <article v-else class="rd-question-card">
        <div class="rd-card-head">
          <div class="rd-card-tags">
            <span class="fc-id-pill">{{ drawnItem.conceptId }}</span>
            <span class="rd-type-tag" :class="drawnItem.type">{{ drawnItem.typeLabel }}</span>
            <span class="rd-diff-tag">难度 {{ drawnItem.difficulty }} · {{ drawnItem.difficultyLabel }}</span>
            <span class="fc-ch-pill">{{ CHAPTER_NAMES[drawnItem.chapter] }}</span>
          </div>

          <div class="rd-head-right">
            <button
              type="button"
              class="rd-timer-btn"
              :class="{ running: oralRunning, done: oralSeconds === 0 }"
              title="30 秒口述倒计时（点击暂停或重新计时）"
              @click="toggleOralTimer"
            >
              <span>⏱</span>
              <span>{{ oralSeconds === 0 ? '30s 时间到 · 重计' : `口述倒计时 ${oralSeconds}s` }}</span>
            </button>
            <span class="rd-mark-badge" :class="randomMarks[drawnItem.id] || 'unmarked'">
              {{ randomMarkLabel(randomMarks[drawnItem.id]) }}
            </span>
          </div>
        </div>

        <div class="rd-card-body">
          <h2 class="rd-q-title">{{ drawnItem.title }}</h2>
          <p class="rd-q-prompt">{{ drawnItem.prompt }}</p>

          <div v-if="drawnItem.formula" class="rd-q-formula">
            <MathFormula :expr="drawnItem.formula" display />
          </div>

          <!-- 理解选择题：支持直接点选或直接口述 -->
          <div v-if="drawnItem.options && drawnItem.options.length" class="rd-options-list">
            <button
              v-for="opt in drawnItem.options"
              :key="opt.key"
              type="button"
              class="rd-opt-btn"
              :class="{
                selected: rdSelectedOption === opt.key,
                correct: rdRevealed && opt.key === drawnItem.correctOption,
                wrong: rdRevealed && rdSelectedOption === opt.key && opt.key !== drawnItem.correctOption,
              }"
              @click="rdSelectedOption = opt.key"
            >
              <b>{{ opt.key }}</b>
              <span>{{ opt.text }}</span>
            </button>
          </div>

          <!-- 手写代码题：题目代码框架 + 预期输出 + 可选手写草稿区 -->
          <div v-if="drawnItem.type === 'coding'" class="rd-coding-box">
            <div v-if="drawnItem.expectedOutput" class="rd-expected-line">
              <strong>预期输出：</strong>{{ drawnItem.expectedOutput }}
            </div>
            <pre v-if="drawnItem.starterCode" class="rd-code-pre"><code>{{ drawnItem.starterCode }}</code></pre>
            <div class="rd-coding-tools">
              <button
                type="button"
                class="fc-mini-btn"
                @click="rdShowScratchpad = !rdShowScratchpad"
              >
                {{ rdShowScratchpad ? '收起手写草稿' : '✏️ 打开手写代码草稿区' }}
              </button>
            </div>
            <textarea
              v-if="rdShowScratchpad"
              v-model="rdScratchCode"
              class="rd-scratch-textarea"
              rows="8"
              spellcheck="false"
              placeholder="在这里先试着手写关键 PyTorch 实现，再点开标准代码对照…"
            ></textarea>
          </div>

          <!-- 可选思路提示 -->
          <div v-if="rdShowHint && drawnItem.hint" class="fc-hint-box">
            <strong>💡 思路提示：</strong>{{ drawnItem.hint }}
          </div>

          <!-- 点开对照答案按钮 -->
          <div v-if="!rdRevealed" class="rd-reveal-bar">
            <button
              v-if="drawnItem.hint && !rdShowHint"
              type="button"
              class="review-secondary-btn"
              @click="rdShowHint = true"
            >
              💡 看一眼提示
            </button>
            <button type="button" class="rd-reveal-btn" @click="revealRandomAnswer">
              👁 点开对照答案（Space）
            </button>
          </div>

          <!-- 展开后的标准答案与解析区 -->
          <div v-else class="rd-answer-panel">
            <div class="rd-answer-head">
              <strong>参考答案与解析对照</strong>
              <div class="fc-tutor-shortcuts">
                <button
                  type="button"
                  class="fc-mini-btn"
                  @click="openCopilot({ skill: 'explain', conceptId: drawnItem.conceptId })"
                >
                  🐼 团子精讲
                </button>
                <button
                  type="button"
                  class="fc-mini-btn"
                  @click="openCopilot({ skill: 'feynman', conceptId: drawnItem.conceptId })"
                >
                  🗣️ 费曼反讲
                </button>
                <RouterLink :to="`/learn/${drawnItem.conceptId}`" class="fc-mini-btn link">
                  去讲义 →
                </RouterLink>
              </div>
            </div>

            <p class="rd-answer-summary">{{ drawnItem.answerSummary }}</p>

            <div v-if="drawnItem.answerFormulas?.length" class="rd-answer-formulas">
              <div v-for="(f, idx) in drawnItem.answerFormulas" :key="idx" class="fc-formula-item">
                <div class="fc-formula-name">{{ f.title }}</div>
                <div class="fc-formula-render">
                  <MathFormula :expr="f.latex" display />
                </div>
                <small>{{ f.note }}</small>
              </div>
            </div>

            <div v-if="drawnItem.solutionCode" class="rd-solution-code">
              <span class="rd-sub-kicker">参考 PyTorch 实现</span>
              <pre class="rd-code-pre solution"><code>{{ drawnItem.solutionCode }}</code></pre>
            </div>

            <ul v-if="drawnItem.answerBullets?.length" class="fc-bullet-list">
              <li v-for="(b, idx) in drawnItem.answerBullets" :key="idx">{{ b }}</li>
            </ul>

            <div v-if="drawnItem.answerPitfalls?.length" class="rd-pitfall-box">
              <strong>⚠️ 高频避坑：</strong>
              <ul>
                <li v-for="(pf, idx) in drawnItem.answerPitfalls" :key="idx">{{ pf }}</li>
              </ul>
            </div>

            <!-- 「会 / 模糊 / 不会」标记条 -->
            <div class="rd-mark-bar">
              <div class="rd-mark-actions">
                <button
                  type="button"
                  class="rd-mark-btn know"
                  :class="{ active: randomMarks[drawnItem.id] === 'know' }"
                  @click="markDrawnItem('know')"
                >
                  1 · ✅ 会
                </button>
                <button
                  type="button"
                  class="rd-mark-btn fuzzy"
                  :class="{ active: randomMarks[drawnItem.id] === 'fuzzy' }"
                  @click="markDrawnItem('fuzzy')"
                >
                  2 · 🤔 模糊
                </button>
                <button
                  type="button"
                  class="rd-mark-btn unknown"
                  :class="{ active: randomMarks[drawnItem.id] === 'unknown' }"
                  @click="markDrawnItem('unknown')"
                >
                  3 · ❌ 不会
                </button>
              </div>

              <div class="rd-mark-right">
                <label class="rd-check-label small">
                  <input v-model="rdAutoNextOnMark" type="checkbox" />
                  <span>标记后自动抽下一题</span>
                </label>
                <button type="button" class="review-secondary-btn compact" @click="drawRandomQuestion">
                  🎲 换一题 (N)
                </button>
              </div>
            </div>
          </div>
        </div>
      </article>
    </div>

    <!-- 空卡组状态（仅闪卡 / 遮罩模式） -->
    <div v-else-if="filteredDeck.length === 0" class="review-empty-card">
      <h3>当前筛选条件下没有待复习卡片</h3>
      <p v-if="deckScope === 'weak'">
        太棒了！你当前暂无错题或待强化卡片，可以切换到「薄弱优先」或「全部 42 考点」进行系统巩固。
      </p>
      <p v-else>该章节下的所有考点都已经标记为彻底掌握！</p>
      <div class="review-empty-actions">
        <button type="button" class="review-primary-btn" @click="deckScope = 'all'; selectedChapter = 'all'">
          切换到全部 42 考点
        </button>
      </div>
    </div>

    <!-- ==================== 模式 1：主动回忆闪卡 ==================== -->
    <div v-else-if="subMode === 'flashcard'" class="review-flashcard-stage">
      <div class="review-progress-row">
        <div class="review-progress-meta">
          <strong>
            {{ sessionCompleted ? '本轮完成' : `第 ${queueIndex + 1} / ${sessionQueue.length} 张` }}
          </strong>
          <span v-if="lastActionToast" class="review-toast-chip">{{ lastActionToast }}</span>
        </div>
        <div class="review-kbd-hints">
          <span><kbd>Space</kbd> 翻面</span>
          <span><kbd>1</kbd> 忘了</span>
          <span><kbd>2</kbd> 模糊</span>
          <span><kbd>3</kbd> 已掌握</span>
          <span><kbd>←</kbd><kbd>→</kbd> 切换</span>
        </div>
      </div>

      <div class="review-progress-track">
        <div class="review-progress-fill" :style="{ width: `${queueProgressPct}%` }"></div>
      </div>

      <div v-if="sessionCompleted" class="review-complete-card">
        <span class="review-complete-badge">🎉 本轮主动回忆已完成</span>
        <h2>共完成 {{ sessionDoneCount }} 次卡片检验</h2>
        <p>
          当前全站总体掌握率已达 <strong>{{ statsSummary.pct }}%</strong>（已掌握 {{ statsSummary.mastered }} / {{ statsSummary.total }}）。
          建议把剩余待强化卡片再刷一遍，或切回「随机抽题」进行混合突击检验。
        </p>
        <div class="review-complete-actions">
          <button type="button" class="review-primary-btn" @click="rebuildSessionQueue">
            再来一轮当前卡组
          </button>
          <button
            type="button"
            class="review-secondary-btn"
            @click="deckScope = 'unmastered'; rebuildSessionQueue()"
          >
            专攻未掌握卡片
          </button>
          <button type="button" class="review-secondary-btn" @click="subMode = 'random'">
            🎲 切回随机抽题
          </button>
        </div>
      </div>

      <article v-else-if="currentCard" class="flashcard-shell" :class="{ flipped: isFlipped }">
        <div class="flashcard-top-meta">
          <div class="flashcard-badges">
            <span class="fc-id-pill">{{ currentCard.id }}</span>
            <span class="fc-ch-pill">{{ CHAPTER_NAMES[currentCard.chapter] }}</span>
            <span
              v-if="weakReasonMap[currentCard.id]"
              class="fc-weak-pill"
              :title="weakReasonMap[currentCard.id]"
            >
              ⚠️ 历史薄弱 · {{ weakReasonMap[currentCard.id] }}
            </span>
          </div>
          <span class="fc-status-pill" :class="currentCardState?.status || 'new'">
            {{ statusLabel(currentCardState?.status) }}
          </span>
        </div>

        <div v-if="!isFlipped" class="flashcard-front">
          <span class="fc-side-kicker">主动回忆 · 请先不看答案思考</span>
          <h2 class="fc-concept-title">{{ currentCard.name }}</h2>
          <p class="fc-recall-prompt">
            试着在脑中用自己的话回答：
            <strong>① 它解决什么核心问题？ ② 最关键的数学公式或维度规则是什么？ ③ 写 PyTorch 代码时有哪些易错坑？</strong>
          </p>

          <div v-if="showHint" class="fc-hint-box">
            <strong>💡 直觉提示：</strong>{{ currentCard.intuition }}
          </div>

          <div class="fc-front-actions">
            <button
              v-if="!showHint"
              type="button"
              class="review-secondary-btn"
              @click="showHint = true"
            >
              💡 给我一点直觉提示
            </button>
            <button type="button" class="review-primary-btn big" @click="isFlipped = true">
              翻面核对标准解析（Space）
            </button>
          </div>
        </div>

        <div v-else class="flashcard-back">
          <div class="fc-back-head">
            <div>
              <span class="fc-side-kicker">标准解析与公式核对</span>
              <h2 class="fc-concept-title small">{{ currentCard.id }} · {{ currentCard.name }}</h2>
            </div>
            <div class="fc-tutor-shortcuts">
              <button
                type="button"
                class="fc-mini-btn"
                @click="openCopilot({ skill: 'explain', conceptId: currentCard.id })"
              >
                🐼 团子精讲
              </button>
              <button
                type="button"
                class="fc-mini-btn"
                @click="openCopilot({ skill: 'feynman', conceptId: currentCard.id })"
              >
                🗣️ 费曼反讲
              </button>
              <RouterLink :to="`/learn/${currentCard.id}`" class="fc-mini-btn link">
                完整讲义 →
              </RouterLink>
            </div>
          </div>

          <div class="fc-answer-grid">
            <div class="fc-section-box">
              <h4>一句话直觉与核心定义</h4>
              <p>{{ currentCard.summary }}</p>
              <p class="fc-intuition-sub">{{ currentCard.intuition }}</p>
            </div>

            <div v-if="currentCard.formulas.length" class="fc-section-box formulas">
              <h4>核心公式（{{ currentCard.formulas.length }}）</h4>
              <div
                v-for="(f, idx) in currentCard.formulas"
                :key="idx"
                class="fc-formula-item"
              >
                <div class="fc-formula-name">{{ f.title }}</div>
                <div class="fc-formula-render">
                  <MathFormula :expr="f.latex" display />
                </div>
                <small>{{ f.note }}</small>
              </div>
            </div>

            <div class="fc-section-box">
              <h4>必须记住的关键要点</h4>
              <ul class="fc-bullet-list">
                <li v-for="(kp, idx) in currentCard.keyPoints" :key="idx">{{ kp }}</li>
              </ul>
            </div>

            <div v-if="currentCard.pitfalls.length" class="fc-section-box pitfalls">
              <h4>⚠️ 高频易错与避坑</h4>
              <ul class="fc-bullet-list">
                <li v-for="(pf, idx) in currentCard.pitfalls" :key="idx">{{ pf }}</li>
              </ul>
            </div>
          </div>

          <div class="fc-grade-bar">
            <span class="fc-grade-label">刚才回忆得怎么样？</span>
            <div class="fc-grade-buttons">
              <button type="button" class="grade-btn again" @click="gradeCurrentCard('again')">
                <strong>1 · 😵 没想起来</strong>
                <small>3 张后再次重测</small>
              </button>
              <button type="button" class="grade-btn fuzzy" @click="gradeCurrentCard('fuzzy')">
                <strong>2 · 🤔 有点模糊</strong>
                <small>列入待强化清单</small>
              </button>
              <button type="button" class="grade-btn mastered" @click="gradeCurrentCard('mastered')">
                <strong>3 · ✅ 彻底掌握</strong>
                <small>标记已掌握</small>
              </button>
            </div>
          </div>
        </div>

        <footer class="flashcard-nav-foot">
          <button
            type="button"
            class="fc-nav-btn"
            :disabled="queueIndex === 0"
            @click="stepCard(-1)"
          >
            ← 上一张
          </button>
          <button type="button" class="fc-flip-link" @click="isFlipped = !isFlipped">
            {{ isFlipped ? '翻回题目正面' : '直接查看答案' }}
          </button>
          <button
            type="button"
            class="fc-nav-btn"
            :disabled="queueIndex + 1 >= sessionQueue.length"
            @click="stepCard(1)"
          >
            下一张 →
          </button>
        </footer>
      </article>
    </div>

    <!-- ==================== 模式 2：遮罩速刷清单 ==================== -->
    <div v-else class="review-cloze-stage">
      <div class="cloze-toolbar">
        <span>共 {{ filteredDeck.length }} 个复习条目 · 点击遮罩区快速自测公式与要点</span>
        <button type="button" class="review-secondary-btn" @click="toggleClozeAll">
          {{ clozeAllOpen ? '🙈 全部重新遮罩' : '👁 全部展开核对' }}
        </button>
      </div>

      <div class="cloze-list">
        <article v-for="lec in filteredDeck" :key="lec.id" class="cloze-item-card">
          <div class="cloze-item-head">
            <div class="cloze-item-title">
              <span class="fc-id-pill">{{ lec.id }}</span>
              <h3>{{ lec.name }}</h3>
              <span class="cloze-ch-tag">{{ CHAPTER_NAMES[lec.chapter] }}</span>
              <span v-if="weakReasonMap[lec.id]" class="fc-weak-pill">⚠️ 薄弱</span>
            </div>

            <div class="cloze-item-actions">
              <button
                type="button"
                class="cloze-mark-btn"
                :class="{ active: reviewMap[lec.id]?.status === 'fuzzy' || reviewMap[lec.id]?.status === 'again' }"
                @click="setCardGrade(lec.id, 'fuzzy')"
              >
                待强化
              </button>
              <button
                type="button"
                class="cloze-mark-btn ok"
                :class="{ active: reviewMap[lec.id]?.status === 'mastered' }"
                @click="setCardGrade(lec.id, 'mastered')"
              >
                ✓ 已掌握
              </button>
              <button
                type="button"
                class="fc-mini-btn"
                @click="openCopilot({ skill: 'explain', conceptId: lec.id })"
              >
                问团子
              </button>
              <RouterLink :to="`/learn/${lec.id}`" class="fc-mini-btn link">
                讲义 →
              </RouterLink>
            </div>
          </div>

          <div
            v-if="!clozeAllOpen && !clozeRevealed[lec.id]"
            class="cloze-veil"
            role="button"
            tabindex="0"
            @click="toggleClozeCard(lec.id)"
            @keydown.enter.prevent="toggleClozeCard(lec.id)"
          >
            <span>先在脑中默念「{{ lec.name }}」的核心公式与 1 条避坑点，再点击揭晓答案</span>
          </div>

          <div v-else class="cloze-revealed-body">
            <p class="cloze-summary">{{ lec.summary }}</p>
            <div v-if="lec.formulas.length" class="cloze-formulas-row">
              <div v-for="(f, idx) in lec.formulas" :key="idx" class="cloze-formula-chip">
                <small>{{ f.title }}</small>
                <MathFormula :expr="f.latex" />
              </div>
            </div>
            <div class="cloze-pitfall-line" v-if="lec.pitfalls[0]">
              <strong>避坑：</strong>{{ lec.pitfalls[0] }}
            </div>
            <button
              v-if="!clozeAllOpen"
              type="button"
              class="cloze-hide-btn"
              @click="toggleClozeCard(lec.id)"
            >
              收起遮罩
            </button>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>
