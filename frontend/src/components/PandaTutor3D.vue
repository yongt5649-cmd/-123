<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import * as THREE from 'three'

export type TutorMood =
  | 'idle'
  | 'speaking'
  | 'thinking'
  | 'feynman'
  | 'diagnose'
  | 'celebrate'
  | 'encourage'

const props = withDefaults(
  defineProps<{
    mood?: TutorMood
    variant?: 'pet' | 'stage'
    getAudioLevel?: () => number
    enablePointerTrack?: boolean
    interactiveSpin?: boolean
    paused?: boolean
  }>(),
  {
    mood: 'idle',
    variant: 'pet',
    enablePointerTrack: true,
    interactiveSpin: false,
    paused: false,
  },
)

const emit = defineEmits<{
  (e: 'poke'): void
}>()

const containerRef = ref<HTMLElement | null>(null)
const webglFailed = ref(false)

// Interactive reaction state (poke / drag spin)
let pokeTimer = 0
let dragSpinAngle = 0
let isDraggingStage = false
let dragStartX = 0
let dragMoved = false

// Smoothed pointer normalized coordinates (-1..1)
const pointerTarget = { x: 0, y: 0 }
const pointerSmooth = { x: 0, y: 0 }

let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let rafId = 0
let resizeObserver: ResizeObserver | null = null
let cleanupResources: (() => void) | null = null

function triggerPoke() {
  pokeTimer = 1.15
  emit('poke')
}

defineExpose({ triggerPoke })

function createRadialShadowTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2)
  grad.addColorStop(0, 'rgba(8, 18, 30, 0.36)')
  grad.addColorStop(0.55, 'rgba(8, 18, 30, 0.16)')
  grad.addColorStop(1, 'rgba(8, 18, 30, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

function createStarSpriteTexture(): THREE.CanvasTexture {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, size, size)
  ctx.translate(size / 2, size / 2)
  ctx.fillStyle = '#ffe580'
  ctx.shadowColor = '#f4c842'
  ctx.shadowBlur = 10
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 22 : 8
    const a = (i * Math.PI) / 4
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  ctx.closePath()
  ctx.fill()
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

function createQuestionBadgeTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, size, size)
  // Warm golden bubble badge
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, 48, 0, Math.PI * 2)
  const grad = ctx.createLinearGradient(16, 16, 112, 112)
  grad.addColorStop(0, '#fff0a6')
  grad.addColorStop(1, '#f0b917')
  ctx.fillStyle = grad
  ctx.fill()
  ctx.lineWidth = 5
  ctx.strokeStyle = '#ffffff'
  ctx.stroke()

  ctx.fillStyle = '#112233'
  ctx.font = '800 62px system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('?', size / 2, size / 2 + 3)

  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

function buildScene(container: HTMLElement) {
  const width = Math.max(container.clientWidth || 120, 60)
  const height = Math.max(container.clientHeight || 120, 60)

  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    })
  } catch {
    webglFailed.value = true
    return
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(width, height, false)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  renderer.domElement.style.width = '100%'
  renderer.domElement.style.height = '100%'
  renderer.domElement.style.display = 'block'
  container.appendChild(renderer.domElement)

  scene = new THREE.Scene()

  const fov = props.variant === 'stage' ? 32 : 34
  camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 40)
  if (props.variant === 'stage') {
    camera.position.set(0, 0.42, 4.45)
    camera.lookAt(0, 0.25, 0)
  } else {
    camera.position.set(0, 0.35, 4.95)
    camera.lookAt(0, 0.12, 0)
  }

  // ==================== 3-Point Warm Studio Lighting ====================
  const hemiLight = new THREE.HemisphereLight(0xfffbf2, 0x243b55, 1.45)
  scene.add(hemiLight)

  const keyLight = new THREE.DirectionalLight(0xfff6e8, 1.35)
  keyLight.position.set(2.4, 3.8, 3.6)
  scene.add(keyLight)

  const goldRimLight = new THREE.DirectionalLight(0xffe178, 1.05)
  goldRimLight.position.set(-2.8, 2.6, -2.5)
  scene.add(goldRimLight)

  const coolFill = new THREE.PointLight(0x7dd3fc, 0.65, 12)
  coolFill.position.set(-2.2, 0.5, 2.6)
  scene.add(coolFill)

  // ==================== Shared Materials ====================
  const furWhite = new THREE.MeshStandardMaterial({
    color: 0xfefcf8,
    roughness: 0.62,
    metalness: 0.02,
  })
  const furDark = new THREE.MeshStandardMaterial({
    color: 0x1f2536,
    roughness: 0.52,
    metalness: 0.06,
  })
  const eyeGloss = new THREE.MeshStandardMaterial({
    color: 0x0d1524,
    roughness: 0.08,
    metalness: 0.18,
  })
  const irisGold = new THREE.MeshBasicMaterial({ color: 0xf6c945 })
  const pureWhite = new THREE.MeshBasicMaterial({ color: 0xffffff })
  const blushMat = new THREE.MeshStandardMaterial({
    color: 0xff8fab,
    roughness: 0.78,
    metalness: 0,
    transparent: true,
    opacity: 0.78,
  })
  const pawPadMat = new THREE.MeshStandardMaterial({
    color: 0xffa8c2,
    roughness: 0.65,
    metalness: 0,
  })
  const noseMat = new THREE.MeshStandardMaterial({
    color: 0x26212c,
    roughness: 0.24,
    metalness: 0.12,
  })
  const mouthInsideMat = new THREE.MeshBasicMaterial({ color: 0xd94872 })
  const tongueMat = new THREE.MeshBasicMaterial({ color: 0xff9db5 })
  const capNavyMat = new THREE.MeshStandardMaterial({
    color: 0x152c44,
    roughness: 0.42,
    metalness: 0.16,
  })
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf4c842,
    emissive: 0x5c4200,
    emissiveIntensity: 0.28,
    roughness: 0.28,
    metalness: 0.68,
  })
  const haloRingMat = new THREE.MeshStandardMaterial({
    color: 0xffe47a,
    emissive: 0xf4c842,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.5,
    transparent: true,
    opacity: 0.92,
  })
  const haloNodeMat = new THREE.MeshStandardMaterial({
    color: 0x93e6ff,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.15,
    roughness: 0.2,
    metalness: 0.2,
  })
  const scarfMat = new THREE.MeshStandardMaterial({
    color: 0x1a3b5c,
    roughness: 0.6,
    metalness: 0.08,
  })
  const lensGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ce2ff,
    roughness: 0.08,
    metalness: 0.05,
    transmission: 0.6,
    transparent: true,
    opacity: 0.55,
  })

  // ==================== Root Rig ====================
  const rootGroup = new THREE.Group()
  scene.add(rootGroup)

  // Soft floor shadow disc
  const shadowTex = createRadialShadowTexture()
  const shadowGeo = new THREE.CircleGeometry(0.95, 32)
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
  })
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat)
  shadowMesh.rotation.x = -Math.PI / 2
  shadowMesh.position.set(0, -1.06, 0)
  scene.add(shadowMesh)

  // ==================== Chibi Body ====================
  const bodyGroup = new THREE.Group()
  bodyGroup.position.set(0, -0.34, 0)
  rootGroup.add(bodyGroup)

  // Plump white dumpling belly
  const torsoMesh = new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 24), furWhite)
  torsoMesh.scale.set(1.02, 0.95, 0.92)
  bodyGroup.add(torsoMesh)

  // Panda black upper shoulder band (classic panda jacket marking)
  const shoulderBand = new THREE.Mesh(
    new THREE.SphereGeometry(0.635, 32, 20, 0, Math.PI * 2, 0.22, 0.96),
    furDark,
  )
  shoulderBand.scale.set(1.02, 0.95, 0.92)
  bodyGroup.add(shoulderBand)

  // Academic scarf + golden emblem clasp around neck
  const scarfCollar = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.095, 16, 36), scarfMat)
  scarfCollar.rotation.x = Math.PI / 2
  scarfCollar.position.set(0, 0.44, 0.02)
  bodyGroup.add(scarfCollar)

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.06), scarfMat)
  scarfTail.position.set(0.18, 0.26, 0.46)
  scarfTail.rotation.z = -0.18
  scarfTail.rotation.x = -0.16
  bodyGroup.add(scarfTail)

  const scarfStripe = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.045, 0.065), goldMat)
  scarfStripe.position.set(0.195, 0.16, 0.475)
  scarfStripe.rotation.z = -0.18
  scarfStripe.rotation.x = -0.16
  bodyGroup.add(scarfStripe)

  const neckClasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), goldMat)
  neckClasp.scale.set(1, 1, 0.55)
  neckClasp.position.set(0, 0.42, 0.51)
  bodyGroup.add(neckClasp)

  // Stubby cute panda tail in the back
  const tailMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 16), furWhite)
  tailMesh.position.set(0, -0.26, -0.56)
  bodyGroup.add(tailMesh)

  // ==================== Chibi Feet ====================
  function createFoot(side: -1 | 1) {
    const footGroup = new THREE.Group()
    footGroup.position.set(side * 0.31, -0.54, 0.14)
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.22, 22, 18), furDark)
    paw.scale.set(0.95, 0.72, 1.24)
    footGroup.add(paw)
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 14), pawPadMat)
    pad.scale.set(1.0, 0.85, 0.32)
    pad.position.set(0, -0.02, 0.24)
    footGroup.add(pad)
    return footGroup
  }
  const leftFoot = createFoot(-1)
  const rightFoot = createFoot(1)
  bodyGroup.add(leftFoot, rightFoot)

  // ==================== Chibi Arms / Paws ====================
  function createArm(side: -1 | 1) {
    const pivot = new THREE.Group()
    pivot.position.set(side * 0.56, 0.24, 0.08)

    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.24, 12, 18), furDark)
    arm.position.set(side * 0.06, -0.18, 0.06)
    arm.rotation.z = side * 0.32
    arm.rotation.x = -0.22
    pivot.add(arm)

    const pawPad = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), pawPadMat)
    pawPad.scale.set(1, 0.9, 0.4)
    pawPad.position.set(side * 0.11, -0.33, 0.19)
    pivot.add(pawPad)

    return pivot
  }
  const leftArm = createArm(-1)
  const rightArm = createArm(1)
  bodyGroup.add(leftArm, rightArm)

  // Speaking prop: mini golden teaching wand on right paw
  const wandGroup = new THREE.Group()
  wandGroup.position.set(0.18, -0.34, 0.24)
  wandGroup.rotation.x = -0.95
  wandGroup.rotation.z = -0.25
  const wandStick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.56, 12), capNavyMat)
  wandStick.position.y = 0.22
  const wandTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), haloRingMat)
  wandTip.position.y = 0.52
  wandGroup.add(wandStick, wandTip)
  wandGroup.visible = false
  rightArm.add(wandGroup)

  // Diagnose prop: cute 3D golden magnifying glass on right paw
  const magnifierGroup = new THREE.Group()
  magnifierGroup.position.set(0.18, -0.32, 0.26)
  magnifierGroup.rotation.x = -0.65
  magnifierGroup.rotation.z = -0.18
  const magHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.32, 12), capNavyMat)
  magHandle.position.y = 0.1
  const magRim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.032, 14, 28), goldMat)
  magRim.position.y = 0.44
  const magLens = new THREE.Mesh(new THREE.CircleGeometry(0.175, 24), lensGlassMat)
  magLens.position.y = 0.44
  magnifierGroup.add(magHandle, magRim, magLens)
  magnifierGroup.visible = false
  rightArm.add(magnifierGroup)

  // ==================== Chibi Panda Head ====================
  const headGroup = new THREE.Group()
  headGroup.position.set(0, 0.58, 0.02)
  rootGroup.add(headGroup)

  // Soft slightly wide dumpling head
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.76, 36, 28), furWhite)
  headMesh.scale.set(1.09, 0.95, 0.99)
  headGroup.add(headMesh)

  // Soft cheek/muzzle puff
  const muzzleMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 18), furWhite)
  muzzleMesh.scale.set(1.25, 0.85, 0.72)
  muzzleMesh.position.set(0, -0.16, 0.62)
  headGroup.add(muzzleMesh)

  // Cute round ears
  function createEar(side: -1 | 1) {
    const earPivot = new THREE.Group()
    earPivot.position.set(side * 0.62, 0.56, -0.02)
    const earOuter = new THREE.Mesh(new THREE.SphereGeometry(0.25, 24, 18), furDark)
    earOuter.scale.set(1.02, 0.98, 0.62)
    earPivot.add(earOuter)
    const earInner = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 14), pawPadMat)
    earInner.scale.set(1.0, 0.95, 0.32)
    earInner.position.set(0, -0.01, 0.12)
    earPivot.add(earInner)
    return earPivot
  }
  const leftEar = createEar(-1)
  const rightEar = createEar(1)
  headGroup.add(leftEar, rightEar)

  // Signature Panda Eye Patches (tilted soft charcoal ovals)
  function createEyeAssembly(side: -1 | 1) {
    const patch = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 20), furDark)
    patch.scale.set(1.02, 1.22, 0.34)
    patch.position.set(side * 0.31, 0.05, 0.64)
    patch.rotation.z = side * -0.26
    patch.rotation.y = side * 0.28
    headGroup.add(patch)

    // Eye ball group (blinks & tracks subtly)
    const eyeGroup = new THREE.Group()
    eyeGroup.position.set(side * 0.29, 0.06, 0.695)
    eyeGroup.rotation.y = side * 0.22
    headGroup.add(eyeGroup)

    const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.118, 22, 18), eyeGloss)
    eyeball.scale.set(1.0, 1.08, 0.65)
    eyeGroup.add(eyeball)

    // Subtle warm golden lower iris glow
    const irisArc = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.014, 10, 20, Math.PI), irisGold)
    irisArc.position.set(0, -0.022, 0.068)
    irisArc.rotation.z = Math.PI
    eyeGroup.add(irisArc)

    // Dual kawaii anime catchlights
    const mainSpark = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), pureWhite)
    mainSpark.position.set(-0.032, 0.042, 0.072)
    eyeGroup.add(mainSpark)

    const subSpark = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 10), pureWhite)
    subSpark.position.set(0.035, -0.036, 0.074)
    eyeGroup.add(subSpark)

    // Happy curved "^" eye shown during celebrate / poke!
    const happyEye = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.024, 10, 20, Math.PI),
      pureWhite,
    )
    happyEye.position.set(0, -0.02, 0.055)
    happyEye.visible = false
    eyeGroup.add(happyEye)

    return { eyeGroup, eyeball, irisArc, mainSpark, subSpark, happyEye }
  }
  const leftEye = createEyeAssembly(-1)
  const rightEye = createEyeAssembly(1)

  // Rosy kawaii cheek blushes
  function createBlush(side: -1 | 1) {
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 14), blushMat)
    blush.scale.set(1.28, 0.72, 0.28)
    blush.position.set(side * 0.48, -0.15, 0.56)
    blush.rotation.y = side * 0.45
    return blush
  }
  const leftBlush = createBlush(-1)
  const rightBlush = createBlush(1)
  headGroup.add(leftBlush, rightBlush)

  // Cute nose
  const noseMesh = new THREE.Mesh(new THREE.SphereGeometry(0.082, 18, 14), noseMat)
  noseMesh.scale.set(1.24, 0.82, 0.76)
  noseMesh.position.set(0, -0.09, 0.785)
  headGroup.add(noseMesh)

  // Resting cute ":3" smile (two small curves)
  const smileGroup = new THREE.Group()
  smileGroup.position.set(0, -0.17, 0.77)
  const leftSmile = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.015, 10, 16, Math.PI),
    noseMat,
  )
  leftSmile.position.set(-0.052, 0, 0)
  leftSmile.rotation.z = Math.PI
  const rightSmile = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.015, 10, 16, Math.PI),
    noseMat,
  )
  rightSmile.position.set(0.052, 0, 0)
  rightSmile.rotation.z = Math.PI
  smileGroup.add(leftSmile, rightSmile)
  headGroup.add(smileGroup)

  // Speaking open mouth (lip-sync scaled vertically by audio level!)
  const mouthOpenGroup = new THREE.Group()
  mouthOpenGroup.position.set(0, -0.22, 0.768)
  const mouthCavity = new THREE.Mesh(new THREE.SphereGeometry(0.095, 18, 14), mouthInsideMat)
  mouthCavity.scale.set(1.12, 0.85, 0.32)
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), tongueMat)
  tongue.scale.set(1.05, 0.6, 0.35)
  tongue.position.set(0, -0.042, 0.018)
  mouthOpenGroup.add(mouthCavity, tongue)
  mouthOpenGroup.scale.set(0.01, 0.01, 0.01)
  mouthOpenGroup.visible = false
  headGroup.add(mouthOpenGroup)

  // ==================== Mini Doctoral Mortarboard Cap ====================
  const capGroup = new THREE.Group()
  capGroup.position.set(0, 0.71, 0.02)
  capGroup.rotation.z = -0.07
  capGroup.rotation.x = -0.08
  headGroup.add(capGroup)

  const capSkull = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.16, 28), capNavyMat)
  capSkull.position.y = 0.02
  capGroup.add(capSkull)

  const capGoldTrim = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.018, 10, 32), goldMat)
  capGoldTrim.rotation.x = Math.PI / 2
  capGoldTrim.position.y = -0.04
  capGroup.add(capGoldTrim)

  const capBoard = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.055, 0.84), capNavyMat)
  capBoard.position.y = 0.12
  capBoard.rotation.y = Math.PI / 4
  capGroup.add(capBoard)

  const capButton = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 12), goldMat)
  capButton.position.y = 0.16
  capGroup.add(capButton)

  // Swinging golden tassel
  const tasselPivot = new THREE.Group()
  tasselPivot.position.set(0.36, 0.13, 0.18)
  capGroup.add(tasselPivot)

  const tasselCord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 8), goldMat)
  tasselCord.position.y = -0.13
  tasselPivot.add(tasselCord)

  const tasselDrop = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.13, 12), goldMat)
  tasselDrop.position.y = -0.28
  tasselPivot.add(tasselDrop)

  // ==================== Glowing Neural Halo ====================
  const haloGroup = new THREE.Group()
  haloGroup.position.set(0, 1.08, -0.08)
  headGroup.add(haloGroup)

  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.024, 14, 48), haloRingMat)
  haloRing.rotation.x = Math.PI / 2 - 0.18
  haloGroup.add(haloRing)

  const haloNodes: THREE.Mesh[] = []
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2
    const node = new THREE.Mesh(
      new THREE.SphereGeometry(i % 2 === 0 ? 0.055 : 0.042, 14, 12),
      i % 2 === 0 ? haloNodeMat : goldMat,
    )
    node.position.set(Math.cos(angle) * 0.56, Math.sin(angle) * 0.1, Math.sin(angle) * 0.56)
    haloGroup.add(node)
    haloNodes.push(node)
  }

  // ==================== Feynman Curiosity "?" Floating Badge ====================
  const qBadgeTex = createQuestionBadgeTexture()
  const qBadgeMat = new THREE.SpriteMaterial({ map: qBadgeTex, transparent: true })
  const qBadgeSprite = new THREE.Sprite(qBadgeMat)
  qBadgeSprite.position.set(0.45, 0.98, 0.28)
  qBadgeSprite.scale.set(0.42, 0.42, 1)
  qBadgeSprite.visible = false
  headGroup.add(qBadgeSprite)

  // ==================== Celebrate / Poke Floating Golden Stars ====================
  const starTex = createStarSpriteTexture()
  const starSprites: { sprite: THREE.Sprite; angle: number; speed: number; radius: number }[] = []
  for (let i = 0; i < 6; i++) {
    const smat = new THREE.SpriteMaterial({
      map: starTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
    const sp = new THREE.Sprite(smat)
    sp.scale.set(0.24, 0.24, 1)
    rootGroup.add(sp)
    starSprites.push({
      sprite: sp,
      angle: (i / 6) * Math.PI * 2,
      speed: 1.6 + (i % 3) * 0.45,
      radius: 0.92 + (i % 2) * 0.22,
    })
  }

  // ==================== Pointer Gaze Tracking & Stage Spin ====================
  function onGlobalPointerMove(e: PointerEvent) {
    if (!props.enablePointerTrack || !containerRef.value) return
    const rect = containerRef.value.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const dx = (e.clientX - cx) / Math.max(window.innerWidth * 0.45, 280)
    const dy = (e.clientY - cy) / Math.max(window.innerHeight * 0.45, 240)
    pointerTarget.x = Math.max(-1, Math.min(1, dx))
    pointerTarget.y = Math.max(-1, Math.min(1, dy))
  }

  function onStagePointerDown(e: PointerEvent) {
    if (!props.interactiveSpin) return
    isDraggingStage = true
    dragStartX = e.clientX
    dragMoved = false
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  }

  function onStagePointerMove(e: PointerEvent) {
    if (!isDraggingStage) return
    const dx = e.clientX - dragStartX
    if (Math.abs(dx) > 4) dragMoved = true
    dragSpinAngle += dx * 0.015
    dragStartX = e.clientX
  }

  function onStagePointerUp() {
    if (!isDraggingStage) return
    isDraggingStage = false
    if (!dragMoved) triggerPoke()
  }

  window.addEventListener('pointermove', onGlobalPointerMove, { passive: true })
  const domEl = renderer.domElement
  if (props.interactiveSpin) {
    domEl.style.cursor = 'grab'
    domEl.addEventListener('pointerdown', onStagePointerDown)
    domEl.addEventListener('pointermove', onStagePointerMove)
    domEl.addEventListener('pointerup', onStagePointerUp)
    domEl.addEventListener('pointercancel', onStagePointerUp)
  }

  // Resize observer for crisp HiDPI rendering
  resizeObserver = new ResizeObserver(() => {
    if (!containerRef.value || !renderer || !camera) return
    const w = Math.max(containerRef.value.clientWidth, 40)
    const h = Math.max(containerRef.value.clientHeight, 40)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
  })
  resizeObserver.observe(container)

  // ==================== Animation Loop ====================
  let lastTime = performance.now()
  let elapsed = 0
  let nextBlinkAt = 2.4
  let blinkProgress = 0
  let smoothAudio = 0

  function setHappyEyes(happy: boolean) {
    for (const eye of [leftEye, rightEye]) {
      eye.eyeball.visible = !happy
      eye.irisArc.visible = !happy
      eye.mainSpark.visible = !happy
      eye.subSpark.visible = !happy
      eye.happyEye.visible = happy
    }
  }

  function animate(now: number) {
    rafId = window.requestAnimationFrame(animate)
    if (document.hidden || props.paused || !renderer || !scene || !camera) {
      lastTime = now
      return
    }

    const dt = Math.min((now - lastTime) / 1000, 0.05)
    lastTime = now
    elapsed += dt

    if (pokeTimer > 0) pokeTimer = Math.max(0, pokeTimer - dt)

    // Slowly return manual spin back to front when not dragging
    if (!isDraggingStage) {
      dragSpinAngle = THREE.MathUtils.lerp(dragSpinAngle, 0, dt * 2.4)
    }

    // Smooth cursor tracking
    pointerSmooth.x = THREE.MathUtils.lerp(pointerSmooth.x, pointerTarget.x, dt * 5.2)
    pointerSmooth.y = THREE.MathUtils.lerp(pointerSmooth.y, pointerTarget.y, dt * 5.2)

    const mood = props.mood
    const isPoked = pokeTimer > 0
    const isCelebrate = mood === 'celebrate' || isPoked
    const isSpeaking = mood === 'speaking'
    const isThinking = mood === 'thinking'
    const isFeynman = mood === 'feynman'
    const isDiagnose = mood === 'diagnose'
    const isEncourage = mood === 'encourage'

    // 1. Audio level smoothing for real-time lip-sync
    const rawLevel = isSpeaking ? (props.getAudioLevel ? props.getAudioLevel() : 0.45) : 0
    smoothAudio = THREE.MathUtils.lerp(smoothAudio, rawLevel, dt * 18)

    if (isSpeaking && smoothAudio > 0.04) {
      mouthOpenGroup.visible = true
      const openY = 0.35 + Math.min(1.15, smoothAudio * 1.45)
      const openX = 0.72 + Math.min(0.42, smoothAudio * 0.4)
      mouthOpenGroup.scale.set(openX, openY, 1)
      smileGroup.visible = false
    } else {
      mouthOpenGroup.visible = false
      smileGroup.visible = true
    }

    // 2. Blinking & Happy Eyes
    if (isCelebrate) {
      setHappyEyes(true)
      leftEye.eyeGroup.scale.y = 1
      rightEye.eyeGroup.scale.y = 1
    } else {
      setHappyEyes(false)
      if (elapsed >= nextBlinkAt) {
        blinkProgress = 1
        nextBlinkAt = elapsed + 2.6 + Math.random() * 2.8
      }
      if (blinkProgress > 0) {
        blinkProgress = Math.max(0, blinkProgress - dt * 7.5)
        const shut = Math.sin(blinkProgress * Math.PI)
        const sy = Math.max(0.1, 1 - shut * 0.9)
        leftEye.eyeGroup.scale.y = sy
        rightEye.eyeGroup.scale.y = sy
      } else {
        leftEye.eyeGroup.scale.y = 1
        rightEye.eyeGroup.scale.y = 1
      }
    }

    // 3. Body breathing, bounce & root rotation
    const breathe = Math.sin(elapsed * 2.35) * 0.035
    let jumpY = 0
    let spinExtra = 0
    if (isCelebrate) {
      jumpY = Math.abs(Math.sin(elapsed * 7.2)) * 0.24
      spinExtra = Math.sin(elapsed * 5.2) * 0.18
    } else if (isSpeaking) {
      jumpY = Math.abs(Math.sin(elapsed * 4.5)) * 0.035 + smoothAudio * 0.03
    } else if (isEncourage) {
      jumpY = Math.sin(elapsed * 3.1) * 0.03
    }

    rootGroup.position.y = breathe + jumpY
    rootGroup.rotation.y = dragSpinAngle + spinExtra + pointerSmooth.x * 0.12

    // Floor shadow reacts inversely to jump height
    const shadowScale = Math.max(0.62, 1 - jumpY * 1.1)
    shadowMesh.scale.set(shadowScale, shadowScale, 1)

    // 4. Head gaze tracking & expressive tilt
    let targetHeadX = pointerSmooth.y * 0.18
    let targetHeadY = pointerSmooth.x * 0.34
    let targetHeadZ = -pointerSmooth.x * 0.07

    if (isThinking) {
      targetHeadX = -0.18 + Math.sin(elapsed * 1.8) * 0.04
      targetHeadY = 0.22 + Math.sin(elapsed * 1.1) * 0.1
      targetHeadZ = 0.16
    } else if (isFeynman) {
      targetHeadZ = 0.19 + Math.sin(elapsed * 2.2) * 0.05
      targetHeadX = -0.05 + pointerSmooth.y * 0.14
    } else if (isSpeaking) {
      targetHeadX += Math.sin(elapsed * 5.5) * 0.06
      targetHeadZ += Math.sin(elapsed * 2.8) * 0.05
    } else if (isDiagnose) {
      targetHeadX = 0.12 + pointerSmooth.y * 0.12
      targetHeadZ = -0.1
    } else if (isEncourage) {
      targetHeadX = Math.sin(elapsed * 4.2) * 0.14
      targetHeadZ = Math.sin(elapsed * 2.1) * 0.08
    }

    headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, targetHeadX, dt * 6.5)
    headGroup.rotation.y = THREE.MathUtils.lerp(headGroup.rotation.y, targetHeadY, dt * 6.5)
    headGroup.rotation.z = THREE.MathUtils.lerp(headGroup.rotation.z, targetHeadZ, dt * 6.5)

    // 5. Cute ear twitch & perking
    const earTwitch = Math.sin(elapsed * 3.8) > 0.94 ? Math.sin(elapsed * 28) * 0.14 : 0
    const earPerk = isFeynman || isCelebrate ? 0.16 : 0
    leftEar.rotation.z = 0.08 + earPerk + earTwitch
    rightEar.rotation.z = -0.08 - earPerk - earTwitch * 0.6

    // 6. Doctoral Cap (tucks down gently in Feynman student mode) & Tassel physics sway
    const capTargetScale = isFeynman ? 0.001 : 1
    capGroup.scale.setScalar(THREE.MathUtils.lerp(capGroup.scale.x, capTargetScale, dt * 7))
    capGroup.visible = capGroup.scale.x > 0.04
    tasselPivot.rotation.z = Math.sin(elapsed * 3.4) * 0.15 - headGroup.rotation.z * 0.9
    tasselPivot.rotation.x = Math.cos(elapsed * 2.6) * 0.08

    // Feynman "?" badge pop-in
    qBadgeSprite.visible = isFeynman
    if (isFeynman) {
      qBadgeSprite.position.y = 0.98 + Math.sin(elapsed * 4.2) * 0.07
      const qs = 0.42 + Math.sin(elapsed * 4.2) * 0.03
      qBadgeSprite.scale.set(qs, qs, 1)
    }

    // 7. Glowing Neural Halo orbit
    const haloSpeed = isThinking ? 3.2 : isSpeaking ? 1.8 : isCelebrate ? 4.2 : 0.75
    haloGroup.rotation.y += dt * haloSpeed
    haloGroup.position.y = 1.06 + Math.sin(elapsed * 2.6) * 0.045
    const haloScale = isThinking ? 1.08 + Math.sin(elapsed * 6) * 0.05 : isCelebrate ? 1.15 : 1.0
    haloGroup.scale.setScalar(THREE.MathUtils.lerp(haloGroup.scale.x, haloScale, dt * 5))
    haloRingMat.emissiveIntensity = isThinking ? 1.35 : isSpeaking ? 1.0 + smoothAudio * 0.6 : 0.78

    for (let i = 0; i < haloNodes.length; i++) {
      haloNodes[i].position.y = Math.sin(elapsed * 3.2 + i * 1.57) * 0.11
    }

    // 8. Expressive Arms & Teaching Props
    wandGroup.visible = isSpeaking
    magnifierGroup.visible = isDiagnose

    let lArmZ = 0.12 + Math.sin(elapsed * 2.35) * 0.06
    let lArmX = 0
    let rArmZ = -0.12 - Math.sin(elapsed * 2.35) * 0.06
    let rArmX = 0

    if (isCelebrate) {
      lArmZ = 1.65 + Math.sin(elapsed * 12) * 0.22
      rArmZ = -1.65 - Math.sin(elapsed * 12) * 0.22
    } else if (isSpeaking) {
      rArmZ = -0.78 + Math.sin(elapsed * 6.5) * 0.16
      rArmX = -0.42 - smoothAudio * 0.35
      lArmZ = 0.22 + Math.sin(elapsed * 3.5) * 0.08
    } else if (isThinking) {
      // Right paw lifted near chin ("托腮思考")
      rArmZ = -0.68
      rArmX = -1.18 + Math.sin(elapsed * 2.2) * 0.06
      lArmZ = 0.18
    } else if (isDiagnose) {
      // Right paw holding up magnifying glass scanning
      rArmZ = -0.75 + Math.sin(elapsed * 2.4) * 0.12
      rArmX = -0.95 + Math.cos(elapsed * 2.4) * 0.1
    } else if (isFeynman) {
      lArmZ = 0.42 + Math.sin(elapsed * 3.2) * 0.1
      rArmZ = -0.42 - Math.sin(elapsed * 3.2) * 0.1
    } else if (isEncourage) {
      lArmZ = 0.75 + Math.sin(elapsed * 4.5) * 0.12
      rArmZ = -0.75 - Math.sin(elapsed * 4.5) * 0.12
    }

    leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, lArmZ, dt * 8)
    leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, lArmX, dt * 8)
    rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, rArmZ, dt * 8)
    rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, rArmX, dt * 8)

    // Feet subtle kick on celebrate
    leftFoot.rotation.x = isCelebrate ? Math.sin(elapsed * 11) * 0.28 : 0
    rightFoot.rotation.x = isCelebrate ? -Math.sin(elapsed * 11) * 0.28 : 0

    // 9. Celebrate / Poke sparkling stars
    for (let i = 0; i < starSprites.length; i++) {
      const st = starSprites[i]
      const mat = st.sprite.material as THREE.SpriteMaterial
      const targetOpacity = isCelebrate ? 0.92 : 0
      mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetOpacity, dt * 6)
      if (mat.opacity > 0.02) {
        const a = st.angle + elapsed * st.speed
        st.sprite.position.set(
          Math.cos(a) * st.radius,
          0.35 + Math.sin(elapsed * 3.5 + i) * 0.42,
          Math.sin(a) * st.radius * 0.65,
        )
        const s = 0.18 + Math.sin(elapsed * 7 + i) * 0.06
        st.sprite.scale.set(s, s, 1)
      }
    }

    renderer.render(scene, camera)
  }

  rafId = window.requestAnimationFrame(animate)

  cleanupResources = () => {
    window.cancelAnimationFrame(rafId)
    window.removeEventListener('pointermove', onGlobalPointerMove)
    if (props.interactiveSpin) {
      domEl.removeEventListener('pointerdown', onStagePointerDown)
      domEl.removeEventListener('pointermove', onStagePointerMove)
      domEl.removeEventListener('pointerup', onStagePointerUp)
      domEl.removeEventListener('pointercancel', onStagePointerUp)
    }
    resizeObserver?.disconnect()
    resizeObserver = null

    scene?.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
        obj.geometry?.dispose()
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
        for (const m of mats) m?.dispose()
      }
    })
    shadowTex.dispose()
    starTex.dispose()
    qBadgeTex.dispose()
    renderer?.dispose()
    if (renderer?.domElement && renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement)
    }
    renderer = null
    scene = null
    camera = null
  }
}

watch(
  () => props.mood,
  (next) => {
    if (next === 'celebrate') {
      pokeTimer = Math.max(pokeTimer, 0.9)
    }
  },
)

onMounted(() => {
  if (containerRef.value) {
    buildScene(containerRef.value)
  }
})

onUnmounted(() => {
  cleanupResources?.()
  cleanupResources = null
})
</script>

<template>
  <div ref="containerRef" class="panda-3d-canvas-host" :class="variant">
    <!-- WebGL 不可用时的软萌 SVG 兜底形象 -->
    <svg
      v-if="webglFailed"
      viewBox="0 0 120 120"
      class="panda-svg-fallback"
      aria-hidden="true"
    >
      <ellipse cx="60" cy="108" rx="30" ry="6" fill="rgba(10,22,34,0.22)" />
      <circle cx="34" cy="34" r="14" fill="#1f2536" />
      <circle cx="86" cy="34" r="14" fill="#1f2536" />
      <ellipse cx="60" cy="64" rx="36" ry="32" fill="#fefcf8" stroke="#e2e8f0" stroke-width="2" />
      <ellipse cx="45" cy="62" rx="10" ry="12" transform="rotate(-14 45 62)" fill="#1f2536" />
      <ellipse cx="75" cy="62" rx="10" ry="12" transform="rotate(14 75 62)" fill="#1f2536" />
      <circle cx="46" cy="61" r="4.5" fill="#0d1524" />
      <circle cx="74" cy="61" r="4.5" fill="#0d1524" />
      <circle cx="44.5" cy="59" r="1.8" fill="#ffffff" />
      <circle cx="72.5" cy="59" r="1.8" fill="#ffffff" />
      <ellipse cx="36" cy="73" rx="6" ry="3.5" fill="#ff8fab" opacity="0.72" />
      <ellipse cx="84" cy="73" rx="6" ry="3.5" fill="#ff8fab" opacity="0.72" />
      <ellipse cx="60" cy="70" rx="4.5" ry="3" fill="#26212c" />
      <path d="M53 76 Q56.5 80 60 76 Q63.5 80 67 76" fill="none" stroke="#26212c" stroke-width="2.2" stroke-linecap="round" />
      <polygon points="60,12 90,23 60,34 30,23" fill="#152c44" />
      <rect x="44" y="25" width="32" height="9" rx="3" fill="#152c44" />
      <circle cx="60" cy="23" r="3" fill="#f4c842" />
      <line x1="84" y1="25" x2="84" y2="41" stroke="#f4c842" stroke-width="2.2" />
      <circle cx="84" cy="43" r="3" fill="#f4c842" />
    </svg>
  </div>
</template>

<style scoped>
.panda-3d-canvas-host {
  position: relative;
  width: 100%;
  height: 100%;
  user-select: none;
  touch-action: none;
}

.panda-svg-fallback {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
