import { runtime } from '../../legacy/runtime/state.js'

const generations = new Map<string, AbortController>()

export async function runReplyGeneration<T>(chatId: string, run: (signal: AbortSignal) => Promise<T>) {
  if (generations.has(chatId)) return
  const controller = new AbortController()
  generations.set(chatId, controller)
  syncReplyGeneration(chatId)
  showReplyError(chatId, '')
  try { return await run(controller.signal) }
  catch (error) { if (!controller.signal.aborted) throw error }
  finally {
    generations.delete(chatId)
    syncReplyGeneration(chatId)
  }
}

export function stopReplyGeneration(chatId: string | null) {
  const controller = chatId && generations.get(chatId)
  if (!controller) return false
  controller.abort()
  syncReplyGeneration(chatId)
  return true
}

export function syncReplyGeneration(chatId: string) {
  const chat = runtime.state.chats[chatId]
  if (!chat || runtime.state.activeChatId !== chatId) return
  const generation = generations.get(chatId)
  const typing = Boolean(generation && !generation.signal.aborted)
  const title = document.getElementById('chat-header-title')
  if (title) {
    title.textContent = typing && !chat.isGroup ? 'Typing…' : chat.name
    title.classList.toggle('typing-status', typing && !chat.isGroup)
  }
  const indicator = document.getElementById('typing-indicator')
  if (indicator) {
    indicator.style.display = typing && chat.isGroup ? 'block' : 'none'
    indicator.textContent = 'Members are typing…'
  }
  const reply = document.querySelector<HTMLButtonElement>('#wait-reply-btn')
  if (reply) {
    const label = typing ? 'Stop reply' : 'Generate Reply'
    reply.title = label
    reply.setAttribute('aria-label', label)
    reply.toggleAttribute('data-generating', typing)
    reply.disabled = Boolean(generation?.signal.aborted)
  }
  const send = document.querySelector<HTMLButtonElement>('#send-btn')
  if (send) send.disabled = Boolean(generation)
  const preview = document.getElementById('context-stream-preview')
  if (preview && (!typing || preview.dataset.chatId !== chatId)) {
    preview.hidden = true
    preview.textContent = ''
    delete preview.dataset.chatId
  }
  const notice = document.getElementById('chat-reply-notice')
  if (notice && notice.dataset.chatId !== chatId) notice.textContent = ''
}

export function showReplyError(chatId: string, message: string) {
  if (runtime.state.activeChatId !== chatId) return
  const notice = document.getElementById('chat-reply-notice')
  if (notice) {
    notice.dataset.chatId = chatId
    notice.textContent = message
  }
}
