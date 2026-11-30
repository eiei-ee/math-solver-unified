import type { ConversationMessage } from './contracts'

interface CheckResult {
  status: 'match' | 'mismatch' | 'unchecked'
  detail: string
  expected?: string
}

interface Fraction {
  n: bigint
  d: bigint
}

function fraction(n: bigint, d = 1n): Fraction {
  if (d === 0n) throw new RangeError('分母为零')
  let a = n < 0n ? -n : n
  let b = d < 0n ? -d : d
  while (b !== 0n) [a, b] = [b, a % b]
  const divisor = d < 0n ? -a : a
  return { n: n / divisor, d: d / divisor }
}

function format(value: Fraction): string {
  return value.d === 1n ? String(value.n) : String(value.n) + '/' + String(value.d)
}

function decimal(literal: string): Fraction {
  const [whole, digits = ''] = literal.split('.')
  return fraction(BigInt(whole + digits), 10n ** BigInt(digits.length))
}

function unwrap(value: string): string {
  const text = value.trim()
  for (const [start, end] of [['$$', '$$'], ['$', '$'], ['\\(', '\\)'], ['\\[', '\\]']]) {
    if (text.startsWith(start) && text.endsWith(end)) {
      return text.slice(start.length, -end.length).trim()
    }
  }
  return text
}

function mathText(value: string): string {
  return unwrap(value)
    .replace(/−/g, '-').replace(/×|\\times\b|\\cdot\b/g, '*')
    .replace(/÷|\\div\b/g, '/').replace(/²|\^\{2\}/g, '^2')
}

// A closed grammar prevents accidentally evaluating part of a word problem as its entire question.
function arithmetic(text: string): Fraction | undefined {
  // Preserve grouping when translating a simple LaTeX fraction within an expression.
  text = text.replace(/\\(?:d?frac)\{(-?\d+)\}\{(-?\d+)\}/g, '(($1)/($2))')
  const tokens = text.match(/\d+(?:\.\d+)?|[^\s]/gu) ?? []
  let cursor = 0
  function primary(): Fraction {
    const token = tokens[cursor++]
    if (token === '+' || token === '-') {
      const value = primary()
      return token === '-' ? { n: -value.n, d: value.d } : value
    }
    if (token === '(') {
      const value = sum()
      if (tokens[cursor++] !== ')') throw new SyntaxError('缺少右括号')
      return value
    }
    if (!token || !/^\d+(?:\.\d+)?$/.test(token)) throw new SyntaxError('需要数值')
    return decimal(token)
  }
  function product(): Fraction {
    let left = primary()
    while (tokens[cursor] === '*' || tokens[cursor] === '/') {
      const op = tokens[cursor++]
      const right = primary()
      left = op === '*' ? fraction(left.n * right.n, left.d * right.d)
        : fraction(left.n * right.d, left.d * right.n)
    }
    return left
  }
  function sum(): Fraction {
    let left = product()
    while (tokens[cursor] === '+' || tokens[cursor] === '-') {
      const sign = tokens[cursor++] === '+' ? 1n : -1n
      const right = product()
      left = fraction(left.n * right.d + sign * right.n * left.d, left.d * right.d)
    }
    return left
  }
  try {
    const value = sum()
    return cursor === tokens.length ? value : undefined
  } catch {
    return undefined
  }
}

// Ascending coefficients of an expanded integer polynomial in x, up to degree two.
function coefficients(side: string): bigint[] | undefined {
  const result = [0n, 0n, 0n]
  const term = /\s*([+-]?)\s*(?:(?:(\d+)\s*\*?\s*)?x(?:\s*\^\s*(2))?|(\d+))\s*/y
  let cursor = 0
  while (cursor < side.length) {
    term.lastIndex = cursor
    const part = term.exec(side)
    if (!part || (cursor > 0 && !part[1])) return
    const degree = part[4] !== undefined ? 0 : part[3] ? 2 : 1
    result[degree] += (part[1] === '-' ? -1n : 1n) * BigInt(part[4] ?? part[2] ?? '1')
    cursor = term.lastIndex
  }
  return cursor ? result : undefined
}

function integerSqrt(value: bigint): bigint {
  let previous = value
  let next = (value + 1n) / 2n
  while (next < previous) {
    previous = next
    next = (previous + value / previous) / 2n
  }
  return previous
}

function canonicalRoots(roots: Fraction[]): string {
  roots.sort((a, b) => {
    const diff = a.n * b.d - b.n * a.d
    return diff < 0n ? -1 : diff > 0n ? 1 : 0
  })
  return Array.from(new Set(roots.map(format))).map(root => 'x=' + root).join(' 或 ')
}

function solveEquation(text: string, realOnly: boolean): string | undefined {
  if (!text.includes('x')) return
  const sides = text.split('=')
  if (sides.length !== 2) return
  const left = coefficients(sides[0])
  const right = coefficients(sides[1])
  if (!left || !right) return
  const [c, b, a] = left.map((v, i) => v - right[i])
  if (a === 0n) {
    if (b !== 0n) return canonicalRoots([fraction(-c, b)])
    if (c !== 0n) return '无解'
    return realOnly ? '全体实数' : undefined
  }
  const discriminant = b * b - 4n * a * c
  if (discriminant < 0n) return realOnly ? '无解' : undefined
  const root = integerSqrt(discriminant)
  if (root * root !== discriminant) return
  return canonicalRoots([fraction(-b - root, 2n * a), fraction(-b + root, 2n * a)])
}

function readNumber(raw: string): Fraction | undefined {
  const text = raw.trim()
  const latex = /^([+-]?)\\d?frac\{([+-]?\d+)\}\{([+-]?\d+)\}$/.exec(text)
  if (latex) {
    const denominator = BigInt(latex[3])
    if (denominator === 0n) return
    return fraction((latex[1] === '-' ? -1n : 1n) * BigInt(latex[2]), denominator)
  }
  const match = /^([+-]?)(\d+(?:\.\d+)?)(?:\s*\/\s*([+-]?\d+))?$/.exec(text)
  if (!match) return
  const denominator = BigInt(match[3] ?? '1')
  if (denominator === 0n) return
  const value = decimal(match[2])
  return fraction(match[1] === '-' ? -value.n : value.n, value.d * denominator)
}

function readRoots(result: string): string | undefined {
  if (/^(无解|无实数解|无实根|\\varnothing|∅)$/.test(result)) return '无解'
  if (/^(全体实数|任意实数)$/.test(result)) return '全体实数'
  const values: Fraction[] = []
  for (const term of result.split(/\s*(?:或|,|，|、)\s*/)) {
    const value = readNumber(term.replace(/^x\s*=\s*/, ''))
    if (!value) return
    values.push(value)
  }
  return canonicalRoots(values)
}

function finalResult(answer: string): string | undefined {
  const lines = answer.trim().split(/\r?\n/)
  const labelled = lines.filter(line => /^\s*最终答案\s*[:：]/.test(line))
  const last = lines[lines.length - 1].trim()
  if (labelled.length === 1 && labelled[0].trim() === last) {
    return mathText(last.replace(/^最终答案\s*[:：]\s*/, '').replace(/。$/, '')).replace(/^\\boxed\{(.+)\}$/, '$1')
  }
  if (!labelled.length && lines.length === 1) return mathText(last)
}

// Only the immediately preceding independent question and the answer's final value are graded.
export function checkAnswer(question: ConversationMessage | undefined, answer: string): CheckResult {
  const unchecked = (detail: string, expected?: string): CheckResult => ({ status: 'unchecked', detail, expected })
  if (!question || question.role !== 'user') return unchecked('缺少对应的原题。')
  if (question.imageDataUrl || question.inputType === 'image') return unchecked('图片原题需要核对转写内容。')
  const raw = question.content.trim()
  if (raw.length > 320) return unchecked('题目超出本地校验范围。')
  const trimmed = raw.replace(/[。？?]$/, '').trim()
  const prefix = /^(?:请)?(在实数范围内)?(计算|解方程|求解方程|求解)\s*[:：]?\s*/.exec(trimmed)
  const realOnly = Boolean(prefix?.[1])
  let text = mathText(trimmed.slice(prefix?.[0].length ?? 0))
  if (/[?？]$/.test(raw) && /^[^=]+=$/.test(text)) text = text.slice(0, -1).trimEnd()
  const equation = text.includes('=')
  if (!equation && prefix?.[2].includes('方程')) return unchecked('未找到完整方程。')
  const number = equation ? undefined : arithmetic(text)
  const expected = equation ? solveEquation(text, realOnly) : number && format(number)
  if (expected === undefined) return unchecked('本地支持有理数四则运算和展开式整系数一元一次、二次方程的有理根。')
  const final = finalResult(answer)
  const value = final && final.length <= 320 ? (equation ? readRoots(final) : readNumber(final)) : undefined
  const actual = typeof value === 'string' ? value : value && format(value)
  if (!actual) return unchecked('本地计算得 ' + expected + '，回复中未识别到可精确比较的最终答案。', expected)
  const status = actual === expected ? 'match' : 'mismatch'
  return { status, expected, detail: '按本条原题独立计算得 ' + expected + '。仅核对最终数值或解集。' }
}
