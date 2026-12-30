/**
 * 高拟真中文神经语音播放控制器：
 * 优先请求本机后端 /api/v1/tts（微软 Edge-TTS 云扬 zh-CN-YunyangNeural 领衔，带本地缓存秒播）；
 * 若离线或暂不可用，自动无感降级到浏览器最自然的中文语音（避开机械音 Huihui）。
 */
import { ref } from 'vue'

export type NeuralVoiceId =
  | 'zh-CN-YunyangNeural'
  | 'zh-CN-XiaoxiaoNeural'
  | 'zh-CN-YunxiNeural'
  | 'zh-CN-XiaoyiNeural'

export interface NeuralVoiceOption {
  id: NeuralVoiceId
  label: string
  tag: string
}

export const NEURAL_VOICE_OPTIONS: NeuralVoiceOption[] = [
  { id: 'zh-CN-YunyangNeural', label: '云扬 · 学术科普男声', tag: '推荐' },
  { id: 'zh-CN-XiaoxiaoNeural', label: '晓晓 · 知性温柔女声', tag: '温暖' },
  { id: 'zh-CN-YunxiNeural', label: '云希 · 阳光活力男声', tag: '轻快' },
  { id: 'zh-CN-XiaoyiNeural', label: '晓伊 · 清脆互动女声', tag: '活泼' },
]

const VOICE_KEY = 'deeptutor.tts_voice.v1'

function loadPreferredVoice(): NeuralVoiceId {
  try {
    const saved = localStorage.getItem(VOICE_KEY) as NeuralVoiceId | null
    if (saved && NEURAL_VOICE_OPTIONS.some((v) => v.id === saved)) return saved
  } catch {
    // ignore
  }
  return 'zh-CN-YunyangNeural'
}

export const selectedNeuralVoice = ref<NeuralVoiceId>(loadPreferredVoice())

export function setSelectedNeuralVoice(next: NeuralVoiceId) {
  selectedNeuralVoice.value = next
  try {
    localStorage.setItem(VOICE_KEY, next)
  } catch {
    // ignore
  }
}

const blobUrlCache = new Map<string, string>()

function pickBestBrowserVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null
  const voices = window.speechSynthesis.getVoices()
  const zhVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('zh'))
  if (!zhVoices.length) return null

  const rank = (v: SpeechSynthesisVoice) => {
    const n = v.name.toLowerCase()
    if (n.includes('yunyang') && n.includes('natural')) return 100
    if (n.includes('xiaoxiao') && n.includes('natural')) return 95
    if (n.includes('yunxi') && n.includes('natural')) return 92
    if (n.includes('natural') || n.includes('online')) return 85
    if (n.includes('google') && n.includes('普通话')) return 78
    if (n.includes('yaoyao')) return 45
    if (n.includes('huihui') || n.includes('kangkang')) return 10
    return 30
  }

  return [...zhVoices].sort((a, b) => rank(b) - rank(a))[0] ?? zhVoices[0]
}

async function fetchNeuralAudioUrl(text: string, voice: NeuralVoiceId, signal?: AbortSignal): Promise<string> {
  const key = `${voice}|${text}`
  const hit = blobUrlCache.get(key)
  if (hit) return hit

  const res = await fetch('/api/v1/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice, rate: '+0%' }),
    signal,
  })
  if (!res.ok) throw new Error(`TTS HTTP ${res.status}`)
  const blob = await res.blob()
  if (blob.size < 128) throw new Error('Empty audio')
  const url = URL.createObjectURL(blob)
  blobUrlCache.set(key, url)
  return url
}

export function prefetchNeuralVoice(text: string, voice: NeuralVoiceId = selectedNeuralVoice.value) {
  const clean = text.trim()
  if (!clean) return
  void fetchNeuralAudioUrl(clean, voice).catch(() => {
    // 预加载失败静默忽略
  })
}

export interface NeuralSpeakerCallbacks {
  onStart?: () => void
  onEnd?: () => void
  onDuration?: (durationSec: number) => void
  onMode?: (mode: 'neural' | 'browser') => void
}

export function createNeuralSpeaker() {
  let audioEl: HTMLAudioElement | null = null
  let audioCtx: AudioContext | null = null
  let captureDest: MediaStreamAudioDestinationNode | null = null
  let sourceNode: MediaElementAudioSourceNode | null = null
  let analyserNode: AnalyserNode | null = null
  let timeDomainBuf: Uint8Array<ArrayBuffer> | null = null
  let fetchCtrl: AbortController | null = null
  let playSeq = 0
  let usingBrowser = false
  let mutedFlag = false
  let analyserEnabled = false

  function ensureAudioElement(): HTMLAudioElement {
    if (!audioEl) {
      audioEl = new Audio()
      audioEl.crossOrigin = 'anonymous'
    }
    return audioEl
  }

  function ensureAudioGraph(): boolean {
    if (typeof window === 'undefined') return false
    const el = ensureAudioElement()
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Ctx) return false
        audioCtx = new Ctx()
      }
      if (audioCtx.state === 'suspended') {
        void audioCtx.resume().catch(() => {})
      }
      if (!sourceNode) {
        sourceNode = audioCtx.createMediaElementSource(el)
        analyserNode = audioCtx.createAnalyser()
        analyserNode.fftSize = 128
        analyserNode.smoothingTimeConstant = 0.65
        timeDomainBuf = new Uint8Array(new ArrayBuffer(analyserNode.fftSize))
        sourceNode.connect(analyserNode)
        analyserNode.connect(audioCtx.destination)
      }
      return true
    } catch {
      return false
    }
  }

  /** 开启实时音量分析，供 3D 伴学导师口型同步使用 */
  function enableAnalyser() {
    analyserEnabled = true
    ensureAudioGraph()
  }

  /** 获取当前朗读实时音量（0 ~ 1），离线浏览器语音降级时自动合成自然语流包络 */
  function getAudioLevel(): number {
    if (mutedFlag) return 0
    if (audioEl && !usingBrowser && !audioEl.paused && !audioEl.ended) {
      if (analyserNode && timeDomainBuf) {
        analyserNode.getByteTimeDomainData(timeDomainBuf)
        let sumSq = 0
        for (let i = 0; i < timeDomainBuf.length; i++) {
          const v = (timeDomainBuf[i] - 128) / 128
          sumSq += v * v
        }
        const rms = Math.sqrt(sumSq / timeDomainBuf.length)
        return Math.min(1, Math.max(0, rms * 4.2))
      }
      const t = performance.now() * 0.001
      return 0.25 + 0.55 * Math.abs(Math.sin(t * 11.5) * Math.cos(t * 5.2))
    }
    if (
      usingBrowser &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      window.speechSynthesis.speaking &&
      !window.speechSynthesis.paused
    ) {
      const t = performance.now() * 0.001
      return 0.22 + 0.58 * Math.abs(Math.sin(t * 12.2) * Math.cos(t * 4.7))
    }
    return 0
  }

  /** 将真实神经语音音频同时路由到扬声器与 MediaStream，便于录制导出带人声的 .webm 视频。 */
  function getAudioCaptureStream(): MediaStream | null {
    if (!ensureAudioGraph() || !audioCtx || !analyserNode) return null
    try {
      if (!captureDest) {
        captureDest = audioCtx.createMediaStreamDestination()
        analyserNode.connect(captureDest)
      }
      return captureDest.stream
    } catch {
      return null
    }
  }

  function stop() {
    playSeq += 1
    fetchCtrl?.abort()
    fetchCtrl = null
    if (audioEl) {
      audioEl.pause()
      audioEl.currentTime = 0
      audioEl.onended = null
      audioEl.onerror = null
      audioEl.onloadedmetadata = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    usingBrowser = false
  }

  function pause() {
    if (audioEl && !audioEl.paused) {
      audioEl.pause()
    }
    if (usingBrowser && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.pause()
    }
  }

  function resume(): boolean {
    if (audioCtx && audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {})
    }
    if (audioEl && audioEl.src && audioEl.paused && !usingBrowser && audioEl.currentTime < (audioEl.duration || Infinity)) {
      void audioEl.play().catch(() => {})
      return true
    }
    if (usingBrowser && typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.paused) {
      window.speechSynthesis.resume()
      return true
    }
    return false
  }

  function setRate(rate: number) {
    if (audioEl) audioEl.playbackRate = rate
  }

  function setMuted(muted: boolean) {
    mutedFlag = muted
    if (audioEl) audioEl.muted = muted
    if (muted && usingBrowser && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }

  function seekToLocalTime(sec: number) {
    if (audioEl && !usingBrowser && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
      audioEl.currentTime = Math.max(0, Math.min(audioEl.duration - 0.05, sec))
    }
  }

  function getProgress() {
    if (audioEl && !usingBrowser && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
      return {
        currentTime: audioEl.currentTime,
        duration: audioEl.duration,
        active: !audioEl.paused && !audioEl.ended,
        isNeural: true,
      }
    }
    return {
      currentTime: 0,
      duration: 0,
      active: usingBrowser && typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking,
      isNeural: false,
    }
  }

  async function speak(
    text: string,
    options: { voice?: NeuralVoiceId; rate?: number; startOffsetSec?: number } = {},
    callbacks: NeuralSpeakerCallbacks = {},
  ) {
    const clean = text.trim()
    if (!clean) return
    stop()
    const mySeq = playSeq
    const voice = options.voice ?? selectedNeuralVoice.value
    const rate = options.rate ?? 1
    const startOffset = options.startOffsetSec ?? 0

    fetchCtrl = new AbortController()
    try {
      const url = await fetchNeuralAudioUrl(clean, voice, fetchCtrl.signal)
      if (mySeq !== playSeq) return

      const el = ensureAudioElement()
      if (analyserEnabled) {
        ensureAudioGraph()
      } else if (audioCtx && audioCtx.state === 'suspended') {
        void audioCtx.resume().catch(() => {})
      }
      el.src = url
      el.muted = mutedFlag
      el.playbackRate = rate
      usingBrowser = false
      el.onloadedmetadata = () => {
        if (mySeq !== playSeq) return
        if (Number.isFinite(el.duration) && el.duration > 0) {
          callbacks.onDuration?.(el.duration)
          if (startOffset > 0.15 && startOffset < el.duration - 0.2) {
            el.currentTime = startOffset
          }
        }
      }
      el.onended = () => {
        if (mySeq === playSeq) callbacks.onEnd?.()
      }
      el.onerror = () => {
        if (mySeq === playSeq) callbacks.onEnd?.()
      }
      callbacks.onMode?.('neural')
      callbacks.onStart?.()
      await el.play()
      if (mySeq === playSeq && Number.isFinite(el.duration) && el.duration > 0) {
        callbacks.onDuration?.(el.duration)
      }
      return
    } catch {
      if (mySeq !== playSeq) return
    }

    // 自动降级：浏览器优选中文自然音色
    if (!mutedFlag && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      usingBrowser = true
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(clean)
      utter.lang = 'zh-CN'
      utter.rate = rate
      const best = pickBestBrowserVoice()
      if (best) utter.voice = best
      utter.onstart = () => {
        if (mySeq === playSeq) {
          callbacks.onMode?.('browser')
          callbacks.onStart?.()
        }
      }
      utter.onend = () => {
        if (mySeq === playSeq) callbacks.onEnd?.()
      }
      utter.onerror = () => {
        if (mySeq === playSeq) callbacks.onEnd?.()
      }
      window.speechSynthesis.speak(utter)
    }
  }

  return {
    speak,
    stop,
    pause,
    resume,
    setRate,
    setMuted,
    seekToLocalTime,
    getProgress,
    getAudioCaptureStream,
    enableAnalyser,
    getAudioLevel,
  }
}
