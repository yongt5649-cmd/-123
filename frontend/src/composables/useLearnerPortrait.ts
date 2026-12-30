import { computed, ref, watch } from 'vue'
import { useAuth } from './useAuth'
import { DIMENSION_META, ONBOARDING_QUESTIONS } from '../data/assessmentBank'
import type { PortraitDimension } from '../data/assessmentBank'
import { SELF_RATING_META } from '../utils/adaptivePaperPlanner'
import type { SelfRatingLevel, SelfRatingMap } from '../utils/adaptivePaperPlanner'

export interface OnboardingAnswerRecord {
  qid: string
  concept: string
  conceptName: string
  dimension: PortraitDimension
  difficulty?: '基础' | '核心' | '进阶'
  prompt?: string
  choice: string | null // null 表示跳过
  correct: boolean | null
  cause: string
}

export interface LearnerPortraitSnapshot {
  completedAt: string
  goal: string
  records: OnboardingAnswerRecord[]
  selfRatings?: SelfRatingMap
  planSummary?: string
}

export type CalibrationStatus = 'aligned' | 'overconfident' | 'underconfident' | 'unknown'

export interface CalibrationInsight {
  dimension: PortraitDimension
  label: string
  status: 'overconfident' | 'underconfident' | 'aligned'
  title: string
  detail: string
}

const STORAGE_PREFIX = 'deeptutor.onboarding_portrait.v1'

function storageKeyFor(userId?: string): string {
  return userId ? `${STORAGE_PREFIX}:${userId}` : STORAGE_PREFIX
}

function isGuestUser(userId?: string): boolean {
  return !userId || userId.startsWith('guest_')
}

function loadStored(userId?: string): LearnerPortraitSnapshot | null {
  if (!userId) return null
  try {
    // 体验学习者仅在当前会话内临时保留（sessionStorage），退出重登自动清空重建；正式账号按 userId 持久化在 localStorage
    const store = isGuestUser(userId) ? sessionStorage : localStorage
    const raw = store.getItem(storageKeyFor(userId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as LearnerPortraitSnapshot
    if (!parsed || !Array.isArray(parsed.records)) return null
    return parsed
  } catch {
    return null
  }
}

const { currentUser } = useAuth()
const portrait = ref<LearnerPortraitSnapshot | null>(loadStored(currentUser.value?.userId))

watch(
  () => currentUser.value?.userId,
  (uid) => {
    portrait.value = loadStored(uid)
  },
)

export function useLearnerPortrait() {
  const isCompleted = computed(() => Boolean(portrait.value && portrait.value.records.length > 0))

  const summary = computed(() => {
    const records = portrait.value?.records ?? []
    const selfRatings = portrait.value?.selfRatings ?? null
    const goal = portrait.value?.goal || 'K30'
    const answered = records.filter((r) => r.choice !== null)
    const hits = answered.filter((r) => r.correct === true)
    const wrong = answered.filter((r) => r.correct === false)
    const skipped = records.filter((r) => r.choice === null)
    const accuracy = answered.length > 0 ? Math.round((hits.length / answered.length) * 100) : null

    // 五大维度：融合「自评预期」与「实测得分」，计算元认知校准状态
    const dimensions = (Object.keys(DIMENSION_META) as PortraitDimension[]).map((dim) => {
      const dimRecords = records.filter((r) => r.dimension === dim && r.choice !== null)
      const dimHits = dimRecords.filter((r) => r.correct === true)
      const score = dimRecords.length > 0 ? Math.round((dimHits.length / dimRecords.length) * 100) : null
      const selfLevel: SelfRatingLevel | null = selfRatings ? selfRatings[dim] ?? null : null
      const selfScore = selfLevel ? SELF_RATING_META[selfLevel].expectedScore : null
      const selfLabel = selfLevel ? SELF_RATING_META[selfLevel].short : null

      let calibration: CalibrationStatus = 'unknown'
      if (score !== null && selfScore !== null) {
        if (selfScore - score >= 25) calibration = 'overconfident'
        else if (score - selfScore >= 25) calibration = 'underconfident'
        else calibration = 'aligned'
      }

      return {
        key: dim,
        ...DIMENSION_META[dim],
        answered: dimRecords.length,
        hits: dimHits.length,
        score,
        selfLevel,
        selfScore,
        selfLabel,
        calibration,
      }
    })

    // 元认知校准洞察（自评 vs 实测对比）
    const calibrationInsights: CalibrationInsight[] = []
    if (selfRatings) {
      for (const dim of dimensions) {
        if (dim.calibration === 'overconfident' && dim.score !== null && dim.selfScore !== null) {
          calibrationInsights.push({
            dimension: dim.key,
            label: dim.label,
            status: 'overconfident',
            title: `高估预警 · ${dim.short}`,
            detail: `自评「${dim.selfLabel}」（预期 ${dim.selfScore}%），但实测得分 ${dim.score}%，建议优先回补该维度边界条件与核心推导。`,
          })
        } else if (dim.calibration === 'underconfident' && dim.score !== null && dim.selfScore !== null) {
          calibrationInsights.push({
            dimension: dim.key,
            label: dim.label,
            status: 'underconfident',
            title: `低估潜力 · ${dim.short}`,
            detail: `自评「${dim.selfLabel}」（预期 ${dim.selfScore}%），但实测高达 ${dim.score}%，基础比想象更扎实，可加快进度。`,
          })
        }
      }
      if (calibrationInsights.length === 0 && answered.length > 0) {
        calibrationInsights.push({
          dimension: 'math',
          label: '五维综合评估',
          status: 'aligned',
          title: '元认知高度吻合',
          detail: '你在各维度的自我评估与动态摸底实测高度一致，系统可直接按当前节奏推进目标考点。',
        })
      }
    }

    // 学习者类型与下一步推荐（优先攻克目标/错因考点，不再硬编码 K30）
    let archetype = '待测学习者'
    let advice = '完成五维自评与自适应摸底后，系统将基于“自评 vs 实测”校准结果为你定制第一步。'
    let nextConcept = goal
    let nextReason = `从目标考点 ${goal} 的精读讲义与随堂练习开始学习。`

    if (records.length > 0) {
      const goalWrong = wrong.find((r) => r.concept === goal)
      const firstWrong = wrong[0]
      const firstSkipped = skipped[0]
      const hasOverconfident = calibrationInsights.some((c) => c.status === 'overconfident')
      const hasUnderconfident = calibrationInsights.some((c) => c.status === 'underconfident')

      if (accuracy === null) {
        archetype = '全新探索型 · 基础待建'
        advice = '你跳过了全部摸底题，实测维度保持“未知”。建议直接从目标考点及其前置基础入手，边看精讲边做随堂题。'
        nextConcept = goal === 'K30' ? 'K06' : goal
        nextReason = `先攻克基础核心考点 ${nextConcept}，建立直觉后再向后续章节推进。`
      } else if (accuracy >= 84 && skipped.length === 0) {
        archetype = hasUnderconfident ? '潜力黑马型 · 谦逊扎实' : '高阶进阶型 · 脉络清晰'
        advice = hasUnderconfident
          ? '你的实际掌握度远超自评预期！建议跳过过于基础的铺垫，直接挑战目标考点的深度推导与 PyTorch 手动编程题。'
          : '你的自适应摸底表现非常扎实！建议直奔目标考点精读与进阶代码实战，或通过知识星图跨章挑战高阶模块。'
        nextConcept = goal
        nextReason = `直接精读目标考点 ${goal} 的完整推导、代码实战与随堂进阶题。`
      } else if (goalWrong) {
        archetype = hasOverconfident ? '认知校准型 · 目标盲区定位' : '目标攻坚型 · 精准补弱'
        advice = `检测到你在目标考点「${goalWrong.concept} ${goalWrong.conceptName}」存在关键误区（${goalWrong.cause || '概念待巩固'}）。系统已为你锁定对应精读讲义与随堂练习。`
        nextConcept = goalWrong.concept
        nextReason = `优先攻克目标薄弱考点 ${goalWrong.concept}（${goalWrong.conceptName}），补齐推导与代码细节。`
      } else if (firstWrong) {
        archetype = hasOverconfident ? '防高估校准型 · 局部补漏' : '稳步提升型 · 局部待查漏'
        advice = `你在「${firstWrong.concept} ${firstWrong.conceptName}」出现错因（${firstWrong.cause || '概念偏差'}），建议先补齐此薄弱点，再沿知识星图推进目标 ${goal}。`
        nextConcept = firstWrong.concept
        nextReason = `先补齐薄弱考点 ${firstWrong.concept}（${firstWrong.conceptName}），再顺势拿下目标 ${goal}。`
      } else if (firstSkipped) {
        archetype = '谨慎求稳型 · 部分未知'
        advice = `你对「${firstSkipped.concept} ${firstSkipped.conceptName}」选择了跳过（记为未知而非错误）。建议先通过精读讲义补齐直觉。`
        nextConcept = firstSkipped.concept
        nextReason = `前往 ${firstSkipped.concept}（${firstSkipped.conceptName}）讲义与随堂练习，填补未知盲区。`
      } else {
        archetype = '稳健进阶型 · 基础良好'
        advice = `整体基础扎实，自评与实测基本吻合。建议直接沿知识星图进入目标考点 ${goal} 完成精读与编程实战。`
        nextConcept = goal
        nextReason = `开启目标考点 ${goal} 的精读讲义与随堂编程练习。`
      }
    }

    return {
      total: records.length || ONBOARDING_QUESTIONS.length,
      answeredCount: answered.length,
      hitsCount: hits.length,
      wrongRecords: wrong,
      skippedRecords: skipped,
      accuracy,
      dimensions,
      hasSelfRatings: Boolean(selfRatings),
      selfRatings,
      planSummary: portrait.value?.planSummary || '',
      calibrationInsights,
      archetype,
      advice,
      nextConcept,
      nextReason,
    }
  })

  function savePortrait(
    goal: string,
    records: OnboardingAnswerRecord[],
    options?: { selfRatings?: SelfRatingMap; planSummary?: string },
  ) {
    const snap: LearnerPortraitSnapshot = {
      completedAt: new Date().toISOString(),
      goal,
      records,
      selfRatings: options?.selfRatings ? { ...options.selfRatings } : undefined,
      planSummary: options?.planSummary,
    }
    portrait.value = snap
    const uid = currentUser.value?.userId
    if (!uid) return
    try {
      const store = isGuestUser(uid) ? sessionStorage : localStorage
      store.setItem(storageKeyFor(uid), JSON.stringify(snap))
    } catch {
      // ignore storage quota errors
    }
  }

  function resetPortrait() {
    portrait.value = null
    const uid = currentUser.value?.userId
    try {
      if (uid) {
        sessionStorage.removeItem(storageKeyFor(uid))
        localStorage.removeItem(storageKeyFor(uid))
      }
      localStorage.removeItem(STORAGE_PREFIX)
    } catch {
      // ignore
    }
  }

  return {
    portrait,
    isCompleted,
    summary,
    savePortrait,
    resetPortrait,
  }
}
