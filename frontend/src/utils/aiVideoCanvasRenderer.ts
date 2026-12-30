/**
 * 1920×1080 Full-HD 3Blue1Brown / Manim 风格教学黑板渲染引擎。
 * 在 1920×1080 高清物理像素上采用 1.5x 逻辑坐标（1280×720），保证文字、曲线、公式与导出 .webm 视频极致锐利。
 */
import type { ConceptLecture } from '../data/courseLectures'
import { CHAPTER_NAMES } from '../types/api'

export interface VideoRenderParams {
  canvas: HTMLCanvasElement
  lecture: ConceptLecture
  sceneId: number
  sceneShort: string
  sceneLocalTime: number
  sceneDuration: number
  globalProgress: number
  animClock: number
  subtitle: string
  showSubtitles: boolean
  isPlaying: boolean
  isRecording: boolean
  prereqs: { id: string; name: string }[]
  unlocks: { id: string; name: string }[]
  expectedOutputHint?: string
}

const LOGICAL_W = 1280
const LOGICAL_H = 720
const HD_SCALE = 1.5 // 1280*1.5 = 1920, 720*1.5 = 1080

function easeOutCubic(x: number): number {
  const t = Math.max(0, Math.min(1, x))
  return 1 - Math.pow(1 - t, 3)
}

/** 将常用 LaTeX 转为清晰美观的 Unicode 数学公式（用于录制导出 .webm 时的纯 Canvas 渲染）。 */
export function latexToPrettyUnicode(latex: string): string {
  return latex
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1) / ($2)')
    .replace(/\\partial/g, '∂')
    .replace(/\\nabla/g, '∇')
    .replace(/\\sum/g, '∑')
    .replace(/\\prod/g, '∏')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\cdot/g, '·')
    .replace(/\\times/g, '×')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\in/g, '∈')
    .replace(/\\theta/g, 'θ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\eta/g, 'η')
    .replace(/\\mu/g, 'μ')
    .replace(/\\phi|\\varphi/g, 'φ')
    .replace(/\\mathbb\{R\}/g, 'ℝ')
    .replace(/\\mathbf\{([^}]+)\}/g, '$1')
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\\left|\\right/g, '')
    .replace(/\\quad|\\qquad|\\,/g, ' ')
    .replace(/\\[a-zA-Z]+/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 4,
): number {
  let line = ''
  let curY = y
  let drawn = 0
  for (const ch of text) {
    const test = line + ch
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      drawn += 1
      if (drawn >= maxLines) {
        ctx.fillText(`${line.slice(0, -1)}…`, x, curY)
        return curY + lineHeight
      }
      ctx.fillText(line, x, curY)
      line = ch
      curY += lineHeight
    } else {
      line = test
    }
  }
  if (line) {
    ctx.fillText(line, x, curY)
    curY += lineHeight
  }
  return curY
}

/** 轻量 Python/PyTorch 语法高亮绘制器（让视频里的代码像专业 IDE 录屏一样精致）。 */
function drawHighlightedPythonLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  x: number,
  y: number,
  dimmed: boolean,
) {
  const commentIdx = line.indexOf('#')
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : ''

  const tokenRegex =
    /(\b(?:import|from|as|def|class|return|for|in|if|else|elif|with|None|True|False)\b|\b(?:torch|nn|F|optim|DataLoader|Dataset|Tensor|backward|zero_grad|step|no_grad|randn|tensor|dot|norm|matmul|Conv2d|Linear|ReLU|MaxPool2d|Sequential|CrossEntropyLoss|MSELoss|SGD|Adam)\b|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b\d+(?:\.\d+)?\b)/g

  let cursorX = x
  let lastIdx = 0
  let match: RegExpExecArray | null

  const drawSeg = (seg: string, color: string) => {
    if (!seg) return
    ctx.fillStyle = color
    ctx.fillText(seg, cursorX, y)
    cursorX += ctx.measureText(seg).width
  }

  while ((match = tokenRegex.exec(codePart)) !== null) {
    if (match.index > lastIdx) {
      drawSeg(codePart.slice(lastIdx, match.index), dimmed ? '#9cb6cc' : '#e6f1fa')
    }
    const tok = match[0]
    let color = dimmed ? '#9cb6cc' : '#e6f1fa'
    if (/^(import|from|as|def|class|return|for|in|if|else|elif|with|None|True|False)$/.test(tok)) {
      color = dimmed ? '#a78bfa' : '#c4b5fd'
    } else if (/^(torch|nn|F|optim|DataLoader|Dataset|Tensor|backward|zero_grad|step|no_grad|randn|tensor|dot|norm|matmul|Conv2d|Linear|ReLU|MaxPool2d|Sequential|CrossEntropyLoss|MSELoss|SGD|Adam)$/.test(tok)) {
      color = dimmed ? '#5eb8e5' : '#7dd3fc'
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      color = dimmed ? '#6ee7b7' : '#86efac'
    } else if (/^\d/.test(tok)) {
      color = dimmed ? '#e5be57' : '#fde047'
    }
    drawSeg(tok, color)
    lastIdx = match.index + tok.length
  }

  if (lastIdx < codePart.length) {
    drawSeg(codePart.slice(lastIdx), dimmed ? '#9cb6cc' : '#e6f1fa')
  }
  if (commentPart) {
    drawSeg(commentPart, '#64819a')
  }
}

/** 6 大章节定制动态原理可视化面板（Manim / 3Blue1Brown 视觉风格）。 */
function drawChapterVisualStage(ctx: CanvasRenderingContext2D, chapter: number, animT: number) {
  const boxX = 664
  const boxY = 128
  const boxW = 556
  const boxH = 442

  ctx.save()
  // 精致暗玻璃视窗
  const cardBg = ctx.createLinearGradient(boxX, boxY, boxX, boxY + boxH)
  cardBg.addColorStop(0, 'rgba(14, 30, 50, 0.92)')
  cardBg.addColorStop(1, 'rgba(8, 18, 32, 0.95)')
  ctx.fillStyle = cardBg
  ctx.strokeStyle = 'rgba(244, 200, 66, 0.34)'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.roundRect(boxX, boxY, boxW, boxH, 20)
  ctx.fill()
  ctx.stroke()

  // 顶部窗口指示条
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)'
  ctx.beginPath()
  ctx.roundRect(boxX, boxY, boxW, 44, [20, 20, 0, 0])
  ctx.fill()
  ctx.fillStyle = '#f4c842'
  ctx.beginPath()
  ctx.arc(boxX + 24, boxY + 22, 4.5, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#9ac0df'
  ctx.font = '700 13px Consolas, monospace'

  // ==================== Ch 6–7：3×3 滑动卷积核 + 实时乘加公式 + 2×2 池化 ====================
  if (chapter >= 6) {
    ctx.fillText('ANIMATION · 2D CONVOLUTION & FEATURE EXTRACTION', boxX + 40, boxY + 27)
    const inSize = 5
    const cell = 44
    const gx = boxX + 34
    const gy = boxY + 92
    const stepIdx = Math.floor(animT * 1.15) % 9
    const kr = Math.floor(stepIdx / 3)
    const kc = stepIdx % 3
    const inVals = [
      [1, 0, 2, 1, 0],
      [0, 3, 1, 2, 1],
      [2, 1, 4, 0, 2],
      [1, 2, 1, 3, 0],
      [0, 1, 2, 1, 2],
    ]
    const ker = [
      [1, 0, 1],
      [0, 1, 0],
      [1, 0, 1],
    ]

    let dotSum = 0
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        dotSum += inVals[kr + r][kc + c] * ker[r][c]
      }
    }

    // 5×5 输入特征图
    for (let r = 0; r < inSize; r += 1) {
      for (let c = 0; c < inSize; c += 1) {
        const inWin = r >= kr && r < kr + 3 && c >= kc && c < kc + 3
        ctx.fillStyle = inWin ? 'rgba(244, 200, 66, 0.22)' : 'rgba(56, 130, 200, 0.12)'
        ctx.strokeStyle = inWin ? '#f4c842' : 'rgba(110, 165, 215, 0.30)'
        ctx.lineWidth = inWin ? 2 : 1
        ctx.beginPath()
        ctx.roundRect(gx + c * cell, gy + r * cell, cell - 5, cell - 5, 6)
        ctx.fill()
        ctx.stroke()

        ctx.fillStyle = inWin ? '#fff5be' : '#96bad8'
        ctx.font = '700 14px Consolas, monospace'
        ctx.textAlign = 'center'
        ctx.fillText(String(inVals[r][c]), gx + c * cell + 19, gy + r * cell + 25)
      }
    }

    // 卷积核高亮外框
    ctx.strokeStyle = '#ffe57f'
    ctx.lineWidth = 2.6
    ctx.beginPath()
    ctx.roundRect(gx + kc * cell - 3, gy + kr * cell - 3, cell * 3 + 1, cell * 3 + 1, 9)
    ctx.stroke()

    // 3×3 输出特征图
    const ox = boxX + 356
    const oy = boxY + 126
    const oCell = 52
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const active = r === kr && c === kc
        const done = r * 3 + c < stepIdx
        let val = 0
        for (let a = 0; a < 3; a += 1) {
          for (let b = 0; b < 3; b += 1) val += inVals[r + a][c + b] * ker[a][b]
        }
        ctx.fillStyle = active
          ? 'rgba(244, 200, 66, 0.86)'
          : done
            ? 'rgba(56, 189, 248, 0.26)'
            : 'rgba(255, 255, 255, 0.04)'
        ctx.strokeStyle = active ? '#fff8cc' : 'rgba(110, 165, 215, 0.34)'
        ctx.lineWidth = active ? 2.4 : 1
        ctx.beginPath()
        ctx.roundRect(ox + c * oCell, oy + r * oCell, oCell - 6, oCell - 6, 8)
        ctx.fill()
        ctx.stroke()

        if (active || done) {
          ctx.fillStyle = active ? '#0b1826' : '#d6ebfc'
          ctx.font = '700 15px Consolas, monospace'
          ctx.fillText(String(val), ox + c * oCell + 23, oy + r * oCell + 28)
        }
      }
    }
    ctx.textAlign = 'left'

    // 透视投影光束
    ctx.strokeStyle = 'rgba(244, 200, 66, 0.58)'
    ctx.lineWidth = 1.6
    ctx.setLineDash([6, 4])
    ctx.beginPath()
    ctx.moveTo(gx + (kc + 3) * cell - 2, gy + kr * cell)
    ctx.lineTo(ox + kc * oCell, oy + kr * oCell)
    ctx.moveTo(gx + (kc + 3) * cell - 2, gy + (kr + 3) * cell - 2)
    ctx.lineTo(ox + kc * oCell, oy + kr * oCell + oCell - 6)
    ctx.stroke()
    ctx.setLineDash([])

    // 底部实时互相关算式读数卡片
    ctx.fillStyle = 'rgba(244, 200, 66, 0.11)'
    ctx.strokeStyle = 'rgba(244, 200, 66, 0.38)'
    ctx.beginPath()
    ctx.roundRect(boxX + 30, boxY + 346, boxW - 60, 66, 12)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#f4c842'
    ctx.font = '700 14px Consolas, monospace'
    ctx.fillText(`Kernel Window (${kr}, ${kc})  →  Σ (X_patch ⊙ K) = ${dotSum}`, boxX + 50, boxY + 375)
    ctx.fillStyle = '#c1daf0'
    ctx.font = '13.5px "Microsoft YaHei", sans-serif'
    ctx.fillText('共享同一组 3×3 卷积核参数滑动扫描，大幅压缩参数量并提取局部空间特征', boxX + 50, boxY + 399)
  }
  // ==================== Ch 5：双通道前向缓存 + 反向链式梯度回传计算图 ====================
  else if (chapter === 5) {
    ctx.fillText('ANIMATION · FORWARD CACHE & BACKPROP GRADIENT FLOW', boxX + 40, boxY + 27)
    const nodes = [
      { x: boxX + 80, y: boxY + 225, label: 'x', sub: '输入' },
      { x: boxX + 206, y: boxY + 150, label: 'z = W₁x', sub: '线性变换' },
      { x: boxX + 344, y: boxY + 225, label: 'h = φ(z)', sub: '中间激活' },
      { x: boxX + 474, y: boxY + 225, label: 'J = L+s', sub: '目标损失' },
    ]
    const wNode = { x: boxX + 206, y: boxY + 305, label: 'W₁', sub: '待更新权重' }

    const cycle = (animT * 0.32) % 2
    const forward = cycle < 1
    const prog = forward ? cycle : cycle - 1

    const edges: [ { x: number; y: number }, { x: number; y: number } ][] = [
      [nodes[0], nodes[1]],
      [wNode, nodes[1]],
      [nodes[1], nodes[2]],
      [nodes[2], nodes[3]],
    ]

    for (const [a, b] of edges) {
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.strokeStyle = forward ? 'rgba(56, 189, 248, 0.55)' : 'rgba(244, 200, 66, 0.65)'
      ctx.lineWidth = 3.2
      ctx.stroke()
    }

    // 能量脉冲粒子沿路径高速流转
    const pathPts = forward
      ? [nodes[0], nodes[1], nodes[2], nodes[3]]
      : [nodes[3], nodes[2], nodes[1], wNode]
    const segIdx = Math.min(2, Math.floor(prog * 3))
    const segT = prog * 3 - segIdx
    const a = pathPts[segIdx]
    const b = pathPts[segIdx + 1]
    const px = a.x + (b.x - a.x) * segT
    const py = a.y + (b.y - a.y) * segT

    const glow = ctx.createRadialGradient(px, py, 2, px, py, 26)
    glow.addColorStop(0, forward ? '#bae6fd' : '#fff4b8')
    glow.addColorStop(0.45, forward ? 'rgba(56, 189, 248, 0.65)' : 'rgba(244, 200, 66, 0.72)')
    glow.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(px, py, 26, 0, Math.PI * 2)
    ctx.fill()

    // 绘制所有计算节点
    for (const n of [...nodes, wNode]) {
      ctx.beginPath()
      ctx.arc(n.x, n.y, 35, 0, Math.PI * 2)
      ctx.fillStyle = n === wNode && !forward ? '#2a220c' : '#10243a'
      ctx.fill()
      ctx.strokeStyle = n === wNode && !forward ? '#ffe275' : forward ? '#38bdf8' : '#f4c842'
      ctx.lineWidth = 2.6
      ctx.stroke()

      ctx.textAlign = 'center'
      ctx.fillStyle = '#ffffff'
      ctx.font = '700 14px Consolas, monospace'
      ctx.fillText(n.label, n.x, n.y + 4)
      ctx.fillStyle = '#8db4d4'
      ctx.font = '12px "Microsoft YaHei", sans-serif'
      ctx.fillText(n.sub, n.x, n.y + 52)
    }
    ctx.textAlign = 'left'

    // 底部状态指示条
    ctx.fillStyle = forward ? 'rgba(56, 189, 248, 0.14)' : 'rgba(244, 200, 66, 0.14)'
    ctx.strokeStyle = forward ? 'rgba(56, 189, 248, 0.45)' : 'rgba(244, 200, 66, 0.45)'
    ctx.beginPath()
    ctx.roundRect(boxX + 30, boxY + 362, boxW - 60, 54, 12)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = forward ? '#7dd3fc' : '#ffe275'
    ctx.font = '700 15px "Microsoft YaHei", sans-serif'
    ctx.fillText(
      forward
        ? '→ 前向传播：逐层求值，并把中间变量 z、h 缓存在显存中'
        : '← 反向传播：沿链式法则复用缓存，精确回传梯度 ∂J/∂W₁',
      boxX + 48,
      boxY + 395,
    )
  }
  // ==================== Ch 3：3D 透视损失函数曲面 + 梯度下降收敛 + 实时 Loss 曲线 ====================
  else if (chapter === 3) {
    ctx.fillText('ANIMATION · 3D LOSS LANDSCAPE & GRADIENT DESCENT', boxX + 40, boxY + 27)
    const cx = boxX + boxW * 0.5
    const cy = boxY + 232
    const rows = 12
    const cols = 16
    const lossH = (x: number, z: number) => 0.19 * (x * x + z * z) + 0.25 * Math.sin(x * 1.1) * Math.cos(z) - 0.9
    const proj = (x: number, y: number, z: number) => {
      const sc = 360 / (z + 6.0)
      return { x: cx + x * sc * 0.95, y: cy - (y * 0.8 + z * 0.25) * sc * 0.72 }
    }

    for (let r = 0; r <= rows; r += 1) {
      const gz = -2.4 + (r / rows) * 4.8
      ctx.beginPath()
      for (let c = 0; c <= cols; c += 1) {
        const gx = -3.0 + (c / cols) * 6.0
        const p = proj(gx, lossH(gx, gz), gz)
        if (c === 0) ctx.moveTo(p.x, p.y)
        else ctx.lineTo(p.x, p.y)
      }
      ctx.strokeStyle = `rgba(88, 165, 232, ${0.14 + (1 - r / rows) * 0.24})`
      ctx.lineWidth = 1
      ctx.stroke()
    }
    for (let c = 0; c <= cols; c += 1) {
      const gx = -3.0 + (c / cols) * 6.0
      ctx.beginPath()
      for (let r = 0; r <= rows; r += 1) {
        const gz = -2.4 + (r / rows) * 4.8
        const p = proj(gx, lossH(gx, gz), gz)
        if (r === 0) ctx.moveTo(p.x, p.y)
        else ctx.lineTo(p.x, p.y)
      }
      ctx.strokeStyle = 'rgba(244, 200, 66, 0.15)'
      ctx.lineWidth = 0.9
      ctx.stroke()
    }

    const p = (animT * 0.22) % 1
    ctx.beginPath()
    for (let k = 0; k <= 40; k += 1) {
      const u = (k / 40) * p
      const dec = 1 - u * 0.92
      const ang = u * Math.PI * 3.1
      const gx = Math.cos(ang) * 2.4 * dec
      const gz = Math.sin(ang) * 1.9 * dec
      const pt = proj(gx, lossH(gx, gz) + 0.08, gz)
      if (k === 0) ctx.moveTo(pt.x, pt.y)
      else ctx.lineTo(pt.x, pt.y)
    }
    ctx.strokeStyle = '#f4c842'
    ctx.lineWidth = 3
    ctx.stroke()

    const dec = 1 - p * 0.92
    const ang = p * Math.PI * 3.1
    const bx = Math.cos(ang) * 2.4 * dec
    const bz = Math.sin(ang) * 1.9 * dec
    const bp = proj(bx, lossH(bx, bz) + 0.1, bz)
    const glow = ctx.createRadialGradient(bp.x, bp.y, 1, bp.x, bp.y, 20)
    glow.addColorStop(0, '#fff7c2')
    glow.addColorStop(0.45, 'rgba(244, 200, 66, 0.65)')
    glow.addColorStop(1, 'rgba(244, 200, 66, 0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(bp.x, bp.y, 20, 0, Math.PI * 2)
    ctx.fill()

    const curLoss = (2.85 * Math.exp(-p * 3.6) + 0.04).toFixed(3)
    ctx.fillStyle = 'rgba(244, 200, 66, 0.12)'
    ctx.strokeStyle = 'rgba(244, 200, 66, 0.36)'
    ctx.beginPath()
    ctx.roundRect(boxX + 30, boxY + 362, boxW - 60, 52, 12)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#ffe275'
    ctx.font = '700 15px Consolas, monospace'
    ctx.fillText(`Step ${Math.floor(p * 100)}   |   θ ← θ − η∇L(θ)   |   Loss = ${curLoss}`, boxX + 52, boxY + 394)
  }
  // ==================== Ch 4：激活函数实时绘制 + 多层感知机脉冲 ====================
  else if (chapter === 4) {
    ctx.fillText('ANIMATION · NONLINEAR ACTIVATION & MLP LAYER WAVE', boxX + 40, boxY + 27)
    // 上半区：ReLU vs Sigmoid 曲线
    const gx = boxX + 44
    const gy = boxY + 150
    ctx.strokeStyle = 'rgba(130, 175, 215, 0.35)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(gx, gy)
    ctx.lineTo(gx + 210, gy)
    ctx.moveTo(gx + 105, gy - 68)
    ctx.lineTo(gx + 105, gy + 26)
    ctx.stroke()

    // ReLU 曲线
    ctx.beginPath()
    ctx.moveTo(gx + 15, gy)
    ctx.lineTo(gx + 105, gy)
    ctx.lineTo(gx + 195, gy - 64)
    ctx.strokeStyle = '#f4c842'
    ctx.lineWidth = 3
    ctx.stroke()

    // Sigmoid 曲线
    ctx.beginPath()
    for (let u = -90; u <= 90; u += 4) {
      const s = 1 / (1 + Math.exp(-u / 18))
      const px = gx + 105 + u
      const py = gy - s * 56
      if (u === -90) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 2.4
    ctx.stroke()

    ctx.fillStyle = '#f4c842'
    ctx.font = '700 12.5px Consolas, monospace'
    ctx.fillText('ReLU(z) = max(0, z)', gx + 240, boxY + 104)
    ctx.fillStyle = '#7dd3fc'
    ctx.fillText('Sigmoid σ(z) = 1/(1+e⁻ᶻ)', gx + 240, boxY + 132)
    ctx.fillStyle = '#b4cee4'
    ctx.font = '13px "Microsoft YaHei", sans-serif'
    ctx.fillText('非线性激活打破线性叠加退化，让深层网络具备拟合任意复杂边界的能力', gx + 240, boxY + 162, 250)

    // 下半区：多层网络波
    const layers = [3, 5, 5, 2]
    const coords = layers.map((cnt, li) =>
      Array.from({ length: cnt }, (_, ni) => ({
        x: boxX + 90 + li * 124,
        y: boxY + 216 + (ni + 0.5) * (186 / cnt),
      })),
    )
    const waveLayer = (animT * 1.05) % 4
    for (let l = 0; l < coords.length - 1; l += 1) {
      const hot = Math.max(0, 1 - Math.abs(l + 0.5 - waveLayer))
      for (const a of coords[l]) {
        for (const b of coords[l + 1]) {
          ctx.beginPath()
          ctx.moveTo(a.x, a.y)
          ctx.lineTo(b.x, b.y)
          ctx.strokeStyle = hot > 0.2 ? `rgba(244, 200, 66, ${0.14 + hot * 0.58})` : 'rgba(110, 165, 215, 0.16)'
          ctx.lineWidth = 0.9 + hot * 1.4
          ctx.stroke()
        }
      }
    }
    coords.forEach((col, li) => {
      const hot = Math.max(0, 1 - Math.abs(li - waveLayer))
      for (const pt of col) {
        ctx.beginPath()
        ctx.arc(pt.x, pt.y, 10 + hot * 3.5, 0, Math.PI * 2)
        ctx.fillStyle = hot > 0.28 ? '#f4c842' : '#16314c'
        ctx.fill()
        ctx.strokeStyle = '#7dd3fc'
        ctx.lineWidth = 1.6
        ctx.stroke()
      }
    })
  }
  // ==================== Ch 2：3D 透视张量魔方与切片广播动画 ====================
  else if (chapter === 2) {
    ctx.fillText('ANIMATION · 3D TENSOR SHAPE & AUTOGRAD GRAPH', boxX + 40, boxY + 27)
    const cx = boxX + boxW * 0.5
    const cy = boxY + 225
    const rotY = animT * 0.65
    const rotX = 0.42
    const sinY = Math.sin(rotY)
    const cosY = Math.cos(rotY)
    const sinX = Math.sin(rotX)
    const cosX = Math.cos(rotX)

    const proj3 = (x: number, y: number, z: number) => {
      const rx = x * cosY - z * sinY
      const rz = x * sinY + z * cosY
      const ry = y * cosX - rz * sinX
      const rz2 = y * sinX + rz * cosX
      const sc = 420 / (420 + rz2 + 120)
      return { x: cx + rx * sc, y: cy + ry * sc, z: rz2 }
    }

    const activeSlice = Math.floor(animT * 0.9) % 3
    for (let k = -1; k <= 1; k += 1) {
      const isHot = k + 1 === activeSlice
      const zOff = k * 54 + (isHot ? Math.sin(animT * 3) * 8 : 0)
      const corners = [
        proj3(-92, -92, zOff),
        proj3(92, -92, zOff),
        proj3(92, 92, zOff),
        proj3(-92, 92, zOff),
      ]
      ctx.beginPath()
      corners.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
      ctx.closePath()
      ctx.fillStyle = isHot ? 'rgba(244, 200, 66, 0.20)' : 'rgba(56, 189, 248, 0.10)'
      ctx.strokeStyle = isHot ? '#ffe275' : 'rgba(110, 178, 235, 0.52)'
      ctx.lineWidth = isHot ? 2.4 : 1.3
      ctx.fill()
      ctx.stroke()

      // 内部 3×3 网格划分
      for (let g = -31; g <= 31; g += 62) {
        const a1 = proj3(g, -92, zOff)
        const a2 = proj3(g, 92, zOff)
        const b1 = proj3(-92, g, zOff)
        const b2 = proj3(92, g, zOff)
        ctx.beginPath()
        ctx.moveTo(a1.x, a1.y)
        ctx.lineTo(a2.x, a2.y)
        ctx.moveTo(b1.x, b1.y)
        ctx.lineTo(b2.x, b2.y)
        ctx.strokeStyle = isHot ? 'rgba(244, 200, 66, 0.45)' : 'rgba(110, 178, 235, 0.22)'
        ctx.lineWidth = 1
        ctx.stroke()
      }
    }

    ctx.fillStyle = 'rgba(244, 200, 66, 0.12)'
    ctx.strokeStyle = 'rgba(244, 200, 66, 0.36)'
    ctx.beginPath()
    ctx.roundRect(boxX + 30, boxY + 362, boxW - 60, 52, 12)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#ffe275'
    ctx.font = '700 14.5px Consolas, monospace'
    ctx.fillText(`Tensor.shape = (Batch, C=3, H, W)  ·  Slice [${activeSlice}] Active`, boxX + 46, boxY + 394)
  }
  // ==================== Ch 1：微积分切线斜率三角形 + 链式导数联动 ====================
  else {
    ctx.fillText('ANIMATION · DERIVATIVE TANGENT & CHAIN RULE', boxX + 40, boxY + 27)
    const ox = boxX + 52
    const oy = boxY + 324
    ctx.strokeStyle = 'rgba(148, 184, 218, 0.45)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(ox, oy)
    ctx.lineTo(ox + 450, oy)
    ctx.moveTo(ox, oy)
    ctx.lineTo(ox, boxY + 80)
    ctx.stroke()

    const fn = (u: number) => 0.0011 * u * u + 30 * Math.sin(u / 54) + 34
    const dfn = (u: number) => 0.0022 * u + (30 / 54) * Math.cos(u / 54)

    // 渐变面积填充
    ctx.beginPath()
    ctx.moveTo(ox, oy)
    for (let u = 0; u <= 410; u += 4) ctx.lineTo(ox + u, oy - fn(u))
    ctx.lineTo(ox + 410, oy)
    ctx.closePath()
    const areaGrad = ctx.createLinearGradient(0, boxY + 90, 0, oy)
    areaGrad.addColorStop(0, 'rgba(56, 189, 248, 0.24)')
    areaGrad.addColorStop(1, 'rgba(56, 189, 248, 0)')
    ctx.fillStyle = areaGrad
    ctx.fill()

    // 主函数曲线
    ctx.beginPath()
    for (let u = 0; u <= 410; u += 4) {
      const px = ox + u
      const py = oy - fn(u)
      if (u === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 3.2
    ctx.stroke()

    // 移动切点 + 切线 + 斜率直角三角形 (Δx, Δy)
    const curU = 65 + ((Math.sin(animT * 0.72) + 1) * 0.5) * 280
    const curY = fn(curU)
    const slope = dfn(curU)
    const dx = 64
    const dy = slope * dx

    // 斜率三角形
    ctx.fillStyle = 'rgba(244, 200, 66, 0.14)'
    ctx.beginPath()
    ctx.moveTo(ox + curU, oy - curY)
    ctx.lineTo(ox + curU + dx, oy - curY)
    ctx.lineTo(ox + curU + dx, oy - (curY + dy))
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(244, 200, 66, 0.55)'
    ctx.setLineDash([4, 3])
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.setLineDash([])

    // 切线
    ctx.beginPath()
    ctx.moveTo(ox + curU - 75, oy - (curY - slope * 75))
    ctx.lineTo(ox + curU + 85, oy - (curY + slope * 85))
    ctx.strokeStyle = '#f4c842'
    ctx.lineWidth = 2.8
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(ox + curU, oy - curY, 7.5, 0, Math.PI * 2)
    ctx.fillStyle = '#fff5b8'
    ctx.fill()

    ctx.fillStyle = 'rgba(244, 200, 66, 0.12)'
    ctx.strokeStyle = 'rgba(244, 200, 66, 0.36)'
    ctx.beginPath()
    ctx.roundRect(boxX + 30, boxY + 362, boxW - 60, 52, 12)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#ffe275'
    ctx.font = '700 15px Consolas, monospace'
    ctx.fillText(`Instantaneous Slope  dy/dx = ${slope.toFixed(2)}   (Δy / Δx)`, boxX + 56, boxY + 394)
  }

  ctx.restore()
}

export function renderHighDefVideoFrame(p: VideoRenderParams) {
  const { canvas, lecture: lec, sceneId, sceneShort, sceneLocalTime, sceneDuration, globalProgress, animClock } = p
  const targetW = Math.round(LOGICAL_W * HD_SCALE)
  const targetH = Math.round(LOGICAL_H * HD_SCALE)
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.setTransform(HD_SCALE, 0, 0, HD_SCALE, 0, 0)
  const W = LOGICAL_W
  const H = LOGICAL_H
  const dur = Math.max(1, sceneDuration)
  const localProgress = Math.max(0, Math.min(1, sceneLocalTime / dur))
  const introEase = easeOutCubic(sceneLocalTime / 0.48)

  // 1. 电影级深空黑曜石教学背景 + 微暖聚光 + 极细工程坐标网格
  const bg = ctx.createRadialGradient(W * 0.42, H * 0.25, 40, W * 0.5, H * 0.5, W * 0.78)
  bg.addColorStop(0, '#142a43')
  bg.addColorStop(0.55, '#091626')
  bg.addColorStop(1, '#040a14')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // 微弱金色氛围光斑
  const orb = ctx.createRadialGradient(W * 0.85, H * 0.14, 10, W * 0.85, H * 0.14, 340)
  orb.addColorStop(0, 'rgba(244, 200, 66, 0.08)')
  orb.addColorStop(1, 'rgba(244, 200, 66, 0)')
  ctx.fillStyle = orb
  ctx.fillRect(0, 0, W, H)

  ctx.strokeStyle = 'rgba(130, 178, 224, 0.045)'
  ctx.lineWidth = 1
  for (let x = 0; x <= W; x += 48) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, H)
    ctx.stroke()
  }
  for (let y = 0; y <= H; y += 48) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }

  // 顶部栏：品牌胶囊 + 章节信息 + 1080P 徽章
  ctx.fillStyle = 'rgba(244, 200, 66, 0.15)'
  ctx.strokeStyle = 'rgba(244, 200, 66, 0.45)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(54, 34, 186, 32, 999)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#ffe275'
  ctx.font = '700 13px Consolas, monospace'
  ctx.fillText('✦ DEEPTUTOR STUDIO', 70, 55)

  ctx.fillStyle = '#97b7d4'
  ctx.font = '600 14.5px "Microsoft YaHei", sans-serif'
  ctx.fillText(`${CHAPTER_NAMES[lec.chapter] || ''}  ·  ${sceneShort}`, 256, 55)

  if (p.isRecording) {
    ctx.fillStyle = 'rgba(220, 38, 38, 0.22)'
    ctx.strokeStyle = '#ef4444'
    ctx.beginPath()
    ctx.roundRect(W - 180, 34, 126, 32, 999)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#ef4444'
    ctx.beginPath()
    ctx.arc(W - 160, 50, 5.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fecaca'
    ctx.font = '700 13px Consolas, monospace'
    ctx.fillText('REC 1080P', W - 146, 55)
  } else {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)'
    ctx.beginPath()
    ctx.roundRect(W - 144, 34, 90, 30, 999)
    ctx.fill()
    ctx.fillStyle = '#8db2d1'
    ctx.font = '700 12px Consolas, monospace'
    ctx.fillText('HD 1080P', W - 129, 53)
  }

  // 主场景平滑入场变换
  ctx.save()
  ctx.globalAlpha = introEase
  ctx.translate(0, (1 - introEase) * 14)

  // ==================== 场景 0：直觉引入 + 章节专属 60fps 原理动画 ====================
  if (sceneId === 0) {
    ctx.fillStyle = '#ffffff'
    ctx.font = '800 44px "Microsoft YaHei", sans-serif'
    ctx.fillText(`${lec.id} · ${lec.name}`, 56, 160)

    // 鎏金下划线激光展开
    const barGrad = ctx.createLinearGradient(56, 0, 190, 0)
    barGrad.addColorStop(0, '#f4c842')
    barGrad.addColorStop(1, '#38bdf8')
    ctx.fillStyle = barGrad
    ctx.beginPath()
    ctx.roundRect(56, 178, 120 * introEase, 4.5, 4)
    ctx.fill()

    ctx.fillStyle = '#d7e8f7'
    ctx.font = '20.5px "Microsoft YaHei", sans-serif'
    const nextY = wrapText(ctx, lec.summary, 56, 228, 566, 35, 4)

    // 形象类比卡片
    const cardY = Math.max(368, nextY + 14)
    const analGrad = ctx.createLinearGradient(56, cardY, 622, cardY + 188)
    analGrad.addColorStop(0, 'rgba(244, 200, 66, 0.13)')
    analGrad.addColorStop(1, 'rgba(56, 189, 248, 0.06)')
    ctx.fillStyle = analGrad
    ctx.strokeStyle = 'rgba(244, 200, 66, 0.42)'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.roundRect(56, cardY, 566, 186, 16)
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = '#ffe275'
    ctx.font = '700 15px "Microsoft YaHei", sans-serif'
    ctx.fillText('✦ 形象直觉类比', 78, cardY + 36)
    ctx.fillStyle = '#f1f7fc'
    ctx.font = '18px "Microsoft YaHei", sans-serif'
    wrapText(ctx, lec.intuition, 78, cardY + 72, 522, 31, 4)

    drawChapterVisualStage(ctx, lec.chapter, animClock)
  }
  // ==================== 场景 1：核心公式黑板舞台 + 逐条点亮推导要点 ====================
  else if (sceneId === 1) {
    ctx.fillStyle = '#ffe275'
    ctx.font = '700 16px Consolas, monospace'
    ctx.fillText('PART 02  ·  CORE MATHEMATICAL FORMULATION', 56, 118)

    ctx.fillStyle = '#ffffff'
    ctx.font = '800 32px "Microsoft YaHei", sans-serif'
    ctx.fillText(lec.formulas[0]?.title || `${lec.name} 核心表达`, 56, 162)

    // 3Blue1Brown 风格黑板公式舞台（屏幕上由高清 KaTeX 完美居中呈现，录制 .webm 时同步绘制清晰 Unicode 公式！）
    const stageY = 186
    const stageH = 166
    const stageBg = ctx.createLinearGradient(56, stageY, 1224, stageY + stageH)
    stageBg.addColorStop(0, 'rgba(13, 29, 48, 0.94)')
    stageBg.addColorStop(1, 'rgba(9, 20, 35, 0.96)')
    ctx.fillStyle = stageBg
    ctx.strokeStyle = 'rgba(244, 200, 66, 0.48)'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.roundRect(56, stageY, 1168, stageH, 18)
    ctx.fill()
    ctx.stroke()

    // 四角鎏金装饰角标
    ctx.strokeStyle = '#ffe275'
    ctx.lineWidth = 2.6
    const drawCorner = (cx0: number, cy0: number, dx: number, dy: number) => {
      ctx.beginPath()
      ctx.moveTo(cx0 + dx * 18, cy0)
      ctx.lineTo(cx0, cy0)
      ctx.lineTo(cx0, cy0 + dy * 18)
      ctx.stroke()
    }
    drawCorner(66, stageY + 10, 1, 1)
    drawCorner(1214, stageY + 10, -1, 1)
    drawCorner(66, stageY + stageH - 10, 1, -1)
    drawCorner(1214, stageY + stageH - 10, -1, -1)

    // 仅在录制导出 .webm 时把漂亮 Unicode 公式直接画进像素，避免与屏幕上 KaTeX 叠影
    if (p.isRecording && lec.formulas[0]) {
      ctx.fillStyle = '#fff3b8'
      ctx.font = '700 26px "Cambria Math", Consolas, serif'
      ctx.textAlign = 'center'
      ctx.fillText(latexToPrettyUnicode(lec.formulas[0].latex).slice(0, 62), W / 2, stageY + 78)
      ctx.textAlign = 'left'
    }

    ctx.fillStyle = '#bdd6ec'
    ctx.font = '16.5px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText((lec.formulas[0]?.note || '').slice(0, 66), W / 2, stageY + 140)
    ctx.textAlign = 'left'

    // 随音频进度逐条点亮的关键要点
    const kpList = lec.keyPoints.slice(0, 3)
    const activeCount = Math.max(1, Math.min(kpList.length, Math.ceil(localProgress * kpList.length + 0.15)))
    kpList.forEach((pt, idx) => {
      const lit = idx < activeCount
      const py = 378 + idx * 66
      ctx.fillStyle = lit ? 'rgba(56, 189, 248, 0.13)' : 'rgba(255, 255, 255, 0.03)'
      ctx.strokeStyle = lit ? 'rgba(125, 211, 252, 0.45)' : 'rgba(255, 255, 255, 0.08)'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.roundRect(56, py, 1168, 54, 13)
      ctx.fill()
      ctx.stroke()

      if (lit) {
        ctx.fillStyle = '#f4c842'
        ctx.beginPath()
        ctx.roundRect(56, py + 8, 4.5, 38, 4)
        ctx.fill()
      }

      ctx.fillStyle = lit ? '#ffe275' : '#4d657c'
      ctx.font = '800 15px Consolas, monospace'
      ctx.fillText(`0${idx + 1}`, 78, py + 33)

      ctx.fillStyle = lit ? '#f2f8fd' : '#536c82'
      ctx.font = '18px "Microsoft YaHei", sans-serif'
      wrapText(ctx, pt, 120, py + 33, 1080, 26, 1)
    })
  }
  // ==================== 场景 2：macOS 深色 IDE 语法高亮逐行演练 + 右侧避坑 ====================
  else if (sceneId === 2) {
    ctx.fillStyle = '#ffe275'
    ctx.font = '700 16px Consolas, monospace'
    ctx.fillText(`PART 03  ·  PYTORCH CODE WALKTHROUGH`, 56, 116)

    ctx.fillStyle = '#ffffff'
    ctx.font = '800 28px "Microsoft YaHei", sans-serif'
    ctx.fillText(lec.code.title, 56, 154)

    // 左侧深色 IDE 窗口
    const ideX = 56
    const ideY = 176
    const ideW = 758
    const ideH = 408
    ctx.fillStyle = '#07101c'
    ctx.strokeStyle = 'rgba(125, 185, 238, 0.34)'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.roundRect(ideX, ideY, ideW, ideH, 16)
    ctx.fill()
    ctx.stroke()

    // IDE 顶部 macOS 窗口栏
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)'
    ctx.beginPath()
    ctx.roundRect(ideX, ideY, ideW, 38, [16, 16, 0, 0])
    ctx.fill()
    ;['#f87171', '#fbbf24', '#4ade80'].forEach((col, idx) => {
      ctx.fillStyle = col
      ctx.beginPath()
      ctx.arc(ideX + 22 + idx * 18, ideY + 19, 5, 0, Math.PI * 2)
      ctx.fill()
    })
    ctx.fillStyle = '#89adc9'
    ctx.font = '600 13px Consolas, monospace'
    ctx.fillText(`${lec.id.toLowerCase()}_demo.py  ·  PyTorch 2.x`, ideX + 86, ideY + 23)

    const codeLines = lec.code.snippet.split('\n').slice(0, 10)
    const smoothLinePos = Math.min(codeLines.length - 1, localProgress * codeLines.length)
    const activeLine = Math.min(codeLines.length - 1, Math.floor(smoothLinePos))

    // 平滑滑动的高亮聚光条
    const hlY = ideY + 52 + smoothLinePos * 32
    ctx.fillStyle = 'rgba(244, 200, 66, 0.14)'
    ctx.fillRect(ideX + 8, hlY - 18, ideW - 16, 30)
    ctx.fillStyle = '#f4c842'
    ctx.fillRect(ideX + 8, hlY - 18, 4, 30)

    ctx.font = '15.5px Consolas, monospace'
    codeLines.forEach((line, idx) => {
      const ly = ideY + 72 + idx * 32
      ctx.fillStyle = idx === activeLine ? '#ffe275' : '#4f6b84'
      ctx.fillText(String(idx + 1).padStart(2, ' '), ideX + 22, ly)
      drawHighlightedPythonLine(ctx, line.slice(0, 62), ideX + 58, ly, idx !== activeLine)
    })

    // IDE 底部模拟终端输出条
    ctx.fillStyle = 'rgba(16, 185, 129, 0.10)'
    ctx.beginPath()
    ctx.roundRect(ideX + 12, ideY + ideH - 44, ideW - 24, 32, 8)
    ctx.fill()
    ctx.fillStyle = '#6ee7b7'
    ctx.font = '600 13px Consolas, monospace'
    ctx.fillText(
      `▶ 输出校验：${(p.expectedOutputHint || '张量形状与梯度校验通过 ✓').slice(0, 56)}`,
      ideX + 26,
      ideY + ideH - 23,
    )

    // 右侧高频避坑警示卡
    const pitX = 838
    ctx.fillStyle = 'rgba(251, 146, 60, 0.09)'
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.45)'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.roundRect(pitX, ideY, 386, ideH, 16)
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = '#fdba74'
    ctx.font = '700 17px "Microsoft YaHei", sans-serif'
    ctx.fillText('⚠ 考场 & 工程高频避坑', pitX + 24, ideY + 42)

    let pitY = ideY + 84
    lec.pitfalls.slice(0, 3).forEach((pit, idx) => {
      const show = localProgress >= idx * 0.25
      ctx.save()
      ctx.globalAlpha = show ? 1 : 0.3
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)'
      ctx.beginPath()
      ctx.roundRect(pitX + 18, pitY - 22, 350, 92, 11)
      ctx.fill()
      ctx.fillStyle = '#fef3e7'
      ctx.font = '16px "Microsoft YaHei", sans-serif'
      wrapText(ctx, `${idx + 1}. ${pit}`, pitX + 32, pitY + 4, 322, 26, 3)
      ctx.restore()
      pitY += 106
    })
  }
  // ==================== 场景 3：知识星图三段能量流 + 考前口诀鎏金卡 ====================
  else {
    ctx.fillStyle = '#ffe275'
    ctx.font = '700 16px Consolas, monospace'
    ctx.fillText('PART 04  ·  KNOWLEDGE CONSTELLATION & EXAM TAKEAWAY', 56, 122)

    const preLabel = p.prereqs[0] ? `${p.prereqs[0].id} ${p.prereqs[0].name}` : '基础数学与张量'
    const nxtLabel = p.unlocks[0] ? `${p.unlocks[0].id} ${p.unlocks[0].name}` : '深度综合实战'

    const nodes = [
      { x: 242, y: 294, tag: '前置先修支撑', label: preLabel, main: false },
      { x: 640, y: 294, tag: '当前核心节点', label: `${lec.id} ${lec.name}`, main: true },
      { x: 1038, y: 294, tag: '掌握后解锁进阶', label: nxtLabel, main: false },
    ]

    // 能量光脉连线 + 飞行金粒
    ctx.strokeStyle = 'rgba(244, 200, 66, 0.52)'
    ctx.lineWidth = 3.2
    ctx.setLineDash([10, 8])
    ctx.lineDashOffset = -animClock * 42
    ctx.beginPath()
    ctx.moveTo(382, 294)
    ctx.lineTo(494, 294)
    ctx.moveTo(786, 294)
    ctx.lineTo(898, 294)
    ctx.stroke()
    ctx.setLineDash([])

    // 流动光珠
    const p1 = (animClock * 0.8) % 1
    for (const startX of [382, 786]) {
      const gx = startX + p1 * 112
      const gg = ctx.createRadialGradient(gx, 294, 1, gx, 294, 14)
      gg.addColorStop(0, '#fff7c2')
      gg.addColorStop(1, 'rgba(244,200,66,0)')
      ctx.fillStyle = gg
      ctx.beginPath()
      ctx.arc(gx, 294, 14, 0, Math.PI * 2)
      ctx.fill()
    }

    for (const n of nodes) {
      if (n.main) {
        const pulse = 108 + Math.sin(animClock * 3.4) * 7
        ctx.beginPath()
        ctx.arc(n.x, n.y, pulse, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(244, 200, 66, 0.12)'
        ctx.fill()
      }
      ctx.fillStyle = n.main ? '#193552' : '#0f2237'
      ctx.strokeStyle = n.main ? '#ffe275' : '#5aa7de'
      ctx.lineWidth = n.main ? 3 : 2
      ctx.beginPath()
      ctx.roundRect(n.x - 140, n.y - 54, 280, 108, 18)
      ctx.fill()
      ctx.stroke()

      ctx.textAlign = 'center'
      ctx.fillStyle = n.main ? '#ffe275' : '#7dd3fc'
      ctx.font = '700 13.5px "Microsoft YaHei", sans-serif'
      ctx.fillText(n.tag, n.x, n.y - 16)
      ctx.fillStyle = '#ffffff'
      ctx.font = '800 20px "Microsoft YaHei", sans-serif'
      ctx.fillText(n.label.slice(0, 14), n.x, n.y + 24)
    }
    ctx.textAlign = 'left'

    // 考前口诀鎏金总结卡
    const sumGrad = ctx.createLinearGradient(86, 444, 1194, 562)
    sumGrad.addColorStop(0, 'rgba(244, 200, 66, 0.16)')
    sumGrad.addColorStop(1, 'rgba(56, 189, 248, 0.10)')
    ctx.fillStyle = sumGrad
    ctx.strokeStyle = 'rgba(244, 200, 66, 0.52)'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.roundRect(86, 442, 1108, 122, 18)
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = '#ffe275'
    ctx.font = '700 15px "Microsoft YaHei", sans-serif'
    ctx.fillText('✦ 考前一句话记忆口诀', 116, 478)
    ctx.fillStyle = '#ffffff'
    ctx.font = '700 22px "Microsoft YaHei", sans-serif'
    wrapText(ctx, lec.keyPoints[0] || lec.summary, 116, 518, 1048, 32, 2)
  }

  ctx.restore()

  // ==================== 底部影院级同步字幕条 + 实时声波指示 + 极细画面内进度光条 ====================
  if (p.showSubtitles && p.subtitle) {
    ctx.fillStyle = 'rgba(4, 10, 19, 0.86)'
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(76, H - 94, W - 152, 62, 14)
    ctx.fill()
    ctx.stroke()

    // 左侧动态声波指示
    if (p.isPlaying) {
      for (let b = 0; b < 4; b += 1) {
        const bh = 6 + Math.abs(Math.sin(animClock * 7.5 + b * 1.1)) * 14
        ctx.fillStyle = '#f4c842'
        ctx.beginPath()
        ctx.roundRect(100 + b * 6, H - 63 - bh / 2, 3.5, bh, 2)
        ctx.fill()
      }
    }

    ctx.fillStyle = '#f8fafc'
    ctx.font = '600 19px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(p.subtitle, W / 2 + 8, H - 56)
    ctx.textAlign = 'left'
  }

  // 画面底边极细进度金线（导出视频也有清晰进度感）
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)'
  ctx.fillRect(0, H - 4, W, 4)
  const progGrad = ctx.createLinearGradient(0, 0, W, 0)
  progGrad.addColorStop(0, '#38bdf8')
  progGrad.addColorStop(1, '#f4c842')
  ctx.fillStyle = progGrad
  ctx.fillRect(0, H - 4, W * (globalProgress / 100), 4)
}
