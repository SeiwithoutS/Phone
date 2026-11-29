import { runtime } from '../../legacy/runtime/state.js'
import { appendMessage } from '../../legacy/chat/conversation.js'
import { renderChatList } from '../../legacy/chat/list.js'
import { getActiveChat, mutateConversation } from '../chat/sessions'
import type { Book } from './books'
import { excerptLimit } from './books'

export async function shareReadingBook(chatId: string, book: Book, passage: string) {
  const chat = getActiveChat()
  if (!chat || chat.id !== chatId) throw new Error('Open this chat again and try once more.')
  const content = [
    'Let’s read this book together and talk about it.',
    'Title: ' + book.title,
    book.author && 'Author: ' + book.author,
    book.description && 'Description: ' + book.description,
    passage && 'Passage from the book:\n“' + passage.slice(0, excerptLimit) + '”',
  ].filter(Boolean).join('\n')
  await mutateConversation(chat, async () => {
    const timestamp = Math.max(Date.now(), (chat.history.at(-1)?.timestamp ?? 0) + 1)
    const message = { role: 'user', content, timestamp }
    const history = [...chat.history, message]
    if (!await runtime.db.chats.update(chat.id, { history })) throw new Error('This chat was deleted.')
    chat.history = history
    if (getActiveChat() === chat) appendMessage(message, chat)
  })
  void renderChatList()
}
