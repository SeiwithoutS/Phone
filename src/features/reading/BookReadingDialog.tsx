import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { IconButton } from '../../components/icons'
import type { LocalDatabase } from '../../storage/database'
import { BookReader } from './BookReader'
import { BookShelf, BookStyle, useBooks } from './BookShelf'
import { bookFromStorage } from './books'
import type { Book } from './books'

export function BookReadingDialog({ database, onClose, onOpenBook, onShare }: {
  database: LocalDatabase
  onClose: () => void
  onOpenBook: () => void
  onShare: (book: Book, passage: string) => Promise<void>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { library, loadError } = useBooks(database)
  const [book, setBook] = useState<Book>()
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const panel = dialog.current
    panel?.showModal()
    return () => panel?.close()
  }, [])

  async function share(passage: string) {
    if (!book || sending) return
    setSending(true)
    setError('')
    try { await onShare(book, passage) }
    catch (error) {
      setError(error instanceof Error ? error.message : 'Could not share this book.')
      setSending(false)
    }
  }

  async function openBook(selected: Book) {
    setError('')
    try {
      await database.waitForPendingWrites()
      const row = await database.readingLibrary.get(selected.id)
      if (!row) throw new Error('This book was removed.')
      setBook(bookFromStorage(row))
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not open this book.')
    }
  }

  function header(highlights?: ReactNode) {
    return <div className={`book-dialog-header${highlights ? ' book-reading-dialog-header' : ''}`}>
      <IconButton icon="back" label="Back to bookshelf" disabled={!book || sending} onClick={() => { setBook(undefined); setError('') }} />
      <h2 id="read-together-title">Read together</h2>
      <div className="book-dialog-header-actions">
        <IconButton icon="close" label="Close Read together" disabled={sending} onClick={onClose} />
        {highlights}
      </div>
    </div>
  }

  return <dialog id="book-reading-dialog" ref={dialog} className="book-dialog" aria-labelledby="read-together-title"
    onCancel={event => { event.preventDefault(); if (!sending) onClose() }}>
    <BookStyle target="book-reading-dialog" css={library?.css ?? ''} />
    {book ? <BookReader key={book.id} database={database} book={book} header={header} notice={error}
      sharing={sending} onShare={passage => void share(passage)} /> : <>
      {header()}
      <div className="book-dialog-body">
        {(loadError || error) && <p className="book-error" role="alert">{loadError || error}</p>}
        {library ? <>
          <BookShelf books={library.books} empty="Add a book in the Book app to read it here." onOpen={openBook} />
          <button type="button" className="book-button" onClick={onOpenBook}>Open Book app</button>
        </> : !loadError && <p role="status">Loading books…</p>}
      </div>
    </>}
  </dialog>
}
