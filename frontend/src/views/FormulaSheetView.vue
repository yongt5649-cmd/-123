<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import MathFormula from '../components/MathFormula.vue'
import { useAiTutor } from '../composables/useAiTutor'
import { ALL_CONCEPT_LECTURES } from '../data/courseLectures'
import { CHAPTER_NAMES } from '../types/api'

interface FormulaRow {
  uid: string
  conceptId: string
  conceptName: string
  chapter: number
  title: string
  latex: string
  note: string
}

interface ChapterSection {
  chapter: number
  title: string
  shortTitle: string
  rows: FormulaRow[]
  concepts: { id: string; name: string }[]
}

const { openCopilot } = useAiTutor()

const searchQuery = ref('')
const selectedChapter = ref<number | 'all'>('all')
const blindTestMode = ref(false)
const revealedIds = ref<Record<string, boolean>>({})
const copiedUid = ref<string | null>(null)

const allSections = computed<ChapterSection[]>(() => {
  const byChapter = new Map<number, ChapterSection>()

  const sortedLectures = Object.values(ALL_CONCEPT_LECTURES).sort((a, b) => {
    if (a.chapter !== b.chapter) return a.chapter - b.chapter
    return a.id.localeCompare(b.id)
  })

  for (const lec of sortedLectures) {
    let sec = byChapter.get(lec.chapter)
    if (!sec) {
      const fullName = CHAPTER_NAMES[lec.chapter] || `第 ${lec.chapter} 章`
      const shortTitle = fullName.includes('·') ? fullName.split('·')[1].trim() : fullName
      sec = {
        chapter: lec.chapter,
        title: `${lec.chapter}. ${shortTitle}`,
        shortTitle,
        rows: [],
        concepts: [],
      }
      byChapter.set(lec.chapter, sec)
    }

    sec.concepts.push({ id: lec.id, name: lec.name })
    lec.formulas.forEach((f, idx) => {
      sec!.rows.push({
        uid: `${lec.id}-${idx}`,
        conceptId: lec.id,
        conceptName: lec.name,
        chapter: lec.chapter,
        title: f.title,
        latex: f.latex,
        note: f.note,
      })
    })
  }

  return Array.from(byChapter.values()).sort((a, b) => a.chapter - b.chapter)
})

const totalFormulaCount = computed(() =>
  allSections.value.reduce((acc, s) => acc + s.rows.length, 0),
)

const filteredSections = computed<ChapterSection[]>(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return allSections.value
    .filter((s) => selectedChapter.value === 'all' || s.chapter === selectedChapter.value)
    .map((s) => {
      if (!q) return s
      const rows = s.rows.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.conceptId.toLowerCase().includes(q) ||
          r.conceptName.toLowerCase().includes(q) ||
          r.note.toLowerCase().includes(q) ||
          r.latex.toLowerCase().includes(q),
      )
      return { ...s, rows }
    })
    .filter((s) => s.rows.length > 0)
})

const visibleFormulaCount = computed(() =>
  filteredSections.value.reduce((acc, s) => acc + s.rows.length, 0),
)

function toggleBlindMode() {
  blindTestMode.value = !blindTestMode.value
  revealedIds.value = {}
}

function toggleReveal(uid: string) {
  revealedIds.value = {
    ...revealedIds.value,
    [uid]: !revealedIds.value[uid],
  }
}

async function copyLatex(row: FormulaRow) {
  try {
    await navigator.clipboard.writeText(row.latex)
    copiedUid.value = row.uid
    window.setTimeout(() => {
      if (copiedUid.value === row.uid) copiedUid.value = null
    }, 1500)
  } catch {
    // ignore clipboard fallback errors
  }
}

function askPandaAboutFormula(row: FormulaRow) {
  openCopilot({
    skill: 'explain',
    conceptId: row.conceptId,
    style: 'math',
  })
}
</script>

<template>
  <section class="formula-sheet-page">
    <!-- 顶部标题与记号约定 -->
    <header class="formula-sheet-header">
      <div class="formula-sheet-title-row">
        <div>
          <h1>公式速查</h1>
          <p class="formula-sheet-lead">
            只列深度学习七章课程最常用的核心公式与符号口径；完整推导、手算例题与 PyTorch 编程请点击各节下方的延伸讲义链接。
            记号约定：
            <MathFormula expr="\mathbf{x}\in\mathbb{R}^d" /> 特征向量，
            <MathFormula expr="\mathbf{W},\mathbf{b}" /> 权重与偏置，
            <MathFormula expr="\hat{y}" /> 模型预测，
            <MathFormula expr="\mathcal{L}" /> 损失函数，
            <MathFormula expr="\eta" /> 学习率，
            <MathFormula expr="B" /> 批大小，
            <MathFormula expr="C,H,W" /> 通道与特征图空间尺寸。
          </p>
        </div>
        <div class="formula-header-links">
          <RouterLink to="/tools/review" class="formula-tool-link">
            切换复习模式 →
          </RouterLink>
        </div>
      </div>

      <!-- 搜索、章节筛选与遮罩自测工具条 -->
      <div class="formula-toolbar">
        <label class="formula-search-box">
          <span class="formula-search-icon" aria-hidden="true">⌕</span>
          <input
            v-model="searchQuery"
            type="search"
            placeholder="检索公式名称、考点编号或符号（如 链式法则 / Softmax / K30 / Adam）…"
            aria-label="检索公式"
          />
        </label>

        <div class="formula-toolbar-right">
          <span class="formula-count-chip">
            显示 {{ visibleFormulaCount }} / {{ totalFormulaCount }} 条公式
          </span>
          <button
            type="button"
            class="formula-blind-btn"
            :class="{ active: blindTestMode }"
            @click="toggleBlindMode"
          >
            {{ blindTestMode ? '👁 显示全部公式' : '🙈 遮罩公式自测' }}
          </button>
        </div>
      </div>

      <nav class="formula-chapter-pills" aria-label="按章节快速筛选公式">
        <button
          type="button"
          class="formula-ch-pill"
          :class="{ active: selectedChapter === 'all' }"
          @click="selectedChapter = 'all'"
        >
          全部 7 章
        </button>
        <button
          v-for="sec in allSections"
          :key="sec.chapter"
          type="button"
          class="formula-ch-pill"
          :class="{ active: selectedChapter === sec.chapter }"
          @click="selectedChapter = sec.chapter"
        >
          {{ sec.chapter }}. {{ sec.shortTitle }}
        </button>
      </nav>
    </header>

    <!-- 空状态 -->
    <div v-if="filteredSections.length === 0" class="formula-empty-state">
      <p>没有找到与「{{ searchQuery }}」匹配的公式。</p>
      <button
        type="button"
        class="formula-reset-btn"
        @click="searchQuery = ''; selectedChapter = 'all'"
      >
        重置筛选条件
      </button>
    </div>

    <!-- 按章节呈现的学术三列表格 -->
    <div v-else class="formula-sections-list">
      <article
        v-for="sec in filteredSections"
        :id="`formula-ch-${sec.chapter}`"
        :key="sec.chapter"
        class="formula-section-block"
      >
        <div class="formula-section-head">
          <h2>{{ sec.title }}</h2>
          <span class="formula-sec-meta">{{ sec.rows.length }} 条公式 · {{ sec.concepts.length }} 个考点</span>
        </div>

        <div class="formula-table-scroll">
          <table class="formula-ref-table">
            <thead>
              <tr>
                <th class="col-item">项目</th>
                <th class="col-formula">公式 / 口径</th>
                <th class="col-note">说明</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in sec.rows" :key="row.uid">
                <td class="col-item">
                  <div class="formula-item-title">{{ row.title }}</div>
                  <RouterLink :to="`/learn/${row.conceptId}`" class="formula-concept-ref">
                    {{ row.conceptId }} · {{ row.conceptName }}
                  </RouterLink>
                </td>
                <td class="col-formula">
                  <div
                    v-if="blindTestMode && !revealedIds[row.uid]"
                    class="formula-masked-box"
                    role="button"
                    tabindex="0"
                    @click="toggleReveal(row.uid)"
                    @keydown.enter.prevent="toggleReveal(row.uid)"
                  >
                    <span>点击揭晓公式</span>
                  </div>
                  <div v-else class="formula-expr-cell">
                    <div class="formula-expr-math">
                      <MathFormula :expr="row.latex" />
                    </div>
                    <div class="formula-row-actions">
                      <button
                        v-if="blindTestMode"
                        type="button"
                        class="formula-mini-act"
                        title="重新遮罩"
                        @click="toggleReveal(row.uid)"
                      >
                        遮罩
                      </button>
                      <button
                        type="button"
                        class="formula-mini-act"
                        title="复制 LaTeX 源码"
                        @click="copyLatex(row)"
                      >
                        {{ copiedUid === row.uid ? '✓ 已复制' : 'LaTeX' }}
                      </button>
                      <button
                        type="button"
                        class="formula-mini-act accent"
                        title="唤起团子 AI 导师用严谨推导拆解"
                        @click="askPandaAboutFormula(row)"
                      >
                        问团子
                      </button>
                    </div>
                  </div>
                </td>
                <td class="col-note">
                  <p class="formula-note-text">{{ row.note }}</p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- 延伸讲义直达链（还原参考图底部风格） -->
        <div class="formula-ext-row">
          <span class="formula-ext-label">延伸：</span>
          <template v-for="(c, idx) in sec.concepts" :key="c.id">
            <RouterLink :to="`/learn/${c.id}`" class="formula-ext-link">
              {{ c.id }} {{ c.name }}
            </RouterLink>
            <span v-if="idx < sec.concepts.length - 1" class="formula-ext-sep" aria-hidden="true">·</span>
          </template>
        </div>
      </article>
    </div>
  </section>
</template>
