<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useAiTutor } from '../composables/useAiTutor'
import type { CodingChallenge } from '../data/codingChallenges'

const props = defineProps<{
  challenge: CodingChallenge
  conceptId: string
  conceptName?: string
}>()

const { openCodingAnalysis } = useAiTutor()

const emit = defineEmits<{
  passed: [challengeId: string]
}>()

const code = ref(props.challenge.starterCode)
const checked = ref(false)
const showHint = ref(false)
const showSolution = ref(false)
const copied = ref(false)

watch(
  () => props.challenge.id,
  () => {
    code.value = props.challenge.starterCode
    checked.value = false
    showHint.value = false
    showSolution.value = false
  },
)

const lineNumbers = computed(() => {
  const count = Math.max(code.value.split('\n').length, 8)
  return Array.from({ length: count }, (_, i) => i + 1)
})

/** 剔除 Python 单行注释后再执行要点检测，避免 TODO 注释误触发通过。 */
const strippedCode = computed(() =>
  code.value
    .split('\n')
    .map((line) => line.replace(/#.*$/, ''))
    .join('\n'),
)

const checkResults = computed(() =>
  props.challenge.checks.map((rule) => {
    let ok = false
    try {
      ok = new RegExp(rule.pattern, 'm').test(strippedCode.value)
    } catch {
      ok = false
    }
    return { label: rule.label, ok }
  }),
)

const passedCount = computed(() => checkResults.value.filter((r) => r.ok).length)
const allPassed = computed(() => checked.value && checkResults.value.length > 0 && passedCount.value === checkResults.value.length)

function runCheck() {
  checked.value = true
  if (passedCount.value === checkResults.value.length && checkResults.value.length > 0) {
    emit('passed', props.challenge.id)
  }
}

function resetStarter() {
  code.value = props.challenge.starterCode
  checked.value = false
}

function loadSolution() {
  code.value = props.challenge.solutionCode
  checked.value = true
  emit('passed', props.challenge.id)
}

function handleTabKey(event: KeyboardEvent) {
  if (event.key !== 'Tab') return
  event.preventDefault()
  const el = event.target as HTMLTextAreaElement
  const start = el.selectionStart
  const end = el.selectionEnd
  code.value = `${code.value.slice(0, start)}    ${code.value.slice(end)}`
  window.requestAnimationFrame(() => {
    el.selectionStart = el.selectionEnd = start + 4
  })
}

function askAiCodeReview() {
  checked.value = true
  const failedChecks = checkResults.value.filter((r) => !r.ok).map((r) => r.label)
  const passedChecks = checkResults.value.filter((r) => r.ok).map((r) => r.label)
  openCodingAnalysis({
    conceptId: props.conceptId,
    conceptName: props.conceptName || props.conceptId,
    title: props.challenge.title,
    code: code.value,
    failedChecks,
    passedChecks,
    hint: props.challenge.hint,
  })
}

async function copyCode() {
  try {
    await navigator.clipboard.writeText(code.value)
    copied.value = true
    window.setTimeout(() => {
      copied.value = false
    }, 1800)
  } catch {
    copied.value = false
  }
}
</script>

<template>
  <section class="surface-card coding-lab-card" aria-label="PyTorch 手动编程实战">
    <div class="coding-lab-head">
      <div>
        <div class="coding-lab-kicker">
          <span class="section-kicker">HANDS-ON CODING LAB · 手动编程实战</span>
          <span class="difficulty-pill">{{ challenge.difficulty }}</span>
          <span v-if="allPassed" class="chip-dot-badge ok">✓ 编程要点已全部通过</span>
        </div>
        <h2>{{ challenge.title }}</h2>
      </div>
      <div class="coding-lab-actions">
        <button type="button" class="mini-copy-btn" @click="showHint = !showHint">
          {{ showHint ? '收起思路' : '思路提示' }}
        </button>
        <button type="button" class="mini-copy-btn" @click="showSolution = !showSolution">
          {{ showSolution ? '隐藏参考答案' : '参考答案' }}
        </button>
        <button type="button" class="mini-copy-btn" @click="resetStarter">重置模板</button>
        <button type="button" class="mini-copy-btn" @click="copyCode">
          {{ copied ? '已复制 ✓' : '复制代码' }}
        </button>
      </div>
    </div>

    <p class="coding-lab-prompt">{{ challenge.prompt }}</p>
    <div class="coding-expected-bar">
      <span>预期输出</span>
      <code>{{ challenge.expectedOutput }}</code>
    </div>

    <div v-if="showHint" class="coding-hint-box">
      <strong>实现思路提示：</strong>{{ challenge.hint }}
    </div>

    <!-- 交互式代码编辑工作区 -->
    <div class="code-editor-shell">
      <div class="code-editor-bar">
        <span>{{ conceptId.toLowerCase() }}_practice.py · Python / PyTorch</span>
        <span>支持 Tab 缩进 · 完成后点击下方「运行要点自检」</span>
      </div>
      <div class="code-editor-body">
        <div class="editor-gutter" aria-hidden="true">
          <span v-for="ln in lineNumbers" :key="ln">{{ ln }}</span>
        </div>
        <textarea
          v-model="code"
          class="editor-textarea"
          spellcheck="false"
          autocomplete="off"
          autocapitalize="off"
          rows="14"
          :aria-label="`编写 ${challenge.title} 代码`"
          @keydown="handleTabKey"
        />
      </div>
    </div>

    <!-- 底部操作与自检结果区 -->
    <div class="coding-lab-footer">
      <button type="button" class="primary-cta compact" @click="runCheck">
        ▶ 运行代码要点自检
      </button>
      <button type="button" class="ai-inline-trigger-btn" @click="askAiCodeReview">
        ✦ 让 AI 剖析我的代码
      </button>
      <span v-if="checked" class="check-summary-text" :class="{ ok: allPassed }">
        {{ allPassed
          ? `恭喜！全部 ${checkResults.length} 项核心实现要点均已通过，可复制到本机 PyTorch 环境实跑验证。`
          : `已通过 ${passedCount} / ${checkResults.length} 项实现要点，请补全下方未勾选部分。` }}
      </span>
    </div>

    <ul v-if="checked" class="coding-check-list" aria-live="polite">
      <li v-for="(item, idx) in checkResults" :key="idx" :class="{ ok: item.ok }">
        <span class="check-mark" aria-hidden="true">{{ item.ok ? '✓' : '○' }}</span>
        <span>{{ item.label }}</span>
      </li>
    </ul>

    <!-- 参考实现抽屉 -->
    <div v-if="showSolution" class="solution-drawer">
      <div class="code-card">
        <div class="code-card-bar">
          <span>参考实现（PyTorch 标准写法）</span>
          <button type="button" class="mini-copy-btn" @click="loadSolution">一键载入编辑器</button>
        </div>
        <pre><code>{{ challenge.solutionCode }}</code></pre>
      </div>
    </div>
  </section>
</template>
