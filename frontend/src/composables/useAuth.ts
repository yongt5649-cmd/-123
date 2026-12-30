import { computed, ref } from 'vue'

export type LearnerRole = '在校学生' | '自学进阶' | '工程实践'

export interface StoredAccount {
  id: string
  username: string
  email: string
  role: LearnerRole
  salt: string
  passwordHash: string
  createdAt: string
}

export interface AuthSession {
  userId: string
  username: string
  email: string
  role: LearnerRole
  isGuest: boolean
  signedInAt: string
}

const ACCOUNTS_KEY = 'deeptutor.auth.accounts.v1'
const SESSION_KEY = 'deeptutor.auth.session.v1'

function loadAccounts(): StoredAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as StoredAccount[]) : []
  } catch {
    return []
  }
}

function saveAccounts(list: StoredAccount[]) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list))
  } catch {
    // ignore storage quota
  }
}

function loadSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthSession
    return parsed && typeof parsed.userId === 'string' ? parsed : null
  } catch {
    return null
  }
}

function makeSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(12)
    crypto.getRandomValues(buf)
    return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('')
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}:deeptutor-v1`
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(input)
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  }
  // 非安全上下文降级轻量不可逆摘要
  let h1 = 0xdeadbeef ^ input.length
  let h2 = 0x41c6ce57 ^ input.length
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`
}

const session = ref<AuthSession | null>(loadSession())
const registeredCount = ref(loadAccounts().length)

function persistSession(next: AuthSession | null, remember = true) {
  session.value = next
  try {
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.removeItem(SESSION_KEY)
    if (next) {
      const target = remember ? localStorage : sessionStorage
      target.setItem(SESSION_KEY, JSON.stringify(next))
    }
  } catch {
    // ignore storage errors
  }
}

export function useAuth() {
  const isAuthenticated = computed(() => Boolean(session.value))
  const currentUser = computed(() => session.value)
  const avatarText = computed(() => {
    const name = session.value?.username?.trim() || 'D'
    return name.slice(0, 1).toUpperCase()
  })

  async function register(payload: {
    username: string
    email: string
    password: string
    role: LearnerRole
  }): Promise<{ ok: true } | { ok: false; error: string }> {
    const username = payload.username.trim()
    const email = payload.email.trim().toLowerCase()
    if (username.length < 2 || username.length > 24) {
      return { ok: false, error: '用户名长度需在 2 至 24 个字符之间。' }
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, error: '请输入格式正确的电子邮箱地址。' }
    }
    if (payload.password.length < 6) {
      return { ok: false, error: '密码长度至少为 6 位。' }
    }

    const accounts = loadAccounts()
    if (accounts.some((a) => a.username.toLowerCase() === username.toLowerCase())) {
      return { ok: false, error: '该用户名已被注册，请更换或直接登录。' }
    }
    if (accounts.some((a) => a.email === email)) {
      return { ok: false, error: '该邮箱已关联已有账号，请直接登录。' }
    }

    const salt = makeSalt()
    const passwordHash = await hashPassword(payload.password, salt)
    const account: StoredAccount = {
      id: `usr_${Date.now().toString(36)}_${salt.slice(0, 6)}`,
      username,
      email,
      role: payload.role,
      salt,
      passwordHash,
      createdAt: new Date().toISOString(),
    }

    accounts.push(account)
    saveAccounts(accounts)
    registeredCount.value = accounts.length

    persistSession(
      {
        userId: account.id,
        username: account.username,
        email: account.email,
        role: account.role,
        isGuest: false,
        signedInAt: new Date().toISOString(),
      },
      true,
    )
    return { ok: true }
  }

  async function login(payload: {
    identifier: string
    password: string
    remember: boolean
  }): Promise<{ ok: true } | { ok: false; error: string }> {
    const idf = payload.identifier.trim().toLowerCase()
    if (!idf || !payload.password) {
      return { ok: false, error: '请输入用户名或邮箱以及密码。' }
    }

    const accounts = loadAccounts()
    const matched = accounts.find(
      (a) => a.username.toLowerCase() === idf || a.email.toLowerCase() === idf,
    )
    if (!matched) {
      return { ok: false, error: '未找到该账号，请检查输入或先完成新用户注册。' }
    }

    const hashed = await hashPassword(payload.password, matched.salt)
    if (hashed !== matched.passwordHash) {
      return { ok: false, error: '密码不正确，请重新输入。' }
    }

    persistSession(
      {
        userId: matched.id,
        username: matched.username,
        email: matched.email,
        role: matched.role,
        isGuest: false,
        signedInAt: new Date().toISOString(),
      },
      payload.remember,
    )
    return { ok: true }
  }

  function enterAsGuest() {
    // 体验学习者每次进入生成全新临时会话 ID，确保退出重进后学习画像必须重新考核构建
    const guestSessionId = `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
    persistSession(
      {
        userId: guestSessionId,
        username: '体验学习者',
        email: 'guest@deeptutor.local',
        role: '自学进阶',
        isGuest: true,
        signedInAt: new Date().toISOString(),
      },
      false,
    )
  }

  function logout() {
    // 若当前为体验学习者，退出时一并清理临时目标、画像、练习与阅读记录缓存
    if (session.value?.isGuest) {
      try {
        sessionStorage.removeItem(`deeptutor.guest_profile.v1:${session.value.userId}`)
        sessionStorage.removeItem(`deeptutor.self_ratings.v1:${session.value.userId}`)
        sessionStorage.removeItem(`deeptutor.self_ratings_done.v1:${session.value.userId}`)
        sessionStorage.removeItem(`deeptutor.onboarding_portrait.v1:${session.value.userId}`)
        sessionStorage.removeItem(`deeptutor.practice_records.v1:${session.value.userId}`)
        sessionStorage.removeItem(`deeptutor.formal_logs.v1:${session.value.userId}`)
        sessionStorage.removeItem(`deeptutor.exam_sprint_plan.v1:${session.value.userId}`)
        sessionStorage.removeItem(`deeptutor.last_learn.v1:${session.value.userId}`)
        localStorage.removeItem(`deeptutor.onboarding_portrait.v1:${session.value.userId}`)
        localStorage.removeItem('deeptutor.onboarding_portrait.v1:guest_local')
        localStorage.removeItem('deeptutor.onboarding_portrait.v1')
      } catch {
        // ignore storage errors
      }
    }
    persistSession(null)
  }

  return {
    session,
    currentUser,
    isAuthenticated,
    avatarText,
    registeredCount,
    register,
    login,
    enterAsGuest,
    logout,
  }
}
