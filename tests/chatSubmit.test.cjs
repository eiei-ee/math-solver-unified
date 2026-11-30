const assert = require('node:assert/strict')
const { test } = require('node:test')
const { submitChat } = require('../.test-dist/renderer/hooks/useChatSubmit.js')
const { useChatStore } = require('../.test-dist/renderer/store/chat.js')
const { useHistoryStore } = require('../.test-dist/renderer/store/history.js')
const { useSettingsStore } = require('../.test-dist/renderer/store/settings.js')

test('regeneration retains delayed stream events after a successful IPC invoke', async t => {
  useChatStore.getState().newConversation()
  useSettingsStore.setState({ apiKeyConfigured: true })
  const messages = Array.from({ length: 81 }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',
    content: String(i)
  }))
  useChatStore.getState().setMessages(messages)
  let listener
  let sent
  const saves = []
  global.window = { electronAPI: {
    onChatEvent: fn => { listener = fn; return () => { listener = null } },
    sendChat: async payload => { sent = payload },
    saveConversation: async snapshot => { saves.push(snapshot); return snapshot },
    listConversations: async () => [],
    deleteConversation: () => assert.fail('deleting an active conversation must be blocked')
  } }
  t.after(() => { delete global.window })

  const complete = submitChat({ content: '80', appendUser: false, messagesOverride: messages })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(sent.messages.length, 60)
  assert.equal(useChatStore.getState().loading, true)
  assert.equal(saves.length, 0)
  await useHistoryStore.getState().deleteConversation(useChatStore.getState().conversationId)

  listener({ requestId: sent.requestId, type: 'chunk', chunk: '新答案' })
  listener({ requestId: sent.requestId, type: 'done' })
  assert.equal(await complete, true)
  assert.equal(listener, null)
  assert.equal(saves.length, 1)
  assert.equal(saves[0].messages.length, 82)
  assert.equal(saves[0].messages[81].content, '新答案')
  assert.equal(useChatStore.getState().loading, false)
})

test('an IPC invoke failure ends the request and preserves the pending question', async t => {
  useChatStore.getState().newConversation()
  useSettingsStore.setState({ apiKeyConfigured: true })
  let unsubscribed = false
  let saved
  global.window = { electronAPI: {
    onChatEvent: () => () => { unsubscribed = true },
    sendChat: async () => { throw new Error('IPC unavailable') },
    saveConversation: async snapshot => { saved = snapshot; return snapshot },
    listConversations: async () => []
  } }
  t.after(() => { delete global.window })
  assert.equal(await submitChat({ content: '新的题目' }), false)
  assert.equal(unsubscribed, true)
  assert.equal(useChatStore.getState().error, 'IPC unavailable')
  assert.equal(saved.messages[0].content, '新的题目')
})
