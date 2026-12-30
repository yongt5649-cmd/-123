<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AuthAmbientCanvas from '../components/AuthAmbientCanvas.vue'
import { useAuth } from '../composables/useAuth'
import type { LearnerRole } from '../composables/useAuth'
import { useWorkspaceData } from '../composables/useWorkspaceData'

const route = useRoute()
const router = useRouter()
const { login, register, enterAsGuest, registeredCount } = useAuth()
const { healthStatus } = useWorkspaceData()

// 若本机尚无已注册账号，首次进入默认定位到“新用户注册”
const initialMode: 'login' | 'register' =
  route.query.mode === 'login'
    ? 'login'
    : route.query.mode === 'register' || registeredCount.value === 0
      ? 'register'
      : 'login'

const mode = ref<'login' | 'register'>(initialMode)
const submitting = ref(false)
const errorMessage = ref('')
const showPassword = ref(false)

// 登录表单
const loginIdentifier = ref('')
const loginPassword = ref('')
const rememberMe = ref(true)

// 注册表单（有密码显隐开关，省去冗余确认密码框，保证 768px 屏幕零滚动）
const regUsername = ref('')
const regEmail = ref('')
const regPassword = ref('')
const regRole = ref<LearnerRole>('在校学生')

// 字段级失焦实时校验状态
const touched = ref({
  loginIdentifier: false,
  loginPassword: false,
  regUsername: false,
  regEmail: false,
  regPassword: false,
})

const roleOptions: LearnerRole[] = ['在校学生', '自学进阶', '工程实践']

const fieldErrors = computed(() => {
  const u = regUsername.value.trim()
  const e = regEmail.value.trim()
  const p = regPassword.value
  return {
    loginIdentifier: touched.value.loginIdentifier && !loginIdentifier.value.trim() ? '请输入用户名或邮箱' : '',
    loginPassword: touched.value.loginPassword && !loginPassword.value ? '请输入登录密码' : '',
    regUsername: touched.value.regUsername && (u.length < 2 || u.length > 24) ? '需为 2–24 个字符' : '',
    regEmail: touched.value.regEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? '请输入有效邮箱格式' : '',
    regPassword: touched.value.regPassword && p.length < 6 ? '密码至少 6 位字符' : '',
  }
})

const passwordStrength = computed(() => {
  const pwd = regPassword.value
  if (!pwd) return { score: 0, label: '', tone: 'idle' }
  let score = 0
  if (pwd.length >= 6) score += 1
  if (pwd.length >= 10) score += 1
  if (/[A-Za-z]/.test(pwd) && /\d/.test(pwd)) score += 1
  if (/[^A-Za-z0-9]/.test(pwd)) score += 1
  if (score <= 1) return { score: 30, label: '较弱', tone: 'weak' }
  if (score === 2) return { score: 65, label: '中等', tone: 'medium' }
  return { score: 100, label: '较强', tone: 'strong' }
})

const redirectTarget = computed(() => {
  const raw = route.query.redirect
  return typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('/auth') ? raw : '/'
})

function switchMode(next: 'login' | 'register') {
  mode.value = next
  errorMessage.value = ''
  showPassword.value = false // 切标签自动重置密码隐藏
}

async function handleLoginSubmit() {
  touched.value.loginIdentifier = true
  touched.value.loginPassword = true
  if (fieldErrors.value.loginIdentifier || fieldErrors.value.loginPassword || submitting.value) return
  submitting.value = true
  errorMessage.value = ''
  try {
    const res = await login({
      identifier: loginIdentifier.value,
      password: loginPassword.value,
      remember: rememberMe.value,
    })
    if (!res.ok) {
      errorMessage.value = res.error
      return
    }
    await router.replace(redirectTarget.value)
  } finally {
    submitting.value = false
  }
}

async function handleRegisterSubmit() {
  touched.value.regUsername = true
  touched.value.regEmail = true
  touched.value.regPassword = true
  if (fieldErrors.value.regUsername || fieldErrors.value.regEmail || fieldErrors.value.regPassword || submitting.value) {
    return
  }
  submitting.value = true
  errorMessage.value = ''
  try {
    const res = await register({
      username: regUsername.value,
      email: regEmail.value,
      password: regPassword.value,
      role: regRole.value,
    })
    if (!res.ok) {
      errorMessage.value = res.error
      return
    }
    await router.replace(redirectTarget.value)
  } finally {
    submitting.value = false
  }
}

async function handleGuestEntry() {
  enterAsGuest()
  await router.replace(redirectTarget.value)
}
</script>

<template>
  <div class="auth-center-page auth-theme-landscape">
    <AuthAmbientCanvas />
    <div class="auth-center-shell">
      <header class="auth-center-header">
        <div class="auth-center-brand">
          <span class="brand-mark lg">D</span>
          <div>
            <strong>DeepTutor</strong>
            <small>深度学习自适应学习空间</small>
          </div>
        </div>
      </header>

      <section class="auth-card auth-single-card" aria-label="账号登录与注册">
        <div class="auth-tabs" role="tablist" aria-label="登录或注册模式切换">
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'login'"
            :class="{ active: mode === 'login' }"
            @click="switchMode('login')"
          >
            账号登录
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'register'"
            :class="{ active: mode === 'register' }"
            @click="switchMode('register')"
          >
            新用户注册
          </button>
        </div>

        <p v-if="mode === 'register' && registeredCount === 0" class="auth-first-hint">
          首次使用本机工作台，创建一个学习者账号即可开始摸底画像。
        </p>

        <div v-if="errorMessage" class="auth-alert" role="alert">
          {{ errorMessage }}
        </div>

        <!-- 登录表单 -->
        <form v-if="mode === 'login'" class="auth-form" novalidate @submit.prevent="handleLoginSubmit">
          <label class="auth-field" :class="{ invalid: Boolean(fieldErrors.loginIdentifier) }">
            <span>用户名或邮箱</span>
            <input
              v-model="loginIdentifier"
              type="text"
              autocomplete="username"
              placeholder="输入用户名或邮箱"
              @blur="touched.loginIdentifier = true"
            />
            <small v-if="fieldErrors.loginIdentifier" class="field-err-msg">{{ fieldErrors.loginIdentifier }}</small>
          </label>

          <label class="auth-field" :class="{ invalid: Boolean(fieldErrors.loginPassword) }">
            <span>密码</span>
            <div class="password-input-wrap">
              <input
                v-model="loginPassword"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="输入登录密码"
                @blur="touched.loginPassword = true"
              />
              <button type="button" class="pwd-toggle" @click="showPassword = !showPassword">
                {{ showPassword ? '隐藏' : '显示' }}
              </button>
            </div>
            <small v-if="fieldErrors.loginPassword" class="field-err-msg">{{ fieldErrors.loginPassword }}</small>
          </label>

          <div class="auth-row-between">
            <label class="remember-check">
              <input v-model="rememberMe" type="checkbox" />
              <span>保持登录</span>
            </label>
            <button type="button" class="text-action-btn" @click="switchMode('register')">
              创建新账号 →
            </button>
          </div>

          <button type="submit" class="auth-submit-btn" :disabled="submitting">
            {{ submitting ? '正在验证…' : '登录进入学习空间' }}
          </button>
        </form>

        <!-- 注册表单（紧凑零滚动排版 + 实时校验） -->
        <form v-else class="auth-form" novalidate @submit.prevent="handleRegisterSubmit">
          <div class="auth-two-col">
            <label class="auth-field" :class="{ invalid: Boolean(fieldErrors.regUsername) }">
              <span>用户名</span>
              <input
                v-model="regUsername"
                type="text"
                autocomplete="username"
                placeholder="2–24 位字符"
                @blur="touched.regUsername = true"
              />
              <small v-if="fieldErrors.regUsername" class="field-err-msg">{{ fieldErrors.regUsername }}</small>
            </label>

            <label class="auth-field" :class="{ invalid: Boolean(fieldErrors.regEmail) }">
              <span>电子邮箱</span>
              <input
                v-model="regEmail"
                type="email"
                autocomplete="email"
                placeholder="name@example.com"
                @blur="touched.regEmail = true"
              />
              <small v-if="fieldErrors.regEmail" class="field-err-msg">{{ fieldErrors.regEmail }}</small>
            </label>
          </div>

          <div class="auth-field">
            <span>学习身份</span>
            <div class="role-pills">
              <button
                v-for="role in roleOptions"
                :key="role"
                type="button"
                class="role-pill-btn"
                :class="{ active: regRole === role }"
                @click="regRole = role"
              >
                {{ role }}
              </button>
            </div>
          </div>

          <label class="auth-field" :class="{ invalid: Boolean(fieldErrors.regPassword) }">
            <div class="field-row">
              <span>设置密码</span>
              <span v-if="regPassword" class="pwd-strength-label" :class="passwordStrength.tone">
                强度 · {{ passwordStrength.label }}
              </span>
            </div>
            <div class="password-input-wrap">
              <input
                v-model="regPassword"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="new-password"
                placeholder="至少 6 位，可点右侧核对输入"
                @blur="touched.regPassword = true"
              />
              <button type="button" class="pwd-toggle" @click="showPassword = !showPassword">
                {{ showPassword ? '隐藏' : '显示' }}
              </button>
            </div>
            <div v-if="regPassword" class="pwd-strength-track">
              <div
                class="pwd-strength-fill"
                :class="passwordStrength.tone"
                :style="{ width: `${passwordStrength.score}%` }"
              ></div>
            </div>
            <small v-if="fieldErrors.regPassword" class="field-err-msg">{{ fieldErrors.regPassword }}</small>
          </label>

          <button type="submit" class="auth-submit-btn" :disabled="submitting">
            {{ submitting ? '正在创建账号…' : '注册并进入学习空间' }}
          </button>

          <div class="auth-switch-hint">
            已有账号？
            <button type="button" class="text-action-btn" @click="switchMode('login')">
              直接登录
            </button>
          </div>
        </form>

        <div class="auth-divider"><span>或</span></div>

        <!-- 轻量克制的次级体验入口，不再抢主按钮视觉焦点 -->
        <button type="button" class="guest-ghost-btn" @click="handleGuestEntry">
          <span>免注册，以体验学习者快速浏览（退出重置进度）</span>
          <span aria-hidden="true">→</span>
        </button>
      </section>

      <footer v-if="healthStatus === 'error'" class="auth-center-footer quiet-auth-footer">
        <span class="quiet-dot-inline error">
          <span class="live-dot" aria-hidden="true"></span>
          服务暂未连接，请确认后端已启动
        </span>
      </footer>
    </div>
  </div>
</template>
