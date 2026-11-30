const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const Module = require('node:module')

function fixture(t) {
  const userData = fs.mkdtempSync(join(tmpdir(), 'math-solver-history-'))
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }))
  const reload = () => {
    const path = require.resolve('../.test-dist/main/conversations.js')
    delete require.cache[path]
    const originalLoad = Module._load
    try {
      Module._load = function (request, parent, isMain) {
        if (request === 'electron') return { app: { getPath: () => userData } }
        return originalLoad.call(this, request, parent, isMain)
      }
      return require(path)
    } finally {
      Module._load = originalLoad
    }
  }
  return { history: reload(), reload, userData }
}

test('conversation history saves, searches, renames and deletes locally', t => {
  const { history, reload } = fixture(t)
  const conversation = history.upsertConversation({
    id: 'conversation-0001',
    title: '  二次函数\n求极值  ',
    createdAt: '2026-07-11T08:00:00.000Z',
    messages: [
      { role: 'user', content: '求函数 f(x)=x²-4x+1 的最小值', inputType: 'text' },
      { role: 'assistant', content: '配方可得最小值为 -3。' }
    ]
  })

  assert.equal(conversation.title, '二次函数 求极值')
  assert.equal(history.listConversations().length, 1)
  assert.equal(history.listConversations('配方').length, 1)
  assert.equal(history.getConversation(conversation.id).messages.length, 2)

  const renamed = history.renameConversation(conversation.id, '抛物线复习')
  assert.equal(renamed.title, '抛物线复习')
  assert.equal(history.listConversations('抛物线')[0].id, conversation.id)

  assert.equal(reload().getConversation(conversation.id).title, '抛物线复习')

  assert.equal(history.deleteConversation(conversation.id), true)
  assert.equal(history.listConversations().length, 0)
})

function transcript(id, length) {
  return {
    id,
    title: '问答记录',
    createdAt: '2026-07-11T08:00:00.000Z',
    updatedAt: '2026-07-11T08:10:00.000Z',
    messages: Array.from({ length }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `问答消息-${i}`
    }))
  }
}

test('80-message legacy record extends to 150 messages and reopens without truncation', t => {
  const { history, reload, userData } = fixture(t)
  const old = transcript('legacy-0001', 80)
  old.messages[0].imageDataUrl = 'data:image/png;base64,AQID'
  old.messages[1].ragHits = [{ source: 'formula.md', score: 0.5, excerpt: '公式' }]
  const legacy = join(userData, 'conversations.json')
  fs.writeFileSync(legacy, JSON.stringify({ version: 1, conversations: [old] }))
  const migrated = history.getConversation(old.id)
  assert.deepEqual(migrated, old)
  assert.equal(fs.existsSync(legacy), false)
  const more = [...old.messages, ...transcript('unused-0001', 70).messages]
  history.upsertConversation({ ...migrated, messages: more })
  assert.deepEqual(reload().getConversation(old.id).messages, more)
  assert.equal(reload().listConversations()[0].messageCount, 150)
})

test('interrupted replacement preserves the prior record, keeps other records and allows retry', t => {
  const { history, reload, userData } = fixture(t)
  const old = history.upsertConversation(transcript('history-0001', 4))
  const other = history.upsertConversation(transcript('history-0002', 2))
  history.listConversations()
  const next = { ...old, messages: transcript(old.id, 84).messages }
  const rename = t.mock.method(fs, 'renameSync', () => { throw new Error('simulated interrupted write') })
  assert.throws(() => history.upsertConversation(next), /interrupted/)
  rename.mock.restore()
  assert.equal(history.listConversations().find(item => item.id === old.id).messageCount, 4)
  assert.deepEqual(reload().getConversation(old.id), old)
  assert.deepEqual(reload().getConversation(other.id), other)
  const dir = join(userData, 'conversations-v2')
  const pending = join(dir, fs.readdirSync(dir)[0] + '.tmp')
  fs.writeFileSync(pending, '{')
  assert.deepEqual(reload().getConversation(old.id), old)
  assert.equal(fs.existsSync(pending), false)
  history.upsertConversation(next)
  assert.deepEqual(reload().getConversation(old.id).messages, next.messages)
})

test('failed legacy migration retains the original and retries before publishing', t => {
  const { history, reload, userData } = fixture(t)
  const old = transcript('legacy-0002', 4)
  const archive = JSON.stringify({ version: 1, conversations: [old] })
  const legacy = join(userData, 'conversations.json')
  fs.writeFileSync(legacy, archive)
  const original = fs.renameSync
  const rename = t.mock.method(fs, 'renameSync', function (from, to) {
    if (from.endsWith('.migrating')) throw new Error('interrupted migration')
    return original(from, to)
  })
  assert.throws(() => history.listConversations(), /interrupted migration/)
  rename.mock.restore()
  assert.equal(fs.readFileSync(legacy, 'utf8'), archive)
  assert.deepEqual(reload().getConversation(old.id), old)
})

test('unreadable legacy archive never becomes an empty history', t => {
  const { history, userData } = fixture(t)
  const legacy = join(userData, 'conversations.json')
  fs.writeFileSync(legacy, '{broken')
  assert.throws(() => history.upsertConversation(transcript('history-0001', 2)))
  assert.equal(fs.readFileSync(legacy, 'utf8'), '{broken')
  assert.equal(fs.existsSync(join(userData, 'conversations-v2')), false)
})

test('restart after migration publication can finish retiring exactly the migrated archive', t => {
  const { history, reload, userData } = fixture(t)
  const old = transcript('legacy-0003', 4)
  const legacy = join(userData, 'conversations.json')
  const json = JSON.stringify({ version: 1, conversations: [old] })
  fs.writeFileSync(legacy, json)
  const unlink = t.mock.method(fs, 'unlinkSync', () => { throw new Error('interrupted cleanup') })
  assert.throws(() => history.listConversations(), /interrupted cleanup/)
  unlink.mock.restore()
  assert.equal(fs.existsSync(join(userData, 'conversations-v2')), true)
  const conflicting = JSON.stringify({ version: 1, conversations: [transcript('legacy-0004', 2)] })
  fs.writeFileSync(legacy, conflicting)
  assert.throws(() => reload().listConversations(), /旧版历史与新版目录并存/)
  assert.equal(fs.readFileSync(legacy, 'utf8'), conflicting)
  fs.writeFileSync(legacy, json)
  assert.deepEqual(reload().getConversation(old.id), old)
  assert.equal(fs.existsSync(legacy), false)
})

test('adding more than 100 sessions retains earlier sessions', t => {
  const { history, reload } = fixture(t)
  for (let i = 0; i < 101; i++) history.upsertConversation(transcript(`history-record-${i}`, 2))
  const restarted = reload()
  assert.equal(restarted.listConversations().length, 101)
  assert.equal(restarted.getConversation('history-record-0').messages.length, 2)
})
