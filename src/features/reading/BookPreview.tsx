import { useEffect, useRef } from 'react'
import { Icon, IconButton } from '../../components/icons'
import type { Book } from './books'

export function BookPreview({ book, onClose, onRead, onEdit }: {
  book: Book
  onClose: () => void
  onRead: () => void
  onEdit: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const panel = dialog.current
    panel?.showModal()
    return () => panel?.close()
  }, [])

  const readable = Boolean(book.content.trim())
  return <dialog ref={dialog} className="book-dialog book-preview-dialog" aria-labelledby="book-preview-title"
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="book-dialog-header book-preview-header">
      <IconButton icon="close" label="Close book details" onClick={onClose} />
    </div>
    <div className="book-dialog-body">
      <article className="book-details">
        <div className="book-cover">
          {book.cover ? <img src={book.cover} alt={`Cover of ${book.title}`} /> : <Icon name="book" />}
        </div>
        <div className="book-preview-copy">
          <h2 id="book-preview-title">{book.title}</h2>
          {book.author && <p className="book-author">{book.author}</p>}
          {book.description && <p className="book-description">{book.description}</p>}
        </div>
      </article>
      <div className="book-actions book-preview-actions">
        <button type="button" className="book-button primary" disabled={!readable} onClick={onRead}>
          <Icon name="book" />Read now
        </button>
        <button type="button" className="book-button" onClick={onEdit}><Icon name="edit" />Edit book</button>
      </div>
      {!readable && <p className="book-help book-preview-hint">Attach a TXT or EPUB file to read this book.</p>}
    </div>
  </dialog>
}
