import type {
  AiEngineConfig,
  CodingPayload,
  ExplainStyle,
  MistakePayload,
} from '../composables/useAiTutor'
import type { DiagnosticQuestion } from '../data/assessmentBank'
import { getExtraPracticePack } from '../data/codingChallenges'
import { ALL_CONCEPT_LECTURES, getConceptLecture } from '../data/courseLectures'
import { REFERENCE_CANDIDATE_EDGES } from '../data/referenceTopology'
import { CHAPTER_NAMES } from '../types/api'

export interface BlackboardStep {
  index: string
  title: string
  badge: string
  body: string
  formula?: string
  code?: string
  citation?: string
}

export interface LessonWalkthrough {
  conceptId: string
  conceptName: string
  chapterLabel: string
  styleLabel: string
  engineUsed: 'local' | 'deepseek'
  fallbackNotice?: string
  steps: BlackboardStep[]
  mnemonic: string
  speechText: string
  prereqs: { id: string; name: string }[]
  unlocks: { id: string; name: string }[]
}

export interface FeynmanReview {
  engineUsed: 'local' | 'deepseek'
  fallbackNotice?: string
  overallScore: number
  scores: {
    accuracy: number
    clarity: number
    completeness: number
  }
  praise: string
  missingPoints: string[]
  followUpQuestion: string
  referenceTakeaway: string
}

export interface DiagnoseReport {
  engineUsed: 'local' | 'deepseek'
  fallbackNotice?: string
  headline: string
  rootCause: string
  prereqLinks: { id: string; name: string; reason: string }[]
  actionSteps: string[]
  followUpQuiz?: DiagnosticQuestion | null
}

export interface TutorChatReply {
  answer: string
  engineUsed: 'local' | 'deepseek'
  fallbackNotice?: string
  citations: string[]
  recommendedConcept?: string
}

const DEFAULT_HEADERS = { 'Content-Type': 'application/json' }

/** 获取某知识点的上游前置与下游进阶节点（融合官方先修与 57 条参考拓扑）。 */
export function getConceptRelations(conceptId: string): {
  prereqs: { id: string; name: string }[]
  unlocks: { id: string; name: string }[]
} {
  const prereqIds = new Set<string>()
  const unlockIds = new Set<string>()
  for (const e of REFERENCE_CANDIDATE_EDGES) {
    if (e.kind !== 'requires_before') continue
    if (e.dst === conceptId) prereqIds.add(e.src)
    if (e.src === conceptId) unlockIds.add(e.dst)
  }
  const toInfo = (id: string) => ({
    id,
    name: ALL_CONCEPT_LECTURES[id]?.name || id,
  })
  return {
    prereqs: Array.from(prereqIds).slice(0, 3).map(toInfo),
    unlocks: Array.from(unlockIds).slice(0, 3).map(toInfo),
  }
}

/** 将含 LaTeX / 英文符号的讲稿转换为流畅中文朗读脚本。 */
function toSpokenChinese(raw: string): string {
  return raw
    .replace(/\$\$?[^$]+\$\$?/g, '核心数学表达式')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/∂/g, '偏导')
    .replace(/∇/g, '梯度')
    .replace(/→/g, '到')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 调用用户可选配置的 DeepSeek / OpenAI 兼容实时大模型（带超时与优雅降级）。 */
async function callDeepSeekChat(
  cfg: AiEngineConfig,
  systemPrompt: string,
  userPrompt: string,
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  if (cfg.mode !== 'deepseek' || !cfg.apiKey.trim()) {
    return { ok: false, error: '未启用 DeepSeek 密钥' }
  }
  const base = cfg.baseUrl.replace(/\/+$/, '')
  const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 16000)

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        ...DEFAULT_HEADERS,
        Authorization: `Bearer ${cfg.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: cfg.model.trim() || 'deepseek-chat',
        temperature: 0.45,
        max_tokens: 900,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: controller.signal,
    })
    if (!res.ok) {
      return { ok: false, error: `接口返回 HTTP ${res.status}` }
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[]
    }
    const text = data.choices?.[0]?.message?.content?.trim()
    if (!text) return { ok: false, error: '模型返回空内容' }
    return { ok: true, text }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '网络请求异常',
    }
  } finally {
    window.clearTimeout(timer)
  }
}

/** 技能 1：生成 4 步互动板书讲解（支持 3 种风格 + 语音脚本文案 + 可选 DeepSeek 增强）。 */
export async function generateConceptWalkthrough(
  conceptId: string,
  style: ExplainStyle,
  cfg: AiEngineConfig,
  learnerHint?: string,
): Promise<LessonWalkthrough> {
  const lec = getConceptLecture(conceptId)
  const rel = getConceptRelations(conceptId)
  const name = lec?.name || conceptId
  const chapterLabel = lec ? CHAPTER_NAMES[lec.chapter] || `第 ${lec.chapter} 章` : '深度学习课程'

  const styleLabels: Record<ExplainStyle, string> = {
    intuition: '通俗直觉版',
    math: '严谨推导版',
    engineering: '工程实战版',
  }

  const firstFormula = lec?.formulas[0]
  const secondFormula = lec?.formulas[1]
  const keypointsText = (lec?.keyPoints ?? []).map((k, i) => `${i + 1}. ${k}`).join('\n')
  const pitfallsText = (lec?.pitfalls ?? []).map((p, i) => `• ${p}`).join('\n')

  const prereqStr = rel.prereqs.length
    ? rel.prereqs.map((p) => `${p.id} ${p.name}`).join('、')
    : '本考点为章节起点，无硬性前置依赖'
  const unlockStr = rel.unlocks.length
    ? rel.unlocks.map((u) => `${u.id} ${u.name}`).join('、')
    : '可直接进入综合实战与能力诊断'

  const localSteps: BlackboardStep[] =
    style === 'intuition'
      ? [
          {
            index: '01',
            title: '一句话看懂：为什么需要它？',
            badge: '直觉引入',
            body: `${lec?.summary || ''}\n\n生活类比：${lec?.intuition || ''}`,
            citation: `${conceptId} · 核心导学`,
          },
          {
            index: '02',
            title: '把核心公式翻译成大白话',
            badge: '公式拆解',
            body: firstFormula
              ? `${firstFormula.title}：${firstFormula.note}。记住它最核心的作用——把复杂问题拆成可一步步计算的局部规则。`
              : '抓住输入、变换与输出三要素即可建立直觉。',
            formula: firstFormula?.latex,
            citation: '核心数学表达',
          },
          {
            index: '03',
            title: '动手写代码时最常踩的坑',
            badge: '避坑清单',
            body: pitfallsText || '注意张量形状对齐与梯度清零。',
            code: lec?.code.snippet,
            citation: lec?.code.title,
          },
          {
            index: '04',
            title: '放在整门课知识星图里的位置',
            badge: '图谱脉络',
            body: `学它之前最好稳住：${prereqStr}。\n掌握之后你会顺畅解锁：${unlockStr}。`,
          },
        ]
      : style === 'math'
        ? [
            {
              index: '01',
              title: '形式化定义与数学定位',
              badge: '理论框架',
              body: `${lec?.summary || ''}\n\n关键性质与推导要点：\n${keypointsText}`,
              citation: lec?.referenceNote,
            },
            {
              index: '02',
              title: '核心数学公式与推导主线',
              badge: '主公式',
              body: firstFormula ? `${firstFormula.title}：${firstFormula.note}` : '关注维度一致性与求导链条。',
              formula: firstFormula?.latex,
            },
            {
              index: '03',
              title: '进阶公式与维度/边界条件校验',
              badge: '延伸推导',
              body: secondFormula
                ? `${secondFormula.title}：${secondFormula.note}\n\n常见推导误区：\n${pitfallsText}`
                : `推导校验要点：\n${pitfallsText}`,
              formula: secondFormula?.latex,
            },
            {
              index: '04',
              title: '先修推导链条与后继演进',
              badge: '知识拓扑',
              body: `理论前置：${prereqStr}。\n后继依赖：${unlockStr}。`,
            },
          ]
        : [
            {
              index: '01',
              title: '工程价值：在真实训练中解决什么问题？',
              badge: '工程视角',
              body: `${lec?.summary || ''}\n\n核心调参与实现要点：\n${keypointsText}`,
            },
            {
              index: '02',
              title: 'PyTorch 标准工业级实现模板',
              badge: '实战代码',
              body: `重点关注输入输出张量形状（Shape）、设备位置与数值稳定性：`,
              code: lec?.code.snippet,
              citation: lec?.code.title,
            },
            {
              index: '03',
              title: '面试与 Debug 高频踩坑点',
              badge: '排雷指南',
              body: pitfallsText || '关注显存占用、广播维度与 eval/train 模式切换。',
              formula: firstFormula?.latex,
            },
            {
              index: '04',
              title: '实战演练建议',
              badge: '学练闭环',
              body: `建议立刻切到本页「随堂练习」完成 5 道辨析题和 1 道 PyTorch 手动编程题；若遇阻可回溯先修：${prereqStr}。`,
            },
          ]

  const mnemonic = `记住「${name}」：${(lec?.keyPoints[0] || lec?.summary || '').slice(0, 48)}。`
  let engineUsed: 'local' | 'deepseek' = 'local'
  let fallbackNotice: string | undefined

  // 若用户开启了 DeepSeek 实时大模型，增强第 1 步个性化导入讲稿
  if (cfg.mode === 'deepseek' && cfg.apiKey.trim()) {
    const sys = `你是 DeepTutor 深度学习自适应导师。请基于以下权威讲义事实用中文给学生做一段约 120 字的「${styleLabels[style]}」开场精讲，严谨不编造公式。`
    const usr = `知识点：${conceptId} ${name}（${chapterLabel}）\n学习者背景：${learnerHint || '正在学习该考点'}\n讲义摘要：${lec?.summary || ''}\n直觉类比：${lec?.intuition || ''}\n关键点：${keypointsText}`
    const llm = await callDeepSeekChat(cfg, sys, usr)
    if (llm.ok) {
      engineUsed = 'deepseek'
      localSteps[0] = {
        ...localSteps[0],
        badge: `DeepSeek · ${styleLabels[style]}`,
        body: llm.text,
      }
    } else {
      fallbackNotice = `DeepSeek 接口未联通（${llm.error}），已自动切换本地结构化+RAG引擎稳跑。`
    }
  }

  const speechText = toSpokenChinese(
    `你好，我是 DeepTutor AI 导师，现在用${styleLabels[style]}为你讲解${name}。` +
      `第一步，${localSteps[0].body.slice(0, 140)}。` +
      `第二步，核心要点：${(lec?.keyPoints[0] || '').slice(0, 90)}。` +
      `第三步，避坑提醒：${(lec?.pitfalls[0] || '').slice(0, 90)}。` +
      `${mnemonic}`,
  )

  return {
    conceptId,
    conceptName: name,
    chapterLabel,
    styleLabel: styleLabels[style],
    engineUsed,
    fallbackNotice,
    steps: localSteps,
    mnemonic,
    speechText,
    prereqs: rel.prereqs,
    unlocks: rel.unlocks,
  }
}

/** 技能 2：费曼反讲检验（你当老师讲给 AI 听，AI 评估并反问漏洞）。 */
export async function evaluateFeynmanTeachBack(
  conceptId: string,
  userExplanation: string,
  cfg: AiEngineConfig,
): Promise<FeynmanReview> {
  const lec = getConceptLecture(conceptId)
  const name = lec?.name || conceptId
  const text = userExplanation.trim()

  // 从讲义要点与避坑中提取关键语义锚点
  const keyCorpus = [...(lec?.keyPoints ?? []), ...(lec?.pitfalls ?? [])]
  const extractTerms = (s: string) =>
    s
      .replace(/[，。、；：（）()【】《》“”"'\s]+/g, ' ')
      .split(' ')
      .filter((w) => w.length >= 2)

  const hitPoints: string[] = []
  const missingPoints: string[] = []
  const lower = text.toLowerCase()

  for (const pt of keyCorpus.slice(0, 4)) {
    const terms = extractTerms(pt)
    const matched = terms.filter((t) => lower.includes(t.toLowerCase()) || text.includes(t.slice(0, 2)))
    if (matched.length >= 2 || (terms.length > 0 && matched.length / terms.length >= 0.28)) {
      hitPoints.push(pt)
    } else {
      missingPoints.push(pt)
    }
  }

  const hasAnalogy = /就像|好比|相当于|比如|例如|类比|通俗|简单说/.test(text)
  const lenScore = Math.min(100, Math.round((text.length / 75) * 100))
  const coverageRatio = keyCorpus.length ? hitPoints.length / Math.min(4, keyCorpus.length) : 0.6

  const accuracy = Math.min(98, Math.max(42, Math.round(52 + coverageRatio * 44)))
  const clarity = Math.min(98, Math.max(48, Math.round(50 + (hasAnalogy ? 24 : 8) + lenScore * 0.22)))
  const completeness = Math.min(96, Math.max(38, Math.round(40 + coverageRatio * 55)))
  const overallScore = Math.round(accuracy * 0.4 + clarity * 0.3 + completeness * 0.3)

  const praise = hitPoints.length
    ? `你准确点出了 ${hitPoints.length} 个核心机制${hasAnalogy ? '，而且用了形象的举例帮助理解，教学感很强！' : '，概念抓得比较准！'}`
    : hasAnalogy
      ? '你的表达很通俗直观，不过还缺少一点关键数学或实现机制的支撑。'
      : '你已经迈出了「以教代学」的第一步！再补充具体因果机制和例子会更透彻。'

  const topMissing = missingPoints[0] || lec?.pitfalls[0] || lec?.keyPoints[0] || ''
  const followUpQuestion = topMissing
    ? `老师我还有个疑问：关于「${topMissing.slice(0, 38)}…」这部分，在实际计算或写代码时为什么不能忽略呢？`
    : `老师太清楚了！那如果把这个知识点和它的下一个进阶考点结合使用，最需要注意什么边界条件呢？`

  let engineUsed: 'local' | 'deepseek' = 'local'
  let fallbackNotice: string | undefined
  let finalPraise = praise
  let finalFollowUp = followUpQuestion

  if (cfg.mode === 'deepseek' && cfg.apiKey.trim()) {
    const sys =
      '你是正在学习深度学习的“好奇学生”，正在用费曼学习法听用户讲课。请用中文回复两段：第一段用【点评】肯定用户讲对的点并指出遗漏；第二段用【追问】提出1个犀利但友好的小白追问。不超过180字。'
    const usr = `知识点：${conceptId} ${name}\n权威核心要点：${keyCorpus.join('；')}\n用户刚才给你的讲解：${text}`
    const llm = await callDeepSeekChat(cfg, sys, usr)
    if (llm.ok) {
      engineUsed = 'deepseek'
      const parts = llm.text.split(/【追问】|追问[:：]/i)
      finalPraise = parts[0].replace(/^【点评】|点评[:：]/i, '').trim() || llm.text
      if (parts[1]?.trim()) finalFollowUp = parts[1].trim()
    } else {
      fallbackNotice = `DeepSeek 未联通（${llm.error}），已使用本地费曼评估引擎完成打分与追问。`
    }
  }

  return {
    engineUsed,
    fallbackNotice,
    overallScore,
    scores: { accuracy, clarity, completeness },
    praise: finalPraise,
    missingPoints: missingPoints.slice(0, 2),
    followUpQuestion: finalFollowUp,
    referenceTakeaway: lec?.intuition || lec?.summary || '',
  }
}

/** 技能 3：错题深度剖析 / PyTorch 代码诊断 / 全站薄弱点处方。 */
export async function generateDiagnoseReport(params: {
  conceptId: string
  mistake: MistakePayload | null
  coding: CodingPayload | null
  weakSummaryList: { concept: string; name: string; cause: string }[]
  cfg: AiEngineConfig
}): Promise<DiagnoseReport> {
  const { conceptId, mistake, coding, weakSummaryList, cfg } = params
  const lec = getConceptLecture(conceptId)
  const pack = getExtraPracticePack(conceptId)
  const rel = getConceptRelations(conceptId)
  const prereqLinks = rel.prereqs.map((p) => ({
    ...p,
    reason: `掌握 ${p.name} 是理解 ${lec?.name || conceptId} 的关键前置基础`,
  }))

  let engineUsed: 'local' | 'deepseek' = 'local'
  let fallbackNotice: string | undefined

  // 场景 A：针对具体一道错题深度剖析 + 推送 1 道变式巩固题
  if (mistake) {
    const allConceptQs = [...(lec?.exercises ?? []), ...(pack?.extraQuestions ?? [])]
    const followUpQuiz =
      allConceptQs.find((q) => !mistake.prompt.includes(q.prompt.slice(0, 14))) ?? allConceptQs[0] ?? null

    let rootCause = `你在「${mistake.conceptId} ${mistake.conceptName}」选择了 ${mistake.userChoice}，而正确答案是 ${mistake.correctAnswer}。核心错因：${mistake.cause || '对核心定义与边界条件产生混淆'}。`
    const actionSteps = [
      `精读解析：${mistake.explanation || lec?.summary || '对照核心定义重新核验。'}`,
      lec?.pitfalls[0] ? `牢记高频避坑：${lec.pitfalls[0]}` : '结合计算图重新走一遍推导。',
      prereqLinks.length
        ? `溯源知识图谱：若仍感模糊，先花 3 分钟回看上游前置「${prereqLinks[0].id} ${prereqLinks[0].name}」。`
        : '完成后立即做下方变式题确认已真正攻克。',
    ]

    if (cfg.mode === 'deepseek' && cfg.apiKey.trim()) {
      const llm = await callDeepSeekChat(
        cfg,
        '你是深度学习错题剖析导师。请用 100 字以内一针见血指出学生为什么会选错，并给出记忆锚点。',
        `考点：${mistake.conceptId} ${mistake.conceptName}\n题干：${mistake.prompt}\n学生错选：${mistake.userChoice}\n正确答案：${mistake.correctAnswer}\n错因标签：${mistake.cause}`,
      )
      if (llm.ok) {
        engineUsed = 'deepseek'
        rootCause = llm.text
      } else {
        fallbackNotice = `DeepSeek 未联通（${llm.error}），已切换本地错因解剖引擎。`
      }
    }

    return {
      engineUsed,
      fallbackNotice,
      headline: `错题深度解剖 · ${mistake.conceptId} ${mistake.conceptName}`,
      rootCause,
      prereqLinks,
      actionSteps,
      followUpQuiz,
    }
  }

  // 场景 B：针对 PyTorch 手动编程题代码逐条诊断
  if (coding) {
    const failed = coding.failedChecks
    let rootCause = failed.length
      ? `你的代码已通过 ${coding.passedChecks.length} 项要点，还有 ${failed.length} 项核心步骤未命中：${failed.join('；')}。`
      : `你的代码已经全部命中 ${coding.passedChecks.length} 项核心要点！下面为你提炼这段代码的底层原理与面试延伸。`

    const actionSteps = failed.length
      ? [
          ...failed.map((f, i) => `修复建议 ${i + 1}（针对「${f}」）：检查对应 PyTorch API 调用与变量赋值，不要把核心表达式留在 # 注释里。`),
          `实现思路提示：${coding.hint}`,
          lec?.pitfalls[0] ? `工程防坑：${lec.pitfalls[0]}` : '运行自检全绿后可复制到本机 PyTorch 环境实跑核对输出。',
        ]
      : [
          `核心回顾：${coding.hint}`,
          lec?.pitfalls[0] ? `进阶追问：如果在真实 GPU 批量训练中使用这段逻辑，注意——${lec.pitfalls[0]}` : '可尝试修改超参数观察张量维度与梯度变化。',
        ]

    if (cfg.mode === 'deepseek' && cfg.apiKey.trim()) {
      const llm = await callDeepSeekChat(
        cfg,
        '你是 PyTorch 实战助教。请针对学生代码未通过的检查点给出简洁、不直接剧透全部答案的引导式 Debug 建议（120字内）。',
        `题目：${coding.title}\n未通过要点：${failed.join('；') || '已全部通过'}\n学生代码：\n${coding.code.slice(0, 700)}`,
      )
      if (llm.ok) {
        engineUsed = 'deepseek'
        rootCause = llm.text
      } else {
        fallbackNotice = `DeepSeek 未联通（${llm.error}），已使用本地代码要点诊断引擎。`
      }
    }

    return {
      engineUsed,
      fallbackNotice,
      headline: `PyTorch 代码诊断 · ${coding.title}`,
      rootCause,
      prereqLinks,
      actionSteps,
      followUpQuiz: null,
    }
  }

  // 场景 C：全站薄弱点诊断处方（当直接打开剖析标签时）
  if (weakSummaryList.length > 0) {
    const topWeak = weakSummaryList.slice(0, 3)
    return {
      engineUsed: 'local',
      headline: `专属薄弱点补漏处方（检测到 ${weakSummaryList.length} 个待巩固考点）`,
      rootCause: `当前最需要优先攻克的是「${topWeak[0].concept} ${topWeak[0].name}」${topWeak[0].cause ? `（暴露错因：${topWeak[0].cause}）` : ''}。建议按先修顺序逐一清零，再回到能力诊断页检验热力矩阵转绿。`,
      prereqLinks,
      actionSteps: topWeak.map(
        (w, idx) => `优先第 ${idx + 1} 步：复习 ${w.concept} ${w.name}${w.cause ? ` — 重点纠偏「${w.cause}」` : ' — 完成 5 道随堂题巩固'}`,
      ),
      followUpQuiz: lec?.exercises[0] ?? null,
    }
  }

  // 场景 D：尚无错题时，对当前考点做「高频易错陷阱体检」
  return {
    engineUsed: 'local',
    headline: `${conceptId} ${lec?.name || ''} · 高频易错陷阱体检`,
    rootCause: `目前你还没有积累错题记录！我为你提前标出了学「${lec?.name || conceptId}」时 80% 同学最容易踩的坑，做随堂题或编程题时可随时点「AI 剖析」唤醒我。`,
    prereqLinks,
    actionSteps: (lec?.pitfalls ?? ['注意概念定义与维度边界条件']).map((p, i) => `高频陷阱 ${i + 1}：${p}`),
    followUpQuiz: lec?.exercises[0] ?? null,
  }
}

/** 自由多轮问答 + 讲义划词即问（本地全站 42 考点 RAG 检索 + 可选 DeepSeek 实时生成）。 */
export async function askAiTutor(params: {
  question: string
  conceptId: string
  routePath: string
  selectionAction?: 'explain' | 'formula' | 'analogy'
  selectedText?: string
  cfg: AiEngineConfig
}): Promise<TutorChatReply> {
  const { question, conceptId, routePath, selectionAction, selectedText, cfg } = params
  const lec = getConceptLecture(conceptId)
  const rel = getConceptRelations(conceptId)

  // 1. 本地跨 42 考点轻量 RAG 检索（匹配用户问题里的关键词，找到最相关讲义片段）
  const query = `${selectedText || ''} ${question}`.trim()
  const tokens = query
    .toLowerCase()
    .replace(/[？?！!，,。.：:（）()]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2)

  const scored = Object.values(ALL_CONCEPT_LECTURES)
    .map((item) => {
      const hay = `${item.id} ${item.name} ${item.summary} ${item.intuition} ${item.keyPoints.join(' ')} ${item.pitfalls.join(' ')}`.toLowerCase()
      let score = item.id === conceptId ? 4 : 0
      for (const tok of tokens) {
        if (item.name.toLowerCase().includes(tok)) score += 6
        else if (hay.includes(tok)) score += 2
      }
      return { item, score }
    })
    .sort((a, b) => b.score - a.score)

  const best = scored[0]?.score > 0 ? scored[0].item : lec
  const citations: string[] = []
  if (best) citations.push(`${best.id} · ${best.name} 精讲`)
  if (best?.referenceNote) citations.push(best.referenceNote.slice(0, 32))

  // 2. 若开启 DeepSeek 实时大模型，附带检索到的权威上下文直接生成
  if (cfg.mode === 'deepseek' && cfg.apiKey.trim()) {
    const sys = `你是 DeepTutor 深度学习自适应导师。请基于给定的课程讲义上下文用中文清晰、准确、简洁地回答学生问题（220字以内），可适度举例子。`
    const ctx = best
      ? `参考讲义【${best.id} ${best.name}】：\n摘要：${best.summary}\n类比：${best.intuition}\n要点：${best.keyPoints.join('；')}\n避坑：${best.pitfalls.join('；')}`
      : ''
    const usr = `${ctx}\n当前页面：${routePath}\n学生问题：${question}`
    const llm = await callDeepSeekChat(cfg, sys, usr)
    if (llm.ok) {
      return {
        answer: llm.text,
        engineUsed: 'deepseek',
        citations,
        recommendedConcept: best?.id,
      }
    }
    const localReply = buildLocalAnswer(question, best || lec, rel, selectionAction, selectedText, routePath)
    return {
      answer: localReply,
      engineUsed: 'local',
      fallbackNotice: `DeepSeek 未联通（${llm.error}），已自动降级为本地结构化+RAG解答。`,
      citations,
      recommendedConcept: best?.id,
    }
  }

  return {
    answer: buildLocalAnswer(question, best || lec, rel, selectionAction, selectedText, routePath),
    engineUsed: 'local',
    citations,
    recommendedConcept: best?.id,
  }
}

function buildLocalAnswer(
  question: string,
  target: ReturnType<typeof getConceptLecture>,
  rel: ReturnType<typeof getConceptRelations>,
  selectionAction?: 'explain' | 'formula' | 'analogy',
  selectedText?: string,
  routePath?: string,
): string {
  const name = target ? `${target.id} ${target.name}` : '当前知识点'

  if (selectionAction && selectedText) {
    if (selectionAction === 'analogy') {
      return `关于你划选的「${selectedText.slice(0, 40)}」：\n\n💡 用大白话类比：${target?.intuition || '可以把它看作数据在网络里一步步传递与纠偏的规则。'}\n\n结合本节核心：${target?.summary || ''}`
    }
    if (selectionAction === 'formula') {
      const f = target?.formulas[0]
      return `拆解你划选的「${selectedText.slice(0, 40)}」背后的核心原理：\n\n📐 ${f ? `${f.title} — ${f.note}` : target?.summary || ''}\n\n关键检查点：${target?.keyPoints[0] || ''}`
    }
    return `大白话解释「${selectedText.slice(0, 40)}」：\n\n它在「${name}」中解决的核心问题是：${target?.summary || ''}\n\n最容易混淆的地方：${target?.pitfalls[0] || '注意输入输出维度与梯度流向。'}`
  }

  if (/怎么学|规划|日程|几天|顺序|路径|前置/.test(question)) {
    const pre = rel.prereqs.length ? rel.prereqs.map((p) => `${p.id} ${p.name}`).join(' → ') : '无需额外前置'
    const nxt = rel.unlocks.length ? rel.unlocks.map((u) => `${u.id} ${u.name}`).join('、') : '综合实战'
    return `围绕「${name}」为你规划的高效三步节奏：\n1. 先修热身（20% 时间）：确认「${pre}」没有盲区；\n2. 核心精读 + 代码实战（50% 时间）：精读本节公式并敲通 PyTorch 编程题；\n3. 巩固检验与进阶（30% 时间）：刷完 5 道随堂题，随后向「${nxt}」推进。`
  }

  if (/公式|推导|为什么|原理|符号/.test(question)) {
    const f = target?.formulas[0]
    return `「${name}」的核心公式与原理拆解：\n• ${f ? `${f.title}：${f.note}` : target?.summary || ''}\n• 关键要点：${(target?.keyPoints ?? []).slice(0, 2).join('；')}\n• 切记避坑：${target?.pitfalls[0] || ''}`
  }

  if (/代码|pytorch|报错|怎么写|实现|bug|shape|维度/i.test(question)) {
    return `「${name}」的 PyTorch 实战要点：\n• 重点参考本节代码《${target?.code.title || '核心实现'}》；\n• 高频报错排查：${(target?.pitfalls ?? []).join('；')}\n• 小技巧：可切到上方「错题与代码剖析」标签，直接点「让 AI 剖析我的代码」逐行检查！`
  }

  if (/例子|比喻|通俗|小白|不懂/.test(question)) {
    return `用最接地气的例子理解「${name}」：\n${target?.intuition || target?.summary || ''}\n\n一句话总结：${target?.keyPoints[0] || ''}`
  }

  const pageHint = routePath?.startsWith('/plan')
    ? '你当前在「课程知识星图」页，可以点任意节点触发路径推演。'
    : routePath?.startsWith('/diagnosis')
      ? '你当前在「能力诊断」页，可以点薄弱考点卡片查看逐题错因。'
      : ''

  return `结合课程知识库为你定位到「${name}」：\n• 核心本质：${target?.summary || ''}\n• 形象理解：${target?.intuition || ''}\n• 高频注意：${target?.pitfalls[0] || ''}${pageHint ? `\n\n${pageHint}` : ''}`
}
