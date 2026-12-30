<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import MathFormula from './MathFormula.vue'
import { useAiVideo } from '../composables/useAiVideo'
import { getExtraPracticePack } from '../data/codingChallenges'
import { ALL_CONCEPT_LECTURES } from '../data/courseLectures'
import { CHAPTER_NAMES } from '../types/api'
import { getConceptRelations } from '../utils/aiTutorEngine'
import { renderHighDefVideoFrame } from '../utils/aiVideoCanvasRenderer'
import {
  NEURAL_VOICE_OPTIONS,
  createNeuralSpeaker,
  prefetchNeuralVoice,
  selectedNeuralVoice,
  setSelectedNeuralVoice,
} from '../utils/neuralVoicePlayer'
import type { NeuralVoiceId } from '../utils/neuralVoicePlayer'

interface VideoScene {
  id: number
  title: string
  short: string
  speech: string
  subtitleSentences: string[]
  estimatedDuration: number
}

/** 将讲义文案清洗为流畅口语，绝不在词语中间截断！ */
function sanitizeForSpeech(raw: string): string {
  return raw
    .replace(/\$\$?[^$]+\$\$?/g, '核心数学公式')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/∂/g, '偏导')
    .replace(/∇/g, '梯度')
    .replace(/→/g, '到')
    .replace(/×/g, '乘')
    .replace(/（[^）]{26,}）/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 按完整中文句子边界截取，保证每一句都说完、绝不半句掐断。 */
function takeCompleteSentences(raw: string, maxChars: number): string {
  const clean = sanitizeForSpeech(raw)
  if (!clean) return ''
  const parts = clean
    .split(/(?<=[。！？；])/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (!parts.length) return clean
  let out = ''
  for (const s of parts) {
    if (out && out.length + s.length > maxChars) break
    out += s
    if (out.length >= maxChars * 0.72) break
  }
  const result = out || parts[0]
  return /[。！？；]$/.test(result) ? result : `${result}。`
}

/** 拆分成自然字幕短句，随音频进度逐句同步滚动。 */
function splitSubtitleLines(speech: string): string[] {
  const raw = speech
    .split(/(?<=[。！？；，])/)
    .map((s) => s.trim())
    .filter(Boolean)
  const merged: string[] = []
  let buf = ''
  for (const piece of raw) {
    if (buf && buf.length + piece.length > 34) {
      merged.push(buf)
      buf = piece
    } else {
      buf += piece
    }
  }
  if (buf) merged.push(buf)
  return merged.length ? merged : [speech]
}

const { isVideoOpen, videoConceptId, closeAiVideo } = useAiVideo()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const stageWrapRef = ref<HTMLElement | null>(null)

const isPlaying = ref(false)
const activeSceneIdx = ref(0)
const sceneLocalTime = ref(0)
const sceneDurations = ref<number[]>([16, 16, 15, 13])
const playbackRate = ref<0.75 | 1 | 1.25 | 1.5>(1)
const muted = ref(false)
const showSubtitles = ref(true)
const isRecording = ref(false)
const recordStatus = ref('')
const audioLoading = ref(false)

let rafId = 0
let lastTickMs = 0
let mediaRecorder: MediaRecorder | null = null
let recordedChunks: Blob[] = []
let transitionTimer = 0
let audioPendingAdvance = false
let animClock = 0

const speaker = createNeuralSpeaker()
const voiceModeTag = ref<'neural' | 'browser'>('neural')
const lecture = computed(() => ALL_CONCEPT_LECTURES[videoConceptId.value] ?? ALL_CONCEPT_LECTURES.K30)
const extraPack = computed(() => getExtraPracticePack(lecture.value.id))
const relations = computed(() => getConceptRelations(lecture.value.id))

const groupedConcepts = computed(() => {
  const map = new Map<number, { id: string; name: string }[]>()
  for (const lec of Object.values(ALL_CONCEPT_LECTURES)) {
    const arr = map.get(lec.chapter) ?? []
    arr.push({ id: lec.id, name: lec.name })
    map.set(lec.chapter, arr)
  }
  return Array.from(map.entries()).sort((a, b) => a[0] - b[0])
})

const scenes = computed<VideoScene[]>(() => {
  const lec = lecture.value
  const f0 = lec.formulas[0]
  const preText = relations.value.prereqs.length
    ? relations.value.prereqs.map((p) => p.name).join('和')
    : '基础张量运算'
  const nxtText = relations.value.unlocks.length
    ? relations.value.unlocks.map((u) => u.name).join('与')
    : '后续深度实战'

  const s1Summary = takeCompleteSentences(lec.summary, 68)
  const s1Intuition = takeCompleteSentences(lec.intuition, 64)
  const speech0 = `欢迎来到深度学习微课，今天带你快速掌握${lec.name}。${s1Summary}用一个生活中的类比来理解：${s1Intuition}`

  const fNote = f0 ? takeCompleteSentences(`${f0.title}，${f0.note}`, 68) : ''
  const kp1 = takeCompleteSentences(lec.keyPoints[0] || lec.summary, 52)
  const kp2 = lec.keyPoints[1] ? takeCompleteSentences(lec.keyPoints[1], 48) : ''
  const speech1 = `接下来看核心数学公式。${fNote}这一节有两个关键要点：第一，${kp1}${kp2 ? `第二，${kp2}` : ''}`

  const pit1 = takeCompleteSentences(lec.pitfalls[0] || '注意输入输出张量形状对齐与梯度清零', 66)
  const pit2 = lec.pitfalls[1] ? takeCompleteSentences(lec.pitfalls[1], 52) : ''
  const speech2 = `第三步，看代码如何实战落地${sanitizeForSpeech(lec.code.title)}。写代码时最容易踩的坑是：${pit1}${pit2 ? `另外还要注意：${pit2}` : ''}`

  const takeaway = takeCompleteSentences(lec.keyPoints[0] || lec.summary, 46)
  const speech3 = `最后串一下知识星图脉络。学好${lec.name}前要稳住${preText}，掌握后就能顺利解锁${nxtText}。考前记住一句话：${takeaway}`

  const rawList = [
    { id: 0, title: '直觉引入与可视化原理', short: '01 直觉动画', speech: speech0 },
    { id: 1, title: '核心数学公式与推导要点', short: '02 公式板书', speech: speech1 },
    { id: 2, title: 'PyTorch 代码逐行实战与避坑', short: '03 代码演示', speech: speech2 },
    { id: 3, title: '知识图谱脉络与考前口诀', short: '04 图谱总结', speech: speech3 },
  ]

  return rawList.map((item) => ({
    ...item,
    subtitleSentences: splitSubtitleLines(item.speech),
    estimatedDuration: Math.max(8, Math.round((item.speech.length / 4.2) * 10) / 10),
  }))
})

const sceneOffsets = computed(() => {
  const offsets: number[] = []
  let acc = 0
  for (let i = 0; i < scenes.value.length; i += 1) {
    offsets.push(acc)
    acc += sceneDurations.value[i] ?? scenes.value[i].estimatedDuration
  }
  return offsets
})

const totalDuration = computed(() =>
  sceneDurations.value.reduce((sum, d) => sum + d, 0) || 60,
)

const currentScene = computed(() => scenes.value[activeSceneIdx.value] ?? scenes.value[0])

const globalCurrentTime = computed(() => {
  const offset = sceneOffsets.value[activeSceneIdx.value] ?? 0
  const maxDur = sceneDurations.value[activeSceneIdx.value] ?? currentScene.value.estimatedDuration
  return Math.min(totalDuration.value, offset + Math.min(sceneLocalTime.value, maxDur))
})

const progressPercent = computed(() =>
  totalDuration.value > 0 ? Math.min(100, (globalCurrentTime.value / totalDuration.value) * 100) : 0,
)

const activeSubtitleLine = computed(() => {
  const sc = currentScene.value
  const lines = sc.subtitleSentences
  if (!lines.length) return ''
  const dur = Math.max(1, sceneDurations.value[sc.id] ?? sc.estimatedDuration)
  const frac = Math.max(0, Math.min(0.999, sceneLocalTime.value / dur))
  const totalChars = lines.reduce((sum, l) => sum + l.length, 0)
  let targetChar = frac * totalChars
  for (const line of lines) {
    if (targetChar <= line.length) return line
    targetChar -= line.length
  }
  return lines[lines.length - 1]
})

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

function clearTransitionTimer() {
  if (transitionTimer) {
    window.clearTimeout(transitionTimer)
    transitionTimer = 0
  }
}

function stopSpeech() {
  clearTransitionTimer()
  audioPendingAdvance = false
  audioLoading.value = false
  speaker.stop()
}

function prefetchAllScenes() {
  const voice = selectedNeuralVoice.value
  scenes.value.forEach((sc, idx) => {
    window.setTimeout(() => {
      prefetchNeuralVoice(sc.speech, voice)
    }, idx * 240)
  })
}

function renderNow() {
  const canvas = canvasRef.value
  if (!canvas) return
  renderHighDefVideoFrame({
    canvas,
    lecture: lecture.value,
    sceneId: currentScene.value.id,
    sceneShort: currentScene.value.short,
    sceneLocalTime: sceneLocalTime.value,
    sceneDuration: sceneDurations.value[activeSceneIdx.value] ?? currentScene.value.estimatedDuration,
    globalProgress: progressPercent.value,
    animClock,
    subtitle: activeSubtitleLine.value,
    showSubtitles: showSubtitles.value,
    isPlaying: isPlaying.value,
    isRecording: isRecording.value,
    prereqs: relations.value.prereqs,
    unlocks: relations.value.unlocks,
    expectedOutputHint: extraPack.value?.coding.expectedOutput,
  })
}

function playScene(idx: number, startOffsetSec = 0) {
  clearTransitionTimer()
  audioPendingAdvance = false
  const clampedIdx = Math.max(0, Math.min(scenes.value.length - 1, idx))
  activeSceneIdx.value = clampedIdx
  sceneLocalTime.value = startOffsetSec
  const sc = scenes.value[clampedIdx]

  if (!isPlaying.value) return

  audioLoading.value = !muted.value
  speaker.setMuted(muted.value)
  void speaker.speak(
    sc.speech,
    { voice: selectedNeuralVoice.value, rate: playbackRate.value, startOffsetSec },
    {
      onMode: (m) => {
        voiceModeTag.value = m
      },
      onDuration: (realDur) => {
        if (Number.isFinite(realDur) && realDur > 1) {
          const next = [...sceneDurations.value]
          next[clampedIdx] = Math.round(realDur * 10) / 10
          sceneDurations.value = next
        }
      },
      onStart: () => {
        audioLoading.value = false
      },
      onEnd: () => {
        audioLoading.value = false
        if (!isPlaying.value || activeSceneIdx.value !== clampedIdx) return
        audioPendingAdvance = true
        transitionTimer = window.setTimeout(() => {
          audioPendingAdvance = false
          if (!isPlaying.value) return
          if (clampedIdx + 1 < scenes.value.length) {
            playScene(clampedIdx + 1, 0)
          } else {
            sceneLocalTime.value = sceneDurations.value[clampedIdx] ?? sc.estimatedDuration
            isPlaying.value = false
            if (isRecording.value) stopRecordingAndDownload()
          }
        }, 350)
      },
    },
  )

  const nextSc = scenes.value[clampedIdx + 1]
  if (nextSc) prefetchNeuralVoice(nextSc.speech, selectedNeuralVoice.value)
}

function handleVoiceChange(e: Event) {
  const next = (e.target as HTMLSelectElement).value as NeuralVoiceId
  if (!next) return
  setSelectedNeuralVoice(next)
  prefetchAllScenes()
  if (isPlaying.value) playScene(activeSceneIdx.value, 0)
}

function stepLoop(nowMs: number) {
  if (!isVideoOpen.value) return
  if (lastTickMs === 0) lastTickMs = nowMs
  const dt = Math.min(0.1, (nowMs - lastTickMs) / 1000)
  lastTickMs = nowMs

  if (isPlaying.value) {
    animClock += dt * playbackRate.value
    const prog = speaker.getProgress()
    const curDur = sceneDurations.value[activeSceneIdx.value] ?? currentScene.value.estimatedDuration

    if (prog.isNeural && prog.duration > 0) {
      sceneLocalTime.value = prog.currentTime
    } else if (!audioPendingAdvance && !audioLoading.value) {
      sceneLocalTime.value += dt * playbackRate.value
      if (sceneLocalTime.value >= curDur) {
        if (prog.active) {
          sceneLocalTime.value = curDur - 0.05
        } else if (activeSceneIdx.value + 1 < scenes.value.length) {
          playScene(activeSceneIdx.value + 1, 0)
        } else {
          sceneLocalTime.value = curDur
          isPlaying.value = false
          if (isRecording.value) stopRecordingAndDownload()
        }
      }
    }
  }

  renderNow()
  rafId = window.requestAnimationFrame(stepLoop)
}

function togglePlay() {
  if (globalCurrentTime.value >= totalDuration.value - 0.15) {
    isPlaying.value = true
    lastTickMs = performance.now()
    playScene(0, 0)
    return
  }
  isPlaying.value = !isPlaying.value
  if (isPlaying.value) {
    lastTickMs = performance.now()
    const resumed = speaker.resume()
    if (!resumed) playScene(activeSceneIdx.value, sceneLocalTime.value)
  } else {
    clearTransitionTimer()
    speaker.pause()
  }
}

function seekToScene(idx: number) {
  const clamped = Math.max(0, Math.min(scenes.value.length - 1, idx))
  if (isPlaying.value) {
    playScene(clamped, 0)
  } else {
    stopSpeech()
    activeSceneIdx.value = clamped
    sceneLocalTime.value = 0
  }
  renderNow()
}

function handleSeekBar(e: Event) {
  const val = Number((e.target as HTMLInputElement).value)
  let targetIdx = 0
  let localSec = 0
  for (let i = 0; i < scenes.value.length; i += 1) {
    const start = sceneOffsets.value[i] ?? 0
    const dur = sceneDurations.value[i] ?? scenes.value[i].estimatedDuration
    if (val <= start + dur || i === scenes.value.length - 1) {
      targetIdx = i
      localSec = Math.max(0, Math.min(dur - 0.1, val - start))
      break
    }
  }

  const sameScene = targetIdx === activeSceneIdx.value
  activeSceneIdx.value = targetIdx
  sceneLocalTime.value = localSec
  if (isPlaying.value) {
    if (sameScene && speaker.getProgress().isNeural) {
      speaker.seekToLocalTime(localSec)
    } else {
      playScene(targetIdx, localSec)
    }
  }
  renderNow()
}

function cycleRate() {
  const rates: (0.75 | 1 | 1.25 | 1.5)[] = [0.75, 1, 1.25, 1.5]
  playbackRate.value = rates[(rates.indexOf(playbackRate.value) + 1) % rates.length]
  speaker.setRate(playbackRate.value)
}

function toggleMute() {
  muted.value = !muted.value
  speaker.setMuted(muted.value)
}

function toggleFullscreen() {
  const el = stageWrapRef.value
  if (!el) return
  if (document.fullscreenElement) {
    void document.exitFullscreen()
  } else {
    void el.requestFullscreen?.()
  }
}

function toggleRecordWebm() {
  if (isRecording.value) {
    stopRecordingAndDownload()
    return
  }
  const canvas = canvasRef.value
  if (!canvas || typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
    recordStatus.value = '当前浏览器不支持 1080p 视频录制导出'
    return
  }
  try {
    const videoStream = canvas.captureStream(30)
    const audioStream = speaker.getAudioCaptureStream()
    const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()]
    if (audioStream) {
      combinedTracks.push(...audioStream.getAudioTracks())
    }
    const mixedStream = new MediaStream(combinedTracks)

    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : 'video/webm'

    recordedChunks = []
    mediaRecorder = new MediaRecorder(mixedStream, {
      mimeType: mime,
      videoBitsPerSecond: 6_000_000, // 6 Mbps 高清码率
    })
    mediaRecorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) recordedChunks.push(ev.data)
    }
    mediaRecorder.onstop = () => {
      const blob = new Blob(recordedChunks, { type: 'video/webm' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `DeepTutor_1080P_${lecture.value.id}_${lecture.value.name}.webm`
      a.click()
      URL.revokeObjectURL(url)
      recordStatus.value = '✓ 已导出 1080p 高清带人声 .webm 视频！'
      window.setTimeout(() => {
        recordStatus.value = ''
      }, 3500)
    }
    mediaRecorder.start()
    isRecording.value = true
    recordStatus.value = '正在录制 1080p 高清画面 + 云扬原声，再次点击（或播放完毕）自动下载 .webm'
    if (!isPlaying.value) togglePlay()
  } catch {
    recordStatus.value = '启动高清视频录制失败'
  }
}

function stopRecordingAndDownload() {
  isRecording.value = false
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop()
  }
}

function initVideoForCurrentConcept() {
  stopSpeech()
  sceneDurations.value = scenes.value.map((s) => s.estimatedDuration)
  activeSceneIdx.value = 0
  sceneLocalTime.value = 0
  animClock = 0
  prefetchAllScenes()
}

function handleConceptChange(e: Event) {
  const next = (e.target as HTMLSelectElement).value
  if (next) {
    videoConceptId.value = next
    initVideoForCurrentConcept()
    if (isPlaying.value) playScene(0, 0)
  }
}

watch(isVideoOpen, async (open) => {
  window.cancelAnimationFrame(rafId)
  stopSpeech()
  if (isRecording.value) stopRecordingAndDownload()

  if (open) {
    initVideoForCurrentConcept()
    isPlaying.value = true
    lastTickMs = 0
    await nextTick()
    renderNow()
    playScene(0, 0)
    rafId = window.requestAnimationFrame(stepLoop)
  } else {
    isPlaying.value = false
  }
})

onUnmounted(() => {
  window.cancelAnimationFrame(rafId)
  stopSpeech()
  if (isRecording.value) stopRecordingAndDownload()
})
</script>

<template>
  <Teleport to="body">
    <div v-if="isVideoOpen" class="ai-video-backdrop" @click.self="closeAiVideo">
      <section class="ai-video-modal" role="dialog" aria-modal="true" :aria-label="`${lecture.name} AI 1080p 动画微课视频`">
        <header class="ai-video-head">
          <div class="ai-video-title">
            <span class="ai-video-pill">🎬 1080P AI 动画黑板微课</span>
            <h3>{{ lecture.id }} · {{ lecture.name }}</h3>
          </div>
          <div class="ai-video-head-right">
            <select
              :value="selectedNeuralVoice"
              class="ai-video-select voice-select"
              aria-label="切换 AI 讲解音色"
              @change="handleVoiceChange"
            >
              <option v-for="v in NEURAL_VOICE_OPTIONS" :key="v.id" :value="v.id">
                🎙 {{ v.label }}
              </option>
            </select>
            <select
              :value="videoConceptId"
              class="ai-video-select"
              aria-label="切换讲解知识点视频"
              @change="handleConceptChange"
            >
              <optgroup v-for="[ch, items] in groupedConcepts" :key="ch" :label="CHAPTER_NAMES[ch] || `第 ${ch} 章`">
                <option v-for="item in items" :key="item.id" :value="item.id">
                  {{ item.id }} · {{ item.name }}
                </option>
              </optgroup>
            </select>
            <button type="button" class="ai-close-btn dark" aria-label="关闭视频播放器" @click="closeAiVideo">✕</button>
          </div>
        </header>

        <!-- 1920×1080 影院级黑板画布 + 零叠影高清 KaTeX 公式浮层 -->
        <div ref="stageWrapRef" class="ai-video-stage">
          <canvas ref="canvasRef" width="1920" height="1080" class="ai-video-canvas" @click="togglePlay"></canvas>

          <!-- 场景 2 居中对齐黑板舞台的高清 KaTeX 公式（录制模式自动交由 Canvas 绘制以避免叠影） -->
          <div v-if="currentScene.id === 1 && !isRecording && lecture.formulas[0]" class="ai-video-katex-overlay">
            <MathFormula :expr="lecture.formulas[0].latex" display />
          </div>

          <button v-if="!isPlaying" type="button" class="ai-video-center-play" aria-label="播放视频" @click="togglePlay">
            ▶
          </button>
        </div>

        <!-- 章节分段跳转条 -->
        <div class="ai-video-chapters" role="tablist" aria-label="视频章节跳转">
          <button
            v-for="(sc, idx) in scenes"
            :key="sc.id"
            type="button"
            class="ai-chapter-pill"
            :class="{ active: currentScene.id === sc.id }"
            @click="seekToScene(idx)"
          >
            <span>{{ sc.short }}</span>
            <small>{{ formatClock(sceneOffsets[idx] || 0) }}</small>
          </button>
        </div>

        <!-- 播放器控制栏 -->
        <div class="ai-video-controls">
          <div class="ai-seek-wrap">
            <input
              type="range"
              class="ai-seek-range"
              min="0"
              :max="totalDuration"
              step="0.2"
              :value="globalCurrentTime"
              :style="{ '--pct': `${progressPercent}%` }"
              aria-label="视频进度条"
              @input="handleSeekBar"
            />
          </div>

          <div class="ai-ctrl-row">
            <div class="ai-ctrl-left">
              <button type="button" class="ai-ctrl-btn primary" @click="togglePlay">
                {{ isPlaying ? '⏸ 暂停' : '▶ 播放' }}
              </button>
              <span class="ai-time-readout">{{ formatClock(globalCurrentTime) }} / {{ formatClock(totalDuration) }}</span>
              <button type="button" class="ai-ctrl-btn" @click="cycleRate">{{ playbackRate }}x</button>
              <button type="button" class="ai-ctrl-btn" @click="toggleMute">
                {{ muted ? '🔇 静音' : voiceModeTag === 'neural' ? `🔊 ${(NEURAL_VOICE_OPTIONS.find((v) => v.id === selectedNeuralVoice)?.label || '云扬').slice(0, 2)}神经语音` : '🔊 浏览器旁白' }}
              </button>
              <button type="button" class="ai-ctrl-btn" :class="{ active: showSubtitles }" @click="showSubtitles = !showSubtitles">
                字幕
              </button>
            </div>

            <div class="ai-ctrl-right">
              <button
                type="button"
                class="ai-ctrl-btn record"
                :class="{ recording: isRecording }"
                @click="toggleRecordWebm"
              >
                {{ isRecording ? '⏹ 停止并下载 .webm' : '⬇ 导出 1080P 带声视频' }}
              </button>
              <button type="button" class="ai-ctrl-btn" @click="toggleFullscreen">⛶ 全屏</button>
              <RouterLink :to="`/learn/${lecture.id}`" class="ai-ctrl-link" @click="closeAiVideo">
                去做本节练习 →
              </RouterLink>
            </div>
          </div>

          <p v-if="recordStatus" class="ai-record-note">{{ recordStatus }}</p>
        </div>
      </section>
    </div>
  </Teleport>
</template>
