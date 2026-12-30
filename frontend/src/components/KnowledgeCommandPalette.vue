<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useWorkspaceData } from '../composables/useWorkspaceData'
import { CHAPTER_NAMES } from '../types/api'

interface PaletteItem {
  id: string
  kind: 'route' | 'concept'
  title: string
  subtitle: string
  badge?: string
  badgeTone?: 'warm' | 'success' | 'muted'
  to: string
  keywords: string
}

const router = useRouter()
const { graph, home, paletteOpen, closePalette, togglePalette } = useWorkspaceData()

const query = ref('')
const filterMode = ref<'all' | 'chunks' | 'prereq'>('all')
const activeIndex = ref(0)
const inputRef = ref<HTMLInputElement | null>(null)

const prereqConceptSet = computed(() => {
  const set = new Set<string>()
  for (const edge of graph.value?.edges ?? []) {
    if (edge.kind === 'requires_before') {
      set.add(edge.src)
      set.add(edge.dst)
    }
  }
  return set
})

const statMap = computed(() => {
  const map: Record<string, { answered: number; hits: number }> = {}
  for (const s of home.value?.stats ?? []) map[s.concept] = { answered: s.answered, hits: s.hits }
  return map
})

const routeShortcuts: PaletteItem[] = [
  { id: 'nav-home', kind: 'route', title: '学习首页 · 工作台与档案', subtitle: '查看服务状态、设定学习目标与每日分钟预算', badge: '首页', badgeTone: 'muted', to: '/', keywords: 'home shouye 首页 档案 设置 连接' },
  { id: 'nav-diagnosis', kind: 'route', title: '能力诊断 · 42 知识点热力矩阵', subtitle: '查看核验题覆盖热力图、错因记录与初测入口', badge: '诊断', badgeTone: 'muted', to: '/diagnosis', keywords: 'diagnosis zhenduan 诊断 热力图 核验题 初测' },
  { id: 'nav-plan', kind: 'route', title: '计划与图谱 · 交互式课程星图', subtitle: '探索七章拓扑结构、已发布先修关系与生效计划', badge: '图谱', badgeTone: 'muted', to: '/plan', keywords: 'plan graph tupu 计划 图谱 先修 拓扑' },
  { id: 'nav-formulas', kind: 'route', title: '工具 · 公式速查表', subtitle: '深度学习七章核心公式、符号口径与 LaTeX 一键复制', badge: '工具', badgeTone: 'warm', to: '/tools/formulas', keywords: 'formula gongshi 公式 速查 口径 latex 工具' },
  { id: 'nav-review', kind: 'route', title: '工具 · 复习模式（闪卡 / 遮罩速刷）', subtitle: '主动回忆闪卡、薄弱优先队列与间隔自评打卡', badge: '工具', badgeTone: 'warm', to: '/tools/review', keywords: 'review fuxi 复习 闪卡 记忆 遮罩 工具' },
  { id: 'nav-sprint', kind: 'route', title: '工具 · 考前冲刺工作台', subtitle: '投喂复习资料自动生成冲刺日程、高频演练与代码实操', badge: '工具', badgeTone: 'warm', to: '/sprint', keywords: 'sprint chongci 考前 冲刺 复习 备考 工具' },
  { id: 'nav-k30', kind: 'route', title: '精读示例 · K30 反向传播原文溯源', subtitle: '直达附原文溯源的《前向传播、反向传播和计算图》', badge: '精选', badgeTone: 'warm', to: '/learn/K30', keywords: 'k30 反向传播 链式法则 原文 讲义' },
]

const filteredItems = computed<PaletteItem[]>(() => {
  const q = query.value.trim().toLowerCase()
  const concepts: PaletteItem[] = (graph.value?.nodes ?? [])
    .filter((node) => {
      if (filterMode.value === 'chunks') return node.chunks.length > 0
      if (filterMode.value === 'prereq') return prereqConceptSet.value.has(node.id)
      return true
    })
    .map((node) => {
      const stat = statMap.value[node.id]
      const chapterName = CHAPTER_NAMES[node.chapter] || `第 ${node.chapter} 章`
      const badge = node.chunks.length > 0
        ? `${node.chunks.length} 片段`
        : stat && stat.answered > 0
          ? `${stat.hits}/${stat.answered}`
          : '未测'
      const badgeTone: PaletteItem['badgeTone'] = node.chunks.length > 0
        ? 'warm'
        : stat && stat.answered > 0
          ? 'success'
          : 'muted'
      return {
        id: `concept-${node.id}`,
        kind: 'concept',
        title: `${node.id} · ${node.name}`,
        subtitle: `${chapterName}${prereqConceptSet.value.has(node.id) ? ' · 含已发布先修边' : ''}`,
        badge,
        badgeTone,
        to: `/learn/${node.id}`,
        keywords: `${node.id} ${node.name} ${chapterName} ch${node.chapter}`.toLowerCase(),
      }
    })

  const pool = filterMode.value === 'all' ? [...routeShortcuts, ...concepts] : concepts
  if (!q) return pool.slice(0, 14)
  return pool.filter((item) => item.title.toLowerCase().includes(q) || item.keywords.includes(q)).slice(0, 18)
})

watch(filteredItems, () => {
  activeIndex.value = 0
})

watch(paletteOpen, async (open) => {
  if (open) {
    query.value = ''
    activeIndex.value = 0
    await nextTick()
    inputRef.value?.focus()
  }
})

function selectItem(item: PaletteItem) {
  closePalette()
  void router.push(item.to)
}

function handleGlobalKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    togglePalette()
    return
  }
  if (!paletteOpen.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    closePalette()
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    if (filteredItems.value.length) {
      activeIndex.value = (activeIndex.value + 1) % filteredItems.value.length
    }
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    if (filteredItems.value.length) {
      activeIndex.value = (activeIndex.value - 1 + filteredItems.value.length) % filteredItems.value.length
    }
  } else if (event.key === 'Enter') {
    const target = filteredItems.value[activeIndex.value]
    if (target) {
      event.preventDefault()
      selectItem(target)
    }
  }
}

onMounted(() => window.addEventListener('keydown', handleGlobalKeydown))
onUnmounted(() => window.removeEventListener('keydown', handleGlobalKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition name="palette-fade">
      <div v-if="paletteOpen" class="palette-backdrop" role="dialog" aria-modal="true" aria-label="知识星图快速跳转" @click.self="closePalette">
        <div class="palette-modal">
          <div class="palette-search-row">
            <span class="palette-search-icon" aria-hidden="true">⌘</span>
            <input
              ref="inputRef"
              v-model="query"
              type="text"
              class="palette-input"
              placeholder="搜索 42 个知识点（如 K30、反向传播、卷积）或页面入口..."
              autocomplete="off"
            />
            <kbd class="palette-kbd" @click="closePalette">ESC</kbd>
          </div>

          <div class="palette-filters" role="tablist" aria-label="筛选范围">
            <button type="button" class="filter-chip" :class="{ active: filterMode === 'all' }" @click="filterMode = 'all'">
              全部入口与考点
            </button>
            <button type="button" class="filter-chip" :class="{ active: filterMode === 'chunks' }" @click="filterMode = 'chunks'">
              附教材原文溯源
            </button>
            <button type="button" class="filter-chip" :class="{ active: filterMode === 'prereq' }" @click="filterMode = 'prereq'">
              已发布先修链路
            </button>
          </div>

          <div class="palette-results">
            <button
              v-for="(item, idx) in filteredItems"
              :key="item.id"
              type="button"
              class="palette-item"
              :class="{ active: idx === activeIndex }"
              @mouseenter="activeIndex = idx"
              @click="selectItem(item)"
            >
              <span class="palette-item-kind" :class="item.kind">{{ item.kind === 'route' ? '入口' : '考点' }}</span>
              <span class="palette-item-copy">
                <strong>{{ item.title }}</strong>
                <small>{{ item.subtitle }}</small>
              </span>
              <span v-if="item.badge" class="palette-item-badge" :class="item.badgeTone">{{ item.badge }}</span>
            </button>
            <div v-if="filteredItems.length === 0" class="palette-empty">
              没有匹配 “{{ query }}” 的知识点，试试输入 `K06`、`K29`、`K30` 或章节关键词。
            </div>
          </div>

          <div class="palette-footer">
            <span><kbd>↑</kbd> <kbd>↓</kbd> 切换 · <kbd>Enter</kbd> 直达 · <kbd>ESC</kbd> 关闭</span>
            <span>共 {{ graph?.nodes.length ?? 42 }} 课程节点</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
