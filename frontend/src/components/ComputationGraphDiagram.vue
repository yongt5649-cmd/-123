<script setup lang="ts">
import { computed, ref } from 'vue'
import MathFormula from './MathFormula.vue'

interface DiagramNodeInfo {
  id: string
  label: string
  kind: 'var' | 'op'
  role: string
  formula: string
  detail: string
}

const flowMode = ref<'forward' | 'backward'>('forward')
const selectedNodeId = ref<string>('J')

const nodeInfos: Record<string, DiagramNodeInfo> = {
  x: { id: 'x', label: 'x', kind: 'var', role: '输入样本向量', formula: '\\mathbf{x} \\in \\mathbb{R}^d', detail: '长度为 d 的单个样本输入特征向量，是前向传播的起点。' },
  W1: { id: 'W1', label: 'W⁽¹⁾', kind: 'var', role: '隐藏层权重参数', formula: '\\mathbf{W}^{(1)} \\in \\mathbb{R}^{h \\times d}', detail: '同时参与“前向隐层线性变换 z”和“L2 正则项 s”两条路径，反向梯度为两路径之和。' },
  z: { id: 'z', label: 'z', kind: 'var', role: '隐藏层线性中间变量', formula: '\\mathbf{z} = \\mathbf{W}^{(1)}\\mathbf{x} \\in \\mathbb{R}^h', detail: '反向梯度 ∂J/∂z = (∂J/∂h) ⊙ φ\'(z)，需保留至反向传播结束。' },
  h: { id: 'h', label: 'h', kind: 'var', role: '隐藏层激活向量', formula: '\\mathbf{h} = \\phi(\\mathbf{z}) \\in \\mathbb{R}^h', detail: '经激活函数 φ 逐元素变换后的隐藏表示；反向计算 ∂J/∂W⁽²⁾ 时需要直接复用它。' },
  W2: { id: 'W2', label: 'W⁽²⁾', kind: 'var', role: '输出层权重参数', formula: '\\mathbf{W}^{(2)} \\in \\mathbb{R}^{q \\times h}', detail: '最接近输出层的参数，梯度为 (∂J/∂o)hᵀ + λW⁽²⁾。' },
  o: { id: 'o', label: 'o', kind: 'var', role: '输出层预测向量', formula: '\\mathbf{o} = \\mathbf{W}^{(2)}\\mathbf{h} \\in \\mathbb{R}^q', detail: '输出层线性映射结果，送入损失函数 l 与真实标签 y 比对。' },
  L: { id: 'L', label: 'L', kind: 'var', role: '单样本数据损失', formula: 'L = l(\\mathbf{o}, y)', detail: '度量模型预测 o 与真实标签 y 的差异；∂J/∂L = 1。' },
  s: { id: 's', label: 's', kind: 'var', role: 'L2 权重衰减正则项', formula: 's = \\frac{\\lambda}{2}(\\|\\mathbf{W}^{(1)}\\|_F^2 + \\|\\mathbf{W}^{(2)}\\|_F^2)', detail: '惩罚过大权重防止过拟合，对权重求偏导分别贡献 λW⁽¹⁾ 和 λW⁽²⁾。' },
  J: { id: 'J', label: 'J', kind: 'var', role: '最终目标函数', formula: 'J = L + s', detail: '反向传播的起点：从 ∂J/∂L = 1、∂J/∂s = 1 出发，沿箭头逆向逐层回传梯度。' },
}

const activeInfo = computed(() => nodeInfos[selectedNodeId.value] ?? nodeInfos.J)
</script>

<template>
  <figure class="cg-figure" aria-label="交互式单隐藏层神经网络计算图">
    <div class="cg-header">
      <div>
        <span class="cg-kicker">INTERACTIVE COMPUTATION GRAPH</span>
        <h4>单隐藏层 MLP 计算图（正方形 = 变量 · 圆圈 = 操作符）</h4>
      </div>
      <div class="segmented-control" role="tablist" aria-label="计算图方向切换">
        <button type="button" :class="{ active: flowMode === 'forward' }" @click="flowMode = 'forward'">
          前向传播数据流 →
        </button>
        <button type="button" :class="{ active: flowMode === 'backward' }" @click="flowMode = 'backward'">
          ← 反向传播梯度流
        </button>
      </div>
    </div>

    <div class="cg-canvas-wrap">
      <svg viewBox="0 0 780 245" class="cg-svg" :class="`mode-${flowMode}`" role="img" aria-label="前向与反向传播计算图">
        <defs>
          <marker id="cg-arrow-fwd" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#2a6f97" />
          </marker>
          <marker id="cg-arrow-bwd" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 10 1.5 L 0 5 L 10 8.5 z" fill="#d97706" />
          </marker>
        </defs>

        <!-- 连接边（根据模式切换箭头方向与流动动效） -->
        <g class="cg-edges">
          <!-- 主前向路径 x,W1 -> mul1 -> z -> phi -> h -> mul2 -> o -> loss -> L -> plus -> J -->
          <path d="M 68 188 L 122 150" class="cg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
          <path d="M 68 106 L 122 138" class="cg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
          <path d="M 154 144 L 194 144" class="cg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
          <path d="M 244 144 L 278 144" class="cg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
          <path d="M 314 144 L 348 144" class="cg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
          <path d="M 398 144 L 434 144" class="cg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
          <path d="M 412 88 L 444 128" class="cg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
          <path d="M 468 144 L 502 144" class="cg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
          <path d="M 552 144 L 584 144" class="cg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
          <path d="M 618 144 L 648 144" class="cg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
          <path d="M 686 132 L 708 106" class="cg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
          <path d="M 730 92 L 742 92" class="cg-edge" />

          <!-- 正则化分支路径 W1, W2 -> L2 -> s -> plus -> J -->
          <path d="M 68 88 C 140 38, 390 38, 496 48" class="cg-edge reg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
          <path d="M 426 66 L 496 52" class="cg-edge reg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
          <path d="M 538 50 L 598 50" class="cg-edge reg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
          <path d="M 648 56 L 708 84" class="cg-edge reg-edge" :marker-end="flowMode === 'forward' ? 'url(#cg-arrow-fwd)' : undefined" :marker-start="flowMode === 'backward' ? 'url(#cg-arrow-bwd)' : undefined" />
        </g>

        <!-- 操作符（圆形） -->
        <g class="cg-ops">
          <circle cx="138" cy="144" r="16" class="cg-op" /><text x="138" y="149" text-anchor="middle" class="cg-op-txt">×</text>
          <circle cx="296" cy="144" r="16" class="cg-op" /><text x="296" y="149" text-anchor="middle" class="cg-op-txt">φ</text>
          <circle cx="451" cy="144" r="16" class="cg-op" /><text x="451" y="149" text-anchor="middle" class="cg-op-txt">×</text>
          <circle cx="601" cy="144" r="16" class="cg-op" /><text x="601" y="149" text-anchor="middle" class="cg-op-txt">l</text>
          <circle cx="517" cy="50" r="18" class="cg-op" /><text x="517" y="54" text-anchor="middle" class="cg-op-txt">L₂</text>
          <circle cx="716" cy="92" r="15" class="cg-op" /><text x="716" y="97" text-anchor="middle" class="cg-op-txt">+</text>
        </g>

        <!-- 可点击变量节点（圆角矩形） -->
        <g
          v-for="item in [
            { id: 'x', x: 24, y: 172, w: 44, h: 34, label: 'x' },
            { id: 'W1', x: 20, y: 78, w: 48, h: 34, label: 'W⁽¹⁾' },
            { id: 'z', x: 196, y: 127, w: 46, h: 34, label: 'z' },
            { id: 'h', x: 350, y: 127, w: 46, h: 34, label: 'h' },
            { id: 'W2', x: 378, y: 54, w: 48, h: 34, label: 'W⁽²⁾' },
            { id: 'o', x: 504, y: 127, w: 46, h: 34, label: 'o' },
            { id: 'L', x: 648, y: 127, w: 42, h: 34, label: 'L' },
            { id: 's', x: 600, y: 33, w: 46, h: 34, label: 's' },
            { id: 'J', x: 734, y: 75, w: 40, h: 34, label: 'J' },
          ]"
          :key="item.id"
          class="cg-var-group"
          :class="{ active: selectedNodeId === item.id, param: item.id === 'W1' || item.id === 'W2', target: item.id === 'J' }"
          @click="selectedNodeId = item.id"
        >
          <rect :x="item.x" :y="item.y" :width="item.w" :height="item.h" rx="8" class="cg-var-box" />
          <text :x="item.x + item.w / 2" :y="item.y + 22" text-anchor="middle" class="cg-var-txt">{{ item.label }}</text>
        </g>
      </svg>
    </div>

    <div class="cg-inspector">
      <div class="cg-inspector-left">
        <span class="cg-node-pill">{{ activeInfo.label }} · {{ activeInfo.role }}</span>
        <p>{{ activeInfo.detail }}</p>
      </div>
      <div class="cg-inspector-math">
        <MathFormula :expr="activeInfo.formula" />
      </div>
    </div>
  </figure>
</template>
