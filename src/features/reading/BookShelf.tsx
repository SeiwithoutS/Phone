import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Icon } from '../../components/icons'
import { applyScopedCss } from '../../legacy/appearance/theme.js'
import type { LocalDatabase } from '../../storage/database'
import { displayedSpineHeight, loadBooks } from './books'
import type { Book, BookDraft } from './books'

export function useBooks(database: LocalDatabase) {
  const [library, setLibrary] = useState<{ books: Book[]; css: string }>()
  const [loadError, setLoadError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    void loadBooks(database).then(data => {
      if (active) { setLibrary(data); setLoadError('') }
    }).catch(() => { if (active) setLoadError('Could not load your bookshelf.') })
    return () => { active = false }
  }, [database, revision])
  return { library, loadError, reload: () => setRevision(value => value + 1) }
}

export function BookStyle({ target, css }: { target: string; css: string }) {
  useEffect(() => {
    applyScopedCss(css, '#' + target, target + '-style')
  }, [css, target])
  return <style id={target + '-style'} />
}

export function BookSpine({ book, index, onClick }: {
  book: Pick<BookDraft, 'title' | 'icon' | 'spineWidth' | 'spineHeight'>
  index: number
  onClick?: () => void
}) {
  return <button type="button" tabIndex={onClick ? undefined : -1} className={`book-spine book-spine-${index % 6}`}
    style={{
      '--book-spine-width': book.spineWidth + 'px',
      '--book-spine-height': displayedSpineHeight(index, book.spineHeight) + 'px',
    } as CSSProperties}
    aria-label={onClick ? book.title : undefined} title={book.title} onClick={onClick}>
    {book.icon && <img key={book.icon} src={book.icon} alt="" loading={onClick ? 'lazy' : undefined}
      onError={event => { event.currentTarget.hidden = true }} />}
    <span className="book-spine-title">{book.title}</span>
  </button>
}

export function BookShelf({ books, onOpen, empty }: {
  books: Book[]; onOpen: (book: Book) => void; empty: string
}) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase()
    return books.map((book, index) => ({ book, index }))
      .filter(({ book }) => (book.title + ' ' + book.author).toLocaleLowerCase().includes(term))
  }, [books, query])

  return <div className="book-shelf-area">
    <label className="book-search">
      <Icon name="search" />
      <input type="search" aria-label="Search books" placeholder="Search title or author" value={query}
        onChange={event => setQuery(event.currentTarget.value)} />
    </label>
    <div className="book-shelf" aria-label="Bookshelf">
      <div className="book-shelf-grid">
        {filtered.map(({ book, index }) => <BookSpine key={book.id} book={book} index={index} onClick={() => onOpen(book)} />)}
        {!filtered.length && <p className="book-shelf-empty">{query.trim() ? 'No matching books.' : empty}</p>}
      </div>
    </div>
  </div>
}
