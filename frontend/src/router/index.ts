import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '../composables/useAuth'
import { useLearnerPortrait } from '../composables/useLearnerPortrait'
import { useWorkspaceData } from '../composables/useWorkspaceData'
import AuthView from '../views/AuthView.vue'
import DiagnosisView from '../views/DiagnosisView.vue'
import ExamSprintView from '../views/ExamSprintView.vue'
import FormulaSheetView from '../views/FormulaSheetView.vue'
import HomeView from '../views/HomeView.vue'
import LearnView from '../views/LearnView.vue'
import PendingView from '../views/PendingView.vue'
import PlanView from '../views/PlanView.vue'
import ReviewModeView from '../views/ReviewModeView.vue'

function resolveAdaptiveLearnConcept(): string {
  const { currentUser } = useAuth()
  const { isCompleted, summary } = useLearnerPortrait()
  const { home } = useWorkspaceData()
  const uid = currentUser.value?.userId

  // 1. 已完成摸底画像 -> 优先进入画像推荐的第一步考点
  if (isCompleted.value && summary.value.nextConcept) {
    return summary.value.nextConcept
  }

  // 2. 已设定学习目标 -> 进入目标考点（体验账号读取本次会话临时目标）
  if (currentUser.value?.isGuest && uid) {
    try {
      const raw = sessionStorage.getItem(`deeptutor.guest_profile.v1:${uid}`)
      if (raw) {
        const parsed = JSON.parse(raw) as { goal?: string }
        if (parsed?.goal) return parsed.goal
      }
    } catch {
      // ignore
    }
  } else if (home.value?.profile?.goal) {
    return home.value.profile.goal
  }

  // 3. 上次阅读考点 -> 续读
  if (uid) {
    try {
      const store = currentUser.value?.isGuest ? sessionStorage : localStorage
      const last = store.getItem(`deeptutor.last_learn.v1:${uid}`)
      if (last && /^K\d{2}$/.test(last)) return last
    } catch {
      // ignore
    }
  }

  // 4. 默认从第一章第一节起步
  return 'K01'
}

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/auth', name: 'auth', component: AuthView, meta: { public: true, authLayout: true } },
    { path: '/', name: 'home', component: HomeView },
    { path: '/diagnosis', name: 'diagnosis', component: DiagnosisView },
    { path: '/plan', name: 'plan', component: PlanView },
    { path: '/sprint', name: 'sprint', component: ExamSprintView },
    { path: '/tools/formulas', name: 'tools-formulas', component: FormulaSheetView },
    { path: '/tools/review', name: 'tools-review', component: ReviewModeView },
    { path: '/tools', redirect: '/tools/formulas' },
    { path: '/learn', name: 'learn-entry', redirect: () => `/learn/${resolveAdaptiveLearnConcept()}` },
    { path: '/learn/:id', name: 'learn', component: LearnView },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: PendingView,
      props: { title: '页面未找到', description: '这个地址暂时没有对应页面，请返回学习首页。' },
    },
  ],
})

router.beforeEach((to) => {
  const { isAuthenticated } = useAuth()
  if (!to.meta.public && !isAuthenticated.value) {
    return {
      name: 'auth',
      query: to.fullPath && to.fullPath !== '/' ? { redirect: to.fullPath } : undefined,
    }
  }
  if (to.name === 'auth' && isAuthenticated.value) {
    return { name: 'home' }
  }
  return true
})
