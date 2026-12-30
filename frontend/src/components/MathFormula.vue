<script setup lang="ts">
import { computed } from 'vue'
import katex from 'katex'

const props = withDefaults(
  defineProps<{
    expr: string
    display?: boolean
  }>(),
  { display: false },
)

const renderedHtml = computed(() => {
  try {
    return katex.renderToString(props.expr.trim(), {
      displayMode: props.display,
      throwOnError: false,
      strict: false,
      trust: false,
    })
  } catch {
    return ''
  }
})
</script>

<template>
  <span
    v-if="!display"
    class="katex-inline-wrap"
    v-html="renderedHtml"
  />
  <div
    v-else
    class="katex-display-wrap"
    v-html="renderedHtml"
  />
</template>
