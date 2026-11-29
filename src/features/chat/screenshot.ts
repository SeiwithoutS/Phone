import type { Options } from 'html2canvas'
import { captureScreenshot } from '../../runtime/dependencies'
import './screenshot.css'

function pngBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob?.size) resolve(blob)
      else reject(new Error('The browser could not encode the PNG.'))
    }, 'image/png')
  })
}

export async function downloadChatScreenshot(title: string, selected: ReadonlySet<number>) {
  const screen = document.getElementById('chat-interface-screen')
  const messages = document.getElementById('chat-messages')
  if (!screen || !messages || messages.clientWidth < 1) throw new Error('Open a chat to take a screenshot.')

  const wrappers = new Set<HTMLElement>()
  for (const bubble of messages.querySelectorAll<HTMLElement>('.message-bubble[data-timestamp]')) {
    const wrapper = bubble.closest<HTMLElement>('.message-wrapper')
    if (wrapper && selected.has(Number(bubble.dataset.timestamp))) wrappers.add(wrapper)
  }
  if (!wrappers.size) throw new Error('Select one or more visible messages.')
  const backdrop = getComputedStyle(screen)
  const stage = document.createElement('div')
  stage.className = 'chat-screenshot'
  stage.setAttribute('aria-hidden', 'true')
  stage.style.width = messages.clientWidth + 'px'
  stage.style.backgroundColor = backdrop.backgroundColor
  stage.style.backgroundImage = backdrop.backgroundImage

  const header = document.createElement('div')
  header.className = 'chat-screenshot-title'
  header.textContent = title
  const transcript = document.createElement('div')
  transcript.className = 'chat-screenshot-messages'
  transcript.dataset.theme = messages.dataset.theme ?? 'default'
  transcript.style.setProperty('--chat-font-size', messages.style.getPropertyValue('--chat-font-size'))
  for (const wrapper of wrappers) {
    const copy = wrapper.cloneNode(true) as HTMLElement
    copy.querySelectorAll('.qq-message-tools, .qq-inline-edit, .qq-message-error').forEach(node => node.remove())
    copy.querySelectorAll('.selected, .highlighted').forEach(node => node.classList.remove('selected', 'highlighted'))
    copy.querySelectorAll<HTMLImageElement>('img').forEach(img => { img.loading = 'eager' })
    transcript.append(copy)
  }
  stage.append(header, transcript)
  screen.append(stage)

  let frame: Element | null | undefined
  try {
    const options: Partial<Options> = {
      useCORS: true,
      allowTaint: false,
      logging: false,
      imageTimeout: 5000,
      backgroundColor: null,
      onclone(doc, copy) {
        frame = doc.defaultView?.frameElement
        // Reuse the chat's message theme inside the capture without duplicate IDs in the live chat.
        const original = doc.getElementById('chat-messages')
        if (original) original.removeAttribute('id')
        copy.parentElement?.classList.remove('selection-mode', 'qq-delete-mode')
        copy.querySelector('.chat-screenshot-messages')!.id = 'chat-messages'
        const { width, height } = copy.getBoundingClientRect()
        options.scale = Math.min(window.devicePixelRatio || 1, 2, 16384 / Math.max(width, height),
          Math.sqrt(24_000_000 / (width * height)))
        if (options.scale < 0.5) throw new Error('This selection is too long for one image. Select fewer messages.')
      },
    }
    const png = await pngBlob(await captureScreenshot(stage, options))
    const url = URL.createObjectURL(png)
    const safeTitle = title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().slice(0, 80) || 'Chat'
    const link = document.createElement('a')
    link.href = url
    link.download = `EPhone-Screenshot-${safeTitle}-${Date.now()}.png`
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
  } finally {
    frame?.remove()
    stage.remove()
  }
}
