import { computed, ref } from 'vue'

export type AiSkillTab = 'explain' | 'feynman' | 'diagnose'
export type ExplainStyle = 'intuition' | 'math' | 'engineering'
export type AiEngineMode = 'local' | 'deepseek'

export interface AiEngineConfig {
  mode: AiEngineMode
  apiKey: string
  baseUrl: string
  model: string
}

export interface MistakePayload {
  conceptId: string
  conceptName: string
  prompt: string
  userChoice: string
  correctAnswer: string
  cause: string
  explanation: string
}

export interface CodingPayload {
  conceptId: string
  conceptName: string
  title: string
  code: string
  failedChecks: string[]
  passedChecks: string[]
  hint: string
}

export interface SelectionAskPayload {
  conceptId: string
  text: string
  action: 'explain' | 'formula' | 'analogy'
  nonce: number
}

const CFG_KEY = 'deeptutor.ai_engine_cfg.v1'

function loadEngineConfig(): AiEngineConfig {
  try {
    const raw = localStorage.getItem(CFG_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AiEngineConfig>
      return {
        mode: parsed.mode === 'deepseek' ? 'deepseek' : 'local',
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
        baseUrl: typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
          ? parsed.baseUrl.trim()
          : 'https://api.deepseek.com/v1',
        model: typeof parsed.model === 'string' && parsed.model.trim()
          ? parsed.model.trim()
          : 'deepseek-chat',
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    mode: 'local',
    apiKey: '',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  }
}

const isOpen = ref(false)
const activeSkill = ref<AiSkillTab>('explain')
const explainStyle = ref<ExplainStyle>('intuition')
const manualConceptId = ref<string | null>(null)
const mistakeContext = ref<MistakePayload | null>(null)
const codingContext = ref<CodingPayload | null>(null)
const selectionRequest = ref<SelectionAskPayload | null>(null)
const engineConfig = ref<AiEngineConfig>(loadEngineConfig())

export function useAiTutor() {
  const isDeepSeekReady = computed(
    () => engineConfig.value.mode === 'deepseek' && engineConfig.value.apiKey.trim().length > 6,
  )

  function saveEngineConfig(next: Partial<AiEngineConfig>) {
    engineConfig.value = {
      ...engineConfig.value,
      ...next,
    }
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify(engineConfig.value))
    } catch {
      // ignore storage errors
    }
  }

  function openCopilot(options?: {
    skill?: AiSkillTab
    conceptId?: string
    style?: ExplainStyle
  }) {
    if (options?.skill) activeSkill.value = options.skill
    if (options?.conceptId) manualConceptId.value = options.conceptId
    if (options?.style) explainStyle.value = options.style
    isOpen.value = true
  }

  function closeCopilot() {
    isOpen.value = false
  }

  function toggleCopilot() {
    isOpen.value = !isOpen.value
  }

  function setManualConcept(conceptId: string | null) {
    manualConceptId.value = conceptId
  }

  function openMistakeAnalysis(payload: MistakePayload) {
    mistakeContext.value = payload
    codingContext.value = null
    manualConceptId.value = payload.conceptId
    activeSkill.value = 'diagnose'
    isOpen.value = true
  }

  function openCodingAnalysis(payload: CodingPayload) {
    codingContext.value = payload
    mistakeContext.value = null
    manualConceptId.value = payload.conceptId
    activeSkill.value = 'diagnose'
    isOpen.value = true
  }

  function askAboutSelection(conceptId: string, text: string, action: 'explain' | 'formula' | 'analogy') {
    manualConceptId.value = conceptId
    activeSkill.value = 'explain'
    selectionRequest.value = {
      conceptId,
      text: text.trim().slice(0, 220),
      action,
      nonce: Date.now(),
    }
    isOpen.value = true
  }

  function clearDiagnoseContext() {
    mistakeContext.value = null
    codingContext.value = null
  }

  return {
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
    openCopilot,
    closeCopilot,
    toggleCopilot,
    setManualConcept,
    openMistakeAnalysis,
    openCodingAnalysis,
    askAboutSelection,
    clearDiagnoseContext,
  }
}
