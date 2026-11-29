import { useContext, useRef, useState } from 'react'
import { generatePath, useLocation, useNavigate } from 'react-router-dom'
import { screenPaths, showScreen } from '../../app/routes'
import { Icon, IconButton } from '../../components/icons'
import { PhoneFeatureHeader, Screen, ScreenContext } from '../../components/phone'
import { showCustomConfirm } from '../../legacy/dialogs/dialogs.js'
import type { LocalDatabase } from '../../storage/database'
import { BookPreview } from './BookPreview'
import { BookShelf, BookSpine, BookStyle, useBooks } from './BookShelf'
import { bookFileTypes, bookImage, bookSettingsId, bookSpineHeight, bookSpineWidth, displayedSpineHeight, emptyBook, importBookFile } from './books'
import type { Book, BookDraft } from './books'

export function BookScreen({ database }: { database?: LocalDatabase }) {
  const active = useContext(ScreenContext) === 'book-screen'
  const fromChat = useLocation().state?.from === 'chat'
  const navigate = useNavigate()
  return <Screen id="book-screen" className="phone-feature">
    {active && database && <BookApp database={database}
      onExit={() => fromChat ? void navigate(-1) : showScreen('home-screen')} />}
  </Screen>
}

function BookApp({ database, onExit }: { database: LocalDatabase; onExit: () => void }) {
  const navigate = useNavigate()
  const { library, loadError, reload } = useBooks(database)
  const [book, setBook] = useState<Book>()
  const [draft, setDraft] = useState<BookDraft>()
  const [settings, setSettings] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const filePicker = useRef<HTMLInputElement>(null)
  const previewTitle = draft?.title.trim() || 'Untitled book'
  const previewIndex = draft && library ? library.books.filter(item =>
    item.id !== book?.id && item.title.localeCompare(previewTitle) <= 0).length : 0

  function back() {
    if (busy) return
    setError('')
    if (settings !== undefined) setSettings(undefined)
    else if (draft) setDraft(undefined)
    else if (book) setBook(undefined)
    else onExit()
  }

  async function run(action: () => Promise<void>, fallback: string) {
    setBusy(true)
    setError('')
    try { await action() }
    catch (error) { setError(error instanceof Error ? error.message : fallback) }
    finally { setBusy(false) }
  }

  async function importFile(file: File) {
    await run(async () => {
      const imported = await importBookFile(file)
      setDraft(current => current ? {
        ...current, content: imported.content, title: current.title || imported.title,
        author: current.author || imported.author, description: current.description || imported.description,
        cover: current.cover || imported.cover,
      } : imported)
    }, 'Could not import the book.')
  }

  async function saveBook() {
    if (!draft?.title.trim()) { setError('Enter a book title.'); return }
    await run(async () => {
      const { title, author, description, cover, icon, spineWidth, spineHeight, content } = draft
      const changes = { title: title.trim(), author: author.trim(), description: description.trim(), cover, icon, spineWidth, spineHeight, content }
      if (book) {
        const reset = changes.content !== book.content ? { page: 0, highlights: [] } : {}
        const updated = await database.readingLibrary.update(book.id, { ...changes, ...reset })
        if (!updated) throw new Error('This book was removed.')
        setBook({ ...book, ...changes, ...reset })
      } else {
        await database.readingLibrary.add({ ...changes, page: 0 })
      }
      setDraft(undefined)
      reload()
    }, 'Could not save the book.')
  }

  function uploadImage(field: 'cover' | 'icon', file: File) {
    void run(async () => {
      const url = await bookImage(file)
      setDraft(current => current && { ...current, [field]: url })
    }, 'Could not read the image.')
  }

  return <>
    <BookStyle target="book-screen" css={library?.css ?? ''} />
    <PhoneFeatureHeader title={settings !== undefined ? 'Book settings' : draft ? (book ? 'Edit book' : 'Add book') : 'Book'}
      onBack={back} backDisabled={busy}
      actions={settings === undefined && !draft &&
        <IconButton icon="settings" label="Book settings" disabled={!library || busy} onClick={() => setSettings(library?.css ?? '')} />} />
    {book && !draft && <BookPreview book={book}
      onClose={() => setBook(undefined)}
      onEdit={() => setDraft(book)}
      onRead={() => {
        const routeId = typeof book.id === 'string' ? 's:' + book.id : String(book.id)
        void navigate(generatePath(screenPaths['book-reader-screen'], { readingBookId: encodeURIComponent(routeId) }),
          { state: { fromBookshelf: true } })
      }} />}
    <div className="book-app-scroll">
      <input type="file" hidden ref={filePicker} accept={bookFileTypes} onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) void importFile(file)
      }} />
      {(error || loadError) && <p className="book-error" role="alert">{error || loadError}</p>}
      {settings !== undefined ? <form className="book-paper book-editor" onSubmit={event => {
        event.preventDefault()
        void run(async () => {
          await database.readingSettings.put({ id: bookSettingsId, css: settings })
          reload()
          setSettings(undefined)
        }, 'Could not save Book settings.')
      }}>
        <label className="book-field">Custom CSS
          <textarea className="book-css-input" value={settings} rows={10} spellCheck={false}
            placeholder={'.book-spine { border-radius: 8px; }'} maxLength={50000}
            onChange={event => setSettings(event.currentTarget.value)} />
        </label>
        <p className="book-help">Style your shelves with <code>.book-shelf</code> and the books with <code>.book-spine</code>.</p>
        <div className="book-actions">
          <button type="submit" className="book-button primary" disabled={busy}>Save CSS</button>
          <button type="button" className="book-button" disabled={busy || !settings} onClick={() => setSettings('')}>Clear CSS</button>
        </div>
      </form> : draft ? <form className="book-paper book-editor" onSubmit={event => { event.preventDefault(); void saveBook() }}>
        <label className="book-field">Title
          <input required maxLength={250} value={draft.title} onChange={event => setDraft({ ...draft, title: event.currentTarget.value })} />
        </label>
        <label className="book-field">Author
          <input maxLength={250} value={draft.author} onChange={event => setDraft({ ...draft, author: event.currentTarget.value })} />
        </label>
        <label className="book-field">Description
          <textarea maxLength={4000} rows={4} value={draft.description}
            onChange={event => setDraft({ ...draft, description: event.currentTarget.value })} />
        </label>
        <div className="book-image-fields">
          <BookImageField label="Cover" url={draft.cover} busy={busy}
            onFile={file => uploadImage('cover', file)} onClear={() => setDraft({ ...draft, cover: '' })} />
          <BookImageField label="Spine image" url={draft.icon} busy={busy}
            onFile={file => uploadImage('icon', file)} onClear={() => setDraft({ ...draft, icon: '' })} />
        </div>
        <fieldset className="book-spine-editor">
          <legend>Spine preview</legend>
          <div className="book-spine-controls">
            <SpineSlider id="book-spine-thickness" label="Spine width" limits={bookSpineWidth} value={draft.spineWidth} busy={busy}
              onChange={spineWidth => setDraft({ ...draft, spineWidth })} />
            <SpineSlider id="book-spine-height-control" label="Spine height" limits={bookSpineHeight}
              value={displayedSpineHeight(previewIndex, draft.spineHeight)} busy={busy}
              onChange={spineHeight => setDraft({ ...draft, spineHeight })} />
          </div>
          <div className="book-shelf book-shelf-preview" inert>
            <div className="book-shelf-grid">
              <BookSpine book={{ ...draft, title: previewTitle }} index={previewIndex} />
            </div>
          </div>
        </fieldset>
        <div className="book-actions">
          <button type="button" className="book-button" disabled={busy}
            onClick={() => filePicker.current?.click()}><Icon name="import" />{draft.content ? 'Replace text file' : 'Attach TXT or EPUB'}</button>
        </div>
        {book && book.highlights.length > 0 && draft.content !== book.content &&
          <p className="book-help">Saving a new text file will clear the highlights from the previous file.</p>}
        <div className="book-actions">
          <button type="submit" className="book-button primary" disabled={busy}>Save book</button>
          {book && <button type="button" className="book-button danger" disabled={busy} onClick={() => {
            void run(async () => {
              if (!await showCustomConfirm('Delete book?', `Remove “${book.title}” from your bookshelf?`, { confirmButtonClass: 'btn-danger' })) return
              await database.readingLibrary.delete(book.id)
              setDraft(undefined)
              setBook(undefined)
              reload()
            }, 'Could not delete the book.')
          }}>Delete book</button>}
        </div>
      </form> : library ? <>
        <div className="book-library-toolbar">
          <button type="button" className="book-button primary" disabled={busy} onClick={() => filePicker.current?.click()}>
            <Icon name="import" />Import book
          </button>
          <button type="button" className="book-button" disabled={busy} onClick={() => { setError(''); setDraft(emptyBook) }}>
            <Icon name="plus" />Create empty book
          </button>
        </div>
        <BookShelf books={library.books} empty="Your bookshelf is empty."
          onOpen={picked => { setError(''); setBook(picked) }} />
      </> : !loadError && <p className="book-help" role="status">Loading books…</p>}
    </div>
  </>
}

function SpineSlider({ id, label, limits, value, busy, onChange }: {
  id: string; label: string; limits: { min: number; max: number }; value: number; busy: boolean
  onChange: (value: number) => void
}) {
  return <div className="book-spine-control">
    <label htmlFor={id}>{label}</label>
    <input id={id} type="range" min={limits.min} max={limits.max} value={value}
      disabled={busy} aria-valuetext={`${value} pixels`} onChange={event => onChange(event.currentTarget.valueAsNumber)} />
    <output htmlFor={id}>{value} px</output>
  </div>
}

function BookImageField({ label, url, onFile, onClear, busy }: {
  label: string; url: string; onFile: (file: File) => void; onClear: () => void; busy: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  return <div className="book-image-field">
    <span>{label}</span>
    <div className="book-image-preview">{url ? <img src={url} alt="" /> : <Icon name="image" />}</div>
    <div className="book-actions">
      <button type="button" className="book-button" disabled={busy} onClick={() => input.current?.click()}
        aria-label={`Upload ${label.toLowerCase()}`}>Upload</button>
      {url && <IconButton icon="close" label={`Remove ${label.toLowerCase()}`} disabled={busy} onClick={onClear} />}
    </div>
    <input type="file" hidden ref={input} accept="image/*" onChange={event => {
      const file = event.currentTarget.files?.[0]
      event.currentTarget.value = ''
      if (file) onFile(file)
    }} />
  </div>
}
