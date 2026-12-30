import { CONCEPT_PRACTICE_BANK, ONBOARDING_QUESTIONS } from '../data/assessmentBank'
import type { DiagnosticQuestion } from '../data/assessmentBank'
import { EXTRA_PRACTICE_PACKS } from '../data/codingChallenges'
import { ALL_CONCEPT_LECTURES } from '../data/courseLectures'

export type ReviewItemType = 'qcard' | 'formula' | 'choice' | 'coding'
export type ReviewMark = 'know' | 'fuzzy' | 'unknown'
export type DifficultyLevel = 1 | 2 | 3

export interface ReviewPoolItem {
  id: string
  conceptId: string
  conceptName: string
  chapter: number
  type: ReviewItemType
  typeLabel: string
  difficulty: DifficultyLevel
  difficultyLabel: '基础' | '核心' | '进阶'
  title: string
  prompt: string
  formula?: string
  options?: { key: string; text: string }[]
  correctOption?: string
  starterCode?: string
  expectedOutput?: string
  hint?: string
  answerSummary: string
  answerFormulas?: { title: string; latex: string; note: string }[]
  answerBullets?: string[]
  answerPitfalls?: string[]
  solutionCode?: string
}

export const REVIEW_TYPE_LABELS: Record<ReviewItemType, string> = {
  qcard: '概念 Q 卡',
  formula: '公式 Q 卡',
  choice: '理解选择题',
  coding: '手写代码题',
}

function mapDifficulty(diff: '基础' | '核心' | '进阶'): DifficultyLevel {
  if (diff === '进阶') return 3
  if (diff === '核心') return 2
  return 1
}

function chapterDefaultDifficulty(chapter: number): { level: DifficultyLevel; label: '基础' | '核心' | '进阶' } {
  if (chapter <= 2) return { level: 1, label: '基础' }
  if (chapter <= 4) return { level: 2, label: '核心' }
  return { level: 3, label: '进阶' }
}

function buildReviewPool(): ReviewPoolItem[] {
  const items: ReviewPoolItem[] = []
  const seenIds = new Set<string>()
  const seenPrompts = new Set<string>()

  const pushUnique = (item: ReviewPoolItem) => {
    const promptKey = `${item.conceptId}|${item.type}|${item.prompt.trim().slice(0, 64)}`
    if (seenIds.has(item.id) || seenPrompts.has(promptKey)) return
    seenIds.add(item.id)
    seenPrompts.add(promptKey)
    items.push(item)
  }

  const pushChoiceQuestion = (q: DiagnosticQuestion, prefix: string) => {
    const lec = ALL_CONCEPT_LECTURES[q.concept]
    const correctOpt = q.options.find((o) => o.key === q.answer)
    pushUnique({
      id: `${prefix}_${q.id}`,
      conceptId: q.concept,
      conceptName: q.conceptName || lec?.name || q.concept,
      chapter: q.chapter || lec?.chapter || 1,
      type: 'choice',
      typeLabel: REVIEW_TYPE_LABELS.choice,
      difficulty: mapDifficulty(q.difficulty),
      difficultyLabel: q.difficulty,
      title: `${q.concept} · ${q.conceptName || lec?.name || ''}`,
      prompt: q.prompt,
      formula: q.formula,
      options: q.options,
      correctOption: q.answer,
      answerSummary: `正确答案：${q.answer}${correctOpt ? `（${correctOpt.text}）` : ''}。${q.explanation}`,
      answerBullets: Object.entries(q.causes || {}).map(([k, reason]) => `误选 ${k} 常见错因：${reason}`),
    })
  }

  const sortedLectures = Object.values(ALL_CONCEPT_LECTURES).sort((a, b) => a.id.localeCompare(b.id))

  // 1. 42 张全站概念口述 Q 卡 + 核心公式 Q 卡 + 随堂理解题
  for (const lec of sortedLectures) {
    const chDiff = chapterDefaultDifficulty(lec.chapter)

    pushUnique({
      id: `qcard_${lec.id}`,
      conceptId: lec.id,
      conceptName: lec.name,
      chapter: lec.chapter,
      type: 'qcard',
      typeLabel: REVIEW_TYPE_LABELS.qcard,
      difficulty: chDiff.level,
      difficultyLabel: chDiff.label,
      title: `口述概念：${lec.id} · ${lec.name}`,
      prompt: `请不看讲义，用 30 秒口述「${lec.name}」的核心作用、直觉理解，以及工程实践中最容易踩的 1 个坑。`,
      hint: lec.intuition,
      answerSummary: `${lec.summary} ${lec.intuition}`,
      answerFormulas: lec.formulas,
      answerBullets: lec.keyPoints,
      answerPitfalls: lec.pitfalls,
    })

    lec.formulas.forEach((f, idx) => {
      const fDiff: { level: DifficultyLevel; label: '基础' | '核心' | '进阶' } =
        lec.chapter >= 5 ? { level: 3, label: '进阶' } : lec.chapter >= 3 ? { level: 2, label: '核心' } : { level: 1, label: '基础' }
      pushUnique({
        id: `formula_${lec.id}_${idx}`,
        conceptId: lec.id,
        conceptName: lec.name,
        chapter: lec.chapter,
        type: 'formula',
        typeLabel: REVIEW_TYPE_LABELS.formula,
        difficulty: fDiff.level,
        difficultyLabel: fDiff.label,
        title: `公式速答：${f.title}`,
        prompt: `请口述或手写出「${lec.name} — ${f.title}」的核心公式与关键符号口径，并说明它的物理/算法含义。`,
        hint: lec.summary,
        answerSummary: f.note,
        answerFormulas: [f],
        answerBullets: lec.keyPoints.slice(0, 2),
      })
    })

    for (const ex of lec.exercises) {
      pushChoiceQuestion(ex, 'lec')
    }
  }

  // 2. 拓展精选题 + 42 道手写 PyTorch 代码题
  for (const [cid, pack] of Object.entries(EXTRA_PRACTICE_PACKS)) {
    const lec = ALL_CONCEPT_LECTURES[cid]
    for (const ex of pack.extraQuestions) {
      pushChoiceQuestion(ex, 'extra')
    }
    if (pack.coding) {
      const c = pack.coding
      pushUnique({
        id: `coding_${c.id}`,
        conceptId: cid,
        conceptName: lec?.name || cid,
        chapter: lec?.chapter || 1,
        type: 'coding',
        typeLabel: REVIEW_TYPE_LABELS.coding,
        difficulty: mapDifficulty(c.difficulty),
        difficultyLabel: c.difficulty,
        title: c.title,
        prompt: c.prompt,
        starterCode: c.starterCode,
        expectedOutput: c.expectedOutput,
        hint: c.hint,
        answerSummary: `预期结果：${c.expectedOutput}`,
        solutionCode: c.solutionCode,
        answerBullets: c.checks?.map((chk) => `关键实现检查点：${chk.label}`),
      })
    }
  }

  // 3. 入学摸底题 & 专项练习题（自动去重）
  for (const q of ONBOARDING_QUESTIONS) {
    pushChoiceQuestion(q, 'ob')
  }
  for (const qs of Object.values(CONCEPT_PRACTICE_BANK)) {
    for (const q of qs) {
      pushChoiceQuestion(q, 'bank')
    }
  }

  return items
}

export const ALL_REVIEW_POOL_ITEMS: ReviewPoolItem[] = buildReviewPool()

/**
 * 加权随机抽题：优先抽取「不会 > 模糊 > 未标记 > 会」的题目，
 * 并尊重「不连续重复」开关。
 */
export function pickRandomPoolItem(
  pool: ReviewPoolItem[],
  marks: Record<string, ReviewMark>,
  options: { excludeId?: string | null; noRepeat?: boolean } = {},
): ReviewPoolItem | null {
  if (!pool.length) return null
  let candidates = pool
  if (options.noRepeat && options.excludeId && pool.length > 1) {
    candidates = pool.filter((item) => item.id !== options.excludeId)
    if (!candidates.length) candidates = pool
  }

  const weightOf = (item: ReviewPoolItem): number => {
    const m = marks[item.id]
    if (m === 'unknown') return 4.2
    if (m === 'fuzzy') return 2.6
    if (!m) return 1.5
    return 0.45
  }

  let totalWeight = 0
  const weights = candidates.map((item) => {
    const w = weightOf(item)
    totalWeight += w
    return w
  })

  let r = Math.random() * totalWeight
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i]
    if (r <= 0) return candidates[i]
  }
  return candidates[candidates.length - 1]
}
