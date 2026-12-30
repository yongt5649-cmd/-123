import type { DiagnosticQuestion } from './assessmentBank'
import { EXTRA_PACK_CH1_TO_3 } from './extraPracticeCh1To3'
import { EXTRA_PACK_CH4_TO_7 } from './extraPracticeCh4To7'

export interface CodingCheckRule {
  label: string
  /** 正则表达式字符串（不区分多余空白）用于检验学生代码是否覆盖该核心实现要点 */
  pattern: string
}

export interface CodingChallenge {
  id: string
  title: string
  difficulty: '基础' | '核心' | '进阶'
  prompt: string
  expectedOutput: string
  starterCode: string
  hint: string
  solutionCode: string
  checks: CodingCheckRule[]
}

export interface ConceptExtraPracticePack {
  extraQuestions: DiagnosticQuestion[]
  coding: CodingChallenge
}

export const EXTRA_PRACTICE_PACKS: Record<string, ConceptExtraPracticePack> = {
  ...EXTRA_PACK_CH1_TO_3,
  ...EXTRA_PACK_CH4_TO_7,
}

export function getExtraPracticePack(conceptId: string): ConceptExtraPracticePack | null {
  return EXTRA_PRACTICE_PACKS[conceptId] ?? null
}
