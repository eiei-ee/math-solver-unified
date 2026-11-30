import { buildChatPayload } from '../api/client'
import { useChatStore } from '../store/chat'
import { useSettingsStore } from '../store/settings'
import { useHistoryStore } from '../store/history'
import type { ChatMessage } from '../store/chat'
import type { InputType } from '../../shared/contracts'

interface SubmitChatOptions {
  content: string
  requestContent?: string
  imageBase64?: string
  ragQuery?: string
  inputType?: InputType
  onSubmitted?: () => void
  appendUser?: boolean
  messagesOverride?: ChatMessage[]
}

const MAX_CONTEXT_MESSAGES = 60

export async function submitChat({
  content,
  requestContent,
  imageBase64,
  ragQuery,
  inputType,
  onSubmitted,
  appendUser = true,
  messagesOverride
}: SubmitChatOptions) {
  const settings = useSettingsStore.getState()
  const {
    activeTab,
    appendAssistant,
    finishRequest,
    loading,
    messages,
    pushUser,
    setError,
    setRagResult,
    startRequest
  } = useChatStore.getState()

  const trimmed = content.trim()
  if (!trimmed || loading) return false
  if (!settings.apiKeyConfigured) {
    setError('请先在设置中配置 API Key')
    return false
  }

  const lastOverrideUser = messagesOverride
    ? [...messagesOverride].reverse().find(message => message.role === 'user')
    : undefined
  const effectiveInputType = inputType ?? lastOverrideUser?.inputType ?? activeTab
  const nextUserMessage: ChatMessage = {
    role: 'user',
    content: requestContent ?? trimmed,
    inputType: effectiveInputType,
    ...(ragQuery?.trim() ? { ragQuery: ragQuery.trim() } : {}),
    ...(imageBase64 ? { imageDataUrl: imageBase64 } : {})
  }
  const requestMessages = (messagesOverride ?? [...messages, nextUserMessage]).slice(-MAX_CONTEXT_MESSAGES)
  const requestId = crypto.randomUUID()
  const payload = buildChatPayload(requestId, requestMessages, effectiveInputType, ragQuery)

  onSubmitted?.()
  if (appendUser) pushUser(trimmed, effectiveInputType, imageBase64 ?? null, ragQuery)
  startRequest(requestId)

  return new Promise<boolean>(resolve => {
    let settled = false
    function finish(error?: string) {
      if (settled) return
      settled = true
      cleanup()
      if (useChatStore.getState().activeRequestId !== requestId) {
        resolve(false)
        return
      }
      const saving = useHistoryStore.getState().saveCurrent()
      if (error === undefined) finishRequest(requestId)
      else setError(error)
      resolve(saving.then(() => error === undefined))
    }
    const cleanup = window.electronAPI.onChatEvent(event => {
      if (event.requestId !== requestId) return
      if (event.type === 'done') finish()
      else if (event.type === 'error') finish(event.message)
      else if (useChatStore.getState().activeRequestId === requestId) {
        if (event.type === 'rag') setRagResult(event.hits, event.message)
        else if (event.type === 'chunk') appendAssistant(event.chunk)
      }
    })
    // IPC invoke completion and chat:event delivery use separate channels.
    // Only a terminal stream event (or a failed invoke) ends the request.
    void Promise.resolve().then(() => window.electronAPI.sendChat(payload))
      .catch(error => finish(error instanceof Error ? error.message : String(error)))
  })
}

export function useChatSubmit() {
  const loading = useChatStore(state => state.loading)
  return { loading, submitChat }
}
