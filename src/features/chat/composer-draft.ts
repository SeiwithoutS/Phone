function draftKey(chatId: string, conversationId = 'original') {
  return 'eephone:composer:' + JSON.stringify([chatId, conversationId])
}

export function loadComposerDraft(chatId: string, conversationId?: string) {
  try {
    return sessionStorage.getItem(draftKey(chatId, conversationId))
  } catch {
    return null
  }
}

export function saveComposerDraft(chatId: string, conversationId: string | undefined, text: string) {
  try {
    sessionStorage.setItem(draftKey(chatId, conversationId), text)
  } catch {
    // Typing and sending still work when the browser disables session storage.
  }
}
