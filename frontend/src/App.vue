<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import AiTutorCopilot from './components/AiTutorCopilot.vue'
import AiVideoLessonPlayer from './components/AiVideoLessonPlayer.vue'
import KnowledgeCommandPalette from './components/KnowledgeCommandPalette.vue'
import { useAuth } from './composables/useAuth'
import { useWorkspaceData } from './composables/useWorkspaceData'

const route = useRoute()
const router = useRouter()
const { currentUser, avatarText, logout } = useAuth()
const { healthStatus, openPalette, refreshAll } = useWorkspaceData()

const isAuthLayout = computed(() => Boolean(route.meta.authLayout))
const isToolsActive = computed(
  () => route.path.startsWith('/tools') || route.path.startsWith('/sprint'),
)
const menuOpen = ref(false)
const menuRef = ref<HTMLElement | null>(null)
const toolsOpen = ref(false)
const toolsRef = ref<HTMLElement | null>(null)
let toolsCloseTimer: number | null = null

function openToolsMenu() {
  if (toolsCloseTimer !== null) {
    window.clearTimeout(toolsCloseTimer)
    toolsCloseTimer = null
  }
  toolsOpen.value = true
}

function scheduleCloseToolsMenu() {
  if (toolsCloseTimer !== null) window.clearTimeout(toolsCloseTimer)
  toolsCloseTimer = window.setTimeout(() => {
    toolsOpen.value = false
    toolsCloseTimer = null
  }, 130)
}

function toggleToolsMenu() {
  if (toolsCloseTimer !== null) {
    window.clearTimeout(toolsCloseTimer)
    toolsCloseTimer = null
  }
  toolsOpen.value = !toolsOpen.value
}

function closeToolsMenu() {
  if (toolsCloseTimer !== null) {
    window.clearTimeout(toolsCloseTimer)
    toolsCloseTimer = null
  }
  toolsOpen.value = false
}

function handleDocClick(event: MouseEvent) {
  const target = event.target as Node
  if (menuOpen.value && menuRef.value && !menuRef.value.contains(target)) {
    menuOpen.value = false
  }
  if (toolsOpen.value && toolsRef.value && !toolsRef.value.contains(target)) {
    closeToolsMenu()
  }
}

function handleDocKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    menuOpen.value = false
    closeToolsMenu()
  }
}

async function handleSignOut() {
  menuOpen.value = false
  logout()
  await router.replace({ name: 'auth' })
}

onMounted(() => {
  void refreshAll()
  document.addEventListener('click', handleDocClick)
  document.addEventListener('keydown', handleDocKeydown)
})

onUnmounted(() => {
  document.removeEventListener('click', handleDocClick)
  document.removeEventListener('keydown', handleDocKeydown)
  if (toolsCloseTimer !== null) window.clearTimeout(toolsCloseTimer)
})
</script>

<template>
  <div v-if="isAuthLayout" class="auth-frame">
    <RouterView />
  </div>

  <div v-else class="app-frame">
    <header class="topbar">
      <div class="nav-shell">
        <RouterLink to="/" class="brand" aria-label="DeepTutor 首页">
          <span class="brand-mark">D</span>
          <span class="brand-text">
            <strong>DeepTutor</strong>
            <small>深度学习自适应导师</small>
          </span>
        </RouterLink>

        <nav aria-label="主要导航">
          <RouterLink to="/" exact-active-class="selected">学习首页</RouterLink>
          <RouterLink to="/diagnosis" active-class="selected">能力诊断</RouterLink>
          <RouterLink to="/plan" active-class="selected">知识图谱</RouterLink>
          <RouterLink to="/learn" :class="{ selected: route.path.startsWith('/learn') }">讲义与练习</RouterLink>

          <div
            ref="toolsRef"
            class="nav-tools-wrap"
            @mouseenter="openToolsMenu"
            @mouseleave="scheduleCloseToolsMenu"
          >
            <button
              type="button"
              class="nav-tools-trigger"
              :class="{ selected: isToolsActive, open: toolsOpen }"
              :aria-expanded="toolsOpen"
              aria-haspopup="menu"
              @click="toggleToolsMenu"
            >
              <span>工具</span>
              <svg
                class="nav-tools-chevron"
                viewBox="0 0 12 12"
                width="12"
                height="12"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M2.5 4.25L6 7.75L9.5 4.25"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>

            <Transition name="tools-drop">
              <div v-if="toolsOpen" class="nav-tools-dropdown" role="menu" aria-label="学习工具菜单">
                <RouterLink
                  to="/tools/formulas"
                  class="nav-tools-item"
                  active-class="active"
                  role="menuitem"
                  @click="closeToolsMenu"
                >
                  公式速查
                </RouterLink>
                <RouterLink
                  to="/tools/review"
                  class="nav-tools-item"
                  active-class="active"
                  role="menuitem"
                  @click="closeToolsMenu"
                >
                  复习模式
                </RouterLink>
                <RouterLink
                  to="/sprint"
                  class="nav-tools-item"
                  active-class="active"
                  role="menuitem"
                  @click="closeToolsMenu"
                >
                  考前冲刺
                </RouterLink>
              </div>
            </Transition>
          </div>
        </nav>

        <div class="topbar-utilities">
          <button type="button" class="cmd-trigger" aria-label="打开知识快速检索" @click="openPalette">
            <span class="cmd-trigger-icon" aria-hidden="true">⌕</span>
            <span class="cmd-trigger-label">搜索知识点…</span>
            <kbd>Ctrl K</kbd>
          </button>

          <span
            v-if="healthStatus === 'error'"
            class="status-dot-chip error"
            title="当前无法连接后端服务"
          >
            <span class="live-dot" aria-hidden="true"></span>
            <span class="status-dot-text">服务离线</span>
          </span>

          <div v-if="currentUser" ref="menuRef" class="user-menu-wrap">
            <button
              type="button"
              class="user-trigger"
              :aria-expanded="menuOpen"
              aria-label="当前账号菜单"
              @click="menuOpen = !menuOpen"
            >
              <span class="user-avatar">{{ avatarText }}</span>
              <span class="user-name">{{ currentUser.username }}</span>
              <span class="user-caret" aria-hidden="true">▾</span>
            </button>

            <Transition name="palette-fade">
              <div v-if="menuOpen" class="user-dropdown" role="menu">
                <div class="user-dropdown-head">
                  <strong>{{ currentUser.username }}</strong>
                  <small>{{ currentUser.email }}</small>
                  <span class="user-role-tag">{{ currentUser.isGuest ? '体验模式' : currentUser.role }}</span>
                </div>
                <RouterLink to="/" class="dropdown-item" role="menuitem" @click="menuOpen = false">
                  我的学习画像
                </RouterLink>
                <RouterLink to="/plan" class="dropdown-item" role="menuitem" @click="menuOpen = false">
                  七章知识图谱
                </RouterLink>
                <button type="button" class="dropdown-item danger" role="menuitem" @click="handleSignOut">
                  退出 / 切换账号
                </button>
              </div>
            </Transition>
          </div>
        </div>
      </div>
    </header>

    <main class="main-shell">
      <RouterView v-slot="{ Component, route: curRoute }">
        <Transition name="page-shift" mode="out-in">
          <div :key="curRoute.fullPath" class="route-stage">
            <component :is="Component" />
          </div>
        </Transition>
      </RouterView>
    </main>

    <footer class="footer-shell">
      <div class="footer-brand">
        <span class="footer-dot" aria-hidden="true"></span>
        <span>DeepTutor · 知识图谱增强 RAG 与多智能体自适应学习系统</span>
      </div>
      <div class="footer-meta">
        <span>按 <kbd class="inline-kbd">Ctrl+K</kbd> 随时检索 42 个核心知识点</span>
      </div>
    </footer>

    <KnowledgeCommandPalette />
    <AiTutorCopilot />
    <AiVideoLessonPlayer />
  </div>
</template>
