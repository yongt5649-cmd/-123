import { DIMENSION_META, ONBOARDING_QUESTIONS } from '../data/assessmentBank'
import type { DiagnosticQuestion, PortraitDimension } from '../data/assessmentBank'
import { EXTRA_PRACTICE_PACKS } from '../data/codingChallenges'
import { ALL_CONCEPT_LECTURES } from '../data/courseLectures'

export type SelfRatingLevel = 'beginner' | 'familiar' | 'proficient'

export type SelfRatingMap = Record<PortraitDimension, SelfRatingLevel>

export const SELF_RATING_META: Record<
  SelfRatingLevel,
  {
    label: string
    short: string
    expectedScore: number
    targetDifficulty: '基础' | '核心' | '进阶'
    probeTag: string
    desc: string
  }
> = {
  beginner: {
    label: '零基础 / 刚接触',
    short: '零基础',
    expectedScore: 25,
    targetDifficulty: '基础',
    probeTag: '基础探测',
    desc: '优先抽基础概念题，稳步摸清起点',
  },
  familiar: {
    label: '了解概念 / 略懂',
    short: '了解概念',
    expectedScore: 60,
    targetDifficulty: '核心',
    probeTag: '核心辨析',
    desc: '抽选核心辨析题，定位模糊盲区',
  },
  proficient: {
    label: '较熟练 / 可实战',
    short: '较熟练',
    expectedScore: 90,
    targetDifficulty: '进阶',
    probeTag: '进阶检验',
    desc: '抽选进阶陷阱题，验证是否真扎实',
  },
}

export const DEFAULT_SELF_RATINGS: SelfRatingMap = {
  math: 'familiar',
  tensor: 'familiar',
  optim: 'beginner',
  backprop: 'beginner',
  vision: 'beginner',
}

export interface PlannedQuestion extends DiagnosticQuestion {
  selfLevel: SelfRatingLevel
  selectionReason: string
  isGoalAnchor?: boolean
}

export interface DimensionPlanSpec {
  dimension: PortraitDimension
  label: string
  short: string
  selfLevel: SelfRatingLevel
  targetDifficulty: '基础' | '核心' | '进阶'
  probeTag: string
  concept: string
  conceptName: string
}

export interface AdaptivePaperPlan {
  goal: string
  selfRatings: SelfRatingMap
  questions: PlannedQuestion[]
  specs: DimensionPlanSpec[]
  difficultyCounts: Record<'基础' | '核心' | '进阶', number>
  strategySummary: string
}

const ALL_DIMENSIONS: PortraitDimension[] = ['math', 'tensor', 'optim', 'backprop', 'vision']

/** 根据知识点编号粗略映射所属五维能力，确保目标考点定位准确。 */
export function conceptToDimension(conceptId: string): PortraitDimension {
  const num = Number.parseInt(conceptId.replace(/^K/i, ''), 10)
  if (Number.isNaN(num)) return 'backprop'
  if (num <= 7) return 'math'
  if (num <= 13) return 'tensor'
  if (num <= 25) return 'optim'
  if (num <= 31) return 'backprop'
  return 'vision'
}

/** 汇总全站 210+ 题库（首页摸底 + 42 讲义随堂 + 42 扩展题库），并按题干去重。 */
let cachedFullPool: DiagnosticQuestion[] | null = null

export function getFullQuestionPool(): DiagnosticQuestion[] {
  if (cachedFullPool) return cachedFullPool
  const pool: DiagnosticQuestion[] = []
  const seenIds = new Set<string>()
  const seenPrompts = new Set<string>()

  const add = (q: DiagnosticQuestion) => {
    const pKey = q.prompt.slice(0, 26)
    if (seenIds.has(q.id) || seenPrompts.has(pKey)) return
    seenIds.add(q.id)
    seenPrompts.add(pKey)
    pool.push(q)
  }

  for (const q of ONBOARDING_QUESTIONS) add(q)
  for (const lec of Object.values(ALL_CONCEPT_LECTURES)) {
    for (const q of lec.exercises) add(q)
  }
  for (const pack of Object.values(EXTRA_PRACTICE_PACKS)) {
    for (const q of pack.extraQuestions) add(q)
  }

  cachedFullPool = pool
  return pool
}

const DIFF_PRIORITY: Record<SelfRatingLevel, ('基础' | '核心' | '进阶')[]> = {
  beginner: ['基础', '核心', '进阶'],
  familiar: ['核心', '基础', '进阶'],
  proficient: ['进阶', '核心', '基础'],
}

function pickFromCandidates(
  candidates: DiagnosticQuestion[],
  usedIds: Set<string>,
  level: SelfRatingLevel,
  preferredConcept: string | null,
  seedOffset: number,
): DiagnosticQuestion | null {
  const available = candidates.filter((q) => !usedIds.has(q.id))
  if (!available.length) return null

  const order = DIFF_PRIORITY[level]
  for (const diff of order) {
    const diffMatched = available.filter((q) => q.difficulty === diff)
    if (!diffMatched.length) continue

    if (preferredConcept) {
      const exactConcept = diffMatched.filter((q) => q.concept === preferredConcept)
      if (exactConcept.length) {
        return exactConcept[seedOffset % exactConcept.length]
      }
    }
    return diffMatched[seedOffset % diffMatched.length]
  }
  return available[seedOffset % available.length]
}

/**
 * 自适应摸底组卷引擎：
 * 1. 先为五大维度各精准抽取 1 题（严格依据该维度自评档位匹配「基础 / 核心 / 进阶」难度）；
 * 2. 再围绕用户设定的目标考点（或其薄弱/最高置信维度）追加 1 道定向核验题，共组成 6 题个性化摸底卷。
 */
export function planAdaptiveAssessment(
  goalConcept: string,
  selfRatings: SelfRatingMap,
  seedOffset = 0,
): AdaptivePaperPlan {
  const pool = getFullQuestionPool()
  const usedIds = new Set<string>()
  const planned: PlannedQuestion[] = []
  const specs: DimensionPlanSpec[] = []

  const goalDim = conceptToDimension(goalConcept)

  // Step 1: 五大维度各按自评难度抽取 1 题
  for (let i = 0; i < ALL_DIMENSIONS.length; i += 1) {
    const dim = ALL_DIMENSIONS[i]
    const level = selfRatings[dim]
    const meta = SELF_RATING_META[level]
    const dimPool = pool.filter((q) => q.dimension === dim)
    const picked = pickFromCandidates(
      dimPool,
      usedIds,
      level,
      dim === goalDim ? goalConcept : null,
      seedOffset + i * 3,
    )
    if (!picked) continue
    usedIds.add(picked.id)
    const isGoal = picked.concept === goalConcept
    planned.push({
      ...picked,
      selfLevel: level,
      isGoalAnchor: isGoal,
      selectionReason: isGoal
        ? `目标考点 · 自评「${meta.short}」→ ${meta.probeTag}`
        : `${DIMENSION_META[dim].short}自评「${meta.short}」→ ${meta.probeTag}`,
    })
    specs.push({
      dimension: dim,
      label: DIMENSION_META[dim].label,
      short: DIMENSION_META[dim].short,
      selfLevel: level,
      targetDifficulty: picked.difficulty,
      probeTag: meta.probeTag,
      concept: picked.concept,
      conceptName: picked.conceptName,
    })
  }

  // Step 2: 追加第 6 题（若尚未覆盖目标考点，优先抽目标考点题；否则对目标维度或自评最高维度再加一道交叉校验题）
  const alreadyHasGoal = planned.some((q) => q.concept === goalConcept)
  const goalLevel = selfRatings[goalDim]
  const goalMeta = SELF_RATING_META[goalLevel]

  let extra: DiagnosticQuestion | null = null
  let extraReason = ''

  if (!alreadyHasGoal) {
    const goalCandidates = pool.filter((q) => q.concept === goalConcept)
    extra = pickFromCandidates(goalCandidates, usedIds, goalLevel, goalConcept, seedOffset + 7)
    extraReason = `目标考点定向加测（${goalConcept} · ${goalMeta.probeTag}）`
  }

  if (!extra) {
    // 挑选自评「较熟练」的维度做防高估复验，否则聚焦目标维度深度探测
    const probeDim = ALL_DIMENSIONS.find((d) => selfRatings[d] === 'proficient') ?? goalDim
    const probeLevel = selfRatings[probeDim]
    const probeMeta = SELF_RATING_META[probeLevel]
    extra = pickFromCandidates(
      pool.filter((q) => q.dimension === probeDim),
      usedIds,
      probeLevel,
      probeDim === goalDim ? goalConcept : null,
      seedOffset + 11,
    )
    extraReason =
      probeLevel === 'proficient'
        ? `防高估交叉复验（${DIMENSION_META[probeDim].short} · 进阶验证）`
        : `目标维度深化探测（${DIMENSION_META[probeDim].short} · ${probeMeta.probeTag}）`
  }

  if (extra) {
    usedIds.add(extra.id)
    planned.push({
      ...extra,
      selfLevel: selfRatings[extra.dimension],
      isGoalAnchor: extra.concept === goalConcept,
      selectionReason: extraReason,
    })
  }

  const difficultyCounts: Record<'基础' | '核心' | '进阶', number> = {
    基础: 0,
    核心: 0,
    进阶: 0,
  }
  for (const q of planned) {
    difficultyCounts[q.difficulty] += 1
  }

  const parts: string[] = []
  if (difficultyCounts.基础 > 0) parts.push(`基础探测 ${difficultyCounts.基础} 题`)
  if (difficultyCounts.核心 > 0) parts.push(`核心辨析 ${difficultyCounts.核心} 题`)
  if (difficultyCounts.进阶 > 0) parts.push(`进阶检验 ${difficultyCounts.进阶} 题`)

  return {
    goal: goalConcept,
    selfRatings: { ...selfRatings },
    questions: planned,
    specs,
    difficultyCounts,
    strategySummary: `基于你的五维自评与目标 ${goalConcept}，从 210+ 题库动态规划 ${planned.length} 题：${parts.join(' · ')}`,
  }
}
