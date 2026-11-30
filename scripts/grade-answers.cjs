// Grade saved model responses to the published fixture questions; no network or credentials are used.
const fs = require('node:fs')
const cases = require('../tests/fixtures/mathAnswers.json')
const { checkAnswer } = require('../.test-dist/shared/answerCheck.js')

if (process.argv.length !== 3) {
  console.error('用法：先运行 npm test，再运行 node scripts/grade-answers.cjs <answers.json>')
  process.exit(1)
}
const responses = JSON.parse(fs.readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''))
const ids = new Set(cases.map(item => item.id))
if (!responses || typeof responses !== 'object' || Array.isArray(responses) ||
    Object.entries(responses).some(([id, value]) => !ids.has(id) || typeof value !== 'string')) {
  throw new Error('输入须为题目 ID 到原始回复字符串的 JSON 对象，题目见 tests/fixtures/mathAnswers.json。')
}
const counts = { match: 0, mismatch: 0, unchecked: 0, missing: 0 }
for (const item of cases) {
  const raw = responses[item.id]
  if (raw === undefined) {
    counts.missing++
    console.log(item.id, '未提供回复')
    continue
  }
  const result = checkAnswer({ role: 'user', content: item.question }, raw)
  if (result.expected !== item.expected) throw new Error('校验器与题目标注不一致：' + item.id)
  counts[result.status]++
  console.log(item.id, { match: '正确', mismatch: '错误', unchecked: '需人工判读' }[result.status])
}
console.log('共 %d 题，正确 %d，错误 %d，需人工判读 %d，缺失 %d。',
  cases.length, counts.match, counts.mismatch, counts.unchecked, counts.missing)
