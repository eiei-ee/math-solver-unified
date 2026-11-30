const assert = require('node:assert/strict')
const test = require('node:test')
const { checkAnswer } = require('../.test-dist/shared/answerCheck.js')
const cases = require('./fixtures/mathAnswers.json')
const user = content => ({ role: 'user', content })

test('independently computed results agree with labelled math cases', () => {
  for (const item of cases) {
    const result = checkAnswer(user(item.question), '推导略。\n最终答案：' + item.expected)
    assert.equal(result.expected, item.expected, item.id)
    assert.equal(result.status, 'match', item.id)
    assert.equal(checkAnswer(user(item.question), '最终答案：7777').status, 'mismatch', item.id)
  }
})

test('compares exact values and complete unordered root sets', () => {
  const question = user('2x^2-x-1=0')
  assert.equal(checkAnswer(question, '推导\n最终答案：$\\boxed{x=1 或 x=-\\frac{1}{2}}$').status, 'match')
  assert.equal(checkAnswer(question, 'x=1').status, 'mismatch')
  assert.equal(checkAnswer(question, 'x=1, -1/2, 0').status, 'mismatch')
  assert.equal(checkAnswer(user('1/3'), '最终答案：0.33333333333').status, 'mismatch')
  assert.equal(checkAnswer(user('1/2'), '0.50').status, 'match')
  assert.equal(checkAnswer(user('1/2'), '最终答案：-\\frac{-1}{2}').status, 'match')
  assert.equal(checkAnswer(user('1/2'), '最终答案：\\frac{-1}{2}').status, 'mismatch')
  assert.equal(checkAnswer(user('1/2'), '最终答案：\\frac{-1}{-2}').status, 'match')
})

test('declines unsupported complete questions, image turns and context-dependent followups', () => {
  for (const text of ['x^2=2', 'x^2+1=0', '若 x>0，解方程 x^2=1', '证明 1+1=2',
    '1/0', '1 2 + 3', 'x^2-x-2=0，且 x>0', 'x/x=1', '为什么？', '2 + (1+1', '']) {
    assert.equal(checkAnswer(user(text), '最终答案：2').status, 'unchecked', text)
  }
  assert.equal(checkAnswer({ ...user('1+1'), inputType: 'image' }, '2').status, 'unchecked')
  assert.equal(checkAnswer({ ...user('1+1'), imageDataUrl: 'data:image/jpeg;base64,AA==' }, '2').status, 'unchecked')
  assert.equal(checkAnswer({ role: 'assistant', content: '1+1' }, '2').status, 'unchecked')
  assert.equal(checkAnswer(undefined, '2').status, 'unchecked')
})

test('never extracts an arbitrary number from reasoning or an unfinished answer', () => {
  const question = user('1+2')
  for (const answer of ['可以用 3 种方法。', '计算后得 3。\n仍需考虑', '最终答案：3\n另有答案。',
    '最终答案：4\n最终答案：3', '最终答案：3 米', '最终答案：1/0', '最终答案：']) {
    assert.equal(checkAnswer(question, answer).status, 'unchecked', answer)
  }
})
