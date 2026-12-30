import type { AiEngineConfig } from '../composables/useAiTutor'
import type { DiagnosticQuestion } from '../data/assessmentBank'
import { EXTRA_PRACTICE_PACKS } from '../data/codingChallenges'
import type { CodingChallenge } from '../data/codingChallenges'
import { ALL_CONCEPT_LECTURES } from '../data/courseLectures'
import { REFERENCE_CANDIDATE_EDGES } from '../data/referenceTopology'
import { CHAPTER_NAMES } from '../types/api'

export type SprintFocusMode = 'highfreq' | 'derivation' | 'coding'

export interface UploadedMaterialDoc {
  id: string
  name: string
  ext: string
  size: number
  text: string
  charCount: number
  warning?: string
}

export interface MatchedConceptHit {
  conceptId: string
  name: string
  chapter: number
  chapterName: string
  score: number
  priority: '核心必考' | '高频重点' | '前置热身'
  matchedTerms: string[]
  evidenceSnippet: string
  estimatedMinutes: number
}

export interface SprintTaskItem {
  id: string
  conceptId?: string
  title: string
  tag: '核心必考' | '高频重点' | '前置热身' | '资料精读' | '真题演练'
  minutes: number
  detail: string
  matchedTerms: string[]
  done: boolean
}

export interface SprintDayPlan {
  day: number
  theme: string
  totalMinutes: number
  tasks: SprintTaskItem[]
}

export interface MaterialRecallCard {
  id: string
  sourceName: string
  prompt: string
  answer: string
  keywords: string[]
}

export interface SprintQuestion extends DiagnosticQuestion {
  hitReason: string
}

export interface ExamSprintPlan {
  createdAt: string
  examDays: number
  hoursPerDay: number
  focusMode: SprintFocusMode
  totalDocs: number
  totalChars: number
  extractedTopics: string[]
  matchedConcepts: MatchedConceptHit[]
  days: SprintDayPlan[]
  questions: SprintQuestion[]
  recallCards: MaterialRecallCard[]
  codingLabs: { conceptId: string; conceptName: string; challenge: CodingChallenge }[]
  aiStrategyNote: string
}

// ==================== 1. 浏览器原生多格式文档解析（TXT/MD/PY/DOCX/PPTX/PDF） ====================

async function inflateBytes(compressed: Uint8Array, format: 'deflate-raw' | 'deflate'): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前浏览器不支持原生解压流')
  }
  const ds = new DecompressionStream(format)
  const writer = ds.writable.getWriter()
  const copy = new Uint8Array(compressed.byteLength)
  copy.set(compressed)
  await writer.write(copy)
  await writer.close()
  const buf = await new Response(ds.readable).arrayBuffer()
  return new Uint8Array(buf)
}

/** 轻量 ZIP 解析器：提取 .docx（word/document.xml）与 .pptx（ppt/slides/slide*.xml）文本。 */
async function extractTextFromOfficeZip(buffer: ArrayBuffer, ext: 'docx' | 'pptx'): Promise<string> {
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)

  // 查找 End of Central Directory (PK\x05\x06)
  let eocdOffset = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) throw new Error('未识别到标准 Office ZIP 结构')

  const totalEntries = view.getUint16(eocdOffset + 10, true)
  const cdOffset = view.getUint32(eocdOffset + 16, true)

  const decoder = new TextDecoder('utf-8', { fatal: false })
  const xmlEntries: { name: string; content: string }[] = []

  let ptr = cdOffset
  for (let e = 0; e < totalEntries && ptr + 46 <= bytes.length; e += 1) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break
    const method = view.getUint16(ptr + 10, true)
    const compSize = view.getUint32(ptr + 20, true)
    const nameLen = view.getUint16(ptr + 28, true)
    const extraLen = view.getUint16(ptr + 30, true)
    const commentLen = view.getUint16(ptr + 32, true)
    const localOffset = view.getUint32(ptr + 42, true)
    const fileName = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen))
    ptr += 46 + nameLen + extraLen + commentLen

    const isTarget =
      ext === 'docx'
        ? fileName === 'word/document.xml'
        : /^ppt\/slides\/slide\d+\.xml$/i.test(fileName)
    if (!isTarget) continue

    const localNameLen = view.getUint16(localOffset + 26, true)
    const localExtraLen = view.getUint16(localOffset + 28, true)
    const dataStart = localOffset + 30 + localNameLen + localExtraLen
    const rawSlice = bytes.subarray(dataStart, dataStart + compSize)

    let xmlBytes: Uint8Array
    if (method === 0) {
      xmlBytes = rawSlice
    } else if (method === 8) {
      xmlBytes = await inflateBytes(rawSlice, 'deflate-raw')
    } else {
      continue
    }
    xmlEntries.push({ name: fileName, content: decoder.decode(xmlBytes) })
  }

  if (!xmlEntries.length) throw new Error('文档中未找到可提取的正文 XML')

  xmlEntries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  const parts: string[] = []
  for (const entry of xmlEntries) {
    const cleaned = entry.content
      .replace(/<\/(w:p|a:p|w:tr|a:br)>/gi, '\n')
      .replace(/<w:tab\s*\/>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
    if (cleaned) parts.push(cleaned)
  }
  return parts.join('\n\n')
}

/** 轻量 PDF 文本流提取（支持未加密文本型 PDF；扫描图片 PDF 将返回友好提示）。 */
async function extractTextFromPdf(buffer: ArrayBuffer): Promise<{ text: string; warning?: string }> {
  const bytes = new Uint8Array(buffer)
  const latin = new TextDecoder('latin1').decode(bytes)
  const chunks: string[] = []

  // 提取 PDF 括号文本操作符 (...) Tj / TJ
  const extractParenText = (src: string) => {
    const matches = src.match(/\(([^()\\]|\\.)+\)/g) ?? []
    for (const m of matches) {
      const inner = m
        .slice(1, -1)
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, ' ')
        .replace(/\\t/g, ' ')
        .replace(/\\\(/g, '(')
        .replace(/\\\)/g, ')')
        .replace(/\\\\/g, '\\')
        .trim()
      if (inner.length >= 2 && /[A-Za-z0-9\u4e00-\u9fa5]/.test(inner)) {
        chunks.push(inner)
      }
    }
  }

  extractParenText(latin)

  // 尝试解压前 24 个 FlateDecode 流
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g
  let match: RegExpExecArray | null
  let tries = 0
  while ((match = streamRegex.exec(latin)) !== null && tries < 24) {
    tries += 1
    const startIdx = match.index + match[0].indexOf('\n') + 1
    const rawLen = match[1].length
    if (rawLen < 8 || rawLen > 250000) continue
    try {
      const slice = bytes.subarray(startIdx, startIdx + rawLen)
      const inflated = await inflateBytes(slice, 'deflate')
      const decoded = new TextDecoder('utf-8', { fatal: false }).decode(inflated)
      extractParenText(decoded)
      const zhRuns = decoded.match(/[\u4e00-\u9fa5A-Za-z0-9_+\-*/=（）()，。、：:]{4,}/g) ?? []
      if (zhRuns.length) chunks.push(zhRuns.slice(0, 60).join(' '))
    } catch {
      // 非 Flate 流跳过
    }
  }

  const merged = chunks.join(' ').replace(/\s+/g, ' ').trim()
  if (merged.length < 24) {
    return {
      text: merged,
      warning: '该 PDF 可能是扫描图片版或采用了特殊字体编码，建议补充复制目录/文字粘贴到下方文本框中以获得最佳效果。',
    }
  }
  return { text: merged }
}

export async function parseMaterialFile(file: File): Promise<UploadedMaterialDoc> {
  const ext = (file.name.split('.').pop() || 'txt').toLowerCase()
  let text = ''
  let warning: string | undefined

  try {
    if (ext === 'docx' || ext === 'pptx') {
      const buf = await file.arrayBuffer()
      text = await extractTextFromOfficeZip(buf, ext)
    } else if (ext === 'pdf') {
      const buf = await file.arrayBuffer()
      const res = await extractTextFromPdf(buf)
      text = res.text
      warning = res.warning
    } else {
      text = await file.text()
    }
  } catch (err) {
    warning = `文件解析受限（${err instanceof Error ? err.message : '格式不兼容'}），建议直接复制其中文字粘贴到下方。`
  }

  const cleanText = text.replace(/\r\n/g, '\n').trim()
  return {
    id: `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: file.name,
    ext,
    size: file.size,
    text: cleanText,
    charCount: cleanText.length,
    warning,
  }
}

// ==================== 2. 内置期末复习资料一键示例（方便答辩 1 秒演示） ====================

export const SAMPLE_FINAL_EXAM_MATERIAL = `# 深度学习课程期末考试复习大纲（老师划重点版）

## 一、必考数学与求导（约 20%）
1. 向量点积、L2范数、矩阵乘法维度校验与转置规则；
2. 偏导数、梯度向量与多元链式法则（重点：复合函数逐层求导，会画计算图并手算偏导）；
3. PyTorch 自动求导 Autograd：requires_grad、backward()、为什么必须 optimizer.zero_grad() 防止梯度累加、detach() 阻断梯度。

## 二、线性模型、损失函数与优化（约 25%）
1. 线性回归均方误差 MSE 与 Softmax 多分类交叉熵损失 CrossEntropyLoss（注意不要重复套 softmax）；
2. 梯度下降、小批量随机梯度下降 SGD、动量 Momentum 与 Adam 自适应学习率对比；
3. 过拟合与欠拟合判断，L2 权重衰减（Weight Decay）与 Dropout 原理（训练开启、推理 model.eval() 关闭）。

## 三、反向传播与深度网络训练（约 30%，大题必考！）
1. 前向传播计算图与反向传播（Backpropagation）推导：记住前向保存中间激活值供反向使用，训练显存远大于推理；
2. 激活函数 ReLU / Sigmoid / Tanh 特点及梯度消失、梯度爆炸原因；
3. 参数初始化（Xavier / He 初始化）与批量归一化 BatchNorm 的作用。

## 四、卷积神经网络 CNN 与 LeNet 实战（约 25%）
1. 二维互相关卷积计算、感受野、填充 Padding 与步幅 Stride 输出尺寸计算公式：floor((H + 2P - K) / S) + 1；
2. 多输入/多输出通道卷积参数量计算（Cin × Cout × Kh × Kw + Cout）与 1×1 卷积降维作用；
3. 最大池化 MaxPool2d、平均池化 AvgPool2d 与经典 LeNet 网络结构实现与分类评估指标（Precision / Recall / F1 / 混淆矩阵）。`

// ==================== 3. 资料对齐 42 考点 + 复习方案 & 专属练习生成器 ====================

const CONCEPT_SYNONYMS: Record<string, string[]> = {
  K01: ['标量', '向量', '点积', '内积', '范数', 'l2范数', '余弦'],
  K02: ['矩阵乘法', '矩阵', '转置', 'matmul', '维度'],
  K03: ['导数', '微分', '切线', '斜率'],
  K04: ['偏导', '梯度', 'gradient', '梯度向量'],
  K05: ['多元', '雅可比', 'jacobian', '复合'],
  K06: ['链式法则', 'chain rule', '逐层求导', '复合函数'],
  K07: ['广播', '张量运算', '形状'],
  K08: ['张量', 'tensor', 'pytorch', 'gpu', 'cuda'],
  K09: ['索引', '切片', 'reshape', 'view', 'permute'],
  K10: ['广播机制', 'broadcast'],
  K11: ['降维', '求和', '均值', 'keepdim', '标准化'],
  K12: ['autograd', '自动求导', 'requires_grad', 'backward', 'detach', 'zero_grad', '梯度累加'],
  K13: ['dataset', 'dataloader', '小批量', 'batch', 'shuffle'],
  K14: ['线性回归', '线性模型', 'linear'],
  K15: ['均方误差', 'mse', '损失函数', 'loss'],
  K16: ['学习率', 'lr', '调度', 'cosine'],
  K17: ['梯度下降', 'sgd', '动量', 'momentum', 'adam', '优化器'],
  K18: ['softmax', '多分类', '概率分布'],
  K19: ['交叉熵', 'crossentropy', 'logsoftmax', 'nll'],
  K20: ['感知机', '多层感知机', 'mlp', '隐藏层'],
  K21: ['激活函数', 'relu', 'sigmoid', 'tanh', '非线性'],
  K22: ['过拟合', '欠拟合', '泛化', '验证集'],
  K23: ['权重衰减', 'weight decay', 'l2正则', '正则化'],
  K24: ['dropout', '暂退法', '随机丢弃', 'eval'],
  K25: ['数值稳定', '梯度消失', '梯度爆炸', 'xavier', 'he初始化', '参数初始化', 'batchnorm', '批量归一化'],
  K26: ['模型选择', '超参数', '交叉验证'],
  K27: ['自定义层', 'nn.module', 'sequential'],
  K28: ['前向传播', 'forward', '中间激活'],
  K29: ['计算图', 'computation graph', '有向无环'],
  K30: ['反向传播', 'backpropagation', 'bp算法', 'bp', '显存'],
  K31: ['梯度裁剪', '梯度检查', '梯度累积'],
  K32: ['图像张量', 'nchw', 'rgb', '图像'],
  K33: ['二维卷积', '互相关', '卷积核', 'convolution', 'cnn', '感受野'],
  K34: ['填充', 'padding', '步幅', 'stride', '输出尺寸'],
  K35: ['多通道', '输入通道', '输出通道', '1x1卷积', '1×1', '参数量'],
  K36: ['池化', '汇聚', 'maxpool', 'avgpool', '最大池化', '平均池化', '下采样'],
  K37: ['自适应池化', 'flatten', '全连接'],
  K38: ['lenet', '经典cnn', '卷积神经网络'],
  K39: ['数据增强', 'transforms', 'normalize', '翻转'],
  K40: ['训练循环', 'save', 'state_dict', 'checkpoint'],
  K41: ['precision', 'recall', 'f1', '精确率', '召回率', '评估指标'],
  K42: ['混淆矩阵', 'confusion matrix', '错误分析', '分类评估'],
}

function findSnippetAround(text: string, term: string): string {
  const lower = text.toLowerCase()
  const idx = lower.indexOf(term.toLowerCase())
  if (idx < 0) return ''
  const start = Math.max(0, idx - 18)
  const end = Math.min(text.length, idx + term.length + 34)
  return `${start > 0 ? '…' : ''}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${end < text.length ? '…' : ''}`
}

function extractMaterialRecallCards(docs: UploadedMaterialDoc[], pastedText: string): MaterialRecallCard[] {
  const sources: { name: string; text: string }[] = [
    ...docs.filter((d) => d.text.trim().length > 0).map((d) => ({ name: d.name, text: d.text })),
  ]
  if (pastedText.trim().length > 0) {
    sources.push({ name: '粘贴的复习重点', text: pastedText.trim() })
  }

  const cards: MaterialRecallCard[] = []
  const seen = new Set<string>()

  for (const src of sources) {
    const lines = src.text
      .split(/\n+/)
      .map((l) => l.replace(/^[#*\-\d.、\s]+/, '').trim())
      .filter((l) => l.length >= 16 && l.length <= 200)

    for (const line of lines) {
      if (cards.length >= 6) break
      // 优先提取包含“：”或“（”或核心定义句的条目转为考前主动回忆卡
      const splitIdx = line.search(/[：:]/)
      let prompt = ''
      let answer = line
      if (splitIdx >= 3 && splitIdx <= 26) {
        const topic = line.slice(0, splitIdx).trim()
        const body = line.slice(splitIdx + 1).trim()
        if (body.length >= 10) {
          prompt = `请根据老师资料，复述「${topic}」的核心要点与注意事项：`
          answer = body
        }
      } else if (/公式|原理|区别|作用|为什么|注意|必须/.test(line)) {
        prompt = `请自测掌握情况：关于「${line.slice(0, 18)}…」资料强调了什么核心结论？`
      }

      if (!prompt || seen.has(prompt)) continue
      seen.add(prompt)
      const kw = line.match(/[A-Za-z][A-Za-z0-9_.*×/+-]{2,}|[\u4e00-\u9fa5]{2,6}/g)?.slice(0, 4) ?? []
      cards.push({
        id: `rc_${cards.length + 1}`,
        sourceName: src.name,
        prompt,
        answer,
        keywords: Array.from(new Set(kw)),
      })
    }
  }
  return cards
}

export function buildExamSprintPlan(params: {
  docs: UploadedMaterialDoc[]
  pastedText: string
  examDays: number
  hoursPerDay: number
  focusMode: SprintFocusMode
}): ExamSprintPlan {
  const { docs, pastedText, examDays, hoursPerDay, focusMode } = params
  const combinedText = [
    ...docs.map((d) => d.text),
    pastedText.trim(),
  ]
    .filter(Boolean)
    .join('\n\n')

  const lowerText = combinedText.toLowerCase()
  const totalChars = combinedText.length
  const totalDocs = docs.length + (pastedText.trim() ? 1 : 0)

  // 1. 提取资料中的主题标题
  const extractedTopics = Array.from(
    new Set(
      combinedText
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => /^#{1,3}\s+/.test(l) || /^[一二三四五六七八九十]+[、.]/.test(l))
        .map((l) => l.replace(/^#{1,3}\s+/, '').trim())
        .slice(0, 8),
    ),
  )

  // 2. 将上传/粘贴资料对齐到 42 个核心知识点
  const rawHits: MatchedConceptHit[] = []
  for (const lec of Object.values(ALL_CONCEPT_LECTURES)) {
    const terms = new Set<string>([
      lec.name,
      ...(CONCEPT_SYNONYMS[lec.id] ?? []),
    ])
    const matchedTerms: string[] = []
    let score = 0
    for (const term of terms) {
      if (term.length < 2) continue
      const tl = term.toLowerCase()
      if (lowerText.includes(tl)) {
        matchedTerms.push(term)
        // 完整考点名命中权重更高，且按出现频次适度加权
        const occurrences = lowerText.split(tl).length - 1
        score += (term === lec.name ? 8 : 4) + Math.min(4, occurrences)
      }
    }
    if (score > 0) {
      const snippet = findSnippetAround(combinedText, matchedTerms[0])
      rawHits.push({
        conceptId: lec.id,
        name: lec.name,
        chapter: lec.chapter,
        chapterName: CHAPTER_NAMES[lec.chapter] || `第 ${lec.chapter} 章`,
        score,
        priority: score >= 10 ? '核心必考' : '高频重点',
        matchedTerms: matchedTerms.slice(0, 4),
        evidenceSnippet: snippet || lec.summary.slice(0, 46),
        estimatedMinutes: focusMode === 'highfreq' ? 25 : focusMode === 'derivation' ? 40 : 35,
      })
    }
  }

  rawHits.sort((a, b) => b.score - a.score)

  // 若资料内容非常短或偏课程外拓展主题，仍保底推荐最具代表性的 6 个核心考点供演练
  let selectedHits = rawHits.slice(0, Math.min(12, Math.max(6, examDays * 3)))
  if (selectedHits.length === 0) {
    const fallbackIds = ['K06', 'K12', 'K17', 'K21', 'K30', 'K33']
    selectedHits = fallbackIds.map((id) => {
      const lec = ALL_CONCEPT_LECTURES[id]
      return {
        conceptId: id,
        name: lec.name,
        chapter: lec.chapter,
        chapterName: CHAPTER_NAMES[lec.chapter] || '',
        score: 3,
        priority: '高频重点',
        matchedTerms: [lec.name],
        evidenceSnippet: '未检测到特定章节关键词，已按深度学习期末高频核心考点编排。',
        estimatedMinutes: 30,
      }
    })
  }

  // 3. 检测关键前置依赖：若命中了高阶考点但上游直接前置未在清单中，自动补 1-2 个快速热身前置
  const hitSet = new Set(selectedHits.map((h) => h.conceptId))
  const prereqWarmups: MatchedConceptHit[] = []
  for (const hit of selectedHits.slice(0, 4)) {
    for (const edge of REFERENCE_CANDIDATE_EDGES) {
      if (edge.kind === 'requires_before' && edge.dst === hit.conceptId && !hitSet.has(edge.src)) {
        const preLec = ALL_CONCEPT_LECTURES[edge.src]
        if (preLec && prereqWarmups.length < 2) {
          hitSet.add(edge.src)
          prereqWarmups.push({
            conceptId: preLec.id,
            name: preLec.name,
            chapter: preLec.chapter,
            chapterName: CHAPTER_NAMES[preLec.chapter] || '',
            score: 2,
            priority: '前置热身',
            matchedTerms: [`${hit.name}前置依赖`],
            evidenceSnippet: `为攻克资料重点「${hit.name}」，建议先用 15 分钟快速巩固本先修点。`,
            estimatedMinutes: 15,
          })
        }
      }
    }
  }

  // 按先修与章节顺序组织复习队列：前置热身 → 低章节到高章节
  const orderedForSchedule = [
    ...prereqWarmups,
    ...selectedHits.sort((a, b) => a.chapter - b.chapter || b.score - a.score),
  ]

  // 4. 按考试剩余天数生成 Day 1 ~ Day N 冲刺计划表
  const safeDays = Math.max(1, Math.min(14, Math.round(examDays)))
  const dailyBudgetMin = Math.max(45, Math.round(hoursPerDay * 60))
  const days: SprintDayPlan[] = Array.from({ length: safeDays }, (_, i) => ({
    day: i + 1,
    theme:
      safeDays === 1
        ? '考前极速全覆盖与模拟刷题'
        : i === 0
          ? '先修热身与资料高频底座抢分'
          : i === safeDays - 1
            ? '全真模拟、错题清零与资料复盘'
            : `资料核心专题攻坚（阶段 ${i + 1}）`,
    totalMinutes: 0,
    tasks: [],
  }))

  // 给最后一天预留 35 分钟「专属冲刺模拟卷 + 资料回忆卡复盘」
  const drillDayIdx = safeDays - 1
  const conceptTargetDays = safeDays > 1 ? safeDays : 1

  orderedForSchedule.forEach((hit, idx) => {
    const dayIdx = Math.min(conceptTargetDays - 1, Math.floor((idx / orderedForSchedule.length) * conceptTargetDays))
    const modeAction =
      focusMode === 'derivation'
        ? '重点手推公式与计算图'
        : focusMode === 'coding'
          ? '重点跑通 PyTorch 编程题与避坑'
          : '速通核心概念 + 刷高频辨析题'
    days[dayIdx].tasks.push({
      id: `task_${dayIdx}_${hit.conceptId}`,
      conceptId: hit.conceptId,
      title: `${hit.conceptId} · ${hit.name}`,
      tag: hit.priority,
      minutes: hit.estimatedMinutes,
      detail: `${modeAction}。命中资料：${hit.evidenceSnippet}`,
      matchedTerms: hit.matchedTerms,
      done: false,
    })
    days[dayIdx].totalMinutes += hit.estimatedMinutes
  })

  // 添加每日资料回顾 / 考前模拟收尾任务
  days[drillDayIdx].tasks.push({
    id: `task_final_drill`,
    title: '完成下方「专属考前模拟卷」与资料回忆卡自测',
    tag: '真题演练',
    minutes: Math.min(45, Math.max(25, Math.round(dailyBudgetMin * 0.35))),
    detail: '限时做完本页从你资料精准抽取的选择题与 PyTorch 实战题，错题一键唤起 AI 导师清零。',
    matchedTerms: ['模拟自测', '错题清零'],
    done: false,
  })
  days[drillDayIdx].totalMinutes += Math.min(45, Math.max(25, Math.round(dailyBudgetMin * 0.35)))

  // 5. 从 210+ 题库精准抽取 8–12 道「资料命中高频练习题」
  const questions: SprintQuestion[] = []
  const seenQ = new Set<string>()
  const preferredDiff =
    focusMode === 'derivation' ? '进阶' : focusMode === 'coding' ? '核心' : '核心'

  const rankedHitsForQuiz = [...rawHits.slice(0, 8), ...selectedHits]
  for (const hit of rankedHitsForQuiz) {
    if (questions.length >= 10) break
    const lec = ALL_CONCEPT_LECTURES[hit.conceptId]
    const pack = EXTRA_PRACTICE_PACKS[hit.conceptId]
    const pool = [...(lec?.exercises ?? []), ...(pack?.extraQuestions ?? [])]
    // 优先挑符合冲刺侧重难度的题，每个高频考点最多抽 2 题保证覆盖面
    pool.sort((a, b) => (a.difficulty === preferredDiff ? -1 : b.difficulty === preferredDiff ? 1 : 0))
    let taken = 0
    for (const q of pool) {
      if (seenQ.has(q.id) || taken >= 2 || questions.length >= 10) continue
      seenQ.add(q.id)
      taken += 1
      questions.push({
        ...q,
        hitReason: `命中资料：${hit.matchedTerms.slice(0, 2).join(' / ')}`,
      })
    }
  }

  // 6. 资料原生回忆自测卡（即使上传的是老师拓展讲义也能直接出题）
  const recallCards = extractMaterialRecallCards(docs, pastedText)

  // 7. 匹配最相关的 2 道 PyTorch 考前必敲编程题
  const codingLabs: { conceptId: string; conceptName: string; challenge: CodingChallenge }[] = []
  for (const hit of selectedHits) {
    if (codingLabs.length >= 2) break
    const pack = EXTRA_PRACTICE_PACKS[hit.conceptId]
    if (pack?.coding && !codingLabs.some((c) => c.conceptId === hit.conceptId)) {
      codingLabs.push({
        conceptId: hit.conceptId,
        conceptName: hit.name,
        challenge: pack.coding,
      })
    }
  }

  const topNames = selectedHits
    .filter((h) => h.priority !== '前置热身')
    .slice(0, 4)
    .map((h) => h.name)
    .join('、')

  const aiStrategyNote = `已从你投喂的 ${totalDocs} 份资料（共 ${totalChars} 字）中精准对齐 ${selectedHits.length} 个核心考点${prereqWarmups.length ? `，并自动补入 ${prereqWarmups.length} 个先修热身点` : ''}。最高权重集中在「${topNames}」——已为你生成 ${safeDays} 天考前冲刺日程、${questions.length} 道定向模拟选择题、${recallCards.length} 张资料原句回忆卡与 ${codingLabs.length} 道 PyTorch 实战题，无需从零按部就班，直接按表抢分！`

  return {
    createdAt: new Date().toISOString(),
    examDays: safeDays,
    hoursPerDay,
    focusMode,
    totalDocs,
    totalChars,
    extractedTopics,
    matchedConcepts: orderedForSchedule,
    days,
    questions,
    recallCards,
    codingLabs,
    aiStrategyNote,
  }
}

/** 可选 DeepSeek 实时大模型增强：根据用户上传资料生成专属考前押题策略点评。 */
export async function polishSprintWithDeepSeek(
  plan: ExamSprintPlan,
  rawExcerpt: string,
  cfg: AiEngineConfig,
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  if (cfg.mode !== 'deepseek' || !cfg.apiKey.trim()) {
    return { ok: false, error: '请先点击右下角 AI 导师右上角「⚡ 本地 RAG」填入 DeepSeek API Key 开启真模型。' }
  }
  const base = cfg.baseUrl.replace(/\/+$/, '')
  const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: cfg.model.trim() || 'deepseek-chat',
        temperature: 0.4,
        max_tokens: 500,
        messages: [
          {
            role: 'system',
            content: '你是高校深度学习期末冲刺导师。请基于学生上传的复习资料摘要，给出 3 条极具针对性的考前高分押题与防丢分策略（中文，180字以内）。',
          },
          {
            role: 'user',
            content: `距离考试：${plan.examDays}天，每天${plan.hoursPerDay}小时。\n命中核心考点：${plan.matchedConcepts.map((c) => c.name).join('、')}\n老师资料节选：\n${rawExcerpt.slice(0, 1200)}`,
          },
        ],
      }),
    })
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    const text = data.choices?.[0]?.message?.content?.trim()
    if (!text) return { ok: false, error: '返回为空' }
    return { ok: true, text }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : '网络异常' }
  }
}
