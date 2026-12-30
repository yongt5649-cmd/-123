export interface HealthResponse {
  status: 'ok'
  service: 'DeepTutor API'
  version: string
  checked_at: string
  uptime_seconds: number
  checks: {
    api: 'available'
    database: 'not_initialized' | 'not_checked'
    model: 'not_enabled'
  }
}

// TypeScript 类型不会校验网络数据；收到 JSON 后还要检查实际字段。
export function isHealthResponse(value: unknown): value is HealthResponse {
  if (!value || typeof value !== 'object') return false
  const data = value as Record<string, unknown>
  if (!data.checks || typeof data.checks !== 'object') return false
  const checks = data.checks as Record<string, unknown>
  return data.status === 'ok' && data.service === 'DeepTutor API'
    && typeof data.version === 'string' && typeof data.checked_at === 'string'
    && Number.isFinite(Date.parse(data.checked_at))
    && typeof data.uptime_seconds === 'number' && Number.isFinite(data.uptime_seconds)
    && data.uptime_seconds >= 0 && checks.api === 'available'
    && ['not_initialized', 'not_checked'].includes(String(checks.database))
    && checks.model === 'not_enabled'
}
