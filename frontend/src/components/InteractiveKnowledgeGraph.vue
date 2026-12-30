<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useLearnerPortrait } from '../composables/useLearnerPortrait'
import { usePracticeTracker } from '../composables/usePracticeTracker'
import { CHAPTER_SHORT_TITLES, REFERENCE_CANDIDATE_EDGES } from '../data/referenceTopology'
import { CHAPTER_NAMES } from '../types/api'
import type { GraphEdge, GraphNode } from '../types/api'

interface NodeStat {
  answered: number
  hits: number
}

const props = defineProps<{
  nodes: GraphNode[]
  edges: GraphEdge[]
  stats: Record<string, NodeStat>
  goalConcept?: string
}>()

const { portrait, isCompleted: portraitReady } = useLearnerPortrait()
const { byConcept: practiceByConcept } = usePracticeTracker()

const viewMode = ref<'constellation' | 'prereq'>('constellation')
const showReferenceTopology = ref(true)
const onlyWithChunks = ref(false)
const hoveredId = ref<string | null>(null)
const selectedId = ref<string>('')
const zoomLevel = ref(1)

// 一键学习路径推演（Pathfinder）
const pathTargetId = ref<string | null>(null)

// 首页摸底画像按知识点映射（实时联动染色）
const portraitRecordByConcept = computed(() => {
  const map: Record<string, { correct: boolean | null; cause: string }> = {}
  for (const r of portrait.value?.records ?? []) {
    map[r.concept] = { correct: r.correct, cause: r.cause }
  }
  return map
})

// 已人工审核发布的正式先修边集合
const publishedPrereqEdges = computed(() => props.edges.filter((e) => e.kind === 'requires_before'))
const publishedKeySet = computed(() => new Set(publishedPrereqEdges.value.map((e) => `${e.src}->${e.dst}`)))

// 课程参考拓扑候选边（自动剔除已在正式边中的重复对）
const candidateEdges = computed(() =>
  REFERENCE_CANDIDATE_EDGES.filter((e) => !publishedKeySet.value.has(`${e.src}->${e.dst}`)),
)

// 当前活跃的先修边池（用于悬停关联与路径推演）
const activePrereqPool = computed(() => {
  if (!showReferenceTopology.value) return publishedPrereqEdges.value
  return [
    ...publishedPrereqEdges.value,
    ...candidateEdges.value.filter((e) => e.kind === 'requires_before'),
  ]
})

// 默认选中目标知识点或 K30
watch(
  () => [props.nodes, props.goalConcept] as const,
  ([nodes, goal]) => {
    if (!nodes.length) return
    if (selectedId.value && nodes.some((n) => n.id === selectedId.value)) return
    if (goal && nodes.some((n) => n.id === goal)) {
      selectedId.value = goal
    } else if (nodes.some((n) => n.id === 'K30')) {
      selectedId.value = 'K30'
    } else {
      selectedId.value = nodes[0].id
    }
  },
  { immediate: true },
)

const nodeById = computed(() => {
  const map: Record<string, GraphNode> = {}
  for (const n of props.nodes) map[n.id] = n
  return map
})

const selectedNode = computed(() => nodeById.value[selectedId.value] ?? null)
const hoveredNode = computed(() => (hoveredId.value ? nodeById.value[hoveredId.value] ?? null : null))

// 节点综合状态（融合：学习目标 / 摸底薄弱点 / 摸底或核验已掌握 / 含已审教材 / 未知）
type NodeVisualState = 'weak' | 'mastered' | 'goal' | 'chunk' | 'idle'

function getNodeVisualState(node: GraphNode): NodeVisualState {
  const st = props.stats[node.id]
  if (st && st.answered > 0) {
    return st.hits / st.answered >= 0.7 ? 'mastered' : 'weak'
  }
  const prac = practiceByConcept.value[node.id]
  if (prac && prac.answered > 0) {
    return prac.hits / prac.answered >= 0.7 ? 'mastered' : 'weak'
  }
  const pRec = portraitRecordByConcept.value[node.id]
  if (pRec && pRec.correct === false) return 'weak'
  if (pRec && pRec.correct === true) return 'mastered'
  if (props.goalConcept && node.id === props.goalConcept) return 'goal'
  if (node.chunks.length > 0) return 'chunk'
  return 'idle'
}

function nodeStatusText(node: GraphNode): string {
  const st = props.stats[node.id]
  if (st && st.answered > 0) return `正式核验 ${st.hits}/${st.answered}`
  const prac = practiceByConcept.value[node.id]
  if (prac && prac.answered > 0) return `随堂练习 ${prac.hits}/${prac.answered}`
  const pRec = portraitRecordByConcept.value[node.id]
  if (pRec) {
    if (pRec.correct === true) return '摸底考核已掌握'
    if (pRec.correct === false) return '摸底暴露薄弱点'
    return '摸底跳过 · 未知'
  }
  if (node.chunks.length > 0) return `附 ${node.chunks.length} 条教材原文溯源`
  return '未测未知 · 可自由选学'
}

// 计算所选节点的直接上下游
const selectedUpstream = computed(() => {
  const seen = new Set<string>()
  return activePrereqPool.value
    .filter((e) => e.dst === selectedId.value)
    .map((e) => ({ node: nodeById.value[e.src], published: publishedKeySet.value.has(`${e.src}->${e.dst}`) }))
    .filter((item): item is { node: GraphNode; published: boolean } => {
      if (!item.node || seen.has(item.node.id)) return false
      seen.add(item.node.id)
      return true
    })
})

const selectedDownstream = computed(() => {
  const seen = new Set<string>()
  return activePrereqPool.value
    .filter((e) => e.src === selectedId.value)
    .map((e) => ({ node: nodeById.value[e.dst], published: publishedKeySet.value.has(`${e.src}->${e.dst}`) }))
    .filter((item): item is { node: GraphNode; published: boolean } => {
      if (!item.node || seen.has(item.node.id)) return false
      seen.add(item.node.id)
      return true
    })
})

// 路径推演（Pathfinder）：收集目标节点全部前置闭包并按章节/编号做拓扑排序
const plannedPath = computed(() => {
  const target = pathTargetId.value
  if (!target || !nodeById.value[target]) return [] as GraphNode[]

  const closure = new Set<string>([target])
  const queue = [target]
  while (queue.length) {
    const cur = queue.shift()!
    for (const e of activePrereqPool.value) {
      if (e.dst === cur && !closure.has(e.src) && nodeById.value[e.src]) {
        closure.add(e.src)
        queue.push(e.src)
      }
    }
  }

  // 子图 Kahn 拓扑排序（确保所有先修严格排在目标前面）
  const indeg: Record<string, number> = {}
  const adj: Record<string, string[]> = {}
  for (const id of closure) {
    indeg[id] = 0
    adj[id] = []
  }
  for (const e of activePrereqPool.value) {
    if (closure.has(e.src) && closure.has(e.dst)) {
      adj[e.src].push(e.dst)
      indeg[e.dst] += 1
    }
  }

  const ready = Array.from(closure).filter((id) => indeg[id] === 0).sort()
  const ordered: GraphNode[] = []
  while (ready.length) {
    const cur = ready.shift()!
    ordered.push(nodeById.value[cur])
    for (const nxt of adj[cur]) {
      indeg[nxt] -= 1
      if (indeg[nxt] === 0) {
        ready.push(nxt)
        ready.sort()
      }
    }
  }
  return ordered
})

const plannedOrderMap = computed(() => {
  const map: Record<string, number> = {}
  plannedPath.value.forEach((n, idx) => {
    map[n.id] = idx + 1
  })
  return map
})

const plannedEdgeKeySet = computed(() => {
  const ids = new Set(plannedPath.value.map((n) => n.id))
  const set = new Set<string>()
  for (const e of activePrereqPool.value) {
    if (ids.has(e.src) && ids.has(e.dst)) set.add(`${e.src}->${e.dst}`)
  }
  return set
})

const activeFocusId = computed(() => hoveredId.value || selectedId.value)

const relatedSet = computed(() => {
  const focus = activeFocusId.value
  const set = new Set<string>()
  if (!focus) return set
  set.add(focus)
  for (const e of activePrereqPool.value) {
    if (e.dst === focus) set.add(e.src)
    if (e.src === focus) set.add(e.dst)
  }
  return set
})

// 升级版星图画布几何（更宽裕、带中文标题、微错落星轨排布 + 常驻节点中文简称）
const SVG_W = 1040
const SVG_H = 520

const positionedNodes = computed(() => {
  const chapters = new Map<number, GraphNode[]>()
  for (const n of props.nodes) {
    const list = chapters.get(n.chapter) ?? []
    list.push(n)
    chapters.set(n.chapter, list)
  }
  const sortedChs = Array.from(chapters.keys()).sort((a, b) => a - b)
  const colCount = Math.max(sortedChs.length, 1)
  const padX = 78
  const usableW = SVG_W - padX * 2
  const colStep = colCount > 1 ? usableW / (colCount - 1) : 0

  const positions: Record<string, { x: number; y: number; node: GraphNode }> = {}
  const columns: { chapter: number; x: number; code: string; title: string; count: number }[] = []

  sortedChs.forEach((ch, colIdx) => {
    const baseX = padX + colIdx * colStep
    const list = chapters.get(ch) ?? []
    columns.push({
      chapter: ch,
      x: baseX,
      code: `CH${ch}`,
      title: CHAPTER_SHORT_TITLES[ch] || `第${ch}章`,
      count: list.length,
    })
    const topY = 92
    const bottomY = SVG_H - 40
    const rowStep = list.length > 1 ? (bottomY - topY) / (list.length - 1) : 0
    list.forEach((node, rowIdx) => {
      // 轻柔星轨左右微错落，打破死板直线同时防止文字重影
      const stagger = rowIdx % 2 === 0 ? -11 : 11
      const x = baseX + stagger
      const y = list.length > 1 ? topY + rowIdx * rowStep : (topY + bottomY) / 2
      positions[node.id] = { x, y, node }
    })
  })

  return { positions, columns }
})

function buildCurvePath(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const dx = b.x - a.x
  const absDx = Math.abs(dx)
  if (absDx < 36) {
    // 同章节点向右侧画轻柔小弧线
    const bend = 34
    return `M ${a.x} ${a.y} C ${a.x + bend} ${a.y}, ${b.x + bend} ${b.y}, ${b.x} ${b.y}`
  }
  const curve = Math.max(46, absDx * 0.42)
  return `M ${a.x} ${a.y} C ${a.x + curve} ${a.y}, ${b.x - curve} ${b.y}, ${b.x} ${b.y}`
}

const renderedCandidateEdges = computed(() => {
  if (!showReferenceTopology.value) return []
  const pos = positionedNodes.value.positions
  return candidateEdges.value
    .map((edge) => {
      const a = pos[edge.src]
      const b = pos[edge.dst]
      if (!a || !b) return null
      const key = `${edge.src}->${edge.dst}`
      const inPath = plannedEdgeKeySet.value.has(key)
      const active =
        inPath ||
        (!pathTargetId.value && (activeFocusId.value === edge.src || activeFocusId.value === edge.dst))
      return {
        key: `cand-${key}-${edge.kind}`,
        kind: edge.kind,
        d: buildCurvePath(a, b),
        active,
        inPath,
      }
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
})

const renderedPublishedEdges = computed(() => {
  const pos = positionedNodes.value.positions
  return publishedPrereqEdges.value
    .map((edge) => {
      const a = pos[edge.src]
      const b = pos[edge.dst]
      if (!a || !b) return null
      const key = `${edge.src}->${edge.dst}`
      const inPath = plannedEdgeKeySet.value.has(key)
      const active = inPath || activeFocusId.value === edge.src || activeFocusId.value === edge.dst
      return {
        key: `pub-${key}`,
        d: buildCurvePath(a, b),
        active,
        inPath,
      }
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
})

function isDimmed(node: GraphNode): boolean {
  if (pathTargetId.value) return !(node.id in plannedOrderMap.value)
  if (onlyWithChunks.value && node.chunks.length === 0) return true
  if (hoveredId.value && !relatedSet.value.has(node.id)) return true
  return false
}

function togglePathfinder(targetId: string) {
  if (pathTargetId.value === targetId) {
    pathTargetId.value = null
  } else {
    pathTargetId.value = targetId
    viewMode.value = 'constellation'
  }
}

function adjustZoom(delta: number) {
  zoomLevel.value = Math.min(1.45, Math.max(0.85, Number((zoomLevel.value + delta).toFixed(2))))
}

function resetZoom() {
  zoomLevel.value = 1
}

function shortName(name: string): string {
  return name.length > 5 ? `${name.slice(0, 5)}…` : name
}
</script>

<template>
  <section class="surface-card graph-studio">
    <div class="graph-toolbar">
      <div>
        <div class="section-kicker">INTERACTIVE KNOWLEDGE CONSTELLATION</div>
        <h2>交互式课程知识星图</h2>
      </div>
      <div class="graph-controls">
        <div class="segmented-control" role="tablist" aria-label="图谱视角切换">
          <button
            type="button"
            :class="{ active: viewMode === 'constellation' }"
            @click="viewMode = 'constellation'"
          >
            七章全景星图（{{ nodes.length }}）
          </button>
          <button
            type="button"
            :class="{ active: viewMode === 'prereq' }"
            @click="viewMode = 'prereq'"
          >
            核心先修焦点（{{ publishedPrereqEdges.length }} 边）
          </button>
        </div>

        <button
          v-if="viewMode === 'constellation'"
          type="button"
          class="filter-pill-btn"
          :class="{ active: showReferenceTopology }"
          @click="showReferenceTopology = !showReferenceTopology"
        >
          <span class="dot-slate" aria-hidden="true"></span>
          {{ showReferenceTopology ? '已叠加课程参考拓扑' : '叠加课程参考拓扑' }}
        </button>

        <button
          v-if="viewMode === 'constellation'"
          type="button"
          class="filter-pill-btn"
          :class="{ active: onlyWithChunks }"
          @click="onlyWithChunks = !onlyWithChunks"
        >
          <span class="dot-amber" aria-hidden="true"></span>
          仅高亮附原文溯源
        </button>
      </div>
    </div>

    <!-- 路径推演激活横幅 -->
    <div v-if="pathTargetId && plannedPath.length" class="pathfinder-banner">
      <div class="pathfinder-banner-copy">
        <span class="pf-badge">✦ 路径推演中</span>
        <strong>
          到达「{{ pathTargetId }} · {{ nodeById[pathTargetId]?.name }}」共需 {{ plannedPath.length }} 个节点（约 {{ plannedPath.length * 15 }} 分钟）
        </strong>
        <span class="pf-mode-note">{{ showReferenceTopology ? '基于完整课程参考 DAG 拓扑排序' : '仅基于已人工审核发布的先修边' }}</span>
      </div>
      <button type="button" class="mini-copy-btn" @click="pathTargetId = null">退出路径推演</button>
    </div>

    <div class="graph-workspace">
      <div class="graph-canvas-wrap">
        <!-- 模式 1：七章全景星图（支持缩放、中文标题、画像染色、双层拓扑与路径推演） -->
        <div v-if="viewMode === 'constellation'" class="svg-stage">
          <div class="svg-viewport">
            <!-- 缩放控制角标 -->
            <div class="zoom-controls" aria-label="画布缩放控制">
              <button type="button" title="缩小" @click="adjustZoom(-0.15)">−</button>
              <button type="button" title="复位 100%" @click="resetZoom">{{ Math.round(zoomLevel * 100) }}%</button>
              <button type="button" title="放大" @click="adjustZoom(0.15)">+</button>
            </div>

            <!-- 悬停悬浮气泡信息条 -->
            <Transition name="palette-fade">
              <div v-if="hoveredNode" class="graph-hover-toast">
                <strong>{{ hoveredNode.id }} · {{ hoveredNode.name }}</strong>
                <span>{{ CHAPTER_NAMES[hoveredNode.chapter] }} · {{ nodeStatusText(hoveredNode) }}</span>
              </div>
            </Transition>

            <div class="svg-scroll-canvas">
              <svg
                class="constellation-svg"
                :style="{ width: `${Math.round(zoomLevel * 100)}%` }"
                :viewBox="`0 0 ${SVG_W} ${SVG_H}`"
                role="img"
                aria-label="深度学习七章课程知识图谱星图"
              >
                <defs>
                  <marker id="arrow-ref" viewBox="0 0 10 10" refX="14" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                    <path d="M 0 2 L 10 5 L 0 8 z" fill="#94a3b8" />
                  </marker>
                  <marker id="arrow-ref-active" viewBox="0 0 10 10" refX="14" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#475569" />
                  </marker>
                  <marker id="arrow-pub" viewBox="0 0 10 10" refX="14" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#d99b00" />
                  </marker>
                  <filter id="warm-glow" x="-40%" y="-40%" width="180%" height="180%">
                    <feGaussianBlur stdDeviation="4" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                <!-- 章节泳道与中英文双标题 -->
                <g v-for="col in positionedNodes.columns" :key="col.chapter" class="svg-lane">
                  <line :x1="col.x" y1="62" :x2="col.x" :y2="SVG_H - 18" class="lane-guide" />
                  <rect :x="col.x - 42" y="10" width="84" height="42" rx="11" class="lane-header-box" />
                  <text :x="col.x" y="26" text-anchor="middle" class="lane-label">{{ col.code }}</text>
                  <text :x="col.x" y="43" text-anchor="middle" class="lane-cn-label">{{ col.title }}</text>
                </g>

                <!-- 底层：课程参考拓扑候选边（淡灰蓝细弧线） -->
                <g class="svg-ref-edges">
                  <path
                    v-for="edge in renderedCandidateEdges"
                    :key="edge.key"
                    :d="edge.d"
                    class="ref-edge-curve"
                    :class="[
                      `kind-${edge.kind}`,
                      {
                        active: edge.active,
                        'in-path': edge.inPath,
                        faded: Boolean(pathTargetId) && !edge.inPath,
                      },
                    ]"
                    :marker-end="edge.inPath ? 'url(#arrow-pub)' : edge.active ? 'url(#arrow-ref-active)' : edge.kind === 'requires_before' ? 'url(#arrow-ref)' : undefined"
                  />
                </g>

                <!-- 顶层：已人工审核发布的正式 requires_before 先修边（亮金流向线） -->
                <g class="svg-edges">
                  <path
                    v-for="edge in renderedPublishedEdges"
                    :key="edge.key"
                    :d="edge.d"
                    class="edge-curve"
                    :class="{ active: edge.active, 'in-path': edge.inPath, faded: Boolean(pathTargetId) && !edge.inPath }"
                    marker-end="url(#arrow-pub)"
                  />
                </g>

                <!-- 42 个知识点星图节点 -->
                <g class="svg-nodes">
                  <g
                    v-for="item in Object.values(positionedNodes.positions)"
                    :key="item.node.id"
                    class="graph-node"
                    :class="[
                      `tone-${getNodeVisualState(item.node)}`,
                      {
                        selected: selectedId === item.node.id,
                        'in-path': Boolean(plannedOrderMap[item.node.id]),
                        related: relatedSet.has(item.node.id) && activeFocusId !== item.node.id,
                        dimmed: isDimmed(item.node),
                      },
                    ]"
                    :transform="`translate(${item.x}, ${item.y})`"
                    tabindex="0"
                    role="button"
                    :aria-label="`${item.node.id} ${item.node.name}`"
                    @mouseenter="hoveredId = item.node.id"
                    @mouseleave="hoveredId = null"
                    @click="selectedId = item.node.id"
                    @keydown.enter.prevent="selectedId = item.node.id"
                  >
                    <!-- 脉冲光环（薄弱点 / 路径推演点 / 当前选中 / 含教材片段） -->
                    <circle
                      v-if="
                        getNodeVisualState(item.node) === 'weak' ||
                        plannedOrderMap[item.node.id] ||
                        selectedId === item.node.id ||
                        item.node.chunks.length > 0
                      "
                      :r="selectedId === item.node.id || plannedOrderMap[item.node.id] ? 18 : 14.5"
                      class="node-halo"
                      :class="{ 'weak-pulse': getNodeVisualState(item.node) === 'weak' }"
                    />

                    <!-- 节点核心圆 -->
                    <circle
                      :r="selectedId === item.node.id ? 12.5 : plannedOrderMap[item.node.id] ? 11.5 : item.node.chunks.length > 0 ? 10.5 : 9"
                      class="node-core"
                      :filter="selectedId === item.node.id || plannedOrderMap[item.node.id] ? 'url(#warm-glow)' : undefined"
                    />

                    <!-- 路径推演时显示步骤序号 ①②③，否则显示编号数字 -->
                    <text y="3.5" text-anchor="middle" class="node-code">
                      {{ plannedOrderMap[item.node.id] ? plannedOrderMap[item.node.id] : item.node.id.replace('K', '') }}
                    </text>

                    <!-- 常驻精简中文名，彻底解决“满屏数字看不懂” -->
                    <text y="21" text-anchor="middle" class="node-mini-name">
                      {{ shortName(item.node.name) }}
                    </text>
                  </g>
                </g>
              </svg>
            </div>
          </div>

          <div class="graph-legend">
            <span v-if="portraitReady"><i class="legend-dot weak"></i> 摸底薄弱点</span>
            <span v-if="portraitReady"><i class="legend-dot mastered"></i> 已掌握</span>
            <span><i class="legend-dot chunk"></i> 附教材原文溯源</span>
            <span><i class="legend-dot goal"></i> 学习目标</span>
            <span><i class="legend-dot idle"></i> 未测未知</span>
            <span class="legend-line"><i class="legend-gold"></i> 核心正式先修边</span>
            <span v-if="showReferenceTopology" class="legend-line"><i class="legend-ref"></i> 参考拓扑（候选待审核）</span>
          </div>
        </div>

        <!-- 模式 2：已发布先修焦点链路视图 -->
        <div v-else class="prereq-spotlight">
          <div v-if="publishedPrereqEdges.length" class="spotlight-flow">
            <div class="spotlight-col">
              <span class="spotlight-col-title">已人工审核先修节点</span>
              <button
                v-for="edge in publishedPrereqEdges"
                :key="`src-${edge.src}-${edge.dst}`"
                type="button"
                class="spotlight-card"
                :class="{ active: selectedId === edge.src }"
                @click="selectedId = edge.src"
              >
                <div class="spotlight-card-top">
                  <code>{{ edge.src }}</code>
                  <span class="chip-dot-badge warm">{{ nodeById[edge.src]?.chunks.length ?? 0 }} 片段</span>
                </div>
                <strong>{{ nodeById[edge.src]?.name || edge.src }}</strong>
                <small>{{ CHAPTER_NAMES[nodeById[edge.src]?.chapter ?? 1] }}</small>
              </button>
            </div>

            <div class="spotlight-connector" aria-hidden="true">
              <div class="connector-pill">requires_before</div>
              <div class="connector-line"></div>
              <div class="connector-arrow">→</div>
            </div>

            <div class="spotlight-col">
              <span class="spotlight-col-title">解锁目标知识点</span>
              <button
                v-for="dstId in Array.from(new Set(publishedPrereqEdges.map((e) => e.dst)))"
                :key="`dst-${dstId}`"
                type="button"
                class="spotlight-card target"
                :class="{ active: selectedId === dstId }"
                @click="selectedId = dstId"
              >
                <div class="spotlight-card-top">
                  <code>{{ dstId }}</code>
                  <span class="chip-dot-badge ok">{{ nodeById[dstId]?.chunks.length ?? 0 }} 片段</span>
                </div>
                <strong>{{ nodeById[dstId]?.name || dstId }}</strong>
                <small>{{ CHAPTER_NAMES[nodeById[dstId]?.chapter ?? 5] }}</small>
              </button>
            </div>
          </div>
          <p v-else class="muted-note">当前尚未发布正式先修边。</p>
        </div>
      </div>

      <!-- 右侧：深色高级节点检视器 + 一键路径推演面板 -->
      <aside v-if="selectedNode" class="graph-inspector" aria-label="选中知识点详情与路径推演">
        <div class="inspector-kicker">
          <span>{{ CHAPTER_NAMES[selectedNode.chapter] || `第 ${selectedNode.chapter} 章` }}</span>
          <span v-if="goalConcept === selectedNode.id" class="goal-chip">当前目标</span>
        </div>
        <h3>{{ selectedNode.id }} · {{ selectedNode.name }}</h3>

        <!-- 画像状态与错因提示（与首页摸底考核实时联动） -->
        <div class="inspector-status-pill" :class="getNodeVisualState(selectedNode)">
          <span>{{ nodeStatusText(selectedNode) }}</span>
          <small v-if="portraitRecordByConcept[selectedNode.id]?.cause">
            错因：{{ portraitRecordByConcept[selectedNode.id].cause }}
          </small>
        </div>

        <!-- 一键路径推演（Pathfinder）操作按钮 -->
        <button
          type="button"
          class="pathfinder-trigger-btn"
          :class="{ active: pathTargetId === selectedNode.id }"
          @click="togglePathfinder(selectedNode.id)"
        >
          <span>{{ pathTargetId === selectedNode.id ? '✕ 退出学习路径推演' : '✦ 推演到达此节点的学习路径' }}</span>
        </button>

        <!-- 推演结果时间线 -->
        <div v-if="pathTargetId && plannedPath.length" class="path-timeline">
          <div class="path-timeline-head">
            <span>推荐学习顺序（共 {{ plannedPath.length }} 步 · ~{{ plannedPath.length * 15 }} 分钟）</span>
          </div>
          <ol class="path-step-list">
            <li v-for="(stepNode, sIdx) in plannedPath" :key="stepNode.id">
              <button
                type="button"
                class="path-step-btn"
                :class="{ current: stepNode.id === selectedNode.id }"
                @click="selectedId = stepNode.id"
              >
                <span class="path-step-idx">{{ sIdx + 1 }}</span>
                <span class="path-step-name">{{ stepNode.id }} · {{ stepNode.name }}</span>
                <span v-if="getNodeVisualState(stepNode) === 'weak'" class="step-flag weak">薄弱</span>
                <span v-else-if="getNodeVisualState(stepNode) === 'mastered'" class="step-flag ok">已握</span>
              </button>
            </li>
          </ol>
        </div>

        <!-- 普通检视模式：直接上下游关系 -->
        <div v-else class="inspector-relations">
          <div class="rel-block">
            <span class="rel-label">直接上游先修（{{ selectedUpstream.length }}）</span>
            <div v-if="selectedUpstream.length" class="rel-chips">
              <button
                v-for="up in selectedUpstream"
                :key="up.node.id"
                type="button"
                class="rel-chip"
                :class="{ published: up.published }"
                @click="selectedId = up.node.id"
              >
                {{ up.node.id }} · {{ up.node.name }}{{ up.published ? ' ★' : '' }}
              </button>
            </div>
            <p v-else class="rel-empty">该节点为基础起点，无前置依赖</p>
          </div>

          <div class="rel-block">
            <span class="rel-label">直接下游解锁（{{ selectedDownstream.length }}）</span>
            <div v-if="selectedDownstream.length" class="rel-chips">
              <button
                v-for="down in selectedDownstream"
                :key="down.node.id"
                type="button"
                class="rel-chip"
                :class="{ published: down.published }"
                @click="selectedId = down.node.id"
              >
                {{ down.node.id }} · {{ down.node.name }}{{ down.published ? ' ★' : '' }}
              </button>
            </div>
            <p v-else class="rel-empty">已到达该分支的综合实战终点</p>
          </div>
        </div>

        <div class="inspector-footer">
          <RouterLink
            :to="pathTargetId && plannedPath.length ? `/learn/${plannedPath[0].id}` : `/learn/${selectedNode.id}`"
            class="primary-cta full-width"
          >
            {{ pathTargetId && plannedPath.length
              ? `从第 1 步（${plannedPath[0].id}）开始学习 →`
              : `精读 ${selectedNode.id} 讲义与练习 →` }}
          </RouterLink>
        </div>
      </aside>
    </div>
  </section>
</template>
