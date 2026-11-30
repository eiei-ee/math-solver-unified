import type { RagHit } from '../shared/contracts'

export interface KnowledgeDocument {
  source: string
  content: string
}

interface IndexedChunk {
  source: string
  text: string
  vector: Map<string, number>
}

export interface RagIndex {
  chunks: IndexedChunk[]
  idf: Map<string, number>
}

const DEFAULT_CHUNK_SIZE = 500
const DEFAULT_OVERLAP = 50

function splitLongPart(part: string, chunkSize: number, overlap: number): string[] {
  const chunks: string[] = []
  const step = Math.max(1, chunkSize - overlap)
  for (let start = 0; start < part.length; start += step) {
    chunks.push(part.slice(start, start + chunkSize).trim())
    if (start + chunkSize >= part.length) break
  }
  return chunks.filter(Boolean)
}

export function splitText(
  text: string,
  chunkSize = DEFAULT_CHUNK_SIZE,
  overlap = DEFAULT_OVERLAP
): string[] {
  if (chunkSize <= 0) throw new Error('chunkSize 必须大于 0')
  if (overlap < 0 || overlap >= chunkSize) throw new Error('overlap 必须在 0 和 chunkSize 之间')

  const sections = text.replace(/\r\n/g, '\n').split(/\n\s*\n/).map(section => section.trim()).filter(Boolean)
  const chunks: string[] = []
  let current = ''

  const flush = () => {
    if (!current.trim()) return
    chunks.push(current.trim())
    current = overlap > 0 ? current.slice(-overlap) : ''
  }

  for (const section of sections) {
    if (section.length > chunkSize) {
      flush()
      chunks.push(...splitLongPart(section, chunkSize, overlap))
      current = ''
      continue
    }
    const candidate = current ? `${current}\n\n${section}` : section
    if (candidate.length > chunkSize) flush()
    current = current && `${current}\n\n${section}`.length <= chunkSize
      ? `${current}\n\n${section}`
      : section
  }
  flush()
  return chunks
}

// Use the same vocabulary in documents and queries. Keep the original math in excerpts.
const terminology: [RegExp, string][] = [
  [/毕达哥拉斯/g, '勾股'], [/特征根/g, '特征值'], [/内积|点乘/g, '数量积'],
  [/叉乘/g, '向量积'], [/算术几何平均不等式|基本不等式/g, '均值不等式'],
  [/后验概率/g, '贝叶斯'], [/算术平均数|平均数/g, '均值']
]

function termCounts(text: string): Map<string, number> {
  let normalized = text.toLowerCase().replace(/²/g, '^2').replace(/³/g, '^3').normalize('NFKC')
    .replace(/→/g, '\\to ').replace(/∫/g, '\\int ').replace(/λ/g, '\\lambda ')
    .replace(/[−–]/g, '-').replace(/\\(?:left|right)\b/g, '').replace(/\\(?:dfrac|tfrac)/g, '\\frac')
  if (/算术平均/.test(normalized) && /几何平均/.test(normalized) && /比较|关系|不等/.test(normalized)) {
    normalized += ' 均值不等式'
  }
  for (const [alias, canonical] of terminology) normalized = normalized.replace(alias, canonical)
  // Recognize numeric-coefficient equations, including a nonzero right-hand side.
  // Requiring one variable and complete polynomial sides avoids tagging x²+y²=r².
  for (const expression of normalized.split(/[\u3400-\u9fff\n,。;:$]/)) {
    const compact = expression.replace(/\s/g, '')
    if (!compact.includes('^2') || new Set(compact.match(/[a-z]/g)).size !== 1) continue
    const sides = compact.split('=')
    const term = /^[+-]?(?:\d+(?:\.\d+)?|(?:\d+(?:\.\d+)?\*?)?[a-z](?:\^2)?)$/
    if (sides.length === 2 && sides.every(side =>
      side.length > 0 && side.split(/(?=[+-])/).every(part => term.test(part)))) {
      normalized += ' 一元二次方程'
    }
  }
  if (/\\int(?![a-z])/.test(normalized)) normalized += ' 积分'
  if (/\blim(?![a-z])/.test(normalized)) normalized += ' 极限'
  const counts = new Map<string, number>()
  const add = (term: string) => counts.set(term, (counts.get(term) ?? 0) + 1)

  // Isolated characters, formatting commands and conversational filler give little
  // evidence. Keep whole math operators and sequences instead of shared punctuation.
  const prose = normalized.replace(/为什么|是什么|什么|如何|怎么|方法|问题|可以|请问|这个|一个|应该|公式/g, ' ')
  for (const run of prose.match(/[\u3400-\u9fff]+/g) ?? []) {
    for (const size of [2, 3]) {
      for (let i = 0; i + size <= run.length; i++) add(run.slice(i, i + size))
    }
    for (const key of run.match(/[圆弧迹秩幂球]/g) ?? []) add(key)
  }
  // Preserve words in English headings and future bilingual knowledge files.
  for (const word of prose.replace(/\\[a-z]+/g, ' ').match(/\b[a-z]{3,}\b/g) ?? []) add(word)

  for (const run of normalized.match(/[a-z0-9\\^_{}()+*/=<>|\-'.\s]+/g) ?? []) {
    for (const op of run.match(/\b(?:lim|int|log|ln|sin|cos|tan|det|sqrt|sum|lambda)(?![a-z])/g) ?? []) add(op)
    const formula = run.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)')
      .replace(/\\to\b/g, '→').replace(/\\[a-z]+/g, cmd => cmd.slice(1))
      .replace(/\s+|[{}]/g, '').replace(/\(([a-z0-9])\)/g, '$1')
    if (!/[a-z]/.test(formula) || !/[+\-*/=^_|→']/.test(formula)) continue
    // A concrete power integrand and its textbook power rule share the same shape.
    if (/int([a-z])\^[+-]?(?:\d+|[a-z])d\1/.test(formula)) add('integral-power')
    for (let i = 0; i + 3 <= formula.length; i++) {
      const gram = formula.slice(i, i + 3)
      if (/[a-z]/.test(gram) && /[^a-z]/.test(gram)) add(gram)
    }
  }
  return counts
}

function vectorize(counts: Map<string, number>, idf: Map<string, number>): Map<string, number> {
  const vector = new Map<string, number>()
  let normSquared = 0
  for (const [term, count] of counts) {
    const weight = (1 + Math.log(count)) * (idf.get(term) ?? 0)
    if (!weight) continue
    vector.set(term, weight)
    normSquared += weight * weight
  }
  const norm = Math.sqrt(normSquared)
  if (norm > 0) {
    for (const [term, value] of vector) vector.set(term, value / norm)
  }
  return vector
}

function relevance(query: Map<string, number>, passage: Map<string, number>): number {
  let cosine = 0
  let coveredQueryWeight = 0
  for (const [term, queryWeight] of query) {
    const weight = passage.get(term)
    if (weight === undefined) continue
    cosine += queryWeight * weight
    coveredQueryWeight += queryWeight * queryWeight
  }
  return cosine * Math.sqrt(coveredQueryWeight)
}

function sectionChunks(document: KnowledgeDocument) {
  const headings: string[] = []
  const chunks: { source: string; text: string; counts: Map<string, number> }[] = []
  const introductions: string[] = []
  let body: string[] = []
  const flush = () => {
    const section = body.join('\n').trim()
    body = []
    if (!section) return
    const prefix = headings.filter(Boolean).join(' / ')
    const intro = introductions.slice(0, -1).filter(Boolean).join('\n')
    const title = headings[headings.length - 1] ?? ''
    for (const part of splitText(section)) {
      const text = [prefix, intro, part].filter(Boolean).join('\n')
      const counts = termCounts(part)
      for (const [term, frequency] of termCounts(title)) counts.set(term, (counts.get(term) ?? 0) + 4 * frequency)
      chunks.push({ source: document.source, text, counts })
    }
    // A short introduction immediately below a heading often defines notation
    // that its subsections rely on, e.g. triangle sides or the frustum height.
    if (headings.length && section.length <= 130) introductions[headings.length - 1] = section
  }
  for (const line of document.content.split(/\r?\n/)) {
    const heading = /^(#{1,6})\s+(.+)$/.exec(line)
    if (!heading) { body.push(line); continue }
    flush()
    const parentCount = heading[1].length - 1
    headings.length = parentCount
    introductions.length = parentCount
    headings.push(heading[2])
    introductions.push('')
  }
  flush()
  return chunks
}

export function buildIndex(documents: KnowledgeDocument[]): RagIndex {
  const rawChunks = documents.flatMap(sectionChunks)
  if (rawChunks.length === 0) return { chunks: [], idf: new Map() }

  const documentFrequency = new Map<string, number>()
  for (const chunk of rawChunks) {
    for (const term of chunk.counts.keys()) {
      documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1)
    }
  }

  const idf = new Map<string, number>()
  for (const [term, frequency] of documentFrequency) {
    idf.set(term, Math.log((1 + rawChunks.length) / (1 + frequency)) + 1)
  }

  return {
    idf,
    chunks: rawChunks.map(({ source, text, counts }) => ({ source, text, vector: vectorize(counts, idf) }))
  }
}

export function searchIndex(index: RagIndex, query: string, limit = 5): RagHit[] {
  if (!query.trim() || limit <= 0 || index.chunks.length === 0) return []
  const terms = termCounts(query)
  const queryVector = vectorize(terms, index.idf)
  if (!queryVector.size) return []
  // Out-of-vocabulary words still count against coverage. A lone shared bigram
  // in an otherwise unrelated sentence must not turn into a strong cosine match.
  const knownFraction = queryVector.size / terms.size
  // With a bare formula, an explicit calculus operator is stronger evidence
  // than incidental powers and variable names in an unrelated formula.
  const requiredOperators = /[\u3400-\u9fff]/.test(query) ? [] : ['int', 'lim'].filter(op => terms.has(op))
  const seen = new Set<string>()
  const ranked = index.chunks
    .map(chunk => ({ chunk, score: relevance(queryVector, chunk.vector) * Math.sqrt(knownFraction) }))
    .sort((left, right) => right.score - left.score)
    .filter(({ chunk }) => requiredOperators.every(op => chunk.vector.has(op)))
  const minimum = Math.max(0.07, (ranked[0]?.score ?? 0) * 0.5)
  return ranked
    .filter(item => item.score >= minimum)
    .filter(item => {
      const key = item.chunk.text
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, limit)
    .map(item => ({
      source: item.chunk.source,
      excerpt: item.chunk.text,
      score: Number(item.score.toFixed(4))
    }))
}

export function formatRagContext(hits: RagHit[]): string {
  return hits.map((hit, index) => `[参考${index + 1}] (${hit.source})\n${hit.excerpt}`).join('\n\n---\n\n')
}
