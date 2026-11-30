import { app, safeStorage } from 'electron'
import { readFileSync } from 'fs'
import { join } from 'path'
import type { PublicSettings, SettingsUpdate } from '../shared/contracts'
import { writeFileAtomic } from './atomicFile'

interface Settings extends Omit<PublicSettings, 'apiKeyConfigured' | 'keyStorage'> {
  apiKey: string
}

interface StoredSettings extends Omit<Settings, 'apiKey'> {
  version: 1
  encryptedApiKey?: string
  apiKey?: string
}

const defaults: Settings = {
  provider: 'deepseek',
  apiKey: '',
  model: 'deepseek-chat',
  temperature: 0.7,
  useRag: true
}

let cached: Settings | null = null
// Keep an unreadable ciphertext intact when saving unrelated preferences.
let encryptedKey: string | undefined

function storePath(): string {
  return join(app.getPath('userData'), 'settings.json')
}

function canProtectKey(): boolean {
  if (!safeStorage.isEncryptionAvailable()) return false
  if (process.platform !== 'linux') return true
  const backend = safeStorage.getSelectedStorageBackend()
  return backend !== 'basic_text' && backend !== 'unknown'
}

function load(): Settings {
  let stored: StoredSettings
  try {
    stored = JSON.parse(readFileSync(storePath(), 'utf-8'))
    if (stored?.version !== 1) throw new Error()
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return { ...defaults }
    throw new Error('无法读取本地 settings.json，请检查文件及访问权限。')
  }
  const settings = {
    provider: typeof stored.provider === 'string' ? stored.provider : defaults.provider,
    model: typeof stored.model === 'string' ? stored.model : defaults.model,
    temperature: typeof stored.temperature === 'number' ? stored.temperature : defaults.temperature,
    useRag: typeof stored.useRag === 'boolean' ? stored.useRag : defaults.useRag,
    apiKey: ''
  }
  let cipher = typeof stored.encryptedApiKey === 'string' ? stored.encryptedApiKey : undefined
  if (cipher && canProtectKey()) {
    try {
      settings.apiKey = safeStorage.decryptString(Buffer.from(cipher, 'base64'))
    } catch {
      // The OS keychain may be locked or belong to another OS account.
    }
  }
  if ('apiKey' in stored) {
    if (!cipher && typeof stored.apiKey === 'string') {
      settings.apiKey = stored.apiKey
      cipher = encryptForStorage(settings.apiKey)
    }
    persist(settings, cipher)
  }
  encryptedKey = cipher
  return settings
}

function encryptForStorage(key: string): string | undefined {
  if (key && canProtectKey()) return safeStorage.encryptString(key).toString('base64')
  return undefined
}

function persist(settings: Settings, cipher: string | undefined): void {
  const stored: StoredSettings = {
    version: 1,
    provider: settings.provider,
    model: settings.model,
    temperature: settings.temperature,
    useRag: settings.useRag,
    encryptedApiKey: cipher
  }
  writeFileAtomic(storePath(), JSON.stringify(stored, null, 2))
}

export function getSettings(): Settings {
  if (!cached) cached = load()
  return cached
}

export function getPublicSettings(): PublicSettings {
  const settings = getSettings()
  return {
    provider: settings.provider,
    model: settings.model,
    temperature: settings.temperature,
    useRag: settings.useRag,
    apiKeyConfigured: Boolean(settings.apiKey),
    keyStorage: encryptedKey
      ? (settings.apiKey ? 'system' : 'locked')
      : (!settings.apiKey && canProtectKey() ? 'system' : 'session')
  }
}

export function updateSettings(update: SettingsUpdate): PublicSettings {
  const current = getSettings()
  const providerChanged = typeof update.provider === 'string' && update.provider !== current.provider
  const newKey = typeof update.apiKey === 'string' ? update.apiKey.trim() : ''
  const next = {
    ...current,
    ...(typeof update.provider === 'string' ? { provider: update.provider } : {}),
    ...(typeof update.model === 'string' ? { model: update.model } : {}),
    ...(typeof update.temperature === 'number' ? { temperature: Math.min(2, Math.max(0, update.temperature)) } : {}),
    ...(typeof update.useRag === 'boolean' ? { useRag: update.useRag } : {}),
    ...(providerChanged ? { apiKey: '' } : {}),
    ...(newKey ? { apiKey: newKey } : {})
  }
  let cipher = providerChanged ? undefined : encryptedKey
  if (newKey) cipher = encryptForStorage(newKey)
  persist(next, cipher)
  cached = next
  encryptedKey = cipher
  return getPublicSettings()
}
