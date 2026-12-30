/** 严格对齐原 OpenAPI 12 条业务契约及五类公共界面状态。 */

export type UiState = 'empty' | 'loading' | 'ready' | 'needs_input' | 'error'

export interface ApiErrorBody {
  code: string
  message: string
  retryable: boolean
}

export interface ProfileInput {
  goal: string
  days: number
  minutes: number
}

export interface RevisionResponse {
  rev: number
}

export interface ConceptStat {
  concept: string
  answered: number
  hits: number
  last_cause: string
  last_seen: string
}

export interface HomeResponse {
  profile: ProfileInput | null
  active_id: string
  completed: string[]
  stats: ConceptStat[]
}

export interface GraphNode {
  id: string
  name: string
  chapter: number
  chunks: string[]
}

export interface GraphEdge {
  src: string
  dst: string
  kind: 'requires_before' | 'related' | 'applied_to' | string
}

export interface GraphResponse {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

export interface PaperInput {
  kind: 'initial' | 'confirm' | 'practice' | 'retest'
  concept: string
}

export interface PublicQuestion {
  id: string
  prompt: string
  options: string[]
  verified: boolean
}

export interface PaperResponse {
  id: string
  items: PublicQuestion[]
}

export interface AnswerInput {
  qid: string
  choice: string | null
}

export interface AnswerResponse {
  correct: boolean | null
  counted: boolean
  key: string
  explanation: string
  concept: string
  next: string
}

export interface RunInput {
  kind: 'plan' | 'adjust' | 'lesson' | 'resume' | 'basic'
  concept: string
  trigger_id: string
}

export interface RunCreated {
  run_id: string
}

export interface PublicEvent {
  seq: number
  agent: string
  status: string
  reason: string
  refs: string[]
  ms: number
  revision: number
}

export interface RunStatusResponse {
  state: 'queued' | 'running' | 'ready' | 'needs_input' | 'failed' | 'timeout' | 'interrupted' | string
  events: PublicEvent[]
  result_id: string
}

export interface PlanTask {
  id: string
  concept: string
  minutes: number
  criterion: string
}

export interface PlanDay {
  day: number
  tasks: PlanTask[]
}

export interface PublicPlan {
  id: string
  status: 'candidate' | 'active' | 'retired' | 'declined' | string
  reason: string
  days: PlanDay[]
  deferred: PlanTask[]
}

export interface PlanComparison {
  current: PublicPlan | null
  proposal: PublicPlan
}

export interface DecisionInput {
  action: 'accept' | 'decline'
}

export interface ActivePlanResponse {
  active_id: string
}

export interface CompletionResponse {
  done: boolean
}

export interface LessonSection {
  text: string
  refs: string[]
}

export interface LessonResponse {
  concept: string
  sections: LessonSection[]
  practice: string[]
}

export interface ChunkResponse {
  title: string
  version: string
  locator: string
  body: string
}

export const CHAPTER_NAMES: Record<number, string> = {
  1: '第一章 · 数学基础',
  2: '第二章 · 张量与 PyTorch',
  3: '第三章 · 线性回归与梯度下降',
  4: '第四章 · 神经网络与激活函数',
  5: '第五章 · 损失函数与反向传播',
  6: '第六章 · 卷积神经网络',
  7: '第七章 · LeNet 图像分类实战',
}
