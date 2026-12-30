<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import MathFormula from './MathFormula.vue'
import PandaTutor3D from './PandaTutor3D.vue'
import type { TutorMood } from './PandaTutor3D.vue'
import { useAiTutor } from '../composables/useAiTutor'
import type { AiEngineMode, AiSkillTab, ExplainStyle } from '../composables/useAiTutor'
import { useAiVideo } from '../composables/useAiVideo'
import { useLearnerPortrait } from '../composables/useLearnerPortrait'
import { usePracticeTracker } from '../composables/usePracticeTracker'
import { useWorkspaceData } from '../composables/useWorkspaceData'
import { ALL_CONCEPT_LECTURES } from '../data/courseLectures'
import { CHAPTER_NAMES } from '../types/api'
import {
  askAiTutor,
  evaluateFeynmanTeachBack,
  generateConceptWalkthrough,
  generateDiagnoseReport,
} from '../utils/aiTutorEngine'
import type {
  DiagnoseReport,
  FeynmanReview,
  LessonWalkthrough,
} from '../utils/aiTutorEngine'
import {
  createNeuralSpeaker,
  NEURAL_VOICE_OPTIONS,
  selectedNeuralVoice,
  setSelectedNeuralVoice,
} from '../utils/neuralVoicePlayer'
import type { NeuralVoiceId } from '../utils/neuralVoicePlayer'

const route = useRoute()
const workspace = useWorkspaceData()
const { summary: portraitSummary, isCompleted: portraitReady } = useLearnerPortrait()
const { byConcept: practiceByConcept } = usePracticeTracker()
const { openAiVideo } = useAiVideo()
const {
  isOpen,
  activeSkill,
  explainStyle,
  manualConceptId,
  mistakeContext,
  codingContext,
  selectionRequest,
  engineConfig,
  isDeepSeekReady,
  saveEngineConfig,
  closeCopilot,
  toggleCopilot,
  setManualConcept,
  clearDiagnoseContext,
} = useAiTutor()

// 场景自动感知：根据当前路由自动定位关注知识点与场景提示
const routeConceptId = computed(() => {
  if (route.path.startsWith('/learn/')) {
    const id = String(route.params.id || '').toUpperCase()
    if (ALL_CONCEPT_LECTURES[id]) return id
  }
  return null
})

const currentConceptId = computed(() => {
  if (manualConceptId.value && ALL_CONCEPT_LECTURES[manualConceptId.value]) {
    return manualConceptId.value
  }
  if (routeConceptId.value) return routeConceptId.value
  if (portraitReady.value && ALL_CONCEPT_LECTURES[portraitSummary.value.nextConcept]) {
    return portraitSummary.value.nextConcept
  }
  const goal = workspace.home.value?.profile?.goal
  if (goal && ALL_CONCEPT_LECTURES[goal]) return goal
  return 'K30'
})

const currentLecture = computed(() => ALL_CONCEPT_LECTURES[currentConceptId.value] ?? ALL_CONCEPT_LECTURES.K30)

const sceneLabel = computed(() => {
  if (route.path.startsWith('/learn')) return `讲义与练习 · ${currentLecture.value.id} ${currentLecture.value.name}`
  if (route.path.startsWith('/plan')) return '课程知识星图 · 拓扑与路径规划'
  if (route.path.startsWith('/diagnosis')) return '能力诊断 · 掌握度与薄弱剖析'
  if (route.path.startsWith('/tools/formulas')) return '工具 · 深度学习核心公式速查'
  if (route.path.startsWith('/tools/review')) return '工具 · 主动回忆与间隔复习模式'
  if (route.path.startsWith('/sprint')) return '工具 · 考前冲刺与临考规划'
  return portraitReady.value
    ? `首页学习画像 · ${portraitSummary.value.archetype}`
    : '首页冷启动 · 目标与五维自评'
})

const groupedConcepts = computed(() => {
  const map = new Map<number, { id: string; name: string }[]>()
  for (const lec of Object.values(ALL_CONCEPT_LECTURES)) {
    const arr = map.get(lec.chapter) ?? []
    arr.push({ id: lec.id, name: lec.name })
    map.set(lec.chapter, arr)
  }
  return Array.from(map.entries()).sort((a, b) => a[0] - b[0])
})

// 当用户切换学习路由时，自动跟进当前讲义知识点
watch(routeConceptId, (next) => {
  if (next) setManualConcept(next)
})

// 根据学习画像自动推荐默认讲解风格（首次打开时）
watch(
  () => portraitSummary.value.accuracy,
  (acc) => {
    if (acc === null) explainStyle.value = 'intuition'
    else if (acc >= 80) explainStyle.value = 'math'
    else explainStyle.value = 'intuition'
  },
  { immediate: true },
)

// ==================== DeepSeek API 引擎配置面板 ====================
const showSettings = ref(false)
const draftMode = ref<AiEngineMode>(engineConfig.value.mode)
const draftKey = ref(engineConfig.value.apiKey)
const draftBaseUrl = ref(engineConfig.value.baseUrl)
const draftModel = ref(engineConfig.value.model)
const cfgSavedBadge = ref(false)

function openSettings() {
  draftMode.value = engineConfig.value.mode
  draftKey.value = engineConfig.value.apiKey
  draftBaseUrl.value = engineConfig.value.baseUrl
  draftModel.value = engineConfig.value.model
  showSettings.value = !showSettings.value
}

function applyEngineSettings() {
  saveEngineConfig({
    mode: draftMode.value,
    apiKey: draftKey.value.trim(),
    baseUrl: draftBaseUrl.value.trim() || 'https://api.deepseek.com/v1',
    model: draftModel.value.trim() || 'deepseek-chat',
  })
  cfgSavedBadge.value = true
  window.setTimeout(() => {
    cfgSavedBadge.value = false
    showSettings.value = false
  }, 900)
  void refreshWalkthrough()
}

// ==================== 技能 1：考点精讲 + 中文语音播报 ====================
const walkthrough = ref<LessonWalkthrough | null>(null)
const walkthroughLoading = ref(false)
const expandedStep = ref(0)

// 微软神经语音播报控制（默认云扬 zh-CN-YunyangNeural，离线自动降级浏览器自然音色）
const speechSupported = true
const copilotSpeaker = createNeuralSpeaker()
const isSpeaking = ref(false)
const isPaused = ref(false)
const speechRate = ref<1 | 1.25 | 1.5>(1)

function stopSpeech() {
  copilotSpeaker.stop()
  isSpeaking.value = false
  isPaused.value = false
}

function toggleSpeech() {
  if (!walkthrough.value) return
  if (isSpeaking.value && !isPaused.value) {
    copilotSpeaker.pause()
    isPaused.value = true
    return
  }
  if (isSpeaking.value && isPaused.value) {
    copilotSpeaker.resume()
    isPaused.value = false
    return
  }
  isSpeaking.value = true
  isPaused.value = false
  copilotSpeaker.enableAnalyser()
  void copilotSpeaker.speak(
    walkthrough.value.speechText,
    { voice: selectedNeuralVoice.value, rate: speechRate.value },
    {
      onStart: () => {
        isSpeaking.value = true
        isPaused.value = false
      },
      onEnd: () => {
        isSpeaking.value = false
        isPaused.value = false
      },
    },
  )
}

function cycleSpeechRate() {
  const rates: (1 | 1.25 | 1.5)[] = [1, 1.25, 1.5]
  const next = rates[(rates.indexOf(speechRate.value) + 1) % rates.length]
  speechRate.value = next
  copilotSpeaker.setRate(next)
}

async function refreshWalkthrough() {
  stopSpeech()
  walkthroughLoading.value = true
  try {
    const learnerHint = portraitReady.value
      ? `${portraitSummary.value.archetype}（摸底正确率 ${portraitSummary.value.accuracy ?? '未知'}%）`
      : '尚未完成画像'
    walkthrough.value = await generateConceptWalkthrough(
      currentConceptId.value,
      explainStyle.value,
      engineConfig.value,
      learnerHint,
    )
    expandedStep.value = 0
  } finally {
    walkthroughLoading.value = false
  }
}

// ==================== 多轮自由问答与划词即问 ====================
interface ChatBubble {
  id: string
  role: 'user' | 'assistant'
  text: string
  engine?: 'local' | 'deepseek'
  citations?: string[]
  fallbackNotice?: string
}

const chatLog = ref<ChatBubble[]>([])
const chatInput = ref('')
const chatLoading = ref(false)
const panelBodyRef = ref<HTMLElement | null>(null)

const quickPrompts = computed(() => {
  const name = currentLecture.value.name
  if (route.path.startsWith('/plan')) {
    return [
      `帮我规划 3 天学懂「${name}」的日程`,
      `学「${name}」前必须先稳住哪些前置？`,
      `用大白话给我讲讲「${name}」`,
    ]
  }
  if (route.path.startsWith('/diagnosis')) {
    return [
      '根据我的薄弱点怎么安排复习顺序？',
      `「${name}」最容易踩哪些坑？`,
      `帮我拆解「${name}」核心公式`,
    ]
  }
  return [
    `用生活例子再讲一遍「${name}」`,
    `拆解「${name}」核心公式的符号`,
    `「${name}」写 PyTorch 代码易错点？`,
  ]
})

async function sendChat(
  customQuestion?: string,
  selectionMeta?: { action: 'explain' | 'formula' | 'analogy'; selectedText: string },
) {
  const q = (customQuestion ?? chatInput.value).trim()
  if (!q || chatLoading.value) return
  if (!customQuestion) chatInput.value = ''

  chatLog.value.push({
    id: `u-${Date.now()}`,
    role: 'user',
    text: q,
  })
  chatLoading.value = true
  await nextTick()
  panelBodyRef.value?.scrollTo({ top: panelBodyRef.value.scrollHeight, behavior: 'smooth' })

  try {
    const reply = await askAiTutor({
      question: q,
      conceptId: currentConceptId.value,
      routePath: route.path,
      selectionAction: selectionMeta?.action,
      selectedText: selectionMeta?.selectedText,
      cfg: engineConfig.value,
    })
    chatLog.value.push({
      id: `a-${Date.now()}`,
      role: 'assistant',
      text: reply.answer,
      engine: reply.engineUsed,
      citations: reply.citations,
      fallbackNotice: reply.fallbackNotice,
    })
  } finally {
    chatLoading.value = false
    await nextTick()
    panelBodyRef.value?.scrollTo({ top: panelBodyRef.value.scrollHeight, behavior: 'smooth' })
  }
}

// 监听讲义页「划词即问」请求
watch(
  () => selectionRequest.value?.nonce,
  (nonce) => {
    if (!nonce || !selectionRequest.value) return
    const { text, action } = selectionRequest.value
    const label =
      action === 'analogy'
        ? `请举个生活例子解释：「${text}」`
        : action === 'formula'
          ? `请拆解这段内容背后的公式与原理：「${text}」`
          : `请用大白话解释：「${text}」`
    void sendChat(label, { action, selectedText: text })
  },
)

// ==================== 技能 2：费曼反讲检验（以教代学） ====================
const feynmanInput = ref('')
const feynmanReview = ref<FeynmanReview | null>(null)
const feynmanLoading = ref(false)

function fillFeynmanDemo() {
  const lec = currentLecture.value
  feynmanInput.value = `简单来说，${lec.name}就像${lec.intuition.slice(0, 68)}核心做法是：${(lec.keyPoints[0] || lec.summary).slice(0, 60)}`
}

async function submitFeynman() {
  if (!feynmanInput.value.trim() || feynmanLoading.value) return
  feynmanLoading.value = true
  try {
    feynmanReview.value = await evaluateFeynmanTeachBack(
      currentConceptId.value,
      feynmanInput.value,
      engineConfig.value,
    )
    if (feynmanReview.value) {
      triggerTempMood(feynmanReview.value.overallScore >= 80 ? 'celebrate' : 'encourage', 3400)
    }
  } finally {
    feynmanLoading.value = false
  }
}

function resetFeynman() {
  feynmanInput.value = ''
  feynmanReview.value = null
}

// ==================== 技能 3：错题与代码深度剖析 ====================
const diagnoseReport = ref<DiagnoseReport | null>(null)
const diagnoseLoading = ref(false)
const followUpChoice = ref<string | null>(null)

const allWeakList = computed(() => {
  const list: { concept: string; name: string; cause: string }[] = []
  const seen = new Set<string>()

  for (const [cid, stat] of Object.entries(practiceByConcept.value)) {
    if (stat.answered > 0 && stat.hits / stat.answered < 0.7 && !seen.has(cid)) {
      seen.add(cid)
      list.push({
        concept: cid,
        name: ALL_CONCEPT_LECTURES[cid]?.name || cid,
        cause: stat.lastCause,
      })
    }
  }
  for (const w of portraitSummary.value.wrongRecords) {
    if (!seen.has(w.concept)) {
      seen.add(w.concept)
      list.push({ concept: w.concept, name: w.conceptName, cause: w.cause })
    }
  }
  return list
})

async function refreshDiagnose() {
  diagnoseLoading.value = true
  followUpChoice.value = null
  try {
    diagnoseReport.value = await generateDiagnoseReport({
      conceptId: currentConceptId.value,
      mistake: mistakeContext.value,
      coding: codingContext.value,
      weakSummaryList: allWeakList.value,
      cfg: engineConfig.value,
    })
  } finally {
    diagnoseLoading.value = false
  }
}

// 自动加载当前技能内容
watch(
  [isOpen, activeSkill, currentConceptId, explainStyle, mistakeContext, codingContext],
  ([open, skill]) => {
    if (!open) {
      stopSpeech()
      return
    }
    if (skill === 'explain') {
      void refreshWalkthrough()
    } else if (skill === 'diagnose') {
      void refreshDiagnose()
    }
  },
)

watch(currentConceptId, () => {
  feynmanReview.value = null
  feynmanInput.value = ''
})

function switchSkill(tab: AiSkillTab) {
  stopSpeech()
  activeSkill.value = tab
}

function handleConceptChange(e: Event) {
  const next = (e.target as HTMLSelectElement).value
  if (next) {
    setManualConcept(next)
    clearDiagnoseContext()
  }
}

// ==================== 3D 萌系小熊猫伴学导师（桌宠拖拽 + 抽屉舞台 + 口型/情绪联动） ====================
const PET_POS_KEY = 'deeptutor.panda_pos.v1'
const PET_MIN_KEY = 'deeptutor.panda_min.v1'

function loadPetPos(): { right: number; bottom: number } {
  try {
    const raw = localStorage.getItem(PET_POS_KEY)
    if (raw) {
      const p = JSON.parse(raw) as Partial<{ right: number; bottom: number }>
      if (typeof p.right === 'number' && typeof p.bottom === 'number') {
        return { right: p.right, bottom: p.bottom }
      }
    }
  } catch {
    // ignore
  }
  return { right: 20, bottom: 18 }
}

function loadPetMinimized(): boolean {
  try {
    return localStorage.getItem(PET_MIN_KEY) === '1'
  } catch {
    return false
  }
}

const stagePandaRef = ref<InstanceType<typeof PandaTutor3D> | null>(null)
const petMinimized = ref<boolean>(loadPetMinimized())
const petPos = ref<{ right: number; bottom: number }>(loadPetPos())
const petHovered = ref(false)
const petBubbleVisible = ref(true)
const petDragging = ref(false)
const tempMood = ref<TutorMood | null>(null)
const pokeLine = ref<string | null>(null)

let tempMoodTimer: number | null = null
let pokeLineTimer: number | null = null
let bubbleTimer: number | null = null
let pokeCount = 0

const POKE_LINES = [
  '嘿嘿，被摸头啦！继续冲，深度学习拿下！',
  '点一下「🔊 语音讲课」，我张嘴给你讲板书哦～',
  '左右拖动我可以 360° 转圈圈看我的博士帽 🐾',
  '试试「费曼反讲」，我摘下帽子变身好奇小白听你讲！',
  '遇到报错代码别慌，切到「错题与代码」我戴放大镜帮你查！',
]

function clampPetPos(pos: { right: number; bottom: number }) {
  if (typeof window === 'undefined') return pos
  const maxRight = Math.max(16, window.innerWidth - 152)
  const maxBottom = Math.max(16, window.innerHeight - 178)
  return {
    right: Math.min(maxRight, Math.max(14, Math.round(pos.right))),
    bottom: Math.min(maxBottom, Math.max(14, Math.round(pos.bottom))),
  }
}

function savePetPos() {
  try {
    localStorage.setItem(PET_POS_KEY, JSON.stringify(petPos.value))
  } catch {
    // ignore
  }
}

function setPetMinimized(val: boolean) {
  petMinimized.value = val
  try {
    localStorage.setItem(PET_MIN_KEY, val ? '1' : '0')
  } catch {
    // ignore
  }
}

function showPetBubbleTemporarily(ms = 6500) {
  petBubbleVisible.value = true
  if (bubbleTimer !== null) window.clearTimeout(bubbleTimer)
  bubbleTimer = window.setTimeout(() => {
    petBubbleVisible.value = false
    bubbleTimer = null
  }, ms)
}

function triggerTempMood(mood: TutorMood, durationMs = 3200) {
  tempMood.value = mood
  if (tempMoodTimer !== null) window.clearTimeout(tempMoodTimer)
  tempMoodTimer = window.setTimeout(() => {
    tempMood.value = null
    tempMoodTimer = null
  }, durationMs)
}

function handlePandaPoke() {
  const line = POKE_LINES[pokeCount % POKE_LINES.length]
  pokeCount += 1
  pokeLine.value = line
  if (pokeLineTimer !== null) window.clearTimeout(pokeLineTimer)
  pokeLineTimer = window.setTimeout(() => {
    pokeLine.value = null
    pokeLineTimer = null
  }, 3600)
}

function pokeStagePanda() {
  stagePandaRef.value?.triggerPoke()
}

function handleVoiceChange(e: Event) {
  const next = (e.target as HTMLSelectElement).value as NeuralVoiceId
  setSelectedNeuralVoice(next)
  if (isSpeaking.value) {
    stopSpeech()
    void nextTick(() => toggleSpeech())
  }
}

function selectFollowUpAnswer(key: string) {
  followUpChoice.value = key
  if (diagnoseReport.value?.followUpQuiz) {
    const ok = key === diagnoseReport.value.followUpQuiz.answer
    triggerTempMood(ok ? 'celebrate' : 'encourage', 3400)
  }
}

function getSpeechLevel(): number {
  return copilotSpeaker.getAudioLevel()
}

const tutorMood = computed<TutorMood>(() => {
  if (tempMood.value) return tempMood.value
  if (walkthroughLoading.value || chatLoading.value || feynmanLoading.value || diagnoseLoading.value) {
    return 'thinking'
  }
  if (isSpeaking.value && !isPaused.value) return 'speaking'
  if (activeSkill.value === 'feynman') return 'feynman'
  if (activeSkill.value === 'diagnose') return 'diagnose'
  return 'idle'
})

const petGreetingText = computed(() => {
  const name = currentLecture.value.name
  if (route.path.startsWith('/learn')) return `在学「${name}」呀？点我听大白话精讲~`
  if (route.path.startsWith('/plan')) return `在看星图？点我规划「${name}」学习路线！`
  if (route.path.startsWith('/diagnosis')) return '发现薄弱点啦，点我逐个击破！'
  if (route.path.startsWith('/tools/formulas')) return '查公式呢？点任一条「问团子」我帮你拆解！'
  if (route.path.startsWith('/tools/review')) return '刷闪卡记更牢！卡壳了随时点我提示哦 🐾'
  if (route.path.startsWith('/sprint')) return '考前冲刺加油，团子陪你过关！'
  return `你好呀！我是团子导师，点我精讲 ${currentLecture.value.id} 🐾`
})

const stageStatusBadge = computed(() => {
  switch (tutorMood.value) {
    case 'speaking':
      return '🔊 语音讲课中'
    case 'thinking':
      return '🧠 思考板书中…'
    case 'feynman':
      return '❓ 好奇小白模式'
    case 'diagnose':
      return '🔍 侦探剖析模式'
    case 'celebrate':
      return '🎉 掌声鼓励！'
    case 'encourage':
      return '💪 加油再试一次'
    default:
      return '🎓 团子 AI 导师'
  }
})

const stageDialogue = computed(() => {
  if (pokeLine.value) return pokeLine.value
  const name = currentLecture.value.name
  switch (tutorMood.value) {
    case 'speaking':
      return `正在给你播报「${name}」，听声音看下方 4 步板书更容易懂哦～`
    case 'thinking':
      return `正在翻阅知识图谱与教材上下文，整理「${name}」要点…`
    case 'celebrate':
      return feynmanReview.value && activeSkill.value === 'feynman'
        ? `哇塞！费曼反讲拿了 ${feynmanReview.value.overallScore} 分，讲得太透彻啦！`
        : '答对啦！这个核心易错点已经被你稳稳拿捏！'
    case 'encourage':
      return activeSkill.value === 'feynman'
        ? '思路很棒！把下面标出的细节补齐，你就能彻底讲透它～'
        : '没关系，看清下方解析里的关键坑点，下次一定秒杀！'
    case 'feynman':
      return `我已摘下博士帽变身小白学生！用大白话给我讲讲「${name}」吧？`
    case 'diagnose':
      return '戴上放大镜！我会帮你揪出根因并溯源上游前置考点。'
    default:
      return `聚焦「${currentLecture.value.id} · ${name}」，随时点我语音讲课或提问 🐾`
  }
})

// 桌宠拖拽交互（区分拖拽与点击）
let dragOriginX = 0
let dragOriginY = 0
let dragStartRight = 0
let dragStartBottom = 0
let dragPointerMoved = false

function onPetPointerDown(e: PointerEvent) {
  if ((e.target as HTMLElement).closest('button[data-pet-action]')) return
  petDragging.value = true
  dragPointerMoved = false
  dragOriginX = e.clientX
  dragOriginY = e.clientY
  dragStartRight = petPos.value.right
  dragStartBottom = petPos.value.bottom
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
}

function onPetPointerMove(e: PointerEvent) {
  if (!petDragging.value) return
  const dx = e.clientX - dragOriginX
  const dy = e.clientY - dragOriginY
  if (Math.hypot(dx, dy) > 6) dragPointerMoved = true
  petPos.value = clampPetPos({
    right: dragStartRight - dx,
    bottom: dragStartBottom - dy,
  })
}

function onPetPointerUp(e: PointerEvent) {
  if (!petDragging.value) return
  petDragging.value = false
  ;(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId)
  if (dragPointerMoved) {
    savePetPos()
  } else {
    toggleCopilot()
  }
}

function onWindowResize() {
  petPos.value = clampPetPos(petPos.value)
}

watch(
  [() => route.path, currentConceptId],
  () => {
    if (!isOpen.value && !petMinimized.value) {
      showPetBubbleTemporarily(5500)
    }
  },
)

onMounted(() => {
  petPos.value = clampPetPos(petPos.value)
  window.addEventListener('resize', onWindowResize, { passive: true })
  showPetBubbleTemporarily(6500)
})

onUnmounted(() => {
  stopSpeech()
  window.removeEventListener('resize', onWindowResize)
  if (tempMoodTimer !== null) window.clearTimeout(tempMoodTimer)
  if (pokeLineTimer !== null) window.clearTimeout(pokeLineTimer)
  if (bubbleTimer !== null) window.clearTimeout(bubbleTimer)
})
</script>

<template>
  <!-- 右下角 3D 萌系团子熊猫可拖拽伴学桌宠（抽屉收起时展示） -->
  <Transition name="pet-pop">
    <div
      v-if="!isOpen && !petMinimized"
      class="ai-pet-dock"
      :class="{ dragging: petDragging }"
      :style="{ right: `${petPos.right}px`, bottom: `${petPos.bottom}px` }"
      role="button"
      tabindex="0"
      aria-label="打开团子 3D AI 伴学导师（支持拖拽移动）"
      @pointerdown="onPetPointerDown"
      @pointermove="onPetPointerMove"
      @pointerup="onPetPointerUp"
      @pointercancel="onPetPointerUp"
      @mouseenter="petHovered = true"
      @mouseleave="petHovered = false"
      @keydown.enter.prevent="toggleCopilot"
      @keydown.space.prevent="toggleCopilot"
    >
      <!-- 场景感知对话气泡 -->
      <Transition name="bubble-fade">
        <div v-if="petBubbleVisible || petHovered" class="ai-pet-bubble">
          <span>{{ petGreetingText }}</span>
          <button
            type="button"
            class="ai-pet-bubble-close"
            data-pet-action="close-bubble"
            aria-label="隐藏提示气泡"
            @click.stop="petBubbleVisible = false; petHovered = false"
          >
            ✕
          </button>
        </div>
      </Transition>

      <!-- 一键最小化按钮 -->
      <button
        type="button"
        class="ai-pet-min-btn"
        data-pet-action="minimize"
        title="收起为迷你入口（可随时恢复）"
        aria-label="收起 3D 伴学小人"
        @click.stop="setPetMinimized(true)"
      >
        −
      </button>

      <!-- 3D 团子熊猫模型容器 -->
      <div class="ai-pet-canvas-wrap">
        <PandaTutor3D
          variant="pet"
          mood="idle"
          :enable-pointer-track="!petDragging"
        />
      </div>

      <!-- 底部胶囊名牌 -->
      <div class="ai-pet-plate">
        <span class="ai-pet-dot" aria-hidden="true"></span>
        <strong>团子 AI 导师</strong>
        <small>{{ currentLecture.id }}</small>
      </div>
    </div>
  </Transition>

  <!-- 最小化后的超轻量迷你入口 -->
  <div v-if="!isOpen && petMinimized" class="ai-pet-mini-wrap">
    <button
      type="button"
      class="ai-pet-mini-pill"
      aria-label="展开团子 AI 伴学导师"
      @click="toggleCopilot"
    >
      <span class="ai-fab-orb" aria-hidden="true">🐼</span>
      <span class="ai-fab-copy">
        <strong>团子 AI 导师</strong>
        <small>{{ currentLecture.id }} · 点击伴学</small>
      </span>
    </button>
    <button
      type="button"
      class="ai-pet-restore-btn"
      title="召唤 3D 团子桌宠"
      aria-label="召唤 3D 团子桌宠"
      @click="setPetMinimized(false)"
    >
      3D
    </button>
  </div>

  <!-- 右侧滑出式全站场景感知 AI 助手面板 -->
  <Transition name="copilot-slide">
    <aside
      v-if="isOpen"
      class="ai-copilot-drawer"
      role="dialog"
      aria-label="DeepTutor 全站场景感知 AI 助手"
    >
      <!-- 顶栏：品牌 + 引擎切换 + 3D 团子互动舞台 + 关闭 -->
      <header class="ai-copilot-head">
        <div class="ai-head-top">
          <div class="ai-brand-row">
            <span class="ai-avatar-badge" aria-hidden="true">🐼</span>
            <div>
              <h3>团子 AI 伴学导师</h3>
              <small class="ai-scene-line">已感知 · {{ sceneLabel }}</small>
            </div>
          </div>
          <div class="ai-head-actions">
            <button
              type="button"
              class="ai-engine-pill"
              :class="{ live: isDeepSeekReady }"
              title="切换本地结构化+RAG 或 DeepSeek 实时大模型"
              @click="openSettings"
            >
              <span>{{ isDeepSeekReady ? '✦ DeepSeek 实时' : '⚡ 本地 RAG · 0费用' }}</span>
              <span aria-hidden="true">⚙</span>
            </button>
            <button type="button" class="ai-close-btn" aria-label="关闭 AI 助手" @click="closeCopilot">✕</button>
          </div>
        </div>

        <!-- 抽屉顶部 3D 团子互动舞台（支持 360° 拖拽旋转、摸头互动、实时语音口型同步） -->
        <div class="ai-panda-stage">
          <div class="ai-panda-stage-viewport" title="拖拽旋转 3D 团子，点击摸摸头">
            <div class="ai-panda-stage-glow" :class="tutorMood" aria-hidden="true"></div>
            <PandaTutor3D
              ref="stagePandaRef"
              variant="stage"
              :mood="tutorMood"
              :get-audio-level="getSpeechLevel"
              :interactive-spin="true"
              @poke="handlePandaPoke"
            />
          </div>
          <div class="ai-panda-stage-info">
            <div class="ai-stage-badge-row">
              <span class="ai-stage-mood-pill" :class="tutorMood">{{ stageStatusBadge }}</span>
              <button
                type="button"
                class="ai-stage-poke-btn"
                title="摸摸团子的头"
                @click="pokeStagePanda"
              >
                🐾 摸摸头
              </button>
            </div>
            <p class="ai-stage-dialogue">{{ stageDialogue }}</p>
            <div class="ai-stage-controls">
              <select
                class="ai-stage-voice-select"
                :value="selectedNeuralVoice"
                aria-label="选择团子语音音色"
                @change="handleVoiceChange"
              >
                <option v-for="v in NEURAL_VOICE_OPTIONS" :key="v.id" :value="v.id">
                  🎙 {{ v.label }}
                </option>
              </select>
              <button
                v-if="activeSkill === 'explain' && walkthrough"
                type="button"
                class="ai-stage-speak-btn"
                :class="{ active: isSpeaking && !isPaused }"
                @click="toggleSpeech"
              >
                {{ isSpeaking ? (isPaused ? '▶ 继续' : '⏸ 暂停') : '🔊 开口讲' }}
              </button>
            </div>
          </div>
        </div>

        <!-- 内嵌 DeepSeek API 开关配置面板 -->
        <div v-if="showSettings" class="ai-settings-sheet">
          <div class="ai-set-mode-row">
            <button
              type="button"
              :class="{ active: draftMode === 'local' }"
              @click="draftMode = 'local'"
            >
              ⚡ 本地结构化 + RAG（0费用稳跑）
            </button>
            <button
              type="button"
              :class="{ active: draftMode === 'deepseek' }"
              @click="draftMode = 'deepseek'"
            >
              ✦ DeepSeek 实时大模型
            </button>
          </div>
          <template v-if="draftMode === 'deepseek'">
            <label class="ai-set-field">
              <span>API Key（仅存本机浏览器，断网自动降级本地引擎）</span>
              <input v-model="draftKey" type="password" placeholder="sk-..." autocomplete="off" />
            </label>
            <div class="ai-set-two-col">
              <label class="ai-set-field">
                <span>接口地址（兼容 DeepSeek / Ollama）</span>
                <input v-model="draftBaseUrl" type="text" placeholder="https://api.deepseek.com/v1" />
              </label>
              <label class="ai-set-field">
                <span>模型名称</span>
                <input v-model="draftModel" type="text" placeholder="deepseek-chat" />
              </label>
            </div>
          </template>
          <div class="ai-set-foot">
            <small v-if="cfgSavedBadge" class="cfg-ok">✓ 引擎配置已生效</small>
            <small v-else>默认零费用本地引擎随时可用，有 Key 可随时切真模型。</small>
            <button type="button" class="ai-mini-primary" @click="applyEngineSettings">保存生效</button>
          </div>
        </div>

        <!-- 知识点聚焦切换条 -->
        <div class="ai-concept-bar">
          <span>当前聚焦考点</span>
          <select :value="currentConceptId" aria-label="选择 AI 讲解的知识点" @change="handleConceptChange">
            <optgroup v-for="[ch, items] in groupedConcepts" :key="ch" :label="CHAPTER_NAMES[ch] || `第 ${ch} 章`">
              <option v-for="item in items" :key="item.id" :value="item.id">
                {{ item.id }} · {{ item.name }}
              </option>
            </optgroup>
          </select>
        </div>

        <!-- 3 个高光技能标签 -->
        <nav class="ai-skill-tabs" role="tablist" aria-label="AI 导师三大核心技能">
          <button
            type="button"
            role="tab"
            :aria-selected="activeSkill === 'explain'"
            :class="{ active: activeSkill === 'explain' }"
            @click="switchSkill('explain')"
          >
            🎓 考点精讲
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeSkill === 'feynman'"
            :class="{ active: activeSkill === 'feynman' }"
            @click="switchSkill('feynman')"
          >
            🗣️ 费曼反讲
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeSkill === 'diagnose'"
            :class="{ active: activeSkill === 'diagnose' }"
            @click="switchSkill('diagnose')"
          >
            🔬 错题与代码
            <span v-if="mistakeContext || codingContext || allWeakList.length" class="skill-badge-dot"></span>
          </button>
        </nav>
      </header>

      <!-- 主体滚动内容区 -->
      <div ref="panelBodyRef" class="ai-copilot-body">
        <!-- ==================== 技能 1：考点精讲（支持中文语音 + 划词/多轮追问） ==================== -->
        <div v-if="activeSkill === 'explain'" class="ai-skill-pane">
          <!-- 3 种讲解风格切换 + 中文语音播报条 -->
          <div class="ai-style-voice-bar">
            <div class="ai-style-pills" role="group" aria-label="讲解风格">
              <button
                v-for="st in ([
                  { id: 'intuition', label: '通俗直觉' },
                  { id: 'math', label: '严谨推导' },
                  { id: 'engineering', label: '工程实战' },
                ] as { id: ExplainStyle; label: string }[])"
                :key="st.id"
                type="button"
                :class="{ active: explainStyle === st.id }"
                @click="explainStyle = st.id"
              >
                {{ st.label }}
              </button>
            </div>

            <div v-if="speechSupported" class="ai-voice-controls">
              <button
                type="button"
                class="ai-voice-btn"
                :class="{ speaking: isSpeaking && !isPaused }"
                @click="toggleSpeech"
              >
                <span v-if="isSpeaking && !isPaused" class="voice-bars" aria-hidden="true">
                  <i></i><i></i><i></i>
                </span>
                <span>{{ isSpeaking ? (isPaused ? '▶ 继续讲' : '⏸ 暂停') : '🔊 语音讲课' }}</span>
              </button>
              <button v-if="isSpeaking" type="button" class="ai-rate-btn" title="停止朗读" @click="stopSpeech">⏹</button>
              <button type="button" class="ai-rate-btn" title="切换语速" @click="cycleSpeechRate">
                {{ speechRate }}x
              </button>
            </div>
          </div>

          <div v-if="walkthroughLoading" class="ai-loading-strip">
            正在融合知识点精讲、知识图谱与教材上下文生成板书…
          </div>

          <template v-else-if="walkthrough">
            <div v-if="walkthrough.fallbackNotice" class="ai-fallback-note">
              {{ walkthrough.fallbackNotice }}
            </div>

            <!-- 4 步交互板书 -->
            <div class="ai-blackboard-list">
              <article
                v-for="(step, idx) in walkthrough.steps"
                :key="step.index"
                class="ai-board-step"
                :class="{ open: expandedStep === idx }"
              >
                <button type="button" class="ai-board-head" @click="expandedStep = expandedStep === idx ? -1 : idx">
                  <span class="ai-step-num">{{ step.index }}</span>
                  <div class="ai-step-title-wrap">
                    <strong>{{ step.title }}</strong>
                    <span class="ai-step-badge">{{ step.badge }}</span>
                  </div>
                  <span class="ai-step-caret" aria-hidden="true">{{ expandedStep === idx ? '▴' : '▾' }}</span>
                </button>

                <div v-if="expandedStep === idx" class="ai-board-content">
                  <p class="ai-board-text">{{ step.body }}</p>
                  <div v-if="step.formula" class="ai-formula-box">
                    <MathFormula :expr="step.formula" display />
                  </div>
                  <pre v-if="step.code" class="ai-code-snippet"><code>{{ step.code }}</code></pre>
                  <span v-if="step.citation" class="ai-cite-chip">溯源 · {{ step.citation }}</span>
                </div>
              </article>
            </div>

            <div class="ai-mnemonic-card">
              <span>一句话记住它</span>
              <p>{{ walkthrough.mnemonic }}</p>
            </div>

            <div class="ai-jump-links">
              <button
                type="button"
                class="ai-inline-trigger-btn video"
                @click="openAiVideo(walkthrough.conceptId)"
              >
                🎬 打开 1 分钟 AI 动画视频讲解
              </button>
              <RouterLink :to="`/learn/${walkthrough.conceptId}`" class="ai-inline-link" @click="closeCopilot">
                完整讲义与编程 →
              </RouterLink>
            </div>
          </template>

          <!-- 划词即问 & 多轮追问对话流 -->
          <div v-if="chatLog.length" class="ai-chat-thread">
            <div class="ai-thread-divider">
              <span>互动追问与划词解答</span>
              <button type="button" class="ai-clear-link" @click="chatLog = []">清空对话</button>
            </div>
            <div
              v-for="msg in chatLog"
              :key="msg.id"
              class="ai-bubble"
              :class="msg.role"
            >
              <p class="ai-bubble-text">{{ msg.text }}</p>
              <div v-if="msg.role === 'assistant'" class="ai-bubble-foot">
                <span class="ai-engine-tag">{{ msg.engine === 'deepseek' ? 'DeepSeek 实时' : '本地 RAG' }}</span>
                <span v-for="c in msg.citations || []" :key="c" class="ai-cite-mini">{{ c }}</span>
              </div>
              <small v-if="msg.fallbackNotice" class="ai-bubble-fallback">{{ msg.fallbackNotice }}</small>
            </div>
            <div v-if="chatLoading" class="ai-loading-strip">AI 导师正在组织解答…</div>
          </div>
        </div>

        <!-- ==================== 技能 2：费曼反讲检验（以教代学） ==================== -->
        <div v-else-if="activeSkill === 'feynman'" class="ai-skill-pane">
          <div class="feynman-student-card">
            <span class="feynman-role-tag">AI 扮演好奇小白学生 · 费曼学习法</span>
            <p>
              “同学你好！我刚开始学深度学习，有点搞不懂 <strong>「{{ currentLecture.id }} · {{ currentLecture.name }}」</strong>。
              你能不看讲义，用你自己的大白话（最好举个例子）给我讲讲它是干嘛的、最关键的原理是什么吗？”
            </p>
          </div>

          <div class="feynman-editor-box">
            <textarea
              v-model="feynmanInput"
              rows="5"
              placeholder="试着用自己的话讲给 AI 听，例如：它解决什么问题、怎么计算、写代码时要注意什么…"
            ></textarea>
            <div class="feynman-editor-actions">
              <button type="button" class="mini-copy-btn" @click="fillFeynmanDemo">填入示例讲法体验</button>
              <button
                type="button"
                class="ai-mini-primary"
                :disabled="!feynmanInput.trim() || feynmanLoading"
                @click="submitFeynman"
              >
                {{ feynmanLoading ? '正在评估…' : '提交讲解，请 AI 检验 →' }}
              </button>
            </div>
          </div>

          <div v-if="feynmanReview" class="feynman-result-card">
            <div class="feynman-score-head">
              <div>
                <span class="feynman-res-kicker">费曼输出评估报告</span>
                <strong>综合掌握度 {{ feynmanReview.overallScore }} 分</strong>
              </div>
              <span class="ai-engine-tag">{{ feynmanReview.engineUsed === 'deepseek' ? 'DeepSeek 实时' : '本地评估引擎' }}</span>
            </div>

            <div v-if="feynmanReview.fallbackNotice" class="ai-fallback-note">
              {{ feynmanReview.fallbackNotice }}
            </div>

            <div class="feynman-bars">
              <div class="f-bar">
                <span>概念准确性</span>
                <div class="f-track"><div class="f-fill" :style="{ width: `${feynmanReview.scores.accuracy}%` }"></div></div>
                <strong>{{ feynmanReview.scores.accuracy }}</strong>
              </div>
              <div class="f-bar">
                <span>直觉通俗度</span>
                <div class="f-track"><div class="f-fill" :style="{ width: `${feynmanReview.scores.clarity}%` }"></div></div>
                <strong>{{ feynmanReview.scores.clarity }}</strong>
              </div>
              <div class="f-bar">
                <span>关键点覆盖</span>
                <div class="f-track"><div class="f-fill" :style="{ width: `${feynmanReview.scores.completeness}%` }"></div></div>
                <strong>{{ feynmanReview.scores.completeness }}</strong>
              </div>
            </div>

            <p class="feynman-praise"><strong>点评：</strong>{{ feynmanReview.praise }}</p>

            <div v-if="feynmanReview.missingPoints.length" class="feynman-missing">
              <span>还可以补全的关键细节</span>
              <ul>
                <li v-for="(mp, idx) in feynmanReview.missingPoints" :key="idx">{{ mp }}</li>
              </ul>
            </div>

            <div class="feynman-followup">
              <span>小白继续追问</span>
              <p>“{{ feynmanReview.followUpQuestion }}”</p>
            </div>

            <div class="feynman-foot-actions">
              <button type="button" class="mini-copy-btn" @click="resetFeynman">重新组织语言再讲一遍</button>
            </div>
          </div>
        </div>

        <!-- ==================== 技能 3：错题与代码深度剖析 ==================== -->
        <div v-else class="ai-skill-pane">
          <div v-if="diagnoseLoading" class="ai-loading-strip">
            正在溯源错因与知识图谱先修依赖…
          </div>

          <template v-else-if="diagnoseReport">
            <div class="diag-ai-hero">
              <div class="diag-ai-hero-top">
                <span class="ai-engine-tag">{{ diagnoseReport.engineUsed === 'deepseek' ? 'DeepSeek 实时' : '本地图谱+RAG剖析' }}</span>
                <button
                  v-if="mistakeContext || codingContext"
                  type="button"
                  class="ai-clear-link"
                  @click="clearDiagnoseContext"
                >
                  切回全站薄弱处方
                </button>
              </div>
              <h4>{{ diagnoseReport.headline }}</h4>
              <p>{{ diagnoseReport.rootCause }}</p>
              <div v-if="diagnoseReport.fallbackNotice" class="ai-fallback-note">
                {{ diagnoseReport.fallbackNotice }}
              </div>
            </div>

            <!-- 逐条纠偏与修复建议 -->
            <div class="diag-ai-steps">
              <span class="ai-sub-label">针对性纠偏与行动建议</span>
              <ul>
                <li v-for="(st, idx) in diagnoseReport.actionSteps" :key="idx">{{ st }}</li>
              </ul>
            </div>

            <!-- 上游知识图谱溯源 -->
            <div v-if="diagnoseReport.prereqLinks.length" class="diag-ai-prereqs">
              <span class="ai-sub-label">知识图谱上游先修溯源</span>
              <div class="ai-prereq-chips">
                <RouterLink
                  v-for="pre in diagnoseReport.prereqLinks"
                  :key="pre.id"
                  :to="`/learn/${pre.id}`"
                  class="ai-prereq-chip"
                  @click="closeCopilot"
                >
                  <strong>{{ pre.id }} · {{ pre.name }}</strong>
                  <small>去回补前置 →</small>
                </RouterLink>
              </div>
            </div>

            <!-- 即时变式巩固题检验 -->
            <div v-if="diagnoseReport.followUpQuiz" class="diag-ai-drill">
              <span class="ai-sub-label">✦ 即时变式小测（检验是否真正攻克）</span>
              <p class="drill-prompt">{{ diagnoseReport.followUpQuiz.prompt }}</p>
              <div class="drill-options">
                <button
                  v-for="opt in diagnoseReport.followUpQuiz.options"
                  :key="opt.key"
                  type="button"
                  class="drill-opt"
                  :class="{
                    correct: followUpChoice !== null && opt.key === diagnoseReport.followUpQuiz.answer,
                    wrong: followUpChoice === opt.key && opt.key !== diagnoseReport.followUpQuiz.answer,
                  }"
                  :disabled="followUpChoice !== null"
                  @click="selectFollowUpAnswer(opt.key)"
                >
                  <b>{{ opt.key }}</b>
                  <span>{{ opt.text }}</span>
                </button>
              </div>
              <p v-if="followUpChoice !== null" class="drill-feedback">
                {{ followUpChoice === diagnoseReport.followUpQuiz.answer ? '✓ 答对了！这个易错点已经真正攻克。' : `✕ 正确答案是 ${diagnoseReport.followUpQuiz.answer}。` }}
                {{ diagnoseReport.followUpQuiz.explanation }}
              </p>
            </div>
          </template>
        </div>
      </div>

      <!-- 底部场景化快捷提问 + 自由输入框（在精讲与剖析标签下常驻） -->
      <footer v-if="activeSkill !== 'feynman'" class="ai-copilot-foot">
        <div class="ai-quick-chips">
          <button
            v-for="qp in quickPrompts"
            :key="qp"
            type="button"
            class="ai-qchip"
            @click="() => { activeSkill = 'explain'; void sendChat(qp) }"
          >
            {{ qp }}
          </button>
        </div>
        <form class="ai-input-row" @submit.prevent="() => { activeSkill = 'explain'; void sendChat() }">
          <input
            v-model="chatInput"
            type="text"
            placeholder="输入任意深度学习问题，或在讲义页划选文字即问…"
            aria-label="向 AI 导师提问"
          />
          <button type="submit" class="ai-send-btn" :disabled="!chatInput.trim() || chatLoading">
            发送
          </button>
        </form>
      </footer>
    </aside>
  </Transition>
</template>
