import { loadComposerDraft, saveComposerDraft } from '../../features/chat/composer-draft'
import { replyTimestamp } from '../../features/chat/reply-turns'
import { stopReplyGeneration } from '../../features/chat/reply-generation'
import { sessionChanging } from '../../features/chat/sessions'
import { playSilentAudio } from '../calls/audio.js'
import { triggerAiResponse } from './ai.js'
import { cancelReplyMode, handleUserPat } from './attachments.js'
import { appendMessage, renderChatInterface } from './conversation.js'
import { renderChatList } from './list.js'
import { controls, runtime } from '../runtime/state.js'

export function bindChatComposer() {
  const input = document.getElementById('chat-input')
  const send = document.getElementById('send-btn')
  const screen = document.getElementById('chat-interface-screen')
  const pending = new Set()
  controls.chatInput = input

  send.addEventListener('click', async () => {
    playSilentAudio()
    const draft = input.value
    const content = draft.trim()
    const chatId = runtime.state.activeChatId
    if (!content || !chatId || pending.has(chatId) || sessionChanging(chatId)) return

    const chat = runtime.state.chats[chatId]
    if (!chat) return
    const conversationId = chat.conversationId
    const quote = runtime.currentReplyContext
    const isCurrent = () => screen.classList.contains('active') && runtime.state.activeChatId === chatId &&
      runtime.state.chats[chatId] === chat && chat.conversationId === conversationId
    const message = { role: 'user', content, timestamp: replyTimestamp(chat.history) }
    if (quote) message.quote = quote

    async function saveMessage() {
      pending.add(chatId)
      saveComposerDraft(chatId, conversationId, draft)
      const rendered = appendMessage(message, chat)
      chat.history.push(message)
      try {
        await runtime.db.chats.put(chat)
      } catch {
        // Leave the draft in the composer when storage rejects the send.
        const index = chat.history.indexOf(message)
        if (index !== -1) chat.history.splice(index, 1)
        await rendered
        if (isCurrent()) await renderChatInterface(chatId, true)
        return false
      } finally {
        pending.delete(chatId)
      }
      const clearInput = isCurrent() && input.value === draft
      if (clearInput || loadComposerDraft(chatId, conversationId) === draft) {
        saveComposerDraft(chatId, conversationId, '')
      }
      if (clearInput) {
        input.value = ''
        input.style.height = 'auto'
        input.focus()
        if (runtime.currentReplyContext === quote) cancelReplyMode()
      }
      void renderChatList()
      return true
    }
    const { proxyUrl, model } = runtime.state.apiConfig
    if (proxyUrl && model) await triggerAiResponse(chatId, saveMessage)
    else await saveMessage()
  })

  document.getElementById('wait-reply-btn').addEventListener('click', () => {
    const chatId = runtime.state.activeChatId
    if (!stopReplyGeneration(chatId)) void triggerAiResponse(chatId)
  })
  document.getElementById('pat-btn').addEventListener('click', () => {
    const chat = runtime.state.chats[runtime.state.activeChatId]
    if (chat && !chat.isGroup) void handleUserPat(chat.id, chat.originalName)
  })
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return
    event.preventDefault()
    send.click()
  })
  input.addEventListener('input', () => {
    const chat = runtime.state.chats[runtime.state.activeChatId]
    if (chat) saveComposerDraft(chat.id, chat.conversationId, input.value)
  })
  bindGroupMentions(input)
}

function bindGroupMentions(input) {
  const popup = document.getElementById('chat-at-mention-popup')
  const hide = () => { popup.style.display = 'none' }

  input.addEventListener('input', () => {
    const chat = runtime.state.chats[runtime.state.activeChatId]
    const value = input.value
    const match = value.match(/@([\p{L}\w]*)$/u)
    popup.replaceChildren()
    if (!chat?.isGroup || !match) {
      hide()
      return
    }

    const search = match[1].toLowerCase()
    const ownName = chat.settings.myNickname
    for (const member of chat.members ?? []) {
      const name = member.groupNickname
      if (!name || name === ownName || !name.toLowerCase().includes(search)) continue
      const item = document.createElement('div')
      item.className = 'at-mention-item'
      item.textContent = name
      item.addEventListener('mousedown', event => {
        event.preventDefault()
        input.value = value.slice(0, match.index) + '@' + name + ' '
        saveComposerDraft(chat.id, chat.conversationId, input.value)
        hide()
        input.focus()
      })
      popup.appendChild(item)
    }
    popup.style.display = popup.childElementCount ? 'block' : 'none'
  })

  input.addEventListener('blur', () => { setTimeout(hide, 200) })
}
