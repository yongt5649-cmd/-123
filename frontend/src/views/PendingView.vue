<script setup lang="ts">
import { RouterLink } from 'vue-router'
defineProps<{ title: string; description: string }>()
</script>

<template>
  <section class="page-heading"><div class="eyebrow"><span class="small-line"></span> 深度学习 · 学习空间</div><h1>{{ title }}</h1></section>
  <section class="pending-card"><span class="pending-symbol" aria-hidden="true">D</span><el-tag type="info">尚未开放</el-tag><h2>正在为下一阶段做好准备</h2><p>{{ description }}</p><p class="muted">当前工程初始化阶段仅开放首页服务连接检查。</p><RouterLink to="/" class="return-link">返回学习首页 →</RouterLink></section>
</template>
