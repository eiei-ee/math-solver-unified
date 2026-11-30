import { app } from 'electron'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, unlinkSync } from 'fs'
import { createHash } from 'crypto'
import { join } from 'path'
import { syncDirectory, writeFileAtomic } from './atomicFile'
import type {
  ConversationMessage,
  ConversationSummary,
  ConversationUpsert,
  InputType,
  RagHit,
  SavedConversation
} from '../shared/contracts'

interface ConversationFile {
  version: 1
  conversations: SavedConversation[]
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const MAX_RECORD_BYTES = 128 * 1024 * 1024
const ID_PATTERN = /^[a-zA-Z0-9-]{8,80}$/

let ready = false
let index: Map<string, { summary: ConversationSummary; text: string }> | null = null

function recordName(id: string): string {
  // Case-sensitive IDs must remain distinct even on a case-insensitive filesystem.
  return createHash('sha256').update(id).digest('hex') + '.json'
}

function cleanTitle(value: unknown): string {
  if (typeof value !== 'string') return '未命名对话'
  return value.replace(/\s+/g, ' ').trim().slice(0, 80) || '未命名对话'
}

function validDate(value: unknown, fallback: string): string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : fallback
}

function cleanInputType(value: unknown): InputType | undefined {
  return value === 'text' || value === 'image' || value === 'latex' ? value : undefined
}

function cleanRagHits(value: unknown): RagHit[] | undefined {
  if (!Array.isArray(value)) return undefined
  const hits = value.slice(0, 8).flatMap(item => {
    if (!item || typeof item !== 'object') return []
    const hit = item as Partial<RagHit>
    if (typeof hit.source !== 'string' || typeof hit.excerpt !== 'string' || typeof hit.score !== 'number') return []
    return [{ source: hit.source.slice(0, 500), excerpt: hit.excerpt.slice(0, 5_000), score: hit.score }]
  })
  return hits.length ? hits : undefined
}

function cleanMessage(value: unknown): ConversationMessage | null {
  if (!value || typeof value !== 'object') return null
  const message = value as Partial<ConversationMessage>
  if ((message.role !== 'user' && message.role !== 'assistant') || typeof message.content !== 'string') return null
  const imageDataUrl = typeof message.imageDataUrl === 'string' &&
    /^data:image\/(png|jpeg|gif|webp);base64,/.test(message.imageDataUrl) &&
    message.imageDataUrl.length <= MAX_IMAGE_BYTES * 1.4
      ? message.imageDataUrl
      : undefined
  const inputType = cleanInputType(message.inputType)
  const ragHits = cleanRagHits(message.ragHits)
  if (message.imageDataUrl !== undefined && imageDataUrl === undefined) return null

  return {
    role: message.role,
    content: message.content,
    ...(inputType ? { inputType } : {}),
    ...(typeof message.ragQuery === 'string' ? { ragQuery: message.ragQuery.slice(0, 2_000) } : {}),
    ...(imageDataUrl ? { imageDataUrl } : {}),
    ...(ragHits ? { ragHits } : {}),
    ...(typeof message.ragStatus === 'string' ? { ragStatus: message.ragStatus.slice(0, 500) } : {})
  }
}

function readConversation(value: unknown): SavedConversation {
  if (!value || typeof value !== 'object') throw new Error('本地对话数据无效')
  const conversation = value as Partial<SavedConversation>
  if (typeof conversation.id !== 'string' || !ID_PATTERN.test(conversation.id)) throw new Error('无效的对话编号')
  if (!Array.isArray(conversation.messages) || !conversation.messages.length) throw new Error('对话没有消息')
  const messages = conversation.messages.map(message => {
    const clean = cleanMessage(message)
    if (!clean) throw new Error('对话中包含无效消息')
    return clean
  })
  const now = new Date().toISOString()
  const createdAt = validDate(conversation.createdAt, now)
  return {
    id: conversation.id,
    title: cleanTitle(conversation.title),
    createdAt,
    updatedAt: validDate(conversation.updatedAt, createdAt),
    messages
  }
}

function historyDirectory(): string {
  const root = app.getPath('userData')
  const directory = join(root, 'conversations-v2')
  if (ready) return directory
  const legacy = join(root, 'conversations.json')
  const receipt = '.migration-sha256'
  if (!existsSync(directory)) {
    if (existsSync(legacy)) {
      const source = readFileSync(legacy)
      const parsed = JSON.parse(source.toString('utf8')) as Partial<ConversationFile>
      if (parsed?.version !== 1 || !Array.isArray(parsed.conversations)) throw new Error('旧版历史格式无效，迁移已停止')
      const staging = directory + '.migrating'
      // A crash before publishing leaves the legacy archive intact for a fresh retry.
      rmSync(staging, { recursive: true, force: true })
      mkdirSync(staging, { mode: 0o700 })
      for (const raw of parsed.conversations) {
        const conversation = readConversation(raw)
        const file = join(staging, recordName(conversation.id))
        if (existsSync(file)) throw new Error('旧版历史包含重复的对话编号，迁移已停止')
        writeFileAtomic(file, JSON.stringify(conversation))
      }
      writeFileAtomic(join(staging, receipt), createHash('sha256').update(source).digest('hex'))
      renameSync(staging, directory)
      syncDirectory(root)
    } else {
      mkdirSync(directory, { mode: 0o700 })
    }
  }
  // Retire only the archive we actually published, including after a restart.
  const proof = join(directory, receipt)
  if (existsSync(legacy)) {
    const digest = createHash('sha256').update(readFileSync(legacy)).digest('hex')
    if (!existsSync(proof) || readFileSync(proof, 'utf8') !== digest) {
      throw new Error('检测到未迁移的旧版历史与新版目录并存，请先备份并移开冲突文件 conversations.json')
    }
    unlinkSync(legacy)
    syncDirectory(root)
  }
  if (existsSync(proof)) unlinkSync(proof)
  for (const name of readdirSync(directory)) {
    if (/^[a-f0-9]{64}\.json\.tmp$/.test(name)) unlinkSync(join(directory, name))
  }
  ready = true
  return directory
}

function indexEntry(conversation: SavedConversation) {
  return {
    summary: {
      id: conversation.id,
      title: conversation.title,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
      messageCount: conversation.messages.length
    },
    text: conversation.messages.map(message => message.content.toLocaleLowerCase()).join('\n')
  }
}

export function listConversations(query = ''): ConversationSummary[] {
  const directory = historyDirectory()
  if (!index) {
    const loaded = new Map<string, ReturnType<typeof indexEntry>>()
    for (const name of readdirSync(directory)) {
      if (!/^[a-f0-9]{64}\.json$/.test(name)) continue
      const conversation = readConversation(JSON.parse(readFileSync(join(directory, name), 'utf8')))
      if (recordName(conversation.id) !== name) throw new Error('对话文件与对话编号不一致')
      loaded.set(conversation.id, indexEntry(conversation))
    }
    index = loaded
  }
  const needle = query.trim().toLocaleLowerCase().slice(0, 100)
  return [...index.values()]
    .filter(entry => !needle || entry.summary.title.toLocaleLowerCase().includes(needle) || entry.text.includes(needle))
    .map(entry => entry.summary)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
}

export function getConversation(id: string): SavedConversation | null {
  if (!ID_PATTERN.test(id)) return null
  const file = join(historyDirectory(), recordName(id))
  if (!existsSync(file)) return null
  const conversation = readConversation(JSON.parse(readFileSync(file, 'utf8')))
  if (conversation.id !== id) throw new Error('对话文件与对话编号不一致')
  return conversation
}

function persist(conversation: SavedConversation): SavedConversation {
  const json = JSON.stringify(conversation)
  if (Buffer.byteLength(json) > MAX_RECORD_BYTES) throw new Error('此对话已超过 128 MiB，请导出并新建对话')
  writeFileAtomic(join(historyDirectory(), recordName(conversation.id)), json)
  index?.set(conversation.id, indexEntry(conversation))
  return conversation
}

export function upsertConversation(value: ConversationUpsert): SavedConversation {
  const conversation = readConversation(value)
  const existing = index?.get(conversation.id)?.summary ?? getConversation(conversation.id)
  conversation.createdAt = existing?.createdAt ?? conversation.createdAt
  conversation.updatedAt = new Date().toISOString()
  return persist(conversation)
}

export function renameConversation(id: string, title: string): SavedConversation {
  const existing = getConversation(id)
  if (!existing) throw new Error('找不到该对话')
  const renamed = { ...existing, title: cleanTitle(title), updatedAt: new Date().toISOString() }
  return persist(renamed)
}

export function deleteConversation(id: string): boolean {
  if (!ID_PATTERN.test(id)) return false
  const directory = historyDirectory()
  const file = join(directory, recordName(id))
  if (!existsSync(file)) return false
  unlinkSync(file)
  index?.delete(id)
  syncDirectory(directory)
  return true
}
