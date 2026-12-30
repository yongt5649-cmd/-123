import type { DiagnosticQuestion } from './assessmentBank'
import { LECTURES_CH1_TO_4 } from './lecturesCh1To4'
import { LECTURES_CH5_TO_7 } from './lecturesCh5To7'

export interface FormulaItem {
  title: string
  latex: string
  note: string
}

export interface ConceptLecture {
  id: string
  name: string
  chapter: number
  summary: string
  intuition: string
  formulas: FormulaItem[]
  keyPoints: string[]
  code: {
    title: string
    snippet: string
  }
  pitfalls: string[]
  referenceNote: string
  exercises: DiagnosticQuestion[]
}

export const ALL_CONCEPT_LECTURES: Record<string, ConceptLecture> = {
  ...LECTURES_CH1_TO_4,
  ...LECTURES_CH5_TO_7,
}

export function getConceptLecture(conceptId: string): ConceptLecture | null {
  return ALL_CONCEPT_LECTURES[conceptId] ?? null
}
