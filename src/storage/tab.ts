let tabId: string | undefined

export function activeTabId() {
  return tabId
}

export async function openAppTab(onDisconnect: () => void): Promise<(() => void) | undefined> {
  const controller = new AbortController()
  const close = () => {
    tabId = undefined
    controller.abort()
    window.removeEventListener('pagehide', close)
  }
  window.addEventListener('pagehide', close, { once: true })

  try {
    const response = await fetch('/api/tab', { cache: 'no-store', signal: controller.signal })
    if (response.status === 409) {
      close()
      return
    }
    const id = response.headers.get('X-EPhone-Tab')
    if (!response.ok || !id || !response.body) throw new Error('Could not connect to EPhone. Check that the local server is running.')

    tabId = id
    const reader = response.body.getReader()
    void (async () => {
      while (!(await reader.read()).done) { /* The open stream keeps this tab active. */ }
    })().catch(() => {}).finally(() => {
      if (!controller.signal.aborted) {
        close()
        onDisconnect()
      }
    })
    return close
  } catch (error) {
    close()
    throw error
  }
}
