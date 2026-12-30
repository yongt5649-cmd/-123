<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

const canvasRef = ref<HTMLCanvasElement | null>(null)
let rafId = 0

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let width = window.innerWidth
  let height = window.innerHeight
  let dpr = Math.min(window.devicePixelRatio || 1, 2)

  function resize() {
    if (!canvas || !ctx) return
    width = window.innerWidth
    height = window.innerHeight
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.floor(width * dpr)
    canvas.height = Math.floor(height * dpr)
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  resize()
  window.addEventListener('resize', resize)

  // 方案 B：深空黑曜石 · 3D 损失函数曲面（Loss Landscape）与金色梯度下降轨迹
  const cols = 34
  const rows = 22
  const trail: { gx: number; gz: number }[] = []

  const lossHeight = (gx: number, gz: number, t: number) => {
    const r2 = gx * gx + gz * gz
    const bowl = 0.22 * r2
    const wave = 0.42 * Math.sin(gx * 1.15 + t * 0.4) * Math.cos(gz * 1.05 - t * 0.3)
    const ripple = 0.16 * Math.cos(Math.sqrt(r2) * 2.2 - t * 0.65)
    return bowl + wave + ripple - 1.35
  }

  const project = (gx: number, gy: number, gz: number) => {
    const fov = Math.min(width, height) * 0.92
    const camZ = 6.2
    const z = gz + camZ
    const scale = fov / Math.max(1.2, z)
    const tiltY = gy * 0.88 + gz * 0.28
    return {
      x: width * 0.5 + gx * scale * 1.18,
      y: height * 0.62 - tiltY * scale * 0.72,
      scale,
      depth: z,
    }
  }

  let frame = 0
  let ballT = 0

  const draw = () => {
    frame += 1
    const t = reduceMotion ? 0.5 : frame * 0.015
    ctx.clearRect(0, 0, width, height)

    // 柔和星空微点（上半屏）
    for (let s = 0; s < 36; s += 1) {
      const sx = ((s * 197.3) % 1) * width
      const sy = ((s * 91.7) % 1) * height * 0.48
      const tw = 0.25 + 0.35 * Math.sin(t * 1.4 + s)
      ctx.fillStyle = s % 5 === 0 ? `rgba(244, 200, 66, ${tw})` : `rgba(186, 214, 238, ${tw * 0.75})`
      ctx.beginPath()
      ctx.arc(sx, sy, s % 5 === 0 ? 1.5 : 1.0, 0, Math.PI * 2)
      ctx.fill()
    }

    // 计算 3D 损失曲面投影网格
    const grid: { x: number; y: number; h: number; depth: number }[][] = []
    for (let r = 0; r <= rows; r += 1) {
      const rowArr: { x: number; y: number; h: number; depth: number }[] = []
      const gz = -3.0 + (r / rows) * 6.0
      for (let c = 0; c <= cols; c += 1) {
        const gx = -4.2 + (c / cols) * 8.4
        const h = lossHeight(gx, gz, t)
        const p = project(gx, h, gz)
        rowArr.push({ x: p.x, y: p.y, h, depth: p.depth })
      }
      grid.push(rowArr)
    }

    // 横向蓝调等值线
    for (let r = 0; r <= rows; r += 1) {
      const depthFade = 1 - r / (rows + 4)
      ctx.beginPath()
      for (let c = 0; c <= cols; c += 1) {
        const pt = grid[r][c]
        if (c === 0) ctx.moveTo(pt.x, pt.y)
        else ctx.lineTo(pt.x, pt.y)
      }
      ctx.strokeStyle = `rgba(96, 165, 224, ${0.07 + depthFade * 0.22})`
      ctx.lineWidth = 0.9
      ctx.stroke()
    }

    // 纵向鎏金经线
    for (let c = 0; c <= cols; c += 1) {
      ctx.beginPath()
      for (let r = 0; r <= rows; r += 1) {
        const pt = grid[r][c]
        if (r === 0) ctx.moveTo(pt.x, pt.y)
        else ctx.lineTo(pt.x, pt.y)
      }
      const centerBoost = 1 - Math.abs(c - cols / 2) / (cols / 2)
      ctx.strokeStyle = `rgba(244, 200, 66, ${0.06 + centerBoost * 0.16})`
      ctx.lineWidth = 0.85
      ctx.stroke()
    }

    // 沿螺旋梯度下降路径滚向最低谷的金色光球与尾迹
    if (!reduceMotion) ballT = (ballT + 0.008) % 1
    const decay = 1 - ballT * 0.92
    const angle = ballT * Math.PI * 3.2
    const bx = Math.cos(angle) * 2.8 * decay
    const bz = Math.sin(angle) * 2.1 * decay
    const by = lossHeight(bx, bz, t) + 0.1
    if (frame % 2 === 0) {
      trail.push({ gx: bx, gz: bz })
      if (trail.length > 34 || ballT < 0.02) trail.splice(0, Math.max(0, trail.length - 1))
    }

    if (trail.length > 1) {
      ctx.beginPath()
      trail.forEach((pt, idx) => {
        const proj = project(pt.gx, lossHeight(pt.gx, pt.gz, t) + 0.08, pt.gz)
        if (idx === 0) ctx.moveTo(proj.x, proj.y)
        else ctx.lineTo(proj.x, proj.y)
      })
      ctx.strokeStyle = 'rgba(244, 200, 66, 0.72)'
      ctx.lineWidth = 2.2
      ctx.stroke()
    }

    const ballProj = project(bx, by, bz)
    const ballGlow = ctx.createRadialGradient(ballProj.x, ballProj.y, 1, ballProj.x, ballProj.y, 24)
    ballGlow.addColorStop(0, 'rgba(255, 224, 102, 1)')
    ballGlow.addColorStop(0.35, 'rgba(244, 200, 66, 0.55)')
    ballGlow.addColorStop(1, 'rgba(244, 200, 66, 0)')
    ctx.fillStyle = ballGlow
    ctx.beginPath()
    ctx.arc(ballProj.x, ballProj.y, 24, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#fff3b0'
    ctx.beginPath()
    ctx.arc(ballProj.x, ballProj.y, 4.5, 0, Math.PI * 2)
    ctx.fill()

    if (!reduceMotion) rafId = window.requestAnimationFrame(draw)
  }

  draw()

  onUnmounted(() => {
    window.cancelAnimationFrame(rafId)
    window.removeEventListener('resize', resize)
  })
})
</script>

<template>
  <div class="auth-ambient-layer" aria-hidden="true">
    <canvas ref="canvasRef" class="ambient-landscape-canvas"></canvas>
  </div>
</template>
