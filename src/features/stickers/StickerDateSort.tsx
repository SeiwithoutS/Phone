import { useEffect, useRef, useState } from 'react'
import { IconButton } from '../../components/icons'
import type { StickerCreationFilter } from './library'

const orders = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
] as const

export function StickerDateSort({ value, busy, onChange }: {
  value: StickerCreationFilter
  busy: boolean
  onChange: (value: StickerCreationFilter) => void
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      root.current?.querySelector('button')?.focus()
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  return <div className="sticker-date-sort" ref={root}>
    <IconButton icon="sort" label="Sort by creation date" className="sticker-date-sort-button" disabled={busy}
      aria-expanded={open} aria-controls="sticker-date-sort-panel" data-active={Boolean(value.from || value.through || value.order === 'oldest')}
      onClick={() => { setDraft(value); setOpen(current => !current) }} />
    {open && <form id="sticker-date-sort-panel" className="phone-app-stack sticker-date-sort-panel"
      aria-label="Creation date filters" onSubmit={event => {
        event.preventDefault()
        onChange(draft)
        setOpen(false)
        root.current?.querySelector('button')?.focus()
      }}>
      <fieldset className="sticker-date-order" disabled={busy}>
        <legend>Sort by date created</legend>
        {orders.map(order => <label key={order.value}>
          <input type="radio" name="sticker-sort-order" value={order.value} checked={draft.order === order.value}
            onChange={() => setDraft({ ...draft, order: order.value })} />
          {order.label}
        </label>)}
      </fieldset>
      <div className="sticker-date-range">
        <label>From date
          <input type="date" value={draft.from} max={draft.through || undefined} disabled={busy}
            onChange={event => setDraft({ ...draft, from: event.currentTarget.value })} />
        </label>
        <label>Through date
          <input type="date" value={draft.through} min={draft.from || undefined} disabled={busy}
            onChange={event => setDraft({ ...draft, through: event.currentTarget.value })} />
        </label>
      </div>
      <div className="phone-app-actions">
        <button type="submit" className="phone-app-button compact" disabled={busy}>Apply</button>
        <button type="button" className="phone-app-button compact" disabled={busy || (!draft.from && !draft.through)}
          onClick={() => setDraft({ ...draft, from: '', through: '' })}>Clear dates</button>
      </div>
    </form>}
  </div>
}
