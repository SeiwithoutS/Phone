import { useEffect, useId, useRef, useState } from 'react'
import { IconButton } from '../../components/icons'
import { highlightKey } from './books'
import type { BookHighlight } from './books'

export function BookHighlightsMenu({ content, highlights, checked, busy, error, onCheck, onJump, onRemove }: {
  content: string
  highlights: BookHighlight[]
  checked: string[]
  busy: boolean
  error: string
  onCheck?: (key: string, include: boolean) => void
  onJump: (highlight: BookHighlight) => void
  onRemove: (highlight: BookHighlight) => void
}) {
  const [open, setOpen] = useState(false)
  const panel = useRef<HTMLDialogElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const closeWithEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !panel.current?.open) return
      event.preventDefault()
      event.stopPropagation()
      panel.current.close()
    }
    document.addEventListener('keydown', closeWithEscape, true)
    return () => document.removeEventListener('keydown', closeWithEscape, true)
  }, [open])

  return <>
    <IconButton icon="menu" label="Saved highlights" aria-haspopup="dialog" aria-expanded={open} aria-controls={panelId}
      onClick={() => {
        panel.current?.showModal()
        setOpen(true)
      }} />
    <dialog ref={panel} className="book-highlights-panel" id={panelId} aria-labelledby={panelId + '-title'}
      onCancel={event => {
        event.preventDefault()
        event.stopPropagation()
        panel.current?.close()
      }} onClose={event => {
        event.stopPropagation()
        setOpen(false)
      }}>
      <div className="book-highlights-header">
        <div className="book-highlights-header-content">
          <h2 className="book-highlights-heading" id={panelId + '-title'}>
            Saved highlights <span aria-live="polite">({highlights.length})</span>
          </h2>
          <IconButton icon="close" label="Close saved highlights" onClick={() => panel.current?.close()} />
        </div>
      </div>
      <div className="book-highlights-scroll">
        {error && <p className="book-error" role="alert">{error}</p>}
        {highlights.length ? <ul className="book-highlight-list">
          {highlights.map(highlight => {
            const key = highlightKey(highlight)
            const text = content.slice(highlight.start, highlight.end)
            return <li key={key}>
              {onCheck ? <label className="book-highlight-choice">
                <input type="checkbox" checked={checked.includes(key)} disabled={busy}
                  onChange={event => onCheck(key, event.currentTarget.checked)} />
                <span>{text}</span>
              </label> : <button type="button" className="book-highlight-jump" disabled={busy} onClick={() => {
                panel.current?.close()
                onJump(highlight)
              }}>{text}</button>}
              <IconButton icon="close" className="book-highlight-remove" label="Remove highlight"
                disabled={busy} onClick={() => onRemove(highlight)} />
            </li>
          })}
        </ul> : <p className="book-help">You haven’t saved any highlights for this book.</p>}
      </div>
    </dialog>
  </>
}
