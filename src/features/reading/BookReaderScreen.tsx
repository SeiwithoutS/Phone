import { useContext, useEffect, useState } from 'react'
import { useLocation, useMatch, useNavigate } from 'react-router-dom'
import { screenPaths } from '../../app/routes'
import { PhoneFeatureHeader, Screen, ScreenContext } from '../../components/phone'
import type { LocalDatabase } from '../../storage/database'
import { BookReader } from './BookReader'
import { BookStyle } from './BookShelf'
import { bookFromStorage, loadBookCss } from './books'
import type { Book } from './books'

export function BookReaderScreen({ database }: { database?: LocalDatabase }) {
  const active = useContext(ScreenContext) === 'book-reader-screen'
  const bookId = useMatch(screenPaths['book-reader-screen'])?.params.readingBookId
  const fromBookshelf = useLocation().state?.fromBookshelf === true
  const navigate = useNavigate()
  return <Screen id="book-reader-screen" className="phone-feature">
    {active && database && bookId !== undefined && <ReadingPage key={bookId} database={database} bookId={bookId}
      onBack={() => fromBookshelf ? void navigate(-1) : void navigate(screenPaths['book-screen'], { replace: true })} />}
  </Screen>
}

function ReadingPage({ database, bookId, onBack }: { database: LocalDatabase; bookId: string; onBack: () => void }) {
  const [book, setBook] = useState<Book>()
  const [css, setCss] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    const id = bookId.startsWith('s:') ? bookId.slice(2) : Number(bookId)
    let current = true
    void Promise.all([database.readingLibrary.get(id), loadBookCss(database)]).then(([row, style]) => {
      if (!current) return
      if (!row) { setError('This book could not be found.'); return }
      setBook(bookFromStorage(row))
      setCss(style)
    }).catch(() => { if (current) setError('Could not open this book.') })
    return () => { current = false }
  }, [bookId, database])

  return <>
    <BookStyle target="book-reader-screen" css={css} />
    {book ? <BookReader database={database} book={book} notice={error}
      header={highlights => <PhoneFeatureHeader title={book.title} onBack={onBack} actions={highlights} />}
      onPage={page => {
        setError('')
        void database.readingLibrary.update(book.id, { page }).then(updated => {
          if (!updated) setError('This book was removed.')
        }).catch(() => setError('Could not save your reading position.'))
      }} /> : <>
      <PhoneFeatureHeader title="Read book" onBack={onBack} />
      <div className="book-app-scroll book-reader-scroll">
        {error ? <p className="book-error" role="alert">{error}</p>
          : <p className="book-help" role="status">Loading book…</p>}
      </div>
    </>}
  </>
}
