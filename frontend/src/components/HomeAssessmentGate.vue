<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import MathFormula from './MathFormula.vue'
import { parseApiError, saveProfile } from '../api/client'
import { useAuth } from '../composables/useAuth'
import { useLearnerPortrait } from '../composables/useLearnerPortrait'
import type { OnboardingAnswerRecord } from '../composables/useLearnerPortrait'
import { DIMENSION_META } from '../data/assessmentBank'
import type { PortraitDimension } from '../data/assessmentBank'
import { CHAPTER_NAMES } from '../types/api'
import type { GraphNode, GraphResponse, HomeResponse, ProfileInput } from '../types/api'
import {
  DEFAULT_SELF_RATINGS,
  SELF_RATING_META,
  planAdaptiveAssessment,
} from '../utils/adaptivePaperPlanner'
import type { AdaptivePaperPlan, SelfRatingLevel, SelfRatingMap } from '../utils/adaptivePaperPlanner'

const props = defineProps<{
  home: HomeResponse | null
  graph: GraphResponse | null
}>()

const emit = defineEmits<{
  profileSaved: []
}>()

const { currentUser } = useAuth()
const { isCompleted, summary, savePortrait, resetPortrait } = useLearnerPortrait()

const GUEST_PROFILE_PREFIX = 'deeptutor.guest_profile.v1'
const SELF_RATING_PREFIX = 'deeptutor.self_ratings.v1'
const SELF_DONE_PREFIX = 'deeptutor.self_ratings_done.v1'

const DIMENSION_ORDER: PortraitDimension[] = ['math', 'tensor', 'optim', 'backprop', 'vision']
const RATING_LEVELS: SelfRatingLevel[] = ['beginner', 'familiar', 'proficient']

function loadGuestProfile(userId?: string): ProfileInput | null {
  if (!userId || !userId.startsWith('guest_')) return null
  try {
    const raw = sessionStorage.getItem(`${GUEST_PROFILE_PREFIX}:${userId}`)
    if (!raw) return null
    return JSON.parse(raw) as ProfileInput
  } catch {
    return null
  }
}

function loadSelfDone(userId?: string, isGuest?: boolean): boolean {
  if (!userId) return false
  try {
    const store = isGuest ? sessionStorage : localStorage
    return store.getItem(`${SELF_DONE_PREFIX}:${userId}`) === '1'
  } catch {
    return false
  }
}

function persistSelfDone(done: boolean) {
  const uid = currentUser.value?.userId
  if (!uid) return
  try {
    const store = currentUser.value?.isGuest ? sessionStorage : localStorage
    if (done) store.setItem(`${SELF_DONE_PREFIX}:${uid}`, '1')
    else store.removeItem(`${SELF_DONE_PREFIX}:${uid}`)
  } catch {
    // ignore storage errors
  }
}

function loadSelfRatings(userId?: string, isGuest?: boolean): SelfRatingMap {
  if (!userId) return { ...DEFAULT_SELF_RATINGS }
  try {
    const store = isGuest ? sessionStorage : localStorage
    const raw = store.getItem(`${SELF_RATING_PREFIX}:${userId}`)
    if (!raw) return { ...DEFAULT_SELF_RATINGS }
    const parsed = JSON.parse(raw) as Partial<SelfRatingMap>
    return {
      math: parsed.math ?? DEFAULT_SELF_RATINGS.math,
      tensor: parsed.tensor ?? DEFAULT_SELF_RATINGS.tensor,
      optim: parsed.optim ?? DEFAULT_SELF_RATINGS.optim,
      backprop: parsed.backprop ?? DEFAULT_SELF_RATINGS.backprop,
      vision: parsed.vision ?? DEFAULT_SELF_RATINGS.vision,
    }
  } catch {
    return { ...DEFAULT_SELF_RATINGS }
  }
}

function persistSelfRatings(map: SelfRatingMap) {
  const uid = currentUser.value?.userId
  if (!uid) return
  try {
    const store = currentUser.value?.isGuest ? sessionStorage : localStorage
    store.setItem(`${SELF_RATING_PREFIX}:${uid}`, JSON.stringify(map))
  } catch {
    // ignore storage errors
  }
}

const guestProfile = ref<ProfileInput | null>(loadGuestProfile(currentUser.value?.userId))

// Step 1: 学习目标与时间预算
const formGoal = ref('K30')
const formDays = ref(7)
const formMinutes = ref(60)
const savingProfile = ref(false)
const profileError = ref('')
const editingProfile = ref(false)

// Step 2: 五维基础自评
const selfRatings = ref<SelfRatingMap>(loadSelfRatings(currentUser.value?.userId, currentUser.value?.isGuest))
const selfAssessmentDone = ref<boolean>(loadSelfDone(currentUser.value?.userId, currentUser.value?.isGuest))
const editingSelfAssessment = ref(false)

// Step 3: 自适应动态组卷与摸底考核状态
const planSeed = ref(0)
const lockedPlan = ref<AdaptivePaperPlan | null>(null)
const quizStarted = ref(false)
const currentIdx = ref(0)
const currentChoice = ref<string | null>(null)
const answeredCurrent = ref(false)
const draftRecords = ref<OnboardingAnswerRecord[]>([])

// 体验学习者仅使用本次临时会话的目标设定；正式注册账号复用已持久化档案
const activeProfile = computed<ProfileInput | null>(() =>
  currentUser.value?.isGuest ? guestProfile.value : props.home?.profile ?? null,
)
const hasProfile = computed(() => Boolean(activeProfile.value))
const hasSelfAssessment = computed(() => selfAssessmentDone.value || isCompleted.value)

watch(
  () => currentUser.value?.userId,
  (uid) => {
    guestProfile.value = loadGuestProfile(uid)
    selfRatings.value = loadSelfRatings(uid, currentUser.value?.isGuest)
    selfAssessmentDone.value = loadSelfDone(uid, currentUser.value?.isGuest)
    editingProfile.value = false
    editingSelfAssessment.value = false
    quizStarted.value = false
    lockedPlan.value = null
    currentIdx.value = 0
    currentChoice.value = null
    answeredCurrent.value = false
    draftRecords.value = []
    planSeed.value = 0
    if (currentUser.value?.isGuest && !guestProfile.value) {
      formGoal.value = 'K30'
      formDays.value = 7
      formMinutes.value = 60
    }
  },
)

watch(
  activeProfile,
  (profile) => {
    if (profile) {
      formGoal.value = profile.goal
      formDays.value = profile.days
      formMinutes.value = profile.minutes
    }
  },
  { immediate: true },
)

const chapterGroups = computed(() => {
  const map = new Map<number, GraphNode[]>()
  for (const n of props.graph?.nodes ?? []) {
    const list = map.get(n.chapter) ?? []
    list.push(n)
    map.set(n.chapter, list)
  }
  return Array.from(map.entries()).sort((a, b) => a[0] - b[0])
})

const currentStep = computed<1 | 2 | 3 | 4>(() => {
  if (!hasProfile.value || editingProfile.value) return 1
  if (!hasSelfAssessment.value || editingSelfAssessment.value) return 2
  if (!isCompleted.value) return 3
  return 4
})

/** 实时根据目标考点与五维自评规划的自适应摸底卷预览 */
const previewPlan = computed<AdaptivePaperPlan>(() => {
  const goal = (editingProfile.value || !hasProfile.value ? formGoal.value : activeProfile.value?.goal) || 'K30'
  return planAdaptiveAssessment(goal, selfRatings.value, planSeed.value)
})

const activeQuestions = computed(() => lockedPlan.value?.questions ?? previewPlan.value.questions)
const currentQuestion = computed(() => activeQuestions.value[currentIdx.value] ?? null)

const currentRecord = computed(() => {
  if (!answeredCurrent.value || !currentQuestion.value) return null
  return draftRecords.value.find((r) => r.qid === currentQuestion.value!.id) ?? null
})

// 五维双曲线雷达图几何计算（虚线：自评预期；实线：动态摸底实测）
const radarGeometry = computed(() => {
  const dims = summary.value.dimensions
  const cx = 136
  const cy = 124
  const maxR = 82
  const count = dims.length

  const pointAt = (index: number, ratio: number) => {
    const angle = (-Math.PI / 2) + (index * 2 * Math.PI) / count
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    }
  }

  const rings = [0.33, 0.66, 1].map((r) =>
    dims.map((_, idx) => {
      const p = pointAt(idx, r)
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
    }).join(' '),
  )

  const axes = dims.map((dim, idx) => {
    const edge = pointAt(idx, 1)
    const labelPos = pointAt(idx, 1.24)
    return { dim, edge, labelPos }
  })

  const dataPoints = dims.map((dim, idx) => {
    const ratio = dim.score === null ? 0.16 : Math.max(0.18, dim.score / 100)
    return { dim, ...pointAt(idx, ratio) }
  })

  const selfPoints = dims.map((dim, idx) => {
    const ratio = dim.selfScore === null ? 0.2 : Math.max(0.18, dim.selfScore / 100)
    return { dim, ...pointAt(idx, ratio) }
  })

  const polygon = dataPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const selfPolygon = selfPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  return { cx, cy, rings, axes, dataPoints, selfPoints, polygon, selfPolygon }
})

function setDimRating(dim: PortraitDimension, level: SelfRatingLevel) {
  selfRatings.value = { ...selfRatings.value, [dim]: level }
  persistSelfRatings(selfRatings.value)
}

function applyRatingPreset(preset: 'newbie' | 'balanced' | 'veteran') {
  if (preset === 'newbie') {
    selfRatings.value = { math: 'beginner', tensor: 'beginner', optim: 'beginner', backprop: 'beginner', vision: 'beginner' }
  } else if (preset === 'balanced') {
    selfRatings.value = { math: 'familiar', tensor: 'familiar', optim: 'familiar', backprop: 'beginner', vision: 'beginner' }
  } else {
    selfRatings.value = { math: 'proficient', tensor: 'proficient', optim: 'familiar', backprop: 'proficient', vision: 'familiar' }
  }
  persistSelfRatings(selfRatings.value)
}

function shuffleAdaptivePlan() {
  planSeed.value += 1
}

async function handleSaveProfile() {
  if (savingProfile.value) return
  savingProfile.value = true
  profileError.value = ''
  const payload: ProfileInput = {
    goal: formGoal.value.trim() || 'K30',
    days: Math.max(1, Math.round(formDays.value)),
    minutes: Math.max(10, Math.round(formMinutes.value)),
  }
  try {
    await saveProfile(payload)
    if (currentUser.value?.isGuest) {
      guestProfile.value = payload
      try {
        sessionStorage.setItem(`${GUEST_PROFILE_PREFIX}:${currentUser.value.userId}`, JSON.stringify(payload))
      } catch {
        // ignore storage errors
      }
    }
    editingProfile.value = false
    emit('profileSaved')
  } catch (err) {
    const parsed = parseApiError(err)
    profileError.value = `${parsed.code}：${parsed.message}`
  } finally {
    savingProfile.value = false
  }
}

function confirmSelfAssessment() {
  persistSelfRatings(selfRatings.value)
  selfAssessmentDone.value = true
  persistSelfDone(true)
  editingSelfAssessment.value = false
  lockedPlan.value = null
  quizStarted.value = false
}

function startQuiz() {
  lockedPlan.value = previewPlan.value
  quizStarted.value = true
  currentIdx.value = 0
  currentChoice.value = null
  answeredCurrent.value = false
  draftRecords.value = []
}

function submitChoice(choice: string | null) {
  const q = currentQuestion.value
  if (!q || answeredCurrent.value) return
  currentChoice.value = choice
  answeredCurrent.value = true
  const correct = choice === null ? null : choice === q.answer
  const cause = choice !== null && correct === false ? (q.causes[choice] || '概念理解偏差') : ''
  draftRecords.value = [
    ...draftRecords.value.filter((r) => r.qid !== q.id),
    {
      qid: q.id,
      concept: q.concept,
      conceptName: q.conceptName,
      dimension: q.dimension,
      difficulty: q.difficulty,
      prompt: q.prompt,
      choice,
      correct,
      cause,
    },
  ]
}

function goNextQuestion() {
  if (currentIdx.value + 1 < activeQuestions.value.length) {
    currentIdx.value += 1
    currentChoice.value = null
    answeredCurrent.value = false
  } else {
    const plan = lockedPlan.value ?? previewPlan.value
    const goal = activeProfile.value?.goal || formGoal.value || 'K30'
    savePortrait(goal, draftRecords.value, {
      selfRatings: plan.selfRatings,
      planSummary: plan.strategySummary,
    })
    quizStarted.value = false
    lockedPlan.value = null
  }
}

function retakeAssessment() {
  resetPortrait()
  editingProfile.value = false
  editingSelfAssessment.value = true
  selfAssessmentDone.value = false
  persistSelfDone(false)
  quizStarted.value = false
  lockedPlan.value = null
}

function calibrationLabel(status: string): string {
  if (status === 'overconfident') return '高估预警'
  if (status === 'underconfident') return '低估潜力'
  if (status === 'aligned') return '认知吻合'
  return '待测'
}
</script>

<template>
  <section class="surface-card onboarding-gate" aria-label="五维自评与自适应摸底画像流程">
    <!-- 顶部四步进度条 -->
    <div class="gate-stepper four-steps" role="list" aria-label="学习引导步骤">
      <div class="gate-step" :class="{ done: hasProfile && currentStep > 1, active: currentStep === 1 }" role="listitem">
        <span class="gate-step-num">{{ hasProfile && currentStep > 1 ? '✓' : '1' }}</span>
        <div>
          <strong>设定学习目标</strong>
          <small>{{ hasProfile ? `目标 ${activeProfile?.goal} · ${activeProfile?.minutes}分/日` : '选目标考点与每日时间' }}</small>
        </div>
      </div>
      <div class="gate-step-line" :class="{ filled: hasProfile && currentStep > 1 }"></div>
      <div class="gate-step" :class="{ done: hasSelfAssessment && currentStep > 2, active: currentStep === 2 }" role="listitem">
        <span class="gate-step-num">{{ hasSelfAssessment && currentStep > 2 ? '✓' : '2' }}</span>
        <div>
          <strong>五维基础自评</strong>
          <small>{{ hasSelfAssessment ? '已完成自评并规划卷面' : '自评 5 大维度基础水平' }}</small>
        </div>
      </div>
      <div class="gate-step-line" :class="{ filled: hasSelfAssessment && currentStep > 2 }"></div>
      <div class="gate-step" :class="{ done: isCompleted && currentStep > 3, active: currentStep === 3 }" role="listitem">
        <span class="gate-step-num">{{ isCompleted && currentStep > 3 ? '✓' : '3' }}</span>
        <div>
          <strong>自适应动态摸底</strong>
          <small>{{ isCompleted ? `已完成 ${summary.total} 题定制评测` : '按自评抽选专属摸底题' }}</small>
        </div>
      </div>
      <div class="gate-step-line" :class="{ filled: isCompleted && currentStep > 3 }"></div>
      <div class="gate-step" :class="{ done: isCompleted && currentStep === 4, active: currentStep === 4 }" role="listitem">
        <span class="gate-step-num">4</span>
        <div>
          <strong>双曲线校准画像</strong>
          <small>{{ isCompleted ? summary.archetype : '对比自评与实测，解锁路径' }}</small>
        </div>
      </div>
    </div>

    <!-- Step 1：设定学习目标与预算 -->
    <div v-if="currentStep === 1" class="gate-stage profile-stage">
      <div class="stage-head">
        <div>
          <span class="stage-kicker">STEP 01 · 设定学习目标与时间预算</span>
          <h2>先告诉我你想攻克哪个知识点、每天能投入多少时间</h2>
          <p>保存目标档案后，将进入第 2 步「五维基础自评」，由系统据此量身规划摸底题难度。</p>
        </div>
        <button v-if="hasProfile" type="button" class="secondary-link ghost-btn" @click="editingProfile = false">
          返回当前步骤
        </button>
      </div>

      <div class="studio-grid">
        <label class="studio-field">
          <span>目标知识点（七章 42 考点）</span>
          <select v-model="formGoal" class="studio-select">
            <optgroup v-for="[ch, nodes] in chapterGroups" :key="ch" :label="CHAPTER_NAMES[ch] || `第 ${ch} 章`">
              <option v-for="n in nodes" :key="n.id" :value="n.id">
                {{ n.id }} · {{ n.name }}
              </option>
            </optgroup>
            <option v-if="!chapterGroups.length" value="K30">K30 · 反向传播</option>
          </select>
        </label>

        <div class="studio-field">
          <div class="field-row">
            <span>计划学习天数</span>
            <strong>{{ formDays }} 天</strong>
          </div>
          <input v-model.number="formDays" type="range" min="1" max="30" step="1" class="studio-range" />
          <div class="preset-chips">
            <button v-for="d in [3, 7, 14, 21]" :key="d" type="button" :class="{ active: formDays === d }" @click="formDays = d">
              {{ d }} 天
            </button>
          </div>
        </div>

        <div class="studio-field">
          <div class="field-row">
            <span>每日投入时间</span>
            <strong>{{ formMinutes }} 分钟 / 日</strong>
          </div>
          <input v-model.number="formMinutes" type="range" min="15" max="150" step="5" class="studio-range" />
          <div class="preset-chips">
            <button v-for="m in [30, 45, 60, 90]" :key="m" type="button" :class="{ active: formMinutes === m }" @click="formMinutes = m">
              {{ m }} 分钟
            </button>
          </div>
        </div>
      </div>

      <div class="stage-footer">
        <el-button class="check-button save-profile-btn" type="primary" :loading="savingProfile" @click="handleSaveProfile">
          保存学习目标，进入五维基础自评 →
        </el-button>
        <span v-if="profileError" class="inline-error">{{ profileError }}</span>
      </div>
    </div>

    <!-- Step 2：五维基础自评（独立步骤，实时预览自适应出题策略） -->
    <div v-else-if="currentStep === 2" class="gate-stage self-assess-stage">
      <div class="profile-summary-bar">
        <span>
          当前学习档案：<strong>{{ activeProfile?.goal }}</strong> · {{ activeProfile?.days }} 天 · 每日 {{ activeProfile?.minutes }} 分钟
        </span>
        <button type="button" class="mini-copy-btn" @click="editingProfile = true">← 返回修改目标</button>
      </div>

      <div class="stage-head">
        <div>
          <span class="stage-kicker">STEP 02 · 五维基础自评</span>
          <h2>花 10 秒评估你对五大模块的真实把握程度</h2>
          <p>自评决定摸底卷的难度配比：<strong>零基础</strong>抽基础探测题、<strong>了解概念</strong>抽核心辨析题、<strong>较熟练</strong>抽进阶陷阱题，并在最终画像中与实测曲线对比校准。</p>
        </div>
        <button v-if="hasSelfAssessment && editingSelfAssessment" type="button" class="secondary-link ghost-btn" @click="editingSelfAssessment = false">
          取消修改
        </button>
      </div>

      <div class="self-assess-panel standalone">
        <div class="self-assess-head">
          <div>
            <strong>按维度选择当前掌握程度</strong>
            <small>也可点右侧一键套用典型学习者档位，再微调单项</small>
          </div>
          <div class="self-presets">
            <button type="button" class="mini-copy-btn" @click="applyRatingPreset('newbie')">我是纯新手</button>
            <button type="button" class="mini-copy-btn" @click="applyRatingPreset('balanced')">学过基础</button>
            <button type="button" class="mini-copy-btn" @click="applyRatingPreset('veteran')">老手查漏</button>
          </div>
        </div>

        <div class="self-dim-list">
          <div v-for="dim in DIMENSION_ORDER" :key="dim" class="self-dim-row">
            <div class="self-dim-info">
              <strong>{{ DIMENSION_META[dim].label }}</strong>
              <small>{{ DIMENSION_META[dim].chapters }} · 将抽选「{{ SELF_RATING_META[selfRatings[dim]].probeTag }}」</small>
            </div>
            <div class="self-level-pills" role="radiogroup" :aria-label="`${DIMENSION_META[dim].label} 自评`">
              <button
                v-for="lv in RATING_LEVELS"
                :key="lv"
                type="button"
                class="self-level-btn"
                :class="[`lv-${lv}`, { active: selfRatings[dim] === lv }]"
                @click="setDimRating(dim, lv)"
              >
                {{ SELF_RATING_META[lv].short }}
              </button>
            </div>
          </div>
        </div>

        <div class="adaptive-plan-preview">
          <span class="plan-preview-badge">自适应组卷预览</span>
          <span>{{ previewPlan.strategySummary }}</span>
        </div>
      </div>

      <div class="stage-footer">
        <button type="button" class="primary-cta" @click="confirmSelfAssessment">
          确认五维自评，规划专属摸底卷 →
        </button>
      </div>
    </div>

    <!-- Step 3：自适应动态摸底考核 -->
    <div v-else-if="currentStep === 3" class="gate-stage assessment-stage">
      <div class="profile-summary-bar">
        <span>
          当前学习档案：<strong>{{ activeProfile?.goal }}</strong> · {{ activeProfile?.days }} 天 · 每日 {{ activeProfile?.minutes }} 分钟
        </span>
        <div class="summary-bar-actions">
          <button type="button" class="mini-copy-btn" @click="editingProfile = true">修改目标</button>
          <button type="button" class="mini-copy-btn" @click="editingSelfAssessment = true">调整自评</button>
        </div>
      </div>

      <div v-if="!quizStarted" class="assessment-intro">
        <div class="assessment-intro-copy">
          <span class="stage-kicker">STEP 03 · 自适应动态组卷已就绪</span>
          <h2>已根据你的五维自评，量身编排 {{ previewPlan.questions.length }} 道定制摸底题</h2>
          <p>{{ previewPlan.strategySummary }}。不会的题目可随时点「跳过」，系统将诚实标为未知并校准你的自评偏差。</p>

          <!-- 组卷蓝图清单 -->
          <div class="blueprint-chips">
            <div v-for="spec in previewPlan.specs" :key="spec.dimension" class="blueprint-chip">
              <span class="bp-dim">{{ spec.short }}</span>
              <span class="bp-self">自评 {{ SELF_RATING_META[spec.selfLevel].short }}</span>
              <span class="bp-arrow">→</span>
              <strong class="bp-diff" :class="`d-${spec.targetDifficulty}`">{{ spec.probeTag }}（{{ spec.conceptName }}）</strong>
            </div>
          </div>

          <div class="assessment-actions adaptive-start-row">
            <button type="button" class="primary-cta" @click="startQuiz">
              开始定制摸底考核（共 {{ previewPlan.questions.length }} 题）→
            </button>
            <button type="button" class="secondary-link ghost-btn" @click="shuffleAdaptivePlan">
              ↻ 换一套同策略题
            </button>
          </div>
        </div>

        <div class="locked-next-preview" aria-label="下一步待解锁提示">
          <div class="lock-badge">🔒 下一步待解锁</div>
          <h3>双曲线元认知校准画像</h3>
          <p>完成左侧定制考核后，将在五维雷达图上叠画「自评预期」与「实测能力」两条曲线，精准识别高估盲区与潜力优势。</p>
        </div>
      </div>

      <!-- 答题进行中 -->
      <div v-else-if="currentQuestion" class="assessment-runner">
        <div class="runner-top">
          <div class="runner-meta">
            <el-tag type="warning" effect="light">第 {{ currentIdx + 1 }} / {{ activeQuestions.length }} 题</el-tag>
            <el-tag type="info" effect="light">{{ currentQuestion.concept }} · {{ currentQuestion.conceptName }}</el-tag>
            <span class="difficulty-pill">{{ currentQuestion.difficulty }}</span>
            <span class="adaptive-reason-pill">{{ currentQuestion.selectionReason }}</span>
          </div>
          <div class="runner-progress-track">
            <div class="runner-progress-fill" :style="{ width: `${((currentIdx + 1) / activeQuestions.length) * 100}%` }"></div>
          </div>
        </div>

        <h3 class="runner-prompt">{{ currentQuestion.prompt }}</h3>

        <div v-if="currentQuestion.formula" class="runner-formula-box">
          <MathFormula :expr="currentQuestion.formula" display />
        </div>

        <div class="runner-options">
          <button
            v-for="opt in currentQuestion.options"
            :key="opt.key"
            type="button"
            class="runner-option"
            :class="{
              selected: currentChoice === opt.key,
              correct: answeredCurrent && opt.key === currentQuestion.answer,
              wrong: answeredCurrent && currentChoice === opt.key && opt.key !== currentQuestion.answer,
            }"
            :disabled="answeredCurrent"
            @click="submitChoice(opt.key)"
          >
            <span class="opt-key">{{ opt.key }}</span>
            <span class="opt-text">{{ opt.text }}</span>
          </button>
        </div>

        <div v-if="!answeredCurrent" class="runner-skip-bar">
          <button type="button" class="secondary-link ghost-btn" @click="submitChoice(null)">
            不太确定，跳过此题（记为未知、不计错）
          </button>
        </div>

        <div v-else-if="currentRecord" class="runner-feedback" :class="currentRecord.correct === true ? 'ok' : currentRecord.correct === false ? 'err' : 'skip'">
          <div class="feedback-title">
            <strong>
              {{ currentRecord.correct === true ? '✓ 回答正确！' : currentRecord.correct === false ? '✕ 回答有误（已记录错因）' : '○ 已跳过（本考点标记为未知）' }}
            </strong>
            <span v-if="currentRecord.cause" class="cause-chip">诊断错因：{{ currentRecord.cause }}</span>
          </div>
          <p>{{ currentQuestion.explanation }}</p>
          <button type="button" class="primary-cta compact" @click="goNextQuestion">
            {{ currentIdx + 1 < activeQuestions.length ? '进入下一题 →' : '完成考核，生成双曲线校准画像 →' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Step 3：已生成双曲线校准画像 & 解锁下一步！ -->
    <div v-else class="gate-stage portrait-stage">
      <div class="profile-summary-bar">
        <span>
          当前学习档案：<strong>{{ activeProfile?.goal }}</strong> · {{ activeProfile?.days }} 天 · 每日 {{ activeProfile?.minutes }} 分钟
        </span>
        <div class="summary-bar-actions">
          <button type="button" class="mini-copy-btn" @click="editingProfile = true">调整目标</button>
          <button type="button" class="mini-copy-btn" @click="retakeAssessment">重新自评与摸底</button>
        </div>
      </div>

      <div class="portrait-grid">
        <!-- 左侧：五维双曲线校准雷达图 -->
        <div class="portrait-radar-card">
          <div class="portrait-card-head">
            <span class="stage-kicker">METACOGNITIVE PORTRAIT · 自评 vs 实测双曲线画像</span>
            <el-tag type="success" effect="light">已解锁下一步</el-tag>
          </div>
          <h2>{{ summary.archetype }}</h2>
          <p class="portrait-advice">{{ summary.advice }}</p>
          <p v-if="summary.planSummary" class="portrait-plan-tag">{{ summary.planSummary }}</p>

          <div v-if="summary.hasSelfRatings" class="radar-legend-row">
            <span><i class="r-leg-dot actual"></i> 实测能力（实线）</span>
            <span><i class="r-leg-dot expected"></i> 自评预期（虚线）</span>
          </div>

          <div class="radar-layout">
            <svg viewBox="0 0 272 248" class="radar-svg" role="img" aria-label="五维学习能力双曲线雷达图">
              <polygon
                v-for="(ring, rIdx) in radarGeometry.rings"
                :key="rIdx"
                :points="ring"
                class="radar-ring"
              />
              <line
                v-for="axis in radarGeometry.axes"
                :key="axis.dim.key"
                :x1="radarGeometry.cx"
                :y1="radarGeometry.cy"
                :x2="axis.edge.x"
                :y2="axis.edge.y"
                class="radar-axis"
              />
              <!-- 自评预期曲线（蓝灰虚线） -->
              <polygon
                v-if="summary.hasSelfRatings"
                :points="radarGeometry.selfPolygon"
                class="radar-self-area"
              />
              <!-- 动态摸底实测曲线（鎏金实线） -->
              <polygon :points="radarGeometry.polygon" class="radar-area" />
              <circle
                v-for="pt in radarGeometry.dataPoints"
                :key="`pt-${pt.dim.key}`"
                :cx="pt.x"
                :cy="pt.y"
                r="4.5"
                class="radar-dot"
                :class="{ unknown: pt.dim.score === null }"
              />
              <text
                v-for="axis in radarGeometry.axes"
                :key="`lbl-${axis.dim.key}`"
                :x="axis.labelPos.x"
                :y="axis.labelPos.y"
                text-anchor="middle"
                class="radar-label"
              >
                {{ axis.dim.short }}
              </text>
            </svg>

            <div class="dim-bars">
              <div v-for="dim in summary.dimensions" :key="dim.key" class="dim-bar-item">
                <div class="dim-bar-top">
                  <span>{{ dim.label }}</span>
                  <div class="dim-dual-nums">
                    <small v-if="dim.selfScore !== null" class="self-num">自评 {{ dim.selfScore }}%</small>
                    <strong>{{ dim.score === null ? '未知' : `实测 ${dim.score}%` }}</strong>
                    <span v-if="dim.calibration !== 'unknown'" class="cal-pill" :class="`cal-${dim.calibration}`">
                      {{ calibrationLabel(dim.calibration) }}
                    </span>
                  </div>
                </div>
                <div class="dim-bar-track dual-track">
                  <div
                    v-if="dim.selfScore !== null"
                    class="dim-self-marker"
                    :style="{ left: `${dim.selfScore}%` }"
                    :title="`自评预期 ${dim.selfScore}%`"
                  ></div>
                  <div
                    class="dim-bar-fill"
                    :class="{ unknown: dim.score === null, weak: dim.score !== null && dim.score < 60 }"
                    :style="{ width: dim.score === null ? '14%' : `${Math.max(10, dim.score)}%` }"
                  ></div>
                </div>
              </div>
            </div>
          </div>

          <div class="portrait-stats-strip">
            <div><span>有效作答</span><strong>{{ summary.answeredCount }} / {{ summary.total }} 题</strong></div>
            <div><span>答对题数</span><strong>{{ summary.hitsCount }} 题</strong></div>
            <div><span>跳过（未知）</span><strong>{{ summary.skippedRecords.length }} 题</strong></div>
            <div><span>实测正确率</span><strong>{{ summary.accuracy === null ? '未知' : `${summary.accuracy}%` }}</strong></div>
          </div>
        </div>

        <!-- 右侧：元认知校准洞察 + 定制下一步行动 -->
        <div class="next-step-card">
          <div class="next-step-badge">✓ 已完成元认知校准与路径规划</div>
          <h3>你的下一步学习行动</h3>
          <p class="next-step-reason">{{ summary.nextReason }}</p>

          <!-- 元认知校准洞察 -->
          <div v-if="summary.calibrationInsights.length" class="calibration-box">
            <span class="weak-box-title">自评 vs 实测 · 元认知校准洞察</span>
            <ul>
              <li
                v-for="(ins, idx) in summary.calibrationInsights"
                :key="idx"
                :class="`ins-${ins.status}`"
              >
                <strong>{{ ins.title }}</strong>：{{ ins.detail }}
              </li>
            </ul>
          </div>

          <div v-if="summary.wrongRecords.length" class="weak-box">
            <span class="weak-box-title">重点关注的薄弱点与错因</span>
            <ul>
              <li v-for="w in summary.wrongRecords" :key="w.qid">
                <strong>{{ w.concept }} {{ w.conceptName }}</strong>：{{ w.cause }}
              </li>
            </ul>
          </div>
          <div v-else class="weak-box good">
            <span class="weak-box-title">考核表现亮点</span>
            <p>已作答的定制考题均未暴露概念误区，可直接深入推导与 PyTorch 代码实战！</p>
          </div>

          <div class="next-step-actions">
            <RouterLink :to="`/learn/${summary.nextConcept}`" class="primary-cta full-width">
              第一步：精读 {{ summary.nextConcept }} 讲义与随堂练习 →
            </RouterLink>
            <RouterLink to="/plan" class="secondary-link full-width-link">
              第二步：在交互式知识星图中查看先修依赖
            </RouterLink>
            <RouterLink to="/diagnosis" class="secondary-link full-width-link">
              查看全部 42 知识点能力热力矩阵
            </RouterLink>
          </div>

          <p class="portrait-footnote">
            说明：该画像基于「五维自评 + 自适应动态组卷实测」即时校准生成；后端人工核验正式流水保持独立记录。
          </p>
        </div>
      </div>
    </div>
  </section>
</template>
