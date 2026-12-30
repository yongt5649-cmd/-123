/**
 * 教材片段结构化解析与去重拼接器：
 * - 支持 KaTeX 块级公式 $$...$$ 与行内公式 $...$
 * - 清洗 D2L Sphinx/MyST 标记（:label: / :eqlabel: / :numref: / :eqref:）
 * - 将损坏的相对图片路径 ![...](../img/forward.svg) 映射为可交互 SVG 计算图组件
 * - 合并中文段落中的源码硬换行，并自动剔除分块重叠（overlap）造成的重复句段
 */

export interface InlineToken {
  type: 'text' | 'bold' | 'term' | 'code' | 'math' | 'ref' | 'link'
  value: string
  href?: string
}

export type ChunkBlock =
  | { type: 'heading'; level: number; tokens: InlineToken[] }
  | { type: 'code'; lang: string; content: string }
  | { type: 'math'; content: string }
  | { type: 'diagram'; id: 'forward_graph'; caption: string }
  | { type: 'list'; ordered: boolean; items: InlineToken[][] }
  | { type: 'paragraph'; tokens: InlineToken[] }

export interface LoadedChunk {
  id: string
  title: string
  version: string
  locator: string
  section: string
  lineRange: string
  body: string
}

export interface LectureSection {
  key: string
  title: string
  isExercise: boolean
  chunks: {
    id: string
    locator: string
    lineRange: string
    blocks: ChunkBlock[]
  }[]
}

const REF_LABEL_MAP: Record<string, string> = {
  fig_forward: '图：前向传播计算图',
  'eq_forward-s': '式 (正则化项 s)',
  'eq_backprop-J-h': '式 (权重 W⁽²⁾ 梯度)',
  sec_backprop: '本节：反向传播',
}

/** 清洗行内 Sphinx 引用标记，保留可读中文引用。 */
function cleanSphinxInline(raw: string): string {
  return raw
    .replace(/:(?:numref|eqref|ref):`([^`]+)`/g, (_, key: string) => {
      const label = REF_LABEL_MAP[key.trim()] || key.trim()
      return `〔${label}〕`
    })
    .replace(/:label:`[^`]+`/g, '')
    .replace(/:eqlabel:`[^`]+`/g, '')
}

/** 合并中文软换行，保留公式与英文单词间必要空格。 */
function joinParagraphLines(lines: string[]): string {
  let out = ''
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue
    if (!out) {
      out = line
      continue
    }
    const prevLast = out[out.length - 1]
    const nextFirst = line[0]
    const needSpace = /[A-Za-z0-9)$`]/.test(prevLast) && /[A-Za-z0-9($`]/.test(nextFirst)
    out += (needSpace ? ' ' : '') + line
  }
  return out
}

export function tokenizeInline(rawText: string): InlineToken[] {
  const text = cleanSphinxInline(rawText)
  const tokens: InlineToken[] = []
  const pattern = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\$[^$\n]+\$|\[[^\]]+\]\(https?:\/\/[^)]+\)|〔[^〕]+〕)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, match.index) })
    }
    const raw = match[0]
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ type: 'bold', value: raw.slice(2, -2) })
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push({ type: 'term', value: raw.slice(1, -1) })
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) })
    } else if (raw.startsWith('$') && raw.endsWith('$')) {
      tokens.push({ type: 'math', value: raw.slice(1, -1).trim() })
    } else if (raw.startsWith('〔') && raw.endsWith('〕')) {
      tokens.push({ type: 'ref', value: raw.slice(1, -1) })
    } else if (raw.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/.exec(raw)
      if (linkMatch) {
        tokens.push({ type: 'link', value: linkMatch[1], href: linkMatch[2] })
      } else {
        tokens.push({ type: 'text', value: raw })
      }
    }
    lastIndex = pattern.lastIndex
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) })
  }
  return tokens
}

export function splitHighlight(text: string, keyword: string): { text: string; hit: boolean }[] {
  const q = keyword.trim()
  if (!q) return [{ text, hit: false }]
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'))
  return parts
    .filter((p) => p.length > 0)
    .map((p) => ({ text: p, hit: p.toLowerCase() === q.toLowerCase() }))
}

export function parseChunkBlocks(body: string, options: { omitTopHeading?: boolean } = {}): ChunkBlock[] {
  const lines = body.replace(/\r\n/g, '\n').split('\n')
  const blocks: ChunkBlock[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    // 跳过纯 Sphinx 元数据指令行
    if (/^:(?:label|eqlabel):`[^`]+`$/.test(trimmed)) {
      i += 1
      continue
    }

    // D2L 图片语法映射为交互式 SVG 计算图
    const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(trimmed)
    if (imgMatch) {
      blocks.push({
        type: 'diagram',
        id: 'forward_graph',
        caption: imgMatch[1] || '前向传播的计算图',
      })
      i += 1
      continue
    }

    // 围栏代码块
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim() || 'text'
      const codeLines: string[] = []
      i += 1
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i])
        i += 1
      }
      if (i < lines.length) i += 1
      blocks.push({ type: 'code', lang, content: codeLines.join('\n') })
      continue
    }

    // 块级公式 $$...$$
    if (trimmed.startsWith('$$')) {
      if (trimmed.endsWith('$$') && trimmed.length > 4) {
        blocks.push({ type: 'math', content: trimmed.slice(2, -2).trim() })
        i += 1
        continue
      }
      const mathLines: string[] = [trimmed.slice(2)]
      i += 1
      while (i < lines.length && !lines[i].trim().endsWith('$$')) {
        mathLines.push(lines[i])
        i += 1
      }
      if (i < lines.length) {
        const endLine = lines[i].trim()
        mathLines.push(endLine.slice(0, -2))
        i += 1
      }
      blocks.push({ type: 'math', content: mathLines.join('\n').trim() })
      continue
    }

    // 标题
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed)
    if (headingMatch) {
      if (!(options.omitTopHeading && blocks.length === 0 && headingMatch[1].length <= 2)) {
        blocks.push({
          type: 'heading',
          level: headingMatch[1].length,
          tokens: tokenizeInline(headingMatch[2]),
        })
      }
      i += 1
      continue
    }

    // 无序 / 有序列表（缩进子项自动归入所属父题，避免序号错位）
    if (/^([-*+]|\d+\.)\s+/.test(trimmed)) {
      const ordered = /^\d+\./.test(trimmed)
      const items: InlineToken[][] = []
      while (i < lines.length) {
        const rawL = lines[i]
        const cur = rawL.trim()
        if (/^([-*+]|\d+\.)\s+/.test(cur)) {
          const isIndented = /^\s{2,}/.test(rawL)
          const cleanBody = cur.replace(/^([-*+]|\d+\.)\s+/, '')
          if (isIndented && items.length > 0) {
            items[items.length - 1] = [
              ...items[items.length - 1],
              { type: 'text', value: '  ·  ' },
              ...tokenizeInline(cleanBody),
            ]
          } else {
            items.push(tokenizeInline(cleanBody))
          }
          i += 1
        } else {
          break
        }
      }
      blocks.push({ type: 'list', ordered, items })
      continue
    }

    // 普通段落
    const paraLines: string[] = [line]
    i += 1
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^:(?:label|eqlabel):`[^`]+`$/.test(lines[i].trim()) &&
      !/^!\[[^\]]*\]\([^)]+\)$/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('$$') &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^([-*+]|\d+\.)\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i])
      i += 1
    }
    const merged = joinParagraphLines(paraLines)
    if (merged) {
      blocks.push({ type: 'paragraph', tokens: tokenizeInline(merged) })
    }
  }

  return blocks
}

export function splitLocator(locator: string): { section: string; lineRange: string } {
  const parts = locator.split('/').map((p) => p.trim())
  if (parts.length >= 2) {
    return { section: parts[0], lineRange: parts[parts.length - 1] }
  }
  return { section: locator || '讲义正文', lineRange: '' }
}

function blockFingerprint(block: ChunkBlock): string {
  if (block.type === 'math') return `m:${block.content.replace(/\s+/g, '')}`
  if (block.type === 'code') return `c:${block.content.replace(/\s+/g, '')}`
  if (block.type === 'paragraph') {
    return `p:${block.tokens.map((t) => t.value).join('').replace(/\s+/g, '')}`
  }
  if (block.type === 'heading') {
    return `h:${block.tokens.map((t) => t.value).join('').replace(/\s+/g, '')}`
  }
  return ''
}

/** 将同一知识点的多个有序片段智能分组为连贯讲义小节，并自动去除分块重叠导致的重复段/公式。 */
export function buildLectureSections(chunks: LoadedChunk[]): LectureSection[] {
  const sections: LectureSection[] = []
  let lastFingerprint = ''

  for (const chunk of chunks) {
    const secTitle = chunk.section || '讲义正文'
    let sec = sections.find((s) => s.title === secTitle)
    const isFirstInSec = !sec
    if (!sec) {
      sec = {
        key: `sec-${sections.length + 1}`,
        title: secTitle,
        isExercise: /练习|思考/.test(secTitle),
        chunks: [],
      }
      sections.push(sec)
    }

    const rawBlocks = parseChunkBlocks(chunk.body, { omitTopHeading: isFirstInSec })
    const cleanedBlocks: ChunkBlock[] = []

    for (let idx = 0; idx < rawBlocks.length; idx += 1) {
      const blk = rawBlocks[idx]
      const fp = blockFingerprint(blk)
      // 若本片段首块与上一个片段末尾块完全一致（chunk overlap），精读视图自动去重
      if (idx === 0 && fp && fp === lastFingerprint) {
        continue
      }
      cleanedBlocks.push(blk)
      if (fp) lastFingerprint = fp
    }

    if (cleanedBlocks.length > 0) {
      sec.chunks.push({
        id: chunk.id,
        locator: chunk.locator,
        lineRange: chunk.lineRange,
        blocks: cleanedBlocks,
      })
    }
  }

  return sections
}
