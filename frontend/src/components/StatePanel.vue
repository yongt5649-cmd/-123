<script setup lang="ts">
import { computed } from 'vue'
import type { UiState } from '../types/api'

const props = withDefaults(defineProps<{
  state: UiState
  title: string
  description: string
  code?: string
  retryable?: boolean
  retryLabel?: string
}>(), {
  code: '',
  retryable: false,
  retryLabel: '重试',
})

const emit = defineEmits<{ retry: [] }>()

const meta = computed(() => {
  switch (props.state) {
    case 'loading':
      return { tag: '处理中', tagType: 'info' as const, icon: '↻' }
    case 'ready':
      return { tag: '已完成', tagType: 'success' as const, icon: '✓' }
    case 'needs_input':
      return { tag: '待补充', tagType: 'warning' as const, icon: '?' }
    case 'error':
      return { tag: '加载失败', tagType: 'danger' as const, icon: '!' }
    default:
      return { tag: '初始空状态', tagType: 'info' as const, icon: '○' }
  }
})
</script>

<template>
  <section class="state-panel" :class="`state-${state}`" aria-live="polite" :aria-busy="state === 'loading'">
    <div class="state-panel-head">
      <span class="state-icon" :class="state" aria-hidden="true">{{ meta.icon }}</span>
      <div class="state-copy">
        <div class="state-topline">
          <el-tag :type="meta.tagType" effect="light">{{ meta.tag }}</el-tag>
          <span v-if="code" class="state-code">{{ code }}</span>
        </div>
        <h3>{{ title }}</h3>
        <p>{{ description }}</p>
      </div>
    </div>
    <div v-if="retryable || $slots.actions" class="state-actions">
      <el-button v-if="retryable" class="retry-button" type="primary" :loading="state === 'loading'" @click="emit('retry')">
        {{ retryLabel }}
      </el-button>
      <slot name="actions" />
    </div>
  </section>
</template>
