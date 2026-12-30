<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import CodingLabCard from '../components/CodingLabCard.vue'
import MathFormula from '../components/MathFormula.vue'
import { useAiTutor } from '../composables/useAiTutor'
import { useAiVideo } from '../composables/useAiVideo'
import { useAuth } from '../composables/useAuth'
import { usePracticeTracker } from '../composables/usePracticeTracker'
import {
  SAMPLE_FINAL_EXAM_MATERIAL,
  buildExamSprintPlan,
  parseMaterialFile,
  polishSprintWithDeepSeek,
} from '../utils/examSprintEngine'
import type {
  ExamSprintPlan,
  SprintFocusMode,
  SprintQuestion,
  UploadedMaterialDoc,
} from '../utils/examSprintEngine'

const { currentUser } = useAuth()
const { recordPractice } = usePracticeTracker()
const { engineConfig, openMistakeAnalysis, openCopilot } = useAiTutor()
const { openAiVideo } = useAiVideo()

const SPRINT_STORAGE_PREFIX = 'deeptutor.exam_sprint_plan.v1'

function loadSavedPlan(uid?: string, isGuest?: boolean): ExamSprintPlan | null {
  if (!uid) return null
  try {
    const store = isGuest ? sessionStorage : localStorage
    const raw = store.getItem(`${SPRINT_STORAGE_PREFIX}:${uid}`)
    if (!raw) return null
    return JSON.parse(raw) as ExamSprintPlan
  } catch {
    return null
  }
}

function persistPlan(plan: ExamSprintPlan | null) {
  const uid = currentUser.value?.userId
  if (!uid) return
  try {
    const store = currentUser.value?.isGuest ? sessionStorage : localStorage
    if (plan) store.setItem(`${SPRINT_STORAGE_PREFIX}:${uid}`, JSON.stringify(plan))
    else store.removeItem(`${SPRINT_STORAGE_PREFIX}:${uid}`)
  } catch {
    // ignore quota errors
  }
}

// 资料投喂状态
const uploadedDocs = ref<UploadedMaterialDoc[]>([])
const pastedText = ref('')
const parsingFiles = ref(false)
const isDragging = ref(false)
const fileInputRef = ref<HTMLInputElement | null>(null)

// 冲刺参数
const examDays = ref(4)
const hoursPerDay = ref(2.5)
const focusMode = ref<SprintFocusMode>('highfreq')

// 生成结果与交互状态
const sprintPlan = ref<ExamSprintPlan | null>(loadSavedPlan(currentUser.value?.userId, currentUser.value?.isGuest))
const activeResultTab = ref<'schedule' | 'drills' | 'coding'>('schedule')
const drillAnswers = ref<Record<string, string | null>>({})
const flippedCards = ref<Record<string, boolean>>({})
const deepSeekTip = ref('')
const deepSeekLoading = ref(false)
const deepSeekErr = ref('')

watch(
  () => currentUser.value?.userId,
  (uid) => {
    sprintPlan.value = loadSavedPlan(uid, currentUser.value?.isGuest)
    drillAnswers.value = {}
    flippedCards.value = {}
    deepSeekTip.value = ''
  },
)

const totalFeedChars = computed(
  () => uploadedDocs.value.reduce((acc, d) => acc + d.charCount, 0) + pastedText.value.trim().length,
)

const canGenerate = computed(() => totalFeedChars.value >= 12)

const scheduleProgress = computed(() => {
  if (!sprintPlan.value) return { done: 0, total: 0, pct: 0 }
  let done = 0
  let total = 0
  for (const d of sprintPlan.value.days) {
    for (const t of d.tasks) {
      total += 1
      if (t.done) done += 1
    }
  }
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 }
})

const drillScore = computed(() => {
  if (!sprintPlan.value) return { answered: 0, correct: 0, total: 0 }
  let answered = 0
  let correct = 0
  for (const q of sprintPlan.value.questions) {
    if (q.id in drillAnswers.value && drillAnswers.value[q.id] !== null) {
      answered += 1
      if (drillAnswers.value[q.id] === q.answer) correct += 1
    }
  }
  return { answered, correct, total: sprintPlan.value.questions.length }
})

async function ingestFiles(fileList: FileList | File[]) {
  const files = Array.from(fileList)
  if (!files.length) return
  parsingFiles.value = true
  try {
    for (const file of files) {
      const parsed = await parseMaterialFile(file)
      uploadedDocs.value = [...uploadedDocs.value, parsed]
    }
  } finally {
    parsingFiles.value = false
  }
}

function handleFileInput(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files) void ingestFiles(input.files)
  input.value = ''
}

function handleDrop(e: DragEvent) {
  isDragging.value = false
  if (e.dataTransfer?.files) void ingestFiles(e.dataTransfer.files)
}

function removeDoc(id: string) {
  uploadedDocs.value = uploadedDocs.value.filter((d) => d.id !== id)
}

function loadSampleMaterial() {
  pastedText.value = SAMPLE_FINAL_EXAM_MATERIAL
}

function handleGeneratePlan() {
  if (!canGenerate.value) return
  const plan = buildExamSprintPlan({
    docs: uploadedDocs.value,
    pastedText: pastedText.value,
    examDays: examDays.value,
    hoursPerDay: hoursPerDay.value,
    focusMode: focusMode.value,
  })
  sprintPlan.value = plan
  persistPlan(plan)
  drillAnswers.value = {}
  flippedCards.value = {}
  deepSeekTip.value = ''
  deepSeekErr.value = ''
  activeResultTab.value = 'schedule'
}

function resetSprint() {
  sprintPlan.value = null
  persistPlan(null)
  drillAnswers.value = {}
  flippedCards.value = {}
  deepSeekTip.value = ''
  deepSeekErr.value = ''
}

function toggleTaskDone(dayIdx: number, taskId: string) {
  if (!sprintPlan.value) return
  const day = sprintPlan.value.days[dayIdx]
  const task = day?.tasks.find((t) => t.id === taskId)
  if (task) {
    task.done = !task.done
    persistPlan(sprintPlan.value)
  }
}

function answerDrill(q: SprintQuestion, choice: string | null) {
  if (q.id in drillAnswers.value) return
  drillAnswers.value = { ...drillAnswers.value, [q.id]: choice }
  const correct = choice === null ? null : choice === q.answer
  const cause = choice !== null && correct === false ? (q.causes[choice] || '概念理解偏差') : ''
  recordPractice({
    qid: q.id,
    concept: q.concept,
    choice,
    correct,
    cause,
  })
}

function askAiWrongDrill(q: SprintQuestion) {
  const chosen = drillAnswers.value[q.id]
  if (!chosen) return
  const chosenOpt = q.options.find((o) => o.key === chosen)
  const correctOpt = q.options.find((o) => o.key === q.answer)
  openMistakeAnalysis({
    conceptId: q.concept,
    conceptName: q.conceptName,
    prompt: q.prompt,
    userChoice: chosenOpt ? `${chosenOpt.key}. ${chosenOpt.text}` : chosen,
    correctAnswer: correctOpt ? `${correctOpt.key}. ${correctOpt.text}` : q.answer,
    cause: q.causes[chosen] || '概念混淆',
    explanation: q.explanation,
  })
}

function handleSprintCodingPassed(conceptId: string, challengeId: string) {
  recordPractice({
    qid: challengeId,
    concept: conceptId,
    choice: 'CODE_PASS',
    correct: true,
    cause: '',
  })
}

async function runDeepSeekPolish() {
  if (!sprintPlan.value || deepSeekLoading.value) return
  deepSeekLoading.value = true
  deepSeekErr.value = ''
  try {
    const rawExcerpt = [...uploadedDocs.value.map((d) => d.text), pastedText.value].join('\n').trim()
    const res = await polishSprintWithDeepSeek(
      sprintPlan.value,
      rawExcerpt || sprintPlan.value.aiStrategyNote,
      engineConfig.value,
    )
    if (res.ok) deepSeekTip.value = res.text
    else deepSeekErr.value = res.error
  } finally {
    deepSeekLoading.value = false
  }
}
</script>

<template>
  <section class="page-head-flex">
    <div>
      <div class="eyebrow"><span class="small-line"></span> 期末考前冲刺 · 资料投喂工作台</div>
      <h1>把老师发的资料直接喂给我，秒出复习方案与专属练习<span class="yellow-dot">。</span></h1>
      <p class="page-intro">
        无需按部就班从头学！直接拖入老师的 Word（.docx）、PPT（.pptx）、PDF、Markdown 或粘贴考试大纲，系统自动提取高频考点、编排按天冲刺计划并生成针对性模拟卷与 AI 动画微课。
      </p>
    </div>

    <div v-if="sprintPlan" class="page-head-actions">
      <button type="button" class="secondary-link ghost-btn" @click="resetSprint">
        重新投喂资料
      </button>
    </div>
  </section>

  <div class="entry-stack">
    <!-- ==================== 阶段 1：资料投喂与冲刺参数配置 ==================== -->
    <section class="surface-card sprint-ingest-card">
      <div class="sprint-ingest-grid">
        <!-- 左栏：多格式文件拖拽上传 + 文本粘贴 -->
        <div class="sprint-upload-col">
          <div class="sprint-col-head">
            <div>
              <span class="section-kicker">STEP 1 · 投喂老师复习资料</span>
              <h2>上传课件文档，或直接粘贴考试划重点</h2>
            </div>
            <button type="button" class="mini-copy-btn" @click="loadSampleMaterial">
              ✦ 一键载入期末复习大纲示例
            </button>
          </div>

          <div
            class="sprint-dropzone"
            :class="{ dragging: isDragging }"
            @dragover.prevent="isDragging = true"
            @dragleave.prevent="isDragging = false"
            @drop.prevent="handleDrop"
            @click="fileInputRef?.click()"
          >
            <input
              ref="fileInputRef"
              type="file"
              multiple
              accept=".txt,.md,.docx,.pptx,.pdf,.py,.csv,.json,.rst,.tex"
              class="sr-only-input"
              @change="handleFileInput"
            />
            <span class="drop-icon" aria-hidden="true">📂</span>
            <strong>{{ parsingFiles ? '正在解析文档内容…' : '点击选择或把老师发的资料拖到这里（支持多选）' }}</strong>
            <small>原生支持 .docx Word · .pptx 课件 · .pdf 文本型 · .md / .txt / .py（全部在本机浏览器解析，不上传外网）</small>
          </div>

          <!-- 已投喂文档列表 -->
          <div v-if="uploadedDocs.length" class="uploaded-doc-list">
            <div v-for="doc in uploadedDocs" :key="doc.id" class="uploaded-doc-chip">
              <div class="doc-chip-main">
                <span class="doc-ext-tag">{{ doc.ext.toUpperCase() }}</span>
                <div>
                  <strong>{{ doc.name }}</strong>
                  <small>已提取 {{ doc.charCount }} 字{{ doc.warning ? ` · ⚠ ${doc.warning}` : '' }}</small>
                </div>
              </div>
              <button type="button" class="doc-remove-btn" aria-label="移除文件" @click="removeDoc(doc.id)">✕</button>
            </div>
          </div>

          <label class="sprint-paste-box">
            <span>或者直接粘贴老师发的复习提纲 / 群公告 / 重点笔记（可与上传文件叠加）</span>
            <textarea
              v-model="pastedText"
              rows="6"
              placeholder="例如：期末考试重点考反向传播推导、计算图、CrossEntropyLoss、梯度消失、二维卷积输出尺寸公式与 LeNet…"
            ></textarea>
          </label>
        </div>

        <!-- 右栏：冲刺倒计时与侧重策略 -->
        <div class="sprint-config-col">
          <span class="section-kicker">STEP 2 · 设定冲刺目标</span>
          <h2>定制你的考前节奏</h2>

          <div class="studio-field">
            <div class="field-row">
              <span>距离考试还有</span>
              <strong>{{ examDays }} 天</strong>
            </div>
            <input v-model.number="examDays" type="range" min="1" max="14" step="1" class="studio-range" />
            <div class="preset-chips">
              <button v-for="d in [1, 3, 5, 7]" :key="d" type="button" :class="{ active: examDays === d }" @click="examDays = d">
                {{ d }} 天冲刺
              </button>
            </div>
          </div>

          <div class="studio-field">
            <div class="field-row">
              <span>每天可投入复习时长</span>
              <strong>{{ hoursPerDay }} 小时 / 天</strong>
            </div>
            <input v-model.number="hoursPerDay" type="range" min="1" max="8" step="0.5" class="studio-range" />
            <div class="preset-chips">
              <button v-for="h in [1.5, 2.5, 4, 6]" :key="h" type="button" :class="{ active: hoursPerDay === h }" @click="hoursPerDay = h">
                {{ h }}h
              </button>
            </div>
          </div>

          <div class="studio-field">
            <span>考前提分侧重</span>
            <div class="sprint-focus-pills">
              <button
                type="button"
                :class="{ active: focusMode === 'highfreq' }"
                @click="focusMode = 'highfreq'"
              >
                <strong>考前速通高频</strong>
                <small>保底抢分 · 优先覆盖必考大头</small>
              </button>
              <button
                type="button"
                :class="{ active: focusMode === 'derivation' }"
                @click="focusMode = 'derivation'"
              >
                <strong>推导计算强化</strong>
                <small>偏重公式推导、计算图与维度计算</small>
              </button>
              <button
                type="button"
                :class="{ active: focusMode === 'coding' }"
                @click="focusMode = 'coding'"
              >
                <strong>代码与综合大题</strong>
                <small>聚焦 PyTorch 代码题与工程避坑</small>
              </button>
            </div>
          </div>

          <div class="sprint-generate-bar">
            <div class="feed-meter">
              当前已投喂资料量：<strong>{{ totalFeedChars }} 字</strong>（{{ uploadedDocs.length }} 个文件）
            </div>
            <button
              type="button"
              class="primary-cta full-width"
              :disabled="!canGenerate"
              @click="handleGeneratePlan"
            >
              ✦ 解析资料，生成专属复习方案与练习 →
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== 阶段 2：专属期末复习方案 + 定向练习卷 + 编程题 ==================== -->
    <template v-if="sprintPlan">
      <!-- 策略总览与命中考点热区 -->
      <section class="surface-card sprint-summary-card">
        <div class="sprint-summary-head">
          <div>
            <span class="section-kicker">CUSTOM EXAM SPRINT PLAN · 资料解析完成</span>
            <h2>专属 {{ sprintPlan.examDays }} 天期末冲刺方案已生成</h2>
          </div>
          <div class="sprint-summary-actions">
            <button
              type="button"
              class="ai-inline-trigger-btn"
              :disabled="deepSeekLoading"
              @click="runDeepSeekPolish"
            >
              {{ deepSeekLoading ? 'DeepSeek 研判中…' : '✦ DeepSeek 押题策略增强' }}
            </button>
            <button
              type="button"
              class="mini-copy-btn"
              @click="openCopilot({ skill: 'explain', conceptId: sprintPlan.matchedConcepts[0]?.conceptId || 'K30' })"
            >
              唤起 AI 导师答疑
            </button>
          </div>
        </div>

        <p class="sprint-strategy-lead">{{ sprintPlan.aiStrategyNote }}</p>

        <div v-if="deepSeekTip" class="sprint-deepseek-box">
          <strong>✦ DeepSeek 基于你上传资料的专属押题建议：</strong>
          <p>{{ deepSeekTip }}</p>
        </div>
        <p v-if="deepSeekErr" class="sprint-deepseek-err">{{ deepSeekErr }}</p>

        <!-- 命中高频考点矩阵 -->
        <div class="sprint-hit-chips">
          <div v-for="hit in sprintPlan.matchedConcepts" :key="hit.conceptId" class="sprint-hit-chip" :class="hit.priority === '核心必考' ? 'core' : hit.priority === '前置热身' ? 'warmup' : 'high'">
            <div class="hit-chip-top">
              <strong>{{ hit.conceptId }} · {{ hit.name }}</strong>
              <span class="hit-pri">{{ hit.priority }}</span>
            </div>
            <small>命中：{{ hit.matchedTerms.join(' / ') }}</small>
            <div class="hit-chip-actions">
              <RouterLink :to="`/learn/${hit.conceptId}`">讲义</RouterLink>
              <button type="button" @click="openAiVideo(hit.conceptId)">🎬 视频讲解</button>
            </div>
          </div>
        </div>
      </section>

      <!-- 三大结果工作区切换 -->
      <div class="sprint-result-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          :class="{ active: activeResultTab === 'schedule' }"
          @click="activeResultTab = 'schedule'"
        >
          📅 冲刺日程表（完成 {{ scheduleProgress.done }}/{{ scheduleProgress.total }}）
        </button>
        <button
          type="button"
          role="tab"
          :class="{ active: activeResultTab === 'drills' }"
          @click="activeResultTab = 'drills'"
        >
          ✎ 资料定向模拟卷（{{ sprintPlan.questions.length }} 题 + {{ sprintPlan.recallCards.length }} 张回忆卡）
        </button>
        <button
          type="button"
          role="tab"
          :class="{ active: activeResultTab === 'coding' }"
          @click="activeResultTab = 'coding'"
        >
          💻 考前必敲 PyTorch 代码题（{{ sprintPlan.codingLabs.length }} 题）
        </button>
      </div>

      <!-- TAB 1: 按天冲刺时间表 -->
      <section v-if="activeResultTab === 'schedule'" class="surface-card sprint-schedule-panel">
        <div class="schedule-progress-bar">
          <div>
            <strong>整体冲刺完成度：{{ scheduleProgress.pct }}%</strong>
            <span>（已打卡 {{ scheduleProgress.done }} / {{ scheduleProgress.total }} 项任务）</span>
          </div>
          <div class="runner-progress-track">
            <div class="runner-progress-fill" :style="{ width: `${scheduleProgress.pct}%` }"></div>
          </div>
        </div>

        <div class="sprint-days-grid">
          <article v-for="(day, dIdx) in sprintPlan.days" :key="day.day" class="sprint-day-card">
            <header class="sprint-day-head">
              <div>
                <span class="day-badge">DAY {{ day.day }}</span>
                <h3>{{ day.theme }}</h3>
              </div>
              <span class="day-time-pill">预计 {{ day.totalMinutes }} 分钟</span>
            </header>

            <div class="sprint-task-list">
              <div v-for="task in day.tasks" :key="task.id" class="sprint-task-row" :class="{ done: task.done }">
                <label class="sprint-task-check">
                  <input type="checkbox" :checked="task.done" @change="toggleTaskDone(dIdx, task.id)" />
                  <span class="sprint-task-body">
                    <span class="sprint-task-title-line">
                      <strong>{{ task.title }}</strong>
                      <span class="sprint-task-tag" :class="task.tag === '核心必考' ? 'core' : task.tag === '前置热身' ? 'warmup' : 'normal'">
                        {{ task.tag }}
                      </span>
                      <small>{{ task.minutes }} 分钟</small>
                    </span>
                    <span class="sprint-task-detail">{{ task.detail }}</span>
                  </span>
                </label>

                <div v-if="task.conceptId" class="sprint-task-btns">
                  <button type="button" class="mini-copy-btn" @click="openAiVideo(task.conceptId)">
                    🎬 AI 视频
                  </button>
                  <RouterLink :to="`/learn/${task.conceptId}`" class="mini-copy-btn link-btn">
                    精读讲义 →
                  </RouterLink>
                </div>
                <div v-else class="sprint-task-btns">
                  <button type="button" class="mini-copy-btn" @click="activeResultTab = 'drills'">
                    去刷模拟卷 →
                  </button>
                </div>
              </div>
            </div>
          </article>
        </div>
      </section>

      <!-- TAB 2: 资料定向模拟卷 + 资料原生回忆卡 -->
      <div v-else-if="activeResultTab === 'drills'" class="entry-stack">
        <section class="surface-card">
          <div class="practice-head">
            <div>
              <span class="section-kicker">MATERIAL-TARGETED EXAM · 资料定向模拟选择题</span>
              <h2>按你投喂资料精准抽取的 {{ sprintPlan.questions.length }} 道冲刺题</h2>
              <p class="muted-note">作答成绩自动同步至「能力诊断」热力矩阵，错题可直接唤起 AI 导师溯源先修知识点。</p>
            </div>
            <div class="practice-head-actions">
              <span class="practice-score-pill">
                已答 {{ drillScore.answered }}/{{ drillScore.total }} · 正确 {{ drillScore.correct }}
              </span>
              <button v-if="Object.keys(drillAnswers).length" type="button" class="mini-copy-btn" @click="drillAnswers = {}">
                重做本卷
              </button>
            </div>
          </div>

          <div class="practice-card-list">
            <article v-for="(q, qIdx) in sprintPlan.questions" :key="q.id" class="practice-q-card">
              <div class="practice-q-top">
                <div class="runner-meta">
                  <el-tag type="warning" effect="light">第 {{ qIdx + 1 }} 题</el-tag>
                  <el-tag type="info" effect="light">{{ q.concept }} · {{ q.conceptName }}</el-tag>
                  <span class="difficulty-pill">{{ q.difficulty }}</span>
                  <span class="adaptive-reason-pill">{{ q.hitReason }}</span>
                </div>
                <button type="button" class="mini-copy-btn" @click="openAiVideo(q.concept)">
                  🎬 看本考点 AI 视频
                </button>
              </div>

              <h3 class="practice-q-prompt">{{ q.prompt }}</h3>
              <div v-if="q.formula" class="runner-formula-box compact">
                <MathFormula :expr="q.formula" display />
              </div>

              <div class="runner-options">
                <button
                  v-for="opt in q.options"
                  :key="opt.key"
                  type="button"
                  class="runner-option"
                  :class="{
                    selected: drillAnswers[q.id] === opt.key,
                    correct: q.id in drillAnswers && opt.key === q.answer,
                    wrong: q.id in drillAnswers && drillAnswers[q.id] === opt.key && opt.key !== q.answer,
                  }"
                  :disabled="q.id in drillAnswers"
                  @click="answerDrill(q, opt.key)"
                >
                  <span class="opt-key">{{ opt.key }}</span>
                  <span class="opt-text">{{ opt.text }}</span>
                </button>
              </div>

              <div v-if="!(q.id in drillAnswers)" class="runner-skip-bar">
                <button type="button" class="secondary-link ghost-btn" @click="answerDrill(q, null)">
                  直接看解析 / 跳过
                </button>
              </div>

              <div
                v-else
                class="runner-feedback"
                :class="drillAnswers[q.id] === q.answer ? 'ok' : drillAnswers[q.id] === null ? 'skip' : 'err'"
              >
                <div class="feedback-title">
                  <strong>
                    {{ drillAnswers[q.id] === q.answer ? '✓ 掌握扎实！' : drillAnswers[q.id] === null ? '○ 已跳过' : `✕ 正确答案是 ${q.answer}` }}
                  </strong>
                  <span v-if="drillAnswers[q.id] && drillAnswers[q.id] !== q.answer && q.causes[drillAnswers[q.id]!]" class="cause-chip">
                    错因：{{ q.causes[drillAnswers[q.id]!] }}
                  </span>
                </div>
                <p>{{ q.explanation }}</p>
                <button
                  v-if="drillAnswers[q.id] && drillAnswers[q.id] !== q.answer"
                  type="button"
                  class="ai-inline-trigger-btn subtle"
                  @click="askAiWrongDrill(q)"
                >
                  ✦ 让 AI 导师剖析这道错题并溯源前置 →
                </button>
              </div>
            </article>
          </div>
        </section>

        <!-- 资料原生主动回忆翻转卡 -->
        <section v-if="sprintPlan.recallCards.length" class="surface-card">
          <span class="section-kicker">ACTIVE RECALL FROM YOUR DOCS · 资料原句主动回忆自测卡</span>
          <h2 style="margin-top:4px">直接从你上传资料提炼的 {{ sprintPlan.recallCards.length }} 张重点抽背卡</h2>
          <p class="muted-note">先在脑海里复述一遍，再点击卡片翻面核对老师原文要点。</p>

          <div class="recall-card-grid">
            <button
              v-for="card in sprintPlan.recallCards"
              :key="card.id"
              type="button"
              class="recall-card"
              :class="{ flipped: flippedCards[card.id] }"
              @click="flippedCards = { ...flippedCards, [card.id]: !flippedCards[card.id] }"
            >
              <span class="recall-src">来源 · {{ card.sourceName }}</span>
              <strong v-if="!flippedCards[card.id]" class="recall-prompt">{{ card.prompt }}</strong>
              <p v-else class="recall-answer">{{ card.answer }}</p>
              <span class="recall-cue">{{ flippedCards[card.id] ? '点击翻回题目 ↺' : '点击翻看资料原句要点 →' }}</span>
            </button>
          </div>
        </section>
      </div>

      <!-- TAB 3: 考前必敲 PyTorch 代码实战 -->
      <div v-else class="entry-stack">
        <CodingLabCard
          v-for="lab in sprintPlan.codingLabs"
          :key="lab.challenge.id"
          :challenge="lab.challenge"
          :concept-id="lab.conceptId"
          :concept-name="lab.conceptName"
          @passed="(cid) => handleSprintCodingPassed(lab.conceptId, cid)"
        />
      </div>
    </template>
  </div>
</template>
