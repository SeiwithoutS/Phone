const draftNamespace = 'eephone:composer:'

function draftKey(chatId: string, conversationId = 'original') {
  return draftNamespace + JSON.stringify([chatId, conversationId])
}

export function deleteComposerDrafts(chatId: string) {
  const prefix = draftNamespace + JSON.stringify([chatId]).slice(0, -1) + ','
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index--) {
      const key = sessionStorage.key(index)
      if (key?.startsWith(prefix)) sessionStorage.removeItem(key)
    }
  } catch {
    // The browser can disable session storage.
  }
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
