const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const Module = require('node:module')

function settingsFixture(t, secure) {
  const dir = fs.mkdtempSync(join(tmpdir(), 'math-settings-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'settings.json')
  const safeStorage = {
    isEncryptionAvailable: () => secure,
    getSelectedStorageBackend: () => 'gnome_libsecret',
    encryptString: key => Buffer.from(key.split('').reverse().join('')),
    decryptString: bytes => bytes.toString().split('').reverse().join('')
  }
  function restart() {
    const id = require.resolve('../.test-dist/main/settings.js')
    delete require.cache[id]
    const orig = Module._load
    Module._load = function (request, parent, isMain) {
      if (request === 'electron') return { app: { getPath: () => dir }, safeStorage }
      return orig.call(this, request, parent, isMain)
    }
    try { return require(id) } finally { Module._load = orig }
  }
  return { file, safeStorage, restart, disk: () => JSON.parse(fs.readFileSync(file, 'utf8')) }
}

for (const secure of [true, false]) {
  test('legacy plaintext key is migrated on first read, secure storage = ' + secure, t => {
    const f = settingsFixture(t, secure)
    fs.writeFileSync(f.file, JSON.stringify({version: 1, apiKey: 'legacy-test-key', useRag: false}))
    const settings = f.restart()
    const publicState = settings.getPublicSettings()
    assert.equal(publicState.keyStorage, secure ? 'system' : 'session')
    assert.equal(publicState.apiKeyConfigured, true)
    assert.equal(publicState.useRag, false)
    assert.ok(!('apiKey' in publicState))
    assert.ok(!('apiKey' in f.disk()))
    assert.ok(!fs.readFileSync(f.file, 'utf8').includes('legacy-test-key'))
    assert.equal(settings.getSettings().apiKey, 'legacy-test-key')
    assert.equal(f.restart().getSettings().apiKey, secure ? 'legacy-test-key' : '')
  })
}

test('no secure store: new credentials remain in memory across preference changes', t => {
  const f = settingsFixture(t, false)
  const s = f.restart()
  s.updateSettings({ apiKey: 'session-test-key' })
  s.updateSettings({ useRag: false })
  assert.equal(s.getSettings().apiKey, 'session-test-key')
  assert.ok(!('apiKey' in f.disk()) && !('encryptedApiKey' in f.disk()))
  assert.equal(f.restart().getPublicSettings().apiKeyConfigured, false)
})

test('unrelated saves preserve a locked credential, provider changes clear it', t => {
  const f = settingsFixture(t, true)
  f.restart().updateSettings({ apiKey: 'original-test-key' })
  const unlock = f.safeStorage.decryptString
  f.safeStorage.decryptString = () => { throw Error('locked') }
  const locked = f.restart()
  assert.equal(locked.getPublicSettings().keyStorage, 'locked')
  assert.equal(locked.getPublicSettings().apiKeyConfigured, false)
  locked.updateSettings({ useRag: false })
  f.safeStorage.decryptString = unlock
  const recovered = f.restart()
  assert.equal(recovered.getSettings().apiKey, 'original-test-key')
  recovered.updateSettings({ provider: 'openai', model: 'gpt-4o' })
  assert.equal(f.restart().getPublicSettings().apiKeyConfigured, false)
})

test('failed save leaves previous settings active; unreadable settings are preserved', t => {
  const f = settingsFixture(t, true)
  const s = f.restart()
  s.updateSettings({ apiKey: 'first-key' })
  const encrypt = f.safeStorage.encryptString
  f.safeStorage.encryptString = () => { throw Error('keychain busy') }
  assert.throws(() => s.updateSettings({ apiKey: 'second-key', useRag: false }))
  assert.equal(s.getSettings().apiKey, 'first-key')
  assert.equal(s.getSettings().useRag, true)
  f.safeStorage.encryptString = encrypt
  assert.equal(f.restart().getSettings().apiKey, 'first-key')
  fs.writeFileSync(f.file, '{incomplete')
  assert.throws(() => f.restart().updateSettings({ useRag: false }), /settings.json/)
  assert.equal(fs.readFileSync(f.file, 'utf8'), '{incomplete')
})
