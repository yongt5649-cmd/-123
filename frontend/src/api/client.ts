import axios from 'axios'
import { isHealthResponse } from '../types/health'
import type { HealthResponse } from '../types/health'
import type {
  ActivePlanResponse,
  AnswerInput,
  AnswerResponse,
  ApiErrorBody,
  ChunkResponse,
  CompletionResponse,
  DecisionInput,
  GraphResponse,
  HomeResponse,
  LessonResponse,
  PaperInput,
  PaperResponse,
  PlanComparison,
  ProfileInput,
  RevisionResponse,
  RunCreated,
  RunInput,
  RunStatusResponse,
} from '../types/api'

const client = axios.create({ baseURL: '/api/v1', timeout: 8000 })

export function makeIdempotencyKey(prefix = 'req'): string {
  const random = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().replace(/-/g, '')
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}_${random}`
}

export function parseApiError(error: unknown): ApiErrorBody {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as Partial<ApiErrorBody> | undefined
    if (data && typeof data.code === 'string' && typeof data.message === 'string') {
      return { code: data.code, message: data.message, retryable: Boolean(data.retryable) }
    }
    if (error.code === 'ECONNABORTED') {
      return { code: 'REQUEST_TIMEOUT', message: '请求超时，请确认本机后端服务运行后重试。', retryable: true }
    }
    return { code: 'NETWORK_ERROR', message: '暂时无法连接学习服务，请确认后端已启动后重试。', retryable: true }
  }
  return {
    code: 'CLIENT_ERROR',
    message: error instanceof Error ? error.message : '请求未能完成，请重试。',
    retryable: true,
  }
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await client.get<unknown>('/health', { signal, timeout: 5000 })
  if (!isHealthResponse(response.data)) throw new Error('服务返回了无法识别的状态，请检查接口版本。')
  return response.data
}

export function healthErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED') return '连接超过 5 秒，请确认后端正在运行后重试。'
    return '暂时无法连接学习服务，请确认后端已启动后重试。'
  }
  return error instanceof Error ? error.message : '状态检查失败，请重试。'
}

export async function getHome(signal?: AbortSignal): Promise<HomeResponse> {
  return (await client.get<HomeResponse>('/home', { signal })).data
}

export async function saveProfile(payload: ProfileInput, signal?: AbortSignal): Promise<RevisionResponse> {
  return (await client.put<RevisionResponse>('/profile', payload, { signal })).data
}

export async function getGraph(signal?: AbortSignal): Promise<GraphResponse> {
  return (await client.get<GraphResponse>('/graph', { signal })).data
}

export async function createPaper(payload: PaperInput, key = makeIdempotencyKey('paper'), signal?: AbortSignal): Promise<PaperResponse> {
  return (await client.post<PaperResponse>('/papers', payload, { headers: { 'Idempotency-Key': key }, signal })).data
}

export async function submitAnswer(paperId: string, payload: AnswerInput, key = makeIdempotencyKey('ans'), signal?: AbortSignal): Promise<AnswerResponse> {
  return (await client.post<AnswerResponse>(`/papers/${encodeURIComponent(paperId)}/answers`, payload, {
    headers: { 'Idempotency-Key': key },
    signal,
  })).data
}

export async function createRun(payload: RunInput, key = makeIdempotencyKey('run'), signal?: AbortSignal): Promise<RunCreated> {
  return (await client.post<RunCreated>('/runs', payload, { headers: { 'Idempotency-Key': key }, signal })).data
}

export async function getRun(runId: string, signal?: AbortSignal): Promise<RunStatusResponse> {
  return (await client.get<RunStatusResponse>(`/runs/${encodeURIComponent(runId)}`, { signal })).data
}

export async function getPlan(planId: string, signal?: AbortSignal): Promise<PlanComparison> {
  return (await client.get<PlanComparison>(`/plans/${encodeURIComponent(planId)}`, { signal })).data
}

export async function decidePlan(planId: string, payload: DecisionInput, key = makeIdempotencyKey('dec'), signal?: AbortSignal): Promise<ActivePlanResponse> {
  return (await client.post<ActivePlanResponse>(`/plans/${encodeURIComponent(planId)}/decision`, payload, {
    headers: { 'Idempotency-Key': key },
    signal,
  })).data
}

export async function completeTask(taskId: string, signal?: AbortSignal): Promise<CompletionResponse> {
  return (await client.put<CompletionResponse>(`/tasks/${encodeURIComponent(taskId)}/completion`, { done: true }, { signal })).data
}

export async function getLesson(lessonId: string, signal?: AbortSignal): Promise<LessonResponse> {
  return (await client.get<LessonResponse>(`/lessons/${encodeURIComponent(lessonId)}`, { signal })).data
}

export async function getChunk(chunkId: string, signal?: AbortSignal): Promise<ChunkResponse> {
  return (await client.get<ChunkResponse>(`/chunks/${encodeURIComponent(chunkId)}`, { signal })).data
}
