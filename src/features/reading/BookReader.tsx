import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Icon, IconButton } from '../../components/icons'
import type { LocalDatabase } from '../../storage/database'
import { BookHighlightsMenu } from './BookHighlightsMenu'
import { bookPageParts, bookPages, changeBookHighlight, excerptLimit, highlightKey, randomBookExcerpt } from './books'
import type { Book, BookHighlight } from './books'

type ReaderSelection = { range: BookHighlight; left: number; top: number; below: boolean }

function pageSelection(element: HTMLElement, pageStart: number): ReaderSelection | undefined {
  const selection = window.getSelection()
  const frame = element.parentElement
  if (!selection?.rangeCount || !frame) return
  const range = selection.getRangeAt(0)
  if (range.collapsed || !element.contains(range.startContainer) || !element.contains(range.endContainer)) return
  const raw = range.toString()
  const text = raw.trim()
  if (!text) return

  const page = element.getBoundingClientRect()
  const bounds = frame.getBoundingClientRect()
  const scrollport = frame.closest('.book-reader-scroll, .book-dialog-body')?.getBoundingClientRect()
  const visibleTop = Math.max(0, scrollport?.top ?? 0)
  const visibleBottom = Math.min(window.innerHeight, scrollport?.bottom ?? window.innerHeight)
  const lines = Array.from(range.getClientRects()).filter(rect => rect.width > 0 &&
    rect.bottom > Math.max(page.top, visibleTop) && rect.top < Math.min(page.bottom, visibleBottom))
  const first = lines[0]
  if (!first) return
  const last = lines.at(-1) ?? first
  const above = first.top - 6
  const below = above < visibleTop + 40
  const anchor = below && last.bottom + 46 <= visibleBottom ? last : first
  const center = (anchor.left + anchor.right) / 2

  const prefix = document.createRange()
  prefix.selectNodeContents(element)
  prefix.setEnd(range.startContainer, range.startOffset)
  const start = pageStart + prefix.toString().length + raw.length - raw.trimStart().length
  return {
    range: { start, end: start + text.length },
    left: Math.max(bounds.left + 62, Math.min(bounds.right - 62, center)) - bounds.left,
    top: (below ? Math.min(anchor.bottom + 6, visibleBottom - 40) : above) - bounds.top,
    below,
  }
}

export function BookReader({ database, book, header, notice, onPage, onShare, sharing }: {
  database: LocalDatabase
  book: Book
  header: (highlights: ReactNode) => ReactNode
  notice?: string
  onPage?: (page: number) => void
  onShare?: (excerpt: string) => void
  sharing?: boolean
}) {
  const pages = useMemo(() => bookPages(book.content), [book.content])
  const [initial] = useState(() => onShare ? randomBookExcerpt(pages, -1) : {
    page: Math.min(book.page, Math.max(0, pages.length - 1)), text: '',
  })
  const [page, setPage] = useState(initial.page)
  const [jump, setJump] = useState<{ start: number }>()
  const [randomPassage, setRandomPassage] = useState(initial.text)
  const [selected, setSelected] = useState<ReaderSelection>()
  const [highlights, setHighlights] = useState(book.highlights)
  const [checked, setChecked] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const readerScroll = useRef<HTMLDivElement>(null)
  const pageElement = useRef<HTMLElement>(null)
  const highlightButton = useRef<HTMLButtonElement>(null)
  const currentPage = pages[page]
  const parts = useMemo(() => currentPage && bookPageParts(currentPage, highlights), [currentPage, highlights])

  useLayoutEffect(() => {
    if (!jump || !parts || !readerScroll.current) return
    const { start } = jump
    const part = parts.find(item => item.marked && item.start <= start && start < item.start + item.text.length)
    const text = part && pageElement.current?.querySelector(`mark[data-start="${part.start}"]`)?.firstChild
    if (!part || !text) return
    const range = document.createRange()
    range.setStart(text, start - part.start)
    range.setEnd(text, start - part.start + 1)
    const scroller = readerScroll.current
    scroller.scrollTop += range.getBoundingClientRect().top - scroller.getBoundingClientRect().top - scroller.clientHeight / 3
  }, [jump, parts])

  function highlightText({ start, end }: BookHighlight) {
    return book.content.slice(start, end)
  }

  function composePassages(keys: string[]) {
    return highlights.filter(item => keys.includes(highlightKey(item))).map(highlightText).join('\n\n')
  }

  useEffect(() => {
    const element = pageElement.current
    if (!element || !currentPage) return
    let dragging = false
    const readSelection = () => {
      if (dragging) return
      const next = pageSelection(element, currentPage.start)
      if (next || document.activeElement !== highlightButton.current) setSelected(next)
    }
    const startDrag = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      dragging = true
      setSelected(undefined)
    }
    const stopDrag = () => {
      dragging = false
      readSelection()
    }
    element.addEventListener('pointerdown', startDrag)
    document.addEventListener('selectionchange', readSelection)
    window.addEventListener('pointerup', stopDrag)
    window.addEventListener('pointercancel', stopDrag)
    window.addEventListener('scroll', readSelection, true)
    window.addEventListener('resize', readSelection)
    return () => {
      element.removeEventListener('pointerdown', startDrag)
      document.removeEventListener('selectionchange', readSelection)
      window.removeEventListener('pointerup', stopDrag)
      window.removeEventListener('pointercancel', stopDrag)
      window.removeEventListener('scroll', readSelection, true)
      window.removeEventListener('resize', readSelection)
    }
  }, [currentPage])

  function goTo(next: number, start?: number) {
    window.getSelection()?.removeAllRanges()
    if (readerScroll.current) readerScroll.current.scrollTop = 0
    if (pageElement.current) pageElement.current.scrollTop = 0
    setPage(next)
    setJump(start === undefined ? undefined : { start })
    setSelected(undefined)
    setStatus('')
    setError('')
    if (next !== page) onPage?.(next)
  }

  function pickRandom() {
    const sample = randomBookExcerpt(pages, page)
    goTo(sample.page)
    setChecked([])
    setRandomPassage(sample.text)
  }

  async function changeHighlight(range: BookHighlight, remove = false) {
    if (saving || sharing) return
    setSaving(true)
    setError('')
    setStatus('')
    try {
      const updated = await changeBookHighlight(database, book, range, remove)
      setHighlights(updated)
      if (remove) {
        setChecked(current => current.filter(key => key !== highlightKey(range)))
        setStatus('Highlight removed.')
      } else {
        if (onShare) {
          setChecked([highlightKey(range)])
          setRandomPassage('')
        }
        window.getSelection()?.removeAllRanges()
        setSelected(undefined)
        setStatus(onShare ? 'Highlight saved and selected.' : 'Highlight saved.')
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not update the highlight.')
    } finally {
      setSaving(false)
    }
  }

  function togglePassage(key: string, include: boolean) {
    const next = include ? [...checked, key] : checked.filter(item => item !== key)
    if (composePassages(next).length > excerptLimit) {
      setError(`Choose up to ${excerptLimit.toLocaleString()} characters in total.`)
      return
    }
    setError('')
    setChecked(next)
    setRandomPassage('')
  }

  function showHighlight(highlight: BookHighlight) {
    const index = pages.findIndex(item => highlight.start >= item.start && highlight.start < item.start + item.text.length)
    if (index >= 0) goTo(index, highlight.start)
  }

  const excerpt = checked.length ? composePassages(checked) : randomPassage
  const busy = saving || Boolean(sharing)
  return <>
    {header(currentPage && <BookHighlightsMenu content={book.content} highlights={highlights}
      checked={checked} busy={busy} error={error} onCheck={onShare ? togglePassage : undefined}
      onJump={showHighlight} onRemove={highlight => void changeHighlight(highlight, true)} />)}
    <div ref={readerScroll} className={onShare ? 'book-dialog-body' : 'book-app-scroll book-reader-scroll'}>
      <div className="book-reader">
        {onShare && <h3 className="book-reading-title">{book.title}</h3>}
        {currentPage ? <>
          <div className="book-page-frame">
            <article ref={pageElement} className="book-page book-selectable-page" tabIndex={0} aria-label="Book text to highlight">
              {parts?.map(part => part.marked
                ? <mark key={part.start} className="book-highlight-mark" data-start={part.start}>{part.text}</mark>
                : <Fragment key={part.start}>{part.text}</Fragment>)}
            </article>
            {selected && <button ref={highlightButton} type="button"
              className={`book-context-toolbar${selected.below ? ' below' : ''}`}
              style={{ left: selected.left, top: selected.top }} disabled={busy}
              onPointerDown={event => event.preventDefault()} onClick={() => {
                if (document.activeElement === highlightButton.current) pageElement.current?.focus({ preventScroll: true })
                void changeHighlight(selected.range)
              }}><Icon name="edit" />Highlight</button>}
          </div>
          <nav className="book-pagination" aria-label="Book pages">
            <IconButton icon="back" label="Previous page" disabled={page === 0 || busy} onClick={() => goTo(page - 1)} />
            <span>Page {page + 1} of {pages.length}</span>
            <IconButton icon="next" label="Next page" disabled={page + 1 >= pages.length || busy} onClick={() => goTo(page + 1)} />
          </nav>
          {onShare && <>
            <label className="book-field">Passage to share
              <textarea className="book-passage" value={excerpt} readOnly rows={3} />
            </label>
            <button type="button" className="book-button book-send" disabled={busy} onClick={pickRandom}>Random passage</button>
          </>}
        </> : <p className="book-help">{onShare ? 'Only the book details will be shared.' : 'This book has no text attached yet.'}</p>}
        {(error || notice) && <p className="book-error" role="alert">{error || notice}</p>}
        {status && <p className="book-help" role="status">{status}</p>}
        {onShare && <button type="button" className="book-button primary book-send" disabled={busy}
          onClick={() => onShare(excerpt)}><Icon name="spark" />{sharing ? 'Sending…' : 'Read with AI'}</button>}
      </div>
    </div>
  </>
}
